-- Disposable local database only, after engagement-bootstrap and review migration.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','sender@test.invalid','{"full_name":"Test Sender"}'),
 ('20000000-0000-4000-8000-000000000002','traveller@test.invalid','{"full_name":"Test Traveller"}'),
 ('30000000-0000-4000-8000-000000000003','outsider@test.invalid','{"full_name":"Test Outsider"}'),
 ('60000000-0000-4000-8000-000000000006','admin@test.invalid','{"full_name":"Test Admin"}');
insert into public.admins(user_id) values('60000000-0000-4000-8000-000000000006');
update public.profiles set id_verified=true;
insert into public.trips(id,traveler_id,from_country,from_city,to_country,to_city,depart_date,space_kg,price_per_kg,categories)
values('40000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','FR','Paris','KE','Nairobi',current_date+10,20,8,array['clothing']);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.save_parcel(jsonb_build_object('fromCountry','FR','fromCity','Paris','toCountry','KE','toCity','Nairobi','neededBy',(current_date+20)::text,'weightKg',3,'categories',jsonb_build_array('clothing'),'description','Two cotton shirts','budgetUsd',30),'[{"description":"Two cotton shirts"}]','{}',true) as parcel \gset
insert into public.matches(id,trip_id,parcel_id,requester_id) values('50000000-0000-4000-8000-000000000005','40000000-0000-4000-8000-000000000004',:'parcel','10000000-0000-4000-8000-000000000001');
select test.ok((select count(*)=0 from private.platform_review_invites),'uncompleted requests create no invitation');
set local role anon;
select test.denied('select * from public.platform_reviews','permission denied','anonymous feedback reads denied');
select test.denied('insert into public.platform_reviews(rating) values(5)','permission denied','anonymous submissions denied');
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
select test.denied('insert into public.platform_reviews(rating) values(0)','check constraint','zero stars rejected');
select test.denied('insert into public.platform_reviews(rating) values(6)','check constraint','six stars rejected');
select test.denied($q$insert into public.platform_reviews(rating,comment) values(5,repeat('a',301))$q$,'check constraint','overlong comment rejected');
select test.denied($q$insert into public.platform_reviews(user_id,rating) values('10000000-0000-4000-8000-000000000001',5)$q$,'permission denied','cannot submit for someone else');
insert into public.platform_reviews(rating) values(1);
select test.ok((select rating=1 and comment='' and not feature_consent from public.platform_reviews),'rating-only private feedback works, including negative ratings');
select test.denied('insert into public.platform_reviews(rating) values(5)','duplicate key','one review per account');
update public.platform_reviews set comment='Clear and easy',feature_consent=true;
select test.ok((select feature_consent from public.platform_reviews),'member can opt in');
update public.platform_reviews set feature_consent=false;
select test.ok((select not feature_consent from public.platform_reviews),'member can withdraw permission');
select test.denied($q$update public.platform_reviews set created_at=now()-interval '10 days'$q$,'permission denied','cannot rewrite timestamp');
select test.denied('select public.admin_platform_reviews()','Administrator authentication','member cannot read admin feedback');
select test.denied('select * from public.platform_review_followup_candidates()','permission denied','members cannot enumerate reminder recipients');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((select count(*)=0 from public.platform_reviews),'another member cannot read private feedback');
update public.platform_reviews set rating=5;
reset role;
select test.ok((select rating=1 from public.platform_reviews),'another member cannot change a rating');
set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000006',true);
select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1"}',true);
select test.denied('select public.admin_platform_reviews()','Administrator authentication','admin needs MFA');
select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal2"}',true);
select test.ok(jsonb_array_length(public.admin_platform_reviews())=1,'verified admin sees feedback');
reset role;
-- Fixture starts at delivered; real completion transition and invitation trigger remain enabled.
alter table public.matches disable trigger user;
update public.matches set status='delivered';
alter table public.matches enable trigger user;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
update public.matches set status='released';
select test.ok((select count(*)=2 from private.platform_review_invites),'completion invites both participants');
update public.matches set status='released';
select test.ok((select count(*)=2 from private.platform_review_invites),'repeated completion cannot duplicate invitation');
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select test.ok((select count(*)=0 from public.platform_review_followup_candidates()),'no early reminder');
update private.platform_review_invites set invited_at=now()-interval '3 days';
select test.ok((select count(*)=2 from public.platform_review_followup_candidates()),'both participants eligible after three days');
set local role authenticated;
insert into public.platform_reviews(rating) values(4);
reset role;
select test.ok((select count(*)=1 from public.platform_review_followup_candidates()),'submission immediately stops reminder');
insert into public.notification_deliveries(dedup_key,recipient_id,match_id,kind,reminder,status,sent_at)
values('platform-review-reminder/20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000005','platform_review',true,'sent',now());
select test.ok((select count(*)=0 from public.platform_review_followup_candidates()),'a sent reminder never repeats');
update public.notification_deliveries set status='failed';
select test.ok((select count(*)=1 from public.platform_review_followup_candidates()),'failed reminder can retry');
update private.platform_review_invites set invited_at=now()-interval '15 days';
select test.ok((select count(*)=0 from public.platform_review_followup_candidates()),'old invitations expire');
select test.ok((select count(*)=0 from public.reviews),'platform feedback never creates a member rating');
rollback;
