-- Run after journey-email-bootstrap.sql and require_arrival_before_receipt.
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

select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'Only the sender','pending request cannot be received');
select test.denied($q$select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'cannot confirm','pending request cannot use legacy confirmation');
select test.denied($q$update public.matches set status='delivered' where id='50000000-0000-4000-8000-000000000005'$q$,'permission denied','sender cannot directly mark arrival');
select test.denied($q$select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived')$q$,'matched traveller','sender cannot report arrival');
select test.denied($q$select private.can_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'permission denied','eligibility helper is not publicly callable');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.respond_match('50000000-0000-4000-8000-000000000005',true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='false','accepted: receipt is not available');
select test.ok((public.my_delivery_feedback()->0->>'can_report_receipt')='true','accepted: complaints remain available');
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'traveller marks the parcel as arrived','accepted: full receipt denied');
select test.denied($q$select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'traveller marks the parcel as arrived','accepted: legacy shortcut denied');
select test.ok((public.my_delivery_feedback()->0->>'outcome') is null,'accepted: rejected receipt writes nothing');
select test.ok((select status='accepted' from public.matches where id='50000000-0000-4000-8000-000000000005'),'accepted: rejected confirmation preserves booking');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','collected');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='false','collected: receipt is not available');
select test.ok((public.my_delivery_feedback()->0->>'can_report_receipt')='true','collected: complaints remain available');
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'traveller marks the parcel as arrived','collected: full receipt denied');
select test.denied($q$select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'traveller marks the parcel as arrived','collected: legacy shortcut denied');
select test.ok((public.my_delivery_feedback()->0->>'outcome') is null,'collected: rejected receipt writes nothing');
select test.ok((select status='accepted' from public.matches where id='50000000-0000-4000-8000-000000000005'),'collected: rejected confirmation preserves booking');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','in_transit');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='false','in_transit: receipt is not available');
select test.ok((public.my_delivery_feedback()->0->>'can_report_receipt')='true','in_transit: complaints remain available');
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'traveller marks the parcel as arrived','in_transit: full receipt denied');
select test.denied($q$select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'traveller marks the parcel as arrived','in_transit: legacy shortcut denied');
select test.ok((public.my_delivery_feedback()->0->>'outcome') is null,'in_transit: rejected receipt writes nothing');
select test.ok((select status='accepted' from public.matches where id='50000000-0000-4000-8000-000000000005'),'in_transit: rejected confirmation preserves booking');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);

reset role;
select test.ok((select count(*)=0 from private.delivery_feedback),'no feedback saved before arrival');
select test.ok((select count(*)=0 from private.trust_audit where action='delivery_feedback'),'no premature receipt audit');
select test.ok((select count(*)=2 from private.parcel_journey_emails),'only real journey milestones queued');
-- Imported or forged evidence by the wrong author must not authorize receipt.
savepoint spoof;
insert into public.transit_updates(match_id,author_id,stage,note) values('50000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','arrived','Invalid imported evidence');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'traveller marks the parcel as arrived','wrong author is not arrival proof');
reset role;
rollback to spoof;
-- Both complaint outcomes remain possible before arrival.
savepoint complaint;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','not_received','The parcel has not reached me.');
select test.ok((public.my_delivery_feedback()->0->>'outcome')='not_received','nonreceipt can be reported before arrival');
reset role;
rollback to complaint;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','missing_items','Only part of the parcel reached me.');
select test.ok((public.my_delivery_feedback()->0->>'outcome')='missing_items','missing items can be reported before arrival');
reset role;
rollback to complaint;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.report_parcel_journey('50000000-0000-4000-8000-000000000005','arrived');
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='false','arrival never lets traveller attest sender receipt');
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'Only the sender','traveller still cannot attest receipt');
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
select test.ok(public.my_delivery_feedback()='[]'::jsonb,'outsider gets no eligibility');
select test.denied($q$select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'only the sender','outsider cannot confirm after arrival');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='true','traveller arrival enables sender receipt');
select test.ok((public.my_parcel_tracking()->0->>'receipt') is null,'arrival alone is not delivery confirmation');
reset role;
savepoint arrived;
-- Holds still override an arrival report.
update public.parcels set safety_hold=true where id=:'parcel';
set local role authenticated;
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='false','safety hold blocks confirmation');
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'open delivery issue','cannot confirm through a safety hold');
reset role;
rollback to arrived;
set local role authenticated;
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','not_received','I am still waiting for this parcel.');
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='false','open complaint blocks confirmation after arrival');
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'report is open','receipt cannot resolve open complaint');
select test.denied($q$select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'open delivery issue','legacy confirmation cannot bypass complaint');
reset role;
update private.delivery_reports set status='resolved',resolution='Issue reviewed and resolved.' where match_id='50000000-0000-4000-8000-000000000005';
set local role authenticated;
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='true','resolved complaint and recorded arrival enable receipt');
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
select test.ok((public.my_delivery_feedback()->0->>'outcome')='received','resolved complaint can become full receipt after arrival');
reset role;
rollback to arrived;
set local role authenticated;
select public.cancel_match('50000000-0000-4000-8000-000000000005');
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='false','cancelled booking cannot confirm despite arrival history');
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'open delivery issue','cancelled booking rejects receipt');
reset role;
rollback to arrived;
-- Main path: report receipt without inventing retrospective inspection records.
set local role authenticated;
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
select test.ok((public.my_parcel_tracking()->0->>'receipt')='received','sender receipt completes tracking after arrival');
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
reset role;
select test.ok((select count(*)=1 from private.delivery_feedback),'receipt retry is idempotent');
select test.ok((select count(*)=1 from private.trust_audit where action='delivery_feedback'),'receipt audited once');
select test.ok((select count(*)=0 from public.match_inspections),'receipt does not invent inspections');
rollback to arrived;
-- Legacy guarded statuses: collection/transit still cannot confirm early.
delete from public.transit_updates;
update public.profiles set id_verified=true where id='10000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.advance_match('50000000-0000-4000-8000-000000000005');
select public.confirm_parcel_inspection('50000000-0000-4000-8000-000000000005',1,'{}',true,true,true,true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.confirm_parcel_inspection('50000000-0000-4000-8000-000000000005',1,'{}',true,true,true,true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.advance_match('50000000-0000-4000-8000-000000000005');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.denied($q$select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005')$q$,'traveller marks the parcel as arrived','guarded collection alone cannot release');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.advance_match('50000000-0000-4000-8000-000000000005');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'traveller marks the parcel as arrived','guarded transit alone cannot confirm');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select public.advance_match('50000000-0000-4000-8000-000000000005');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select test.ok((public.my_delivery_feedback()->0->>'can_confirm_delivery')='true','guarded traveller arrival enables receipt');
savepoint legacy_arrival;
select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005');
select public.sender_confirm_delivery('50000000-0000-4000-8000-000000000005');
select test.ok((select status='released' from public.matches where id='50000000-0000-4000-8000-000000000005'),'legacy shortcut succeeds after arrival and can be retried');
rollback to legacy_arrival;
select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received');
select test.ok((select status='released' from public.matches where id='50000000-0000-4000-8000-000000000005'),'receipt completes a guarded arrival');
set local role anon;
select test.denied($q$select public.record_delivery_feedback('50000000-0000-4000-8000-000000000005','received')$q$,'permission denied','anonymous confirmation denied');
rollback;
