-- Disposable database only; no real emails.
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
select test.ok((select count(*)=0 from private.delivery_review_invites),'collection does not invite reviews');
set local role authenticated;
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived');
reset role;
select test.ok((select count(*)=0 from public.delivery_review_email_candidates()),'arrival alone sends no review invitations');
savepoint arrived;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.denied('select * from public.delivery_review_email_candidates()','permission denied','member cannot expose private invitation emails');
select test.denied('select * from private.delivery_review_invites','permission denied','member cannot write or read invitation table');
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
reset role;
select test.ok((select status='accepted' from public.matches),'receipt keeps genuine pre-inspection status');
select test.ok((select count(*)=2 from private.delivery_review_invites),'receipt and repeated clicks invite BOTH members exactly once');
set local role service_role;
select test.ok((select count(*)=2 from public.delivery_review_email_candidates()),'both participants eligible immediately after receipt');
select test.ok((select subject_role='traveller' and subject_name='Traveller' and recipient_email='sender@test.invalid' from public.delivery_review_email_candidates(null,'10000000-0000-4000-8000-000000000001')),'sender invited to review traveller');
select test.ok((select subject_role='sender' and subject_name='Sender' and recipient_email='traveller@test.invalid' from public.delivery_review_email_candidates(null,'20000000-0000-4000-8000-000000000002')),'traveller invited to review sender');
select test.ok((select count(*)=0 from public.delivery_review_email_candidates(null,'30000000-0000-4000-8000-000000000003')),'outsider never invited');
select test.ok((select count(*)=0 from public.delivery_review_email_candidates('50000000-0000-4000-8000-000000000099')),'recheck stays scoped to correct delivery');
reset role;
savepoint received;
delete from private.parcel_journey_emails;
delete from test.http_requests;
select private.dispatch_parcel_journey_emails();
select test.ok((select count(*)=1 from test.http_requests),'review invitations wake the minute job even with no pending journey emails');
insert into public.reviews(match_id,author_id,subject_id,rating)
 select '50000000-0000-4000-8000-000000000005',recipient_id,
 case when recipient_id='10000000-0000-4000-8000-000000000001' then '20000000-0000-4000-8000-000000000002'::uuid else '10000000-0000-4000-8000-000000000001'::uuid end,4
 from private.delivery_review_invites;
select private.dispatch_parcel_journey_emails();
select test.ok((select count(*)=1 from test.http_requests),'no unnecessary dispatch after both people have reviewed');
rollback to received;
insert into public.notification_deliveries(dedup_key,recipient_id,match_id,kind,status,sent_at)
 values('delivery-followup/50000000-0000-4000-8000-000000000005/review/10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000005','delivery_review','sent',now());
select test.ok((select count(*)=1 and min(subject_role)='sender' from public.delivery_review_email_candidates()),'sent invitation cannot repeat; counterpart still eligible');
update public.notification_deliveries set status='failed';
select test.ok((select count(*)=2 from public.delivery_review_email_candidates()),'provider failure remains retryable');
rollback to received;
insert into public.notification_deliveries(dedup_key,recipient_id,match_id,kind,status,sent_at)
 values('legacy-release-key','10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000005','match_released','sent',now());
select test.ok((select count(*)=1 from public.delivery_review_email_candidates()),'in-flight legacy completion email is not duplicated during deployment');
rollback to received;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.reviews(match_id,author_id,subject_id,rating) values('50000000-0000-4000-8000-000000000005',auth.uid(),'20000000-0000-4000-8000-000000000002',1);
reset role;
select test.ok((select count(*)=1 from public.delivery_review_email_candidates()),'already reviewed sender is skipped regardless of star rating');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
insert into public.reviews(match_id,author_id,subject_id,rating) values('50000000-0000-4000-8000-000000000005',auth.uid(),'10000000-0000-4000-8000-000000000001',4);
reset role;
select test.ok((select count(*)=0 from public.delivery_review_email_candidates()),'both can independently submit peer reviews after receipt');
rollback to received;
update private.delivery_feedback set outcome='not_received';
select test.ok((select count(*)=0 from public.delivery_review_email_candidates()),'receipt retraction prevents queued completion email');
rollback to received;
update public.parcels set safety_hold=true;
select test.ok((select count(*)=0 from public.delivery_review_email_candidates()),'safety hold suppresses queued invitation');
rollback to received;
insert into private.account_restrictions(user_id,reason,created_by) values('20000000-0000-4000-8000-000000000002','Test restriction','10000000-0000-4000-8000-000000000001');
select test.ok((select count(*)=0 from public.delivery_review_email_candidates()),'restriction suppresses queued invitation');
rollback to received;
alter table public.matches disable trigger user;
update public.matches set status='cancelled';
alter table public.matches enable trigger user;
select test.ok((select count(*)=0 from public.delivery_review_email_candidates()),'cancelled match cannot send completion invitation');
rollback to received;
update private.delivery_review_invites set invited_at=now()-interval '23 hours';
select test.ok((select count(*)=0 from public.delivery_review_email_candidates()),'retries stop before provider idempotency expires');
rollback to received;
alter table public.matches disable trigger user;
update public.matches set status='released',updated_at=now()-interval '2 days';
alter table public.matches enable trigger user;
update private.delivery_events set created_at=now()-interval '2 days';
select test.ok((select count(*)=0 from public.delivery_followup_candidates() where stage='review'),'legacy hourly follow-up cannot duplicate new invitations');
rollback to arrived;
-- The guarded status-completion path must also invite both members.
alter table public.matches disable trigger user;
update public.matches set status='delivered';
alter table public.matches enable trigger user;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005');
select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005');
reset role;
select test.ok((select status='released' from public.matches),'legacy sender confirmation reaches released');
select test.ok((select count(*)=2 from private.delivery_review_invites),'status-completed delivery invites both exactly once');
select test.ok((select count(*)=2 from public.delivery_review_email_candidates()),'status-completed delivery is immediately eligible');
rollback;
