-- Run after shopping-bootstrap.sql and the parcel_journey_tracking migration.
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
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected')$q$,'matched traveller','sender cannot impersonate traveller');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected')$q$,'cannot receive','pending requests cannot report collection');
select public.respond_match('50000000-0000-4000-8000-000000000005',true);
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived')$q$,'next stage','cannot skip collection and transit');
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','delivered')$q$,'valid journey','traveller cannot self-confirm delivery');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected');
select test.ok((select count(*)=1 from public.transit_updates),'retry is idempotent');
select test.ok((select status='accepted' from public.matches),'physical report does not invent inspections or change guarded booking status');
select test.ok((public.my_parcel_tracking()->0->'journey'->0->>'stage')='collected','traveller sees collection');
select test.ok((public.my_parcel_tracking()->0->>'title')='One book','closed listing still has parcel title');
select test.denied($q$insert into public.transit_updates(match_id,author_id,stage,note) values('50000000-0000-4000-8000-000000000005',auth.uid(),'arrived','fake arrival')$q$,'row-level security','direct stage insertion blocked');
select test.denied($q$update public.transit_updates set note='fake update'$q$,'permission denied','journey log immutable');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((public.my_parcel_tracking()->0->'journey'->0->>'stage')='collected','sender sees the same collection update');
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
select test.ok(public.my_parcel_tracking()='[]'::jsonb,'outsider cannot read tracking context');
select test.ok((select count(*)=0 from public.transit_updates),'outsider cannot read events');
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit')$q$,'matched traveller','outsider cannot update journey');
reset role;
update public.profiles set id_verified=false where id='20000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit')$q$,'Verify','revoked verification blocks new reports');
reset role;
update public.profiles set id_verified=true where id='20000000-0000-4000-8000-000000000002';
savepoint hold_test;
update public.parcels set safety_hold=true where id=:'parcel';
set local role authenticated;
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit')$q$,'needs review','safety hold blocks new stages');
reset role;
rollback to hold_test;
set local role authenticated;
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit');
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived');
select test.ok((select count(*)=3 from public.transit_updates),'three timestamped stages');
select test.ok((public.my_parcel_tracking()->0->>'receipt') is null,'arrival does not confirm receipt');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select test.ok((public.my_parcel_tracking()->0->>'receipt')='received','sender receipt visible to traveller');
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived')$q$,'needs review','completed receipt stops journey writes');
reset role;
set local role anon;
select test.denied($q$select public.my_parcel_tracking()$q$,'permission denied','anonymous tracking denied');
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected')$q$,'permission denied','anonymous writes denied');
rollback;
