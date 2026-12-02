-- Physical journey reports are evidence from the traveller, not inspection,
-- receipt or payment confirmations. Never rewrite a match's guarded status.
alter table public.transit_updates add column stage text
  check (stage in ('collected','in_transit','arrived'));
create unique index transit_updates_stage_once on public.transit_updates(match_id,stage)
  where stage is not null;

-- Keep existing free-text notes; structured stages must go through the RPC.
alter policy "traveller posts updates while parcel is moving" on public.transit_updates
  with check (
    stage is null and author_id=(select auth.uid()) and exists (
      select 1 from public.matches m join public.trips t on t.id=m.trip_id
      where m.id=match_id and t.traveler_id=(select auth.uid())
        and m.status in ('picked_up','in_transit')
    )
  );

create function private.report_parcel_journey(p_match uuid,p_stage text) returns void
language plpgsql security definer set search_path='' as $$
declare m public.matches; v_traveler uuid; v_previous integer; v_next integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into m from public.matches where id=p_match for update;
  if not found then raise exception 'Not allowed'; end if;
  select traveler_id into v_traveler from public.trips where id=m.trip_id;
  if auth.uid() is distinct from v_traveler then raise exception 'Only the matched traveller can update the journey'; end if;
  if not exists(select 1 from public.profiles where id=v_traveler and id_verified) then
    raise exception 'Verify your identity before recording collection';
  end if;
  if m.status not in ('accepted','escrow_paid','picked_up','in_transit','delivered') then
    raise exception 'This booking cannot receive journey updates';
  end if;
  if exists(select 1 from private.delivery_reports where match_id=p_match and status<>'resolved')
    or exists(select 1 from public.match_safety_refusals where match_id=p_match)
    or exists(select 1 from public.parcels where id=m.parcel_id and safety_hold)
    or exists(select 1 from private.account_restrictions where user_id=v_traveler)
    or exists(select 1 from private.delivery_feedback where match_id=p_match) then
    raise exception 'This delivery needs review before further journey updates';
  end if;
  v_next:=case p_stage when 'collected' then 1 when 'in_transit' then 2 when 'arrived' then 3 end;
  if v_next is null then raise exception 'Choose a valid journey stage'; end if;
  -- Retries are idempotent and preserve the original timestamp.
  if exists(select 1 from public.transit_updates where match_id=p_match and stage=p_stage) then return; end if;
  select greatest(coalesce(max(case stage when 'collected' then 1 when 'in_transit' then 2 when 'arrived' then 3 else 0 end),0),
    case m.status when 'picked_up' then 1 when 'in_transit' then 2 when 'delivered' then 3 else 0 end)
    into v_previous from public.transit_updates where match_id=p_match;
  if v_next<>v_previous+1 then raise exception 'Refresh the journey and record the next stage'; end if;
  insert into public.transit_updates(match_id,author_id,stage,note)
    values(p_match,auth.uid(),p_stage,case p_stage
      when 'collected' then 'Traveller reported: parcel collected.'
      when 'in_transit' then 'Traveller reported: parcel in transit.'
      else 'Traveller reported: arrived at destination. Receipt is not yet confirmed.' end);
end $$;
create function public.report_parcel_journey(p_match uuid,p_stage text) returns void
language sql security invoker set search_path='' as $$ select private.report_parcel_journey(p_match,p_stage); $$;
revoke all on function private.report_parcel_journey(uuid,text),public.report_parcel_journey(uuid,text) from public,anon;
grant execute on function private.report_parcel_journey(uuid,text),public.report_parcel_journey(uuid,text) to authenticated;

-- Participant-only context remains available when a listing is closed/hidden.
-- Share the sender's receipt outcome, never the complaint text or private evidence.
create function private.my_parcel_tracking() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'match_id',m.id,'title',p.description,'route',t.from_city||' → '||t.to_city,
    'role',case when t.traveler_id=auth.uid() then 'traveler' else 'sender' end,
    'partner_id',case when t.traveler_id=auth.uid() then p.sender_id else t.traveler_id end,
    'partner_name',case when t.traveler_id=auth.uid() then sender.full_name else traveler.full_name end,
    'traveler_verified',traveler.id_verified,'receipt',f.outcome,
    'held',p.safety_hold or exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved')
      or exists(select 1 from public.match_safety_refusals r where r.match_id=m.id),
    'journey',(select coalesce(jsonb_agg(jsonb_build_object('stage',u.stage,'createdAt',u.created_at) order by u.created_at),'[]'::jsonb)
      from public.transit_updates u where u.match_id=m.id and u.stage is not null)
  )),'[]'::jsonb)
  from public.matches m join public.trips t on t.id=m.trip_id join public.parcels p on p.id=m.parcel_id
  join public.profiles sender on sender.id=p.sender_id join public.profiles traveler on traveler.id=t.traveler_id
  left join private.delivery_feedback f on f.match_id=m.id and f.user_id=p.sender_id
  where auth.uid() is not null and auth.uid() in(t.traveler_id,p.sender_id);
$$;
create function public.my_parcel_tracking() returns jsonb language sql stable security invoker set search_path='' as $$ select private.my_parcel_tracking(); $$;
revoke all on function private.my_parcel_tracking(),public.my_parcel_tracking() from public,anon;
grant execute on function private.my_parcel_tracking(),public.my_parcel_tracking() to authenticated;
