-- Optional dates belong to the bilateral agreement; old agreements remain unchanged.
alter table private.delivery_offers add column collection_date date, add column delivery_date date,
 add constraint delivery_offer_date_order check(delivery_date is null or collection_date is null or delivery_date>=collection_date);
-- Replace the signature with defaulted dates so existing clients keep working.
drop function public.propose_delivery_offer(uuid,uuid,numeric,text,text,uuid);
drop function private.propose_delivery_offer(uuid,uuid,numeric,text,text,uuid);
create function private.propose_delivery_offer(p_match uuid,p_id uuid,p_amount numeric,p_currency text,p_handover text,p_previous uuid default null,p_collection_date date default null,p_delivery_date date default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.matches; v_pending uuid; v_existing private.delivery_offers; v_weight numeric;
begin
 -- Authorize the read first, even for a repeated submission.
 perform private.delivery_offers_for_match(p_match);
 select * into m from public.matches where id=p_match for update;
 select * into v_existing from private.delivery_offers where id=p_id;
 if found then
  if v_existing.match_id=p_match and v_existing.proposer_id=auth.uid() and v_existing.amount=p_amount and v_existing.currency=p_currency and v_existing.handover=trim(p_handover) and v_existing.collection_date is not distinct from p_collection_date and v_existing.delivery_date is not distinct from p_delivery_date then return private.delivery_offers_for_match(p_match); end if;
  raise exception 'Offer reference already used.';
 end if;
 m:=private.offer_writable_match(p_match);
 if p_id is null or p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity') or p_amount<0 or p_amount>1000000 or p_amount<>round(p_amount,2)
  or p_currency is null or p_currency not in ('EUR','USD','KES','GBP','CAD','CHF','AED','INR','XOF','XAF') or p_handover is null or length(trim(p_handover)) not between 1 and 500
 then raise exception 'Enter a valid total fee, currency and handover details.'; end if;
 if (p_collection_date is not null and (not isfinite(p_collection_date) or p_collection_date<current_date))
  or (p_delivery_date is not null and (not isfinite(p_delivery_date) or p_delivery_date<current_date))
  or (p_collection_date is not null and p_delivery_date is not null and p_delivery_date<p_collection_date)
 then raise exception 'Choose collection and delivery dates in order, today or later.'; end if;
 select id into v_pending from private.delivery_offers where match_id=p_match and status='pending';
 if v_pending is distinct from p_previous then raise exception 'The offer changed. Refresh and review it first.'; end if;
 if exists(select 1 from private.delivery_offers where match_id=p_match and status='accepted') then raise exception 'The price is already agreed.'; end if;
 select weight_kg into v_weight from public.parcels where id=m.parcel_id;
 update private.delivery_offers set status='superseded',responded_at=now(),responder_id=auth.uid() where id=v_pending;
 insert into private.delivery_offers(id,match_id,proposer_id,amount,currency,weight_kg,handover,collection_date,delivery_date)
 values(p_id,p_match,auth.uid(),p_amount,p_currency,v_weight,trim(p_handover),p_collection_date,p_delivery_date);
 -- Reuse chat unread badges and the existing rate-limited message emails.
 insert into public.messages(match_id,sender_id,body) values(p_match,auth.uid(),
  'Price offer: '||p_currency||' '||to_char(p_amount,'FM999999990.00')||' total. '||coalesce(v_weight::text||' kg. ','Weight to agree. ')||trim(p_handover)||coalesce(E'\nCollection: '||p_collection_date::text,'')||coalesce(E'\nDelivery: '||p_delivery_date::text,'')||E'\nReview the offer in Kifurushi to accept, suggest another price or decline. Payment is arranged directly.');
 return private.delivery_offers_for_match(p_match);
end $$;


create function public.propose_delivery_offer(p_match uuid,p_id uuid,p_amount numeric,p_currency text,p_handover text,p_previous uuid default null,p_collection_date date default null,p_delivery_date date default null)
returns jsonb language sql security invoker set search_path='' as $$ select private.propose_delivery_offer(p_match,p_id,p_amount,p_currency,p_handover,p_previous,p_collection_date,p_delivery_date) $$;
revoke all on function private.propose_delivery_offer(uuid,uuid,numeric,text,text,uuid,date,date),public.propose_delivery_offer(uuid,uuid,numeric,text,text,uuid,date,date) from public,anon,authenticated,service_role;
grant execute on function private.propose_delivery_offer(uuid,uuid,numeric,text,text,uuid,date,date),public.propose_delivery_offer(uuid,uuid,numeric,text,text,uuid,date,date) to authenticated;

-- Participant-only context still works when listing RLS hides a closed parcel.
create function private.delivery_booking_summary(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare offers jsonb;
begin
 offers:=private.delivery_offers_for_match(p_match); -- checks auth.uid and membership
 return (select jsonb_build_object('contents',p.description,'weight_kg',p.weight_kg,
  'depart_date',t.depart_date,'needed_by',p.needed_by,'offers',offers)
  from public.matches m join public.parcels p on p.id=m.parcel_id join public.trips t on t.id=m.trip_id where m.id=p_match);
end $$;
create function public.delivery_booking_summary(p_match uuid) returns jsonb language sql security invoker set search_path='' as $$select private.delivery_booking_summary(p_match)$$;
revoke all on function private.delivery_booking_summary(uuid),public.delivery_booking_summary(uuid) from public,anon,authenticated,service_role;
grant execute on function private.delivery_booking_summary(uuid),public.delivery_booking_summary(uuid) to authenticated;

-- Bounded, first-party operational counters: no chat content, phone, IP or cookies.
-- One row per member/booking/action. Repeated opens do not inflate unique counts.
create table private.delivery_engagement (
 match_id uuid not null references public.matches(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('viewed','whatsapp_opened','whatsapp_returned','whatsapp_prompt')),
 first_at timestamptz not null default now(), last_at timestamptz not null default now(),
 primary key(match_id,user_id,kind)
);
alter table private.delivery_engagement enable row level security;
revoke all on private.delivery_engagement from public,anon,authenticated,service_role;
create function private.record_delivery_engagement(p_match uuid,p_kind text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_kind is null or p_kind not in ('viewed','whatsapp_opened','whatsapp_returned','whatsapp_prompt') then raise exception 'Unknown delivery action'; end if;
 perform private.delivery_offers_for_match(p_match);
 if p_kind in ('whatsapp_opened','whatsapp_prompt') and not exists(select 1 from public.matches where id=p_match and status in ('accepted','escrow_paid','picked_up','in_transit','delivered')) then return; end if;
 insert into private.delivery_engagement(match_id,user_id,kind) values(p_match,auth.uid(),p_kind)
 on conflict(match_id,user_id,kind) do update set last_at=now()
 where private.delivery_engagement.last_at<now()-interval '1 hour';
end $$;
create function public.record_delivery_engagement(p_match uuid,p_kind text) returns void language sql security invoker set search_path='' as $$select private.record_delivery_engagement(p_match,p_kind)$$;
revoke all on function private.record_delivery_engagement(uuid,text),public.record_delivery_engagement(uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.record_delivery_engagement(uuid,text),public.record_delivery_engagement(uuid,text) to authenticated;

create function private.admin_delivery_engagement() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.is_admin() or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Administrator verification required'; end if;
 with cohort as (select m.* from public.matches m where m.created_at>=now()-interval '30 days'),
 flags as (select m.*,
  (m.status in ('accepted','escrow_paid','picked_up','in_transit','delivered','released','disputed') or exists(select 1 from private.delivery_events e where e.match_id=m.id and e.status='accepted')) as accepted,
  (m.status in ('escrow_paid','picked_up','in_transit','delivered','released') or exists(select 1 from private.delivery_offers o where o.match_id=m.id and o.status='accepted') or exists(select 1 from private.delivery_events e where e.match_id=m.id and e.status='escrow_paid')) as agreed,
  (m.status in ('picked_up','in_transit','delivered') or exists(select 1 from private.delivery_events e where e.match_id=m.id and e.status='picked_up')) as collected,
  (m.status='released' or exists(select 1 from private.delivery_feedback f where f.match_id=m.id and f.outcome='received') or exists(select 1 from private.delivery_events e where e.match_id=m.id and e.status='released')) as received,
  exists(select 1 from public.reviews r where r.match_id=m.id) as reviewed
 from cohort m)
 select jsonb_build_object('period_days',30,
  'requests',count(*),'accepted',count(*) filter(where accepted),'agreed',count(*) filter(where agreed),
  'collected',count(*) filter(where collected),'received',count(*) filter(where received),'reviewed',count(*) filter(where reviewed),
  'whatsapp_opened',count(*) filter(where exists(select 1 from private.delivery_engagement e where e.match_id=flags.id and e.kind='whatsapp_opened')),
  'whatsapp_returned',count(*) filter(where exists(select 1 from private.delivery_engagement e where e.match_id=flags.id and e.kind='whatsapp_returned')),
  'tracking_since',(select min(first_at) from private.delivery_engagement),
  'awaiting_reply',(select count(*) from public.matches m join public.trips t on t.id=m.trip_id join public.parcels p on p.id=m.parcel_id where m.status='requested' and t.status='open' and p.status='open' and t.depart_date>=current_date and p.needed_by>=current_date),
  'awaiting_agreement',(select count(*) from public.matches m join public.parcels p on p.id=m.parcel_id where m.status='accepted' and not p.safety_hold and not exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved') and not exists(select 1 from private.delivery_feedback f where f.match_id=m.id )),
  'awaiting_collection',(select count(*) from public.matches m join public.parcels p on p.id=m.parcel_id where m.status='escrow_paid' and not p.safety_hold and not exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved') and not exists(select 1 from private.delivery_feedback f where f.match_id=m.id )),
  'awaiting_receipt',(select count(*) from public.matches m join public.parcels p on p.id=m.parcel_id where m.status in ('picked_up','in_transit','delivered') and not p.safety_hold and not exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved') and not exists(select 1 from private.delivery_feedback f where f.match_id=m.id )),
  'awaiting_review',(select count(*) from public.matches m join public.parcels p on p.id=m.parcel_id where (m.status='released' or exists(select 1 from private.delivery_feedback f where f.match_id=m.id and f.outcome='received')) and not exists(select 1 from public.reviews r where r.match_id=m.id) and not p.safety_hold and not exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved') and not exists(select 1 from private.delivery_feedback f where f.match_id=m.id and f.outcome<>'received')),
  'cancelled',count(*) filter(where status in ('cancelled','declined')),
  'issues',(select count(*) from public.matches m where m.status='disputed' or exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved'))
 ) into result from flags;
 return result;
end $$;
create function public.admin_delivery_engagement() returns jsonb language sql security invoker set search_path='' as $$select private.admin_delivery_engagement()$$;
revoke all on function private.admin_delivery_engagement(),public.admin_delivery_engagement() from public,anon,authenticated,service_role;
grant execute on function private.admin_delivery_engagement(),public.admin_delivery_engagement() to authenticated;

-- Reminders follow agreed dates, pause after a recent reply and honour safety holds.
drop function public.delivery_followup_candidates(uuid);
drop function private.delivery_followup_candidates(uuid);
create function private.delivery_followup_candidates(p_match_id uuid default null)
returns table(match_id uuid, recipient_id uuid, stage text, route text, lang text, scheduled_date date)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->>'role','') <> 'service_role' then
  raise exception 'Service role required';
 end if;
 return query
 with context as (
  select m.id, m.status, m.requester_id, t.traveler_id, p.sender_id,
   t.depart_date, p.needed_by,
   coalesce((select o.collection_date from private.delivery_offers o where o.match_id=m.id and o.status='accepted'),t.depart_date) as collection_day,
   coalesce((select o.delivery_date from private.delivery_offers o where o.match_id=m.id and o.status='accepted'),greatest(t.depart_date,p.needed_by)) as delivery_day, t.from_city || ' → ' || t.to_city as route,
   coalesce((select max(e.created_at) from private.delivery_events e
     where e.match_id=m.id and e.status=m.status),m.updated_at) as stage_at,
   d.version, p.id as parcel_id,
   (select max(msg.created_at) from public.messages msg where msg.match_id=m.id) as last_message_at,
   (select o.proposer_id from private.delivery_offers o where o.match_id=m.id and o.status='pending') as offer_author,
   (select o.created_at from private.delivery_offers o where o.match_id=m.id and o.status='pending') as offered_at,
   exists(select 1 from private.delivery_feedback f where f.match_id=m.id) as has_feedback
  from public.matches m
  join public.trips t on t.id=m.trip_id
  join public.parcels p on p.id=m.parcel_id
  left join public.parcel_declarations d on d.parcel_id=p.id
  where m.status in ('accepted','escrow_paid','picked_up','in_transit','delivered','released')
   and (p_match_id is null or m.id=p_match_id)
   and not p.safety_hold
   and not exists(select 1 from private.account_restrictions r where r.user_id in(t.traveler_id,p.sender_id))
   and not exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved')
   and not exists(select 1 from public.match_safety_refusals r where r.match_id=m.id)
 ), actions as (
  select c.*, member.uid,
   case
    when c.status='released' and not exists(select 1 from public.reviews r where r.match_id=c.id and r.author_id=member.uid) then 'review'
    when c.has_feedback then null
    when c.status='accepted' and c.depart_date>=current_date and (c.last_message_at is null or c.last_message_at<=now()-interval '24 hours') and
      ((c.offer_author is null and member.uid=c.requester_id) or (c.offer_author is not null and member.uid<>c.offer_author and c.offered_at<=now()-interval '24 hours')) then 'agreement'
    when c.status='escrow_paid' and c.collection_day between current_date-3 and current_date+3 then
     case
      when c.version is null and member.uid=c.sender_id then 'contents'
      when c.version is not null and not exists(select 1 from public.match_inspections i
       where i.match_id=c.id and i.user_id=member.uid and i.declaration_version=c.version) then 'inspection'
      when member.uid=c.traveler_id and (select count(distinct i.role) from public.match_inspections i
       where i.match_id=c.id and i.declaration_version=c.version and i.user_id in(c.sender_id,c.traveler_id))=2 then 'collection'
     end
    when member.uid=c.sender_id and (c.status='delivered' or
      (c.status in('picked_up','in_transit') and current_date>c.delivery_day)) then 'receipt'
   end as next_stage
  from context c cross join lateral (values(c.sender_id),(c.traveler_id)) member(uid)
  where c.stage_at<=now()-interval '24 hours' and (
   (c.status in('accepted','delivered','released') and c.stage_at>=now()-interval '14 days')
   or (c.status='escrow_paid' and c.collection_day between current_date-3 and current_date+3)
   or (c.status in('picked_up','in_transit') and c.delivery_day between current_date-14 and current_date-1)
  )
 )
 select a.id,a.uid,a.next_stage,a.route,coalesce(pr.lang,'en'),
  (select case when a.next_stage in('contents','inspection','collection') then o.collection_date when a.next_stage='receipt' then o.delivery_date end from private.delivery_offers o where o.match_id=a.id and o.status='accepted')
 from actions a join public.profiles pr on pr.id=a.uid
 where a.next_stage is not null
  and not exists(select 1 from public.notification_deliveries n
   where n.dedup_key='delivery-followup/'||a.id::text||'/'||a.next_stage||'/'||a.uid::text and n.status='sent')
 order by a.stage_at,a.id,a.uid
 limit 200;
end $$;

create function public.delivery_followup_candidates(p_match_id uuid default null)
returns table(match_id uuid,recipient_id uuid,stage text,route text,lang text,scheduled_date date)
language sql security invoker set search_path='' as $$select * from private.delivery_followup_candidates(p_match_id)$$;
revoke all on function private.delivery_followup_candidates(uuid),public.delivery_followup_candidates(uuid) from public,anon,authenticated,service_role;
grant execute on function private.delivery_followup_candidates(uuid),public.delivery_followup_candidates(uuid) to service_role;
