-- A traveller explicitly confirms more total space while accepting a request.
-- Reuse the normal acceptance function and its safety checks; roll back both
-- the capacity change and acceptance if either operation fails.
create function private.accept_match_with_capacity(p_match_id uuid, p_total_kg numeric)
returns public.matches language plpgsql security definer set search_path='' as $$
declare m public.matches; t public.trips;
begin
 if auth.uid() is null then raise exception 'Sign in to accept this request.'; end if;
 -- Use the same match -> trip lock order as normal acceptance.
 select * into m from public.matches where id=p_match_id for update;
 if not found then raise exception 'Request not available.'; end if;
 select * into t from public.trips where id=m.trip_id for update;
 if t.traveler_id is distinct from auth.uid() then raise exception 'Only the traveller can confirm extra capacity.'; end if;
 if m.requester_id=auth.uid() then raise exception 'The other party has to answer your request.'; end if;
 if m.status<>'requested' then raise exception 'Request is not awaiting a response.'; end if;
 if p_total_kg is null or p_total_kg::text in ('NaN','Infinity','-Infinity')
  or p_total_kg<0.5 or p_total_kg>46 or p_total_kg<>round(p_total_kg,1)
 then raise exception 'Enter total capacity between 0.5 and 46 kg, with at most one decimal place.'; end if;
 if p_total_kg<t.space_kg then raise exception 'Capacity changed. Refresh before accepting.'; end if;
 update public.trips set space_kg=p_total_kg where id=t.id;
 return public.respond_match(p_match_id,true);
end $$;

create function public.accept_match_with_capacity(p_match_id uuid,p_total_kg numeric)
returns public.matches language sql security invoker set search_path='' as $$
 select private.accept_match_with_capacity(p_match_id,p_total_kg);
$$;
revoke all on function private.accept_match_with_capacity(uuid,numeric), public.accept_match_with_capacity(uuid,numeric) from public,anon;
grant execute on function private.accept_match_with_capacity(uuid,numeric), public.accept_match_with_capacity(uuid,numeric) to authenticated;
