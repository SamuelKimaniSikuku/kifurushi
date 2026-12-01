\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','sender@test.invalid','{"full_name":"Sender"}'),
 ('20000000-0000-4000-8000-000000000002','traveller@test.invalid','{"full_name":"Traveller"}'),
 ('30000000-0000-4000-8000-000000000003','other@test.invalid','{"full_name":"Other"}');
insert into public.trips(id,traveler_id,from_country,from_city,to_country,to_city,depart_date,space_kg,price_per_kg,categories) values
 ('40000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','FR','Paris','KE','Nairobi',current_date+10,10,8,array['documents']),
 ('50000000-0000-4000-8000-000000000005','30000000-0000-4000-8000-000000000003','FR','Paris','KE','Nairobi',current_date+10,10,8,array['documents']);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select jsonb_build_object('fromCountry','FR','fromCity','Paris','toCountry','KE','toCity','Nairobi','neededBy',(current_date+20)::text,'weightKg',10,'categories',jsonb_build_array('documents'),'description','Documents','budgetUsd',30) as payload \gset
select public.save_parcel(:'payload','[{"description":"Documents"}]','{}',true) as full_pid \gset
select public.save_parcel(:'payload'::jsonb||'{"weightKg":0.05}','[{"description":"Certificate"}]','{}',true) as pid \gset
select public.save_parcel(:'payload'::jsonb||'{"weightKg":0.05}','[{"description":"Another certificate"}]','{}',true) as other_pid \gset
insert into public.matches(trip_id,parcel_id,requester_id) values('40000000-0000-4000-8000-000000000004',:'full_pid',auth.uid()) returning id as full_mid \gset
insert into public.matches(trip_id,parcel_id,requester_id) values('40000000-0000-4000-8000-000000000004',:'pid',auth.uid()) returning id as mid \gset
insert into public.matches(trip_id,parcel_id,requester_id) values('50000000-0000-4000-8000-000000000005',:'pid',auth.uid()) returning id as other_mid \gset
select test.denied(format('select public.accept_match_with_capacity(%L,10.1)',:'mid'),'Only the traveller','sender cannot increase traveller capacity');
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
select test.denied(format('select public.accept_match_with_capacity(%L,10.1)',:'mid'),'Only the traveller','unrelated account cannot accept or add space');
set local role anon;
select test.denied(format('select public.accept_match_with_capacity(%L,10.1)',:'mid'),'permission denied','anonymous public call denied');
select test.denied(format('select private.accept_match_with_capacity(%L,10.1)',:'mid'),'permission denied','anonymous private call denied');
set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select test.denied(format('select public.accept_match_with_capacity(%L,10.1)',:'mid'),'Sign in','missing identity denied');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
insert into public.matches(trip_id,parcel_id,requester_id) values('40000000-0000-4000-8000-000000000004',:'other_pid',auth.uid()) returning id as own_mid \gset
select test.denied(format('select public.accept_match_with_capacity(%L,11)',:'own_mid'),'other party','traveller cannot answer their own proposal');
select public.respond_match(:'full_mid',true);
select test.ok((select remaining_kg=0 and booked_kg=10 from public.trips where id='40000000-0000-4000-8000-000000000004'),'accepted booking fills trip; pending requests add nothing');
savepoint full_request;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.save_parcel(:'payload'::jsonb||'{"weightKg":0.05}','[{"description":"Another small certificate"}]','{}',true) as fresh_pid \gset
insert into public.matches(trip_id,parcel_id,requester_id) values('40000000-0000-4000-8000-000000000004',:'fresh_pid',auth.uid());
select test.ok((select remaining_kg=0 and booked_kg=10 from public.trips where id='40000000-0000-4000-8000-000000000004'),'a sender can request an already full trip without changing capacity');
rollback to savepoint full_request;
select test.denied(format('select public.respond_match(%L,true)',:'mid'),'not enough space','normal acceptance never silently changes capacity');
select test.denied(format('select public.accept_match_with_capacity(%L,9)',:'mid'),'Capacity changed','combined action cannot reduce total space');
select test.denied(format('select public.accept_match_with_capacity(%L,10)',:'mid'),'not enough space','insufficient confirmed capacity rejected');
select test.denied(format('select public.accept_match_with_capacity(%L,10.05)',:'mid'),'one decimal','unrepresentable total rejected without rounding');
select test.denied(format('select public.accept_match_with_capacity(%L,47)',:'mid'),'between','capacity limit retained');
select test.denied(format('select public.accept_match_with_capacity(%L,%L::numeric)',:'mid','NaN'),'between','NaN rejected');
select test.denied(format('select public.accept_match_with_capacity(%L,NULL)',:'mid'),'between','null capacity rejected');
savepoint duplicate_booking;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
select public.respond_match(:'other_mid',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select test.denied(format('select public.accept_match_with_capacity(%L,11)',:'mid'),'no longer available','other booking cannot be bypassed');
select test.ok((select space_kg=10 and booked_kg=10 from public.trips where id='40000000-0000-4000-8000-000000000004'),'failed acceptance rolls back the capacity increase');
rollback to savepoint duplicate_booking;
select public.accept_match_with_capacity(:'mid',10.1);
select test.ok((select space_kg=10.1 and booked_kg=10.05 and remaining_kg=.05 from public.trips where id='40000000-0000-4000-8000-000000000004'),'confirmed total and 50 g acceptance commit together without losing earlier reservations');
select test.ok((select status='accepted' from public.matches where id=:'mid'),'50 g request accepted');
select test.denied(format('select public.accept_match_with_capacity(%L,11)',:'mid'),'not awaiting','repeat cannot reserve twice or add more capacity');
select test.ok((select space_kg=10.1 and booked_kg=10.05 from public.trips where id='40000000-0000-4000-8000-000000000004'),'repeat leaves capacity unchanged');
savepoint optional_details;
select public.advance_match(:'mid');
select test.ok((select status='escrow_paid' from public.matches where id=:'mid'),'accepted parcel can prepare for handover without a price offer');
select test.denied(format('select public.advance_match(%L)',:'mid'),'identity verification','optional details never skip identity verification');
reset role;
update public.profiles set id_verified=true where id='20000000-0000-4000-8000-000000000002';
set local role authenticated;
select test.denied(format('select public.advance_match(%L)',:'mid'),'inspection','optional details never skip physical parcel checks');
rollback to savepoint optional_details;
select public.cancel_match(:'mid');
select test.ok((select space_kg=10.1 and booked_kg=10 and remaining_kg=.1 from public.trips where id='40000000-0000-4000-8000-000000000004'),'cancellation releases only this parcel and retains confirmed total');
rollback;
