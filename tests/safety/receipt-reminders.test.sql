-- Run after journey-email-bootstrap.sql, simple_platform_reviews,
-- require_arrival_before_receipt and arrived_receipt_reminders.
-- All fixtures roll back; no real messages or emails are sent.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','sender@test.invalid','{"full_name":"Sender"}'),
 ('20000000-0000-4000-8000-000000000002','traveller@test.invalid','{"full_name":"Traveller"}'),
 ('30000000-0000-4000-8000-000000000003','outsider@test.invalid','{"full_name":"Outsider"}');
update public.profiles set id_verified=true where id='20000000-0000-4000-8000-000000000002';
insert into public.trips(id,traveler_id,from_country,from_city,to_country,to_city,depart_date,space_kg,price_per_kg,categories) values
 ('40000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','FR','Paris','KE','Nairobi',current_date+10,5,10,array['books']);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select jsonb_build_object('fromCountry','FR','fromCity','Paris','toCountry','KE','toCity','Nairobi','neededBy',current_date+20,'weightKg',1,'categories',jsonb_build_array('books'),'description','One book','budgetUsd',10,'itemCount',1,'packageType','not_sure','weightKind','estimated') as payload \gset
select public.save_parcel(:'payload','[{"description":"One book"}]',array[]::text[],true) as parcel \gset
insert into public.matches(id,trip_id,parcel_id,requester_id) values('50000000-0000-4000-8000-000000000005','40000000-0000-4000-8000-000000000004',:'parcel',auth.uid());


select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.respond_match('50000000-0000-4000-8000-000000000005',true);
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected');
reset role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
update private.delivery_events set created_at=now()-interval '2 days';
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'collected parcel is not asked for receipt or agreement');
select test.ok((select count(*)=0 from private.platform_review_invites),'collection creates no app review invitation');
savepoint collected;
-- An overdue schedule alone is not an arrival.
alter table public.matches disable trigger user;
update public.matches set status='in_transit',updated_at=now()-interval '2 days';
alter table public.matches enable trigger user;
alter table public.trips disable trigger user;
alter table public.parcels disable trigger user;
update public.trips set depart_date=current_date-5;
update public.parcels set needed_by=current_date-2;
alter table public.trips enable trigger user;
alter table public.parcels enable trigger user;
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'overdue parcel without arrival gets no receipt request');
rollback to collected;
insert into public.transit_updates(match_id,author_id,stage,note,created_at)
 values('50000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','arrived','Wrong author',now()-interval '2 days');
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'wrong author cannot trigger receipt reminder');
rollback to collected;
set local role authenticated;
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived');
reset role;
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'new arrival waits 24 hours despite older acceptance');
select test.ok((select count(*)=0 from private.platform_review_invites),'arrival is not completion and creates no app review invite');
update public.transit_updates set created_at=now()-interval '23 hours 59 minutes' where stage='arrived';
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'receipt reminder is not sent a minute early');
update public.transit_updates set created_at=now()-interval '24 hours' where stage='arrived';
-- Acceptance timestamp can be ancient or recent: only arrival controls this reminder.
update private.delivery_events set created_at=now()-interval '60 days';
select test.ok((select count(*)=1 and min(stage)='receipt' and min(recipient_id::text)='10000000-0000-4000-8000-000000000001' from public.delivery_followup_candidates()),'24-hour receipt reminder targets only sender even on an old accepted booking');
set local role service_role;
select test.ok((select count(*)=1 from public.delivery_followup_candidates('50000000-0000-4000-8000-000000000005')),'hourly worker can fetch exact booking');
select test.ok((select count(*)=0 from public.delivery_followup_candidates('50000000-0000-4000-8000-000000000099')),'different booking does not leak candidate');
reset role;
savepoint arrived;
insert into public.notification_deliveries(dedup_key,recipient_id,match_id,kind,reminder,status,sent_at)
 values('delivery-followup/50000000-0000-4000-8000-000000000005/receipt/10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000005','delivery_receipt',true,'sent',now());
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'sent receipt follow-up never repeats');
update public.notification_deliveries set status='failed';
select test.ok((select count(*)=1 from public.delivery_followup_candidates()),'failed receipt follow-up can retry');
rollback to arrived;
update public.parcels set safety_hold=true;
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'hold suppresses receipt reminder');
rollback to arrived;
insert into private.account_restrictions(user_id,reason,created_by) values('20000000-0000-4000-8000-000000000002','Test restriction','10000000-0000-4000-8000-000000000001');
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'restricted traveller suppresses reminder');
rollback to arrived;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','not_received','I have not received this parcel yet.');
reset role;
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'complaint immediately suppresses receipt reminder');
select test.ok((select count(*)=0 from private.platform_review_invites),'complaint does not invite app review');
rollback to arrived;
alter table public.matches disable trigger user;
update public.matches set status='cancelled';
alter table public.matches enable trigger user;
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'cancelled booking suppresses reminder');
rollback to arrived;
update public.transit_updates set created_at=now()-interval '15 days' where stage='arrived';
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'old unconfirmed arrivals expire');
rollback to arrived;
-- A legacy guarded arrival without a structured update also qualifies.
delete from public.transit_updates;
alter table public.matches disable trigger user;
update public.matches set status='delivered',updated_at=now()-interval '25 hours';
alter table public.matches enable trigger user;
select test.ok((select count(*)=1 and min(stage)='receipt' from public.delivery_followup_candidates()),'guarded arrival status remains supported');
rollback to arrived;
-- A previously reviewed, fully released delivery cannot fall back to receipt reminders.
savepoint released;
alter table public.matches disable trigger user;
update public.matches set status='released',updated_at=now()-interval '2 days';
alter table public.matches enable trigger user;
insert into public.reviews(match_id,author_id,subject_id,rating)
 values('50000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',4);
select test.ok(not exists(select 1 from public.delivery_followup_candidates() where stage='receipt'),'released and reviewed delivery never requests receipt again');
rollback to released;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.denied('select * from public.delivery_followup_candidates()','permission denied','members cannot list reminders');
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
reset role;
select test.ok((select count(*)=0 from public.delivery_followup_candidates()),'receipt immediately stops follow-up');
select test.ok((select status='accepted' from public.matches),'receipt never fabricates legacy handover checks');
select test.ok((select count(*)=2 from private.platform_review_invites),'actual receipt invites both members once, including a retried receipt');
select test.ok((select count(*)=0 from public.platform_review_followup_candidates()),'no app review email immediately after completion');
update private.platform_review_invites set invited_at=now()-interval '3 days';
select test.ok((select count(*)=2 from public.platform_review_followup_candidates()),'app review follow-up recognizes receipt even without released status');
savepoint received;
update private.delivery_feedback set outcome='not_received';
select test.ok((select count(*)=0 from public.platform_review_followup_candidates()),'retracted receipt suppresses app review email');
rollback to received;
update public.parcels set safety_hold=true;
select test.ok((select count(*)=0 from public.platform_review_followup_candidates()),'hold also suppresses app review email');
rollback to received;
set local role authenticated;
insert into public.platform_reviews(rating) values(1);
reset role;
select test.ok((select count(*)=1 and min(recipient_id::text)='20000000-0000-4000-8000-000000000002' from public.platform_review_followup_candidates()),'any app rating stops that member reminder, including one star');
insert into public.notification_deliveries(dedup_key,recipient_id,match_id,kind,reminder,status,sent_at)
 values('platform-review-reminder/20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000005','platform_review',true,'sent',now());
select test.ok((select count(*)=0 from public.platform_review_followup_candidates()),'app review email never repeats');
select test.ok((select count(*)=0 from public.reviews),'app rating does not create a traveller rating');
rollback;
