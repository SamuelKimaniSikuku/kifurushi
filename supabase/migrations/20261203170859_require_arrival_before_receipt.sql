-- Receipt is a sender attestation after the traveller reports arrival.
-- Keep complaints available before arrival and preserve historical receipts.
-- Internal helper runs with its caller's privileges; it is not an exposed RPC.
create function private.can_confirm_delivery(p_match uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists (
  select 1 from public.matches m
  join public.parcels p on p.id=m.parcel_id
  join public.trips t on t.id=m.trip_id
  where m.id=p_match and auth.uid() is not null and p.sender_id=auth.uid()
   and m.status in ('accepted','escrow_paid','picked_up','in_transit','delivered')
   and (m.status='delivered' or exists (
    select 1 from public.transit_updates u
    where u.match_id=m.id and u.stage='arrived' and u.author_id=t.traveler_id
   ))
   and not p.safety_hold
   and not exists(select 1 from public.match_safety_refusals r where r.match_id=m.id)
   and not exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved')
 );
$$;
revoke all on function private.can_confirm_delivery(uuid) from public,anon,authenticated,service_role;

create or replace function private.record_delivery_feedback(p_match uuid,p_outcome text,p_details text,p_photos text[],p_received_weight numeric) returns void language plpgsql security definer set search_path='' as $$
declare v_report uuid; v_previous text;
begin
 perform 1 from public.matches where id=p_match for update;
 if not private.accepted_delivery(p_match) or not exists(select 1 from public.matches m join public.parcels p on p.id=m.parcel_id where m.id=p_match and p.sender_id=auth.uid()) then raise exception 'Only the sender on an accepted booking can report receipt'; end if;
 if p_outcome not in('received','missing_items','not_received') or p_outcome is null then raise exception 'Choose a delivery outcome'; end if;
 if p_outcome='received' then
  if exists(select 1 from private.delivery_reports where match_id=p_match and status<>'resolved') then raise exception 'Contact support to update receipt while a report is open'; end if;
  -- Retried confirmations must not rewrite history or require legacy arrivals.
  if exists(select 1 from private.delivery_feedback where match_id=p_match and user_id=auth.uid() and outcome='received') then return; end if;
  if not private.can_confirm_delivery(p_match) then
   raise exception 'You can confirm receipt after the traveller marks the parcel as arrived. Any open delivery issue must be resolved first.';
  end if;
 else
  v_report:=private.report_delivery_details(p_match,p_outcome,p_details,p_photos,p_received_weight);
 end if;
 select outcome into v_previous from private.delivery_feedback where match_id=p_match and user_id=auth.uid();
 -- Retain the original complaint when retrying or submitting in another tab.
 if v_report is not null then select reason into p_outcome from private.delivery_reports where id=v_report;
  if p_outcome not in('missing_items','not_received') then raise exception 'An existing report needs support review'; end if;
 end if;
 insert into private.delivery_feedback(match_id,user_id,outcome) values(p_match,auth.uid(),p_outcome)
 on conflict(match_id,user_id) do update set outcome=excluded.outcome,updated_at=now();
 if p_outcome='received' and exists(select 1 from public.matches where id=p_match and status in('picked_up','in_transit','delivered')) then
  perform public.sender_confirm_delivery(p_match);
 end if;
 if v_previous is distinct from p_outcome then
 insert into private.trust_audit(actor_id,action,detail) values(auth.uid(),'delivery_feedback',jsonb_build_object('match_id',p_match,'previous',v_previous,'outcome',p_outcome,'report_id',v_report));
 end if;
end $$;

create or replace function public.sender_confirm_delivery(p_match_id uuid)
returns public.matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  m        public.matches;
  v_sender uuid;
  v_uid    uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into m from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'match not found';
  end if;

  select sender_id into v_sender from public.parcels where id = m.parcel_id;
  if v_uid is distinct from v_sender then
    raise exception 'only the sender can confirm delivery without the code';
  end if;

  if m.status = 'released' then
    return m;
  end if;
  if m.status not in ('accepted', 'escrow_paid', 'picked_up', 'in_transit', 'delivered') then
    raise exception 'cannot confirm delivery from status %', m.status;
  end if;

  if not private.can_confirm_delivery(p_match_id) then
    raise exception 'You can confirm receipt after the traveller marks the parcel as arrived. Any open delivery issue must be resolved first.';
  end if;

  update public.matches
    set status = 'released',
        released_via = 'sender'
    where id = p_match_id
    returning * into m;
  return m;
end;
$$;

create or replace function private.my_delivery_feedback()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'match_id',m.id,
    'can_review',private.can_review_delivery(m.id),
    'can_report_receipt',p.sender_id=auth.uid() and private.accepted_delivery(m.id),
    'can_confirm_delivery',private.can_confirm_delivery(m.id),
    'outcome',f.outcome,
    'parcel_weight_kg',p.weight_kg,
    'remaining_kg',t.remaining_kg,
    'request_availability',case
      when m.status <> 'requested' then null
      when p.safety_hold then 'unavailable'
      when exists (
        select 1 from public.matches other
        where other.parcel_id=m.parcel_id and other.id<>m.id
          and other.status in ('accepted','escrow_paid','picked_up','in_transit','delivered','released','disputed')
      ) then 'booked_elsewhere'
      when p.status<>'open' or t.status<>'open'
        or t.from_country<>p.from_country or t.to_country<>p.to_country
        or t.depart_date<current_date or t.depart_date>p.needed_by then 'unavailable'
      else 'available'
    end
  )), '[]'::jsonb)
  from public.matches m
  join public.trips t on t.id=m.trip_id
  join public.parcels p on p.id=m.parcel_id
  left join private.delivery_feedback f on f.match_id=m.id and f.user_id=auth.uid()
  where auth.uid() in(t.traveler_id,p.sender_id);
$$;
revoke all on function private.my_delivery_feedback() from public,anon;
grant execute on function private.my_delivery_feedback() to authenticated;
