\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','sender@test.invalid','{"full_name":"Buyer"}'),
 ('20000000-0000-4000-8000-000000000002','traveller@test.invalid','{"full_name":"Traveller"}'),
 ('30000000-0000-4000-8000-000000000003','outsider@test.invalid','{"full_name":"Outsider"}');
update public.profiles set id_verified=true;
insert into public.trips(id,traveler_id,from_country,from_city,to_country,to_city,depart_date,space_kg,price_per_kg,categories,accepts_shopping,shopping_receive_by) values
 ('40000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','FR','Paris','KE','Nairobi',current_date+10,5,10,array['books'],true,current_date+7),
 ('40000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000002','FR','Paris','KE','Nairobi',current_date+10,5,10,array['books'],true,current_date-1),
 ('40000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','FR','Paris','KE','Nairobi',current_date+10,5,10,array['books'],false,null);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select jsonb_build_object('fromCountry','FR','fromCity','Paris','toCountry','KE','toCity','Nairobi','neededBy',current_date+20,'weightKg',1,'categories',jsonb_build_array('books'),'description','One book from an online store','budgetUsd',10,'itemCount',1,'packageType','not_sure','weightKind','estimated','purchaseMode','online_purchase','productUrl','https://shop.example/book') as payload \gset
select public.save_parcel(:'payload','[{"description":"One book"}]',array[]::text[],true) as parcel \gset
select test.ok((select purchase_mode='online_purchase' and product_url='https://shop.example/book' from public.parcels where id=:'parcel'),'online purchase persists atomically');
select test.denied(format('select public.save_parcel(%L::jsonb,%L::jsonb,array[]::text[],true)',(:'payload'::jsonb||'{"productUrl":"javascript:alert(1)"}'),'[{"description":"Book"}]'),'check constraint','unsafe links rejected');
select test.denied(format('select public.save_parcel(%L::jsonb,%L::jsonb,array[]::text[],true)',(:'payload'::jsonb||'{"itemCount":null}'),'[{"description":"Book"}]'),'check constraint','online purchases require quantity');
select test.denied(format('insert into public.matches(trip_id,parcel_id,requester_id) values(%L,%L,auth.uid())','40000000-0000-4000-8000-000000000005',:'parcel'),'accepting online purchases','request cannot bypass traveller opt-in');
select test.denied(format('insert into public.matches(trip_id,parcel_id,requester_id) values(%L,%L,auth.uid())','40000000-0000-4000-8000-000000000006',:'parcel'),'accepting online purchases','expired receiving deadline blocked');
insert into public.matches(id,trip_id,parcel_id,requester_id) values('50000000-0000-4000-8000-000000000005','40000000-0000-4000-8000-000000000004',:'parcel',auth.uid());
select test.ok((select count(*)=0 from public.shopping_orders),'pending request has no address access');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','address','{"address":"Private test address, Paris, France"}')$q$,'stage','pending booking cannot share an address');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.respond_match('50000000-0000-4000-8000-000000000005',true);
select test.ok((select count(*)=1 from public.shopping_orders),'accepted online booking creates private order');
select test.ok((select count(*)=0 from public.parcels where id=:'parcel'),'booked parcel is hidden from public discovery');
select test.ok((select product_url='https://shop.example/book' from public.shopping_orders),'traveller retains the agreed product link after acceptance');
select test.denied($q$update public.trips set accepts_shopping=false,shopping_receive_by=null where id='40000000-0000-4000-8000-000000000004'$q$,'Resolve','cannot remove an accepted shopping commitment');
select test.denied($q$update public.shopping_orders set receiving_address='Changed directly'$q$,'permission denied','direct client writes denied');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','ordered','{}')$q$,'buyer','traveller cannot impersonate buyer');
select public.update_shopping_order('50000000-0000-4000-8000-000000000005','address','{"address":"Private test address, Paris, France"}');
select public.update_shopping_order('50000000-0000-4000-8000-000000000005','address','{"address":"Private test address, Paris, France"}');
select test.ok((select count(*)=1 from public.messages),'retry does not duplicate update message');
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
select test.ok((select count(*)=0 from public.shopping_orders),'outsider cannot read addresses or tracking');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','address','{"address":"Hijacked address"}')$q$,'participants','outsider cannot change booking');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((select receiving_address='Private test address, Paris, France' from public.shopping_orders),'matched buyer sees address');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','address','{"address":"A different address"}')$q$,'traveller','buyer cannot overwrite traveller address');
select test.denied(format('select public.update_shopping_order(%L,%L,%L::jsonb)','50000000-0000-4000-8000-000000000005','ordered',jsonb_build_object('expectedDate',current_date+8)),'deadline','ordering after cutoff rejected');
select public.update_shopping_order('50000000-0000-4000-8000-000000000005','ordered',jsonb_build_object('expectedDate',current_date+5,'tracking','Carrier ABC123'));
select public.update_shopping_order('50000000-0000-4000-8000-000000000005','ordered',jsonb_build_object('expectedDate',current_date+5,'tracking','Carrier ABC123'));
select test.ok((select count(*)=2 from public.messages),'order retry is idempotent');
select test.ok((select bool_and(body not like '%Private test%' and body not like '%ABC123%') from public.messages),'notifications never include private address or tracking');
select test.denied(format('select public.save_parcel(%L::jsonb,%L::jsonb,array[]::text[],true,%L)',(:'payload'::jsonb||'{"productUrl":"https://shop.example/different"}'),'[{"description":"Book"}]',:'parcel'),'Cancel','accepted product cannot be switched');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','address','{"address":"A different address"}')$q$,'locked','address is locked once ordered');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','received','{"weightKg":1,"contentsChecked":true,"photoPaths":[]}')$q$,'photos','arrival requires evidence');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','received','{"weightKg":1,"contentsChecked":false,"photoPaths":[]}')$q$,'Check','arrival requires explicit contents check');
insert into storage.objects(bucket_id,name) values('parcel-evidence','20000000-0000-4000-8000-000000000002/order.jpg');
select public.update_shopping_order('50000000-0000-4000-8000-000000000005','received','{"weightKg":1.2,"contentsChecked":true,"photoPaths":["20000000-0000-4000-8000-000000000002/order.jpg"]}');
select test.ok((select received_weight_kg=1.2 and received_at is not null from public.shopping_orders),'receipt stores actual packed weight and evidence');
select test.ok((select status='accepted' from public.matches where id='50000000-0000-4000-8000-000000000005'),'shop receipt does not falsely mark delivered or collected');
select test.ok((select booked_kg=1 from public.trips where id='40000000-0000-4000-8000-000000000004'),'accepted booking alone reserves the estimated weight');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((select count(*)=1 from storage.objects where name='20000000-0000-4000-8000-000000000002/order.jpg'),'buyer can access booking receipt photo');
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
select test.ok((select count(*)=0 from storage.objects where name='20000000-0000-4000-8000-000000000002/order.jpg'),'unrelated member cannot access receipt photo');
reset role;
update public.matches set status='cancelled' where id='50000000-0000-4000-8000-000000000005';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((select count(*)=0 from public.shopping_orders),'cancelled booking no longer exposes address');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','ordered','{}')$q$,'stage','cancelled booking cannot update order');
set local role anon;
select test.denied($q$select * from public.shopping_orders$q$,'permission denied','anonymous order reads denied');
select test.denied($q$select public.update_shopping_order('50000000-0000-4000-8000-000000000005','ordered','{}')$q$,'permission denied','anonymous actions denied');
rollback;
