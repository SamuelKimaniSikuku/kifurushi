-- Closing a chat is personal and reversible. It never changes the booking.
create table private.closed_conversations (
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  closed_at timestamptz not null default now(),
  primary key(user_id,match_id)
);
create index closed_conversations_match on private.closed_conversations(match_id);
alter table private.closed_conversations enable row level security;
revoke all on private.closed_conversations from public,anon,authenticated;

create function private.set_conversation_closed(p_match uuid,p_closed boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_match_party(p_match,auth.uid()) then raise exception 'Not allowed'; end if;
  if p_closed is null then raise exception 'Choose close or reopen'; end if;
  perform 1 from public.matches where id=p_match for no key update;
  if p_closed then
    insert into private.closed_conversations(user_id,match_id) values(auth.uid(),p_match)
      on conflict(user_id,match_id) do update set closed_at=now();
  else
    delete from private.closed_conversations where user_id=auth.uid() and match_id=p_match;
  end if;
end $$;
create function public.set_conversation_closed(p_match uuid,p_closed boolean) returns void
language sql security invoker set search_path='' as $$ select private.set_conversation_closed(p_match,p_closed); $$;
create function private.my_closed_conversations() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(match_id),'[]'::jsonb) from private.closed_conversations
  where user_id=auth.uid() and public.is_match_party(match_id,auth.uid());
$$;
create function public.my_closed_conversations() returns jsonb
language sql stable security invoker set search_path='' as $$ select private.my_closed_conversations(); $$;
revoke all on function private.set_conversation_closed(uuid,boolean),public.set_conversation_closed(uuid,boolean),private.my_closed_conversations(),public.my_closed_conversations() from public,anon;
grant execute on function private.set_conversation_closed(uuid,boolean),public.set_conversation_closed(uuid,boolean),private.my_closed_conversations(),public.my_closed_conversations() to authenticated;

-- New messages bring the conversation back, including across devices.
create function private.reopen_conversation_on_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.matches where id=new.match_id for no key update;
  delete from private.closed_conversations where match_id=new.match_id;
  return new;
end $$;
revoke all on function private.reopen_conversation_on_message() from public,anon,authenticated;
create trigger reopen_conversation_on_message after insert on public.messages
for each row execute function private.reopen_conversation_on_message();

-- Keep the reason, actor and any correction permanently with the booking.
create table private.booking_cancellations (
  match_id uuid primary key references public.matches(id) on delete cascade,
  cancelled_by uuid not null references public.profiles(id),
  reason text not null check(reason in ('found_someone_else','no_longer_needed','plans_changed','other')),
  collection_marked_by_mistake boolean not null default false,
  created_at timestamptz not null default now()
);
alter table private.booking_cancellations enable row level security;
revoke all on private.booking_cancellations from public,anon,authenticated;

create function private.cancel_booking(p_match uuid,p_reason text,p_collection_mistake boolean) returns public.matches
language plpgsql security definer set search_path='' as $$
declare m public.matches; v_traveler uuid; v_sender uuid; v_collected boolean; v_body text;
begin
  select * into m from public.matches where id=p_match for update;
  if not found then raise exception 'Not allowed'; end if;
  select traveler_id into v_traveler from public.trips where id=m.trip_id;
  select sender_id into v_sender from public.parcels where id=m.parcel_id;
  if auth.uid() is null or auth.uid() not in(v_traveler,v_sender) then raise exception 'Not allowed'; end if;
  if m.status='cancelled' then return m; end if;
  if p_reason is null or p_reason not in ('found_someone_else','no_longer_needed','plans_changed','other') then raise exception 'Choose a cancellation reason'; end if;
  if m.status not in ('requested','accepted','escrow_paid')
    or exists(select 1 from public.transit_updates where match_id=p_match and stage in('in_transit','arrived'))
    or exists(select 1 from public.shopping_orders where match_id=p_match and ordered_at is not null) then
    raise exception 'This parcel may already be with the traveller or on its way. Report a problem instead.';
  end if;
  if exists(select 1 from private.delivery_reports where match_id=p_match and status<>'resolved')
    or exists(select 1 from private.delivery_feedback where match_id=p_match)
    or exists(select 1 from public.match_safety_refusals where match_id=p_match)
    or exists(select 1 from public.parcels where id=m.parcel_id and safety_hold) then
    raise exception 'This delivery needs review. Report a problem instead.';
  end if;
  select exists(select 1 from public.transit_updates where match_id=p_match and stage='collected') into v_collected;
  if v_collected and (auth.uid()<>v_traveler or p_collection_mistake is distinct from true) then
    raise exception 'Only the traveller can correct a collection marked by mistake. Confirm that you do not have the parcel.';
  end if;
  -- Keep the original collection report; a separate correction explains cancellation.
  insert into private.booking_cancellations(match_id,cancelled_by,reason,collection_marked_by_mistake)
    values(p_match,auth.uid(),p_reason,v_collected);
  update public.matches set status='cancelled' where id=p_match returning * into m;
  update public.parcels set status='open' where id=m.parcel_id and status='matched'
    and not exists(select 1 from public.matches other where other.parcel_id=m.parcel_id and other.id<>p_match
      and other.status in('accepted','escrow_paid','picked_up','in_transit','delivered','released','disputed'));
  v_body:='Booking cancelled: '||case p_reason when 'found_someone_else' then 'another traveller was found.'
    when 'no_longer_needed' then 'the delivery is no longer needed.' when 'plans_changed' then 'plans changed.' else 'other reason.' end;
  if v_collected then
    v_body:=v_body||' The traveller confirmed that collection was marked by mistake and they do not have the parcel.';
    insert into public.transit_updates(match_id,author_id,note)
      values(p_match,auth.uid(),'Collection correction: the traveller says collection was marked by mistake and they do not have the parcel. Booking cancelled.');
  end if;
  insert into public.messages(match_id,sender_id,body) values(p_match,auth.uid(),v_body);
  return m;
end $$;
create function public.cancel_booking(p_match uuid,p_reason text,p_collection_mistake boolean default false) returns public.matches
language sql security invoker set search_path='' as $$ select private.cancel_booking(p_match,p_reason,p_collection_mistake); $$;
-- Older clients must obey the same possession and dispute guards.
create or replace function public.cancel_match(p_match_id uuid) returns public.matches
language sql security invoker set search_path='' as $$ select private.cancel_booking(p_match_id,'plans_changed',false); $$;
revoke all on function private.cancel_booking(uuid,text,boolean),public.cancel_booking(uuid,text,boolean),public.cancel_match(uuid) from public,anon;
grant execute on function private.cancel_booking(uuid,text,boolean),public.cancel_booking(uuid,text,boolean),public.cancel_match(uuid) to authenticated;
