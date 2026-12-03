\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','sender@example.invalid','{"full_name":"Sender"}'),
 ('20000000-0000-4000-8000-000000000002','traveller@example.invalid','{"full_name":"Traveller"}');
update public.profiles set id_verified=true where id='20000000-0000-4000-8000-000000000002';
update public.profiles set lang='fr' where id='10000000-0000-4000-8000-000000000001';
insert into public.trips(id,traveler_id,from_country,from_city,to_country,to_city,depart_date,space_kg,price_per_kg,categories) values
 ('40000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','FR','Paris','KE','Nairobi',current_date+10,5,10,array['books']);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select jsonb_build_object('fromCountry','FR','fromCity','Paris','toCountry','KE','toCity','Nairobi','neededBy',current_date+20,'weightKg',1,'categories',jsonb_build_array('books'),'description','One book','budgetUsd',10,'itemCount',1,'packageType','not_sure','weightKind','estimated') as payload \gset
select public.save_parcel(:'payload','[{"description":"One book"}]',array[]::text[],true) as parcel \gset
insert into public.matches(id,trip_id,parcel_id,requester_id) values('50000000-0000-4000-8000-000000000005','40000000-0000-4000-8000-000000000004',:'parcel',auth.uid());
select test.denied('select public.claim_parcel_journey_emails()','permission denied','members cannot read the email queue');
select test.denied('select * from private.parcel_journey_emails','permission denied','sender email addresses are private');
select test.denied($q$select public.finish_parcel_journey_email(gen_random_uuid(),gen_random_uuid(),true)$q$,'permission denied','members cannot mark emails sent');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.respond_match('50000000-0000-4000-8000-000000000005',true);
reset role;
select test.ok((select count(*)=0 from private.parcel_journey_emails),'acceptance does not send collection email');
select test.ok((select count(*)=2 from test.legacy_emails),'request and acceptance hooks remain intact');
set local role authenticated;
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived');
reset role;
select test.ok((select count(*)=3 from private.parcel_journey_emails),'one queued email per stage despite a repeated report');
select test.ok((select bool_and(recipient_email='sender@example.invalid' and lang='fr' and route='Paris → Nairobi' and parcel_label='One book') from private.parcel_journey_emails),'queue snapshots the sender, language and parcel');
select test.ok((select status='accepted' from public.matches),'email queuing does not change booking state');
select private.dispatch_parcel_journey_emails();
select test.ok((select count(*)=1 from test.http_requests),'scheduled dispatcher requests the worker when due');
set local role service_role;
select public.claim_parcel_journey_emails() as batch \gset
select test.ok(jsonb_array_length(:'batch')=1 and (:'batch'::jsonb->0->>'stage')='collected','first stage is claimed first');
select test.ok(public.claim_parcel_journey_emails()='[]'::jsonb,'concurrent worker cannot claim leased stage or overtake it');
select public.finish_parcel_journey_email((:'batch'::jsonb->0->>'id')::uuid,gen_random_uuid(),true);
select test.ok((select bool_and(status='pending') from private.parcel_journey_emails),'wrong lease cannot finish email');
select public.finish_parcel_journey_email((:'batch'::jsonb->0->>'id')::uuid,(:'batch'::jsonb->0->>'lease')::uuid,false);
select test.ok(public.claim_parcel_journey_emails()='[]'::jsonb,'failed email waits before retrying');
reset role;
update private.parcel_journey_emails set next_attempt_at=now() where stage='collected';
set local role service_role;
select public.claim_parcel_journey_emails() as retry \gset
select test.ok((:'retry'::jsonb->0->>'id')=(:'batch'::jsonb->0->>'id'),'retry keeps stable event identity');
select public.finish_parcel_journey_email((:'batch'::jsonb->0->>'id')::uuid,(:'batch'::jsonb->0->>'lease')::uuid,true);
select test.ok((select status='pending' from private.parcel_journey_emails where stage='collected'),'stale worker cannot finish new lease');
select public.finish_parcel_journey_email((:'retry'::jsonb->0->>'id')::uuid,(:'retry'::jsonb->0->>'lease')::uuid,true);
select public.claim_parcel_journey_emails() as transit \gset
select test.ok((:'transit'::jsonb->0->>'stage')='in_transit','next stage becomes eligible after collection email');
select public.finish_parcel_journey_email((:'transit'::jsonb->0->>'id')::uuid,(:'transit'::jsonb->0->>'lease')::uuid,true);
select public.claim_parcel_journey_emails() as arrival \gset
select test.ok((:'arrival'::jsonb->0->>'stage')='arrived','arrival follows transit');
select public.finish_parcel_journey_email((:'arrival'::jsonb->0->>'id')::uuid,(:'arrival'::jsonb->0->>'lease')::uuid,true);
select test.ok(public.claim_parcel_journey_emails()='[]'::jsonb,'sent email is never claimed again');
reset role;
-- Exercise the guarded-status trigger without bypassing real guards in production.
-- These local fixture transitions deliberately disable unrelated handover guards.
alter table public.matches disable trigger user;
alter table public.matches enable trigger matches_queue_journey_email;
alter table public.matches enable trigger matches_notify_event;
update public.matches set status='picked_up';
update public.matches set status='in_transit';
update public.matches set status='delivered';
select test.ok((select count(*)=3 from private.parcel_journey_emails),'legacy statuses and reports share the same deduplication');
select test.ok((select count(*)=2 from test.legacy_emails),'legacy stage webhook is suppressed to avoid duplicate emails');
delete from private.parcel_journey_emails;
update public.matches set status='picked_up';
update public.matches set status='in_transit';
update public.matches set status='delivered';
select test.ok((select count(*)=3 from private.parcel_journey_emails),'each legacy status also queues the correct stage');
savepoint suppression;
update public.parcels set safety_hold=true where id=:'parcel';
set local role service_role;
select test.ok(public.claim_parcel_journey_emails()='[]'::jsonb,'safety hold suppresses pending milestone emails');
reset role;
rollback to suppression;
insert into private.delivery_feedback(match_id,user_id,outcome) values('50000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','received');
set local role service_role;
select test.ok(public.claim_parcel_journey_emails()='[]'::jsonb,'confirmed receipt suppresses outdated progress emails');
reset role;
rollback to suppression;
-- Free-text transit notes are not new milestones.
insert into public.transit_updates(match_id,author_id,note) values('50000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','At the airport');
select test.ok((select count(*)=3 from private.parcel_journey_emails),'ordinary notes do not generate another milestone email');
update private.parcel_journey_emails set first_attempt_at=now()-interval '25 hours',attempts=1 where stage='collected';
set local role service_role;
select public.claim_parcel_journey_emails();
select test.ok((select status='failed' from private.parcel_journey_emails where stage='collected'),'uncertain results are not retried beyond provider idempotency window');
reset role;
update public.matches set status='cancelled';
set local role service_role;
select test.ok(public.claim_parcel_journey_emails()='[]'::jsonb,'cancellation suppresses queued progress');
select test.ok((select count(*)=2 from private.parcel_journey_emails where status='skipped'),'remaining cancelled emails are marked skipped');
reset role;
delete from private.parcel_journey_emails;
insert into public.notification_deliveries(dedup_key,recipient_id,match_id,kind,status)
 values('old-mail','10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000005','match_picked_up','sent');
update public.matches set status='picked_up';
select test.ok((select count(*)=0 from private.parcel_journey_emails),'previously emailed legacy collection is not emailed again');
set local role anon;
select test.denied('select public.claim_parcel_journey_emails()','permission denied','anonymous queue access denied');
rollback;
