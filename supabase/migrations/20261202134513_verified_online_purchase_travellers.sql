-- Require identity verification for online purchases only. Existing chats,
-- cancellation, reports and ordinary parcel requests remain accessible.
create or replace function private.guard_shopping_match() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.parcels; t public.trips; v_verified boolean;
begin
 if tg_op='UPDATE' and new.status=old.status then return new; end if;
 select * into p from public.parcels where id=new.parcel_id for update;
 if p.purchase_mode<>'online_purchase' then return new; end if;
 select * into t from public.trips where id=new.trip_id for update;
 -- Lock the server-controlled verification row until the booking write commits.
 -- A simultaneous revocation must serialize with requests and acceptance.
 if tg_op='INSERT' or (old.status in ('requested','accepted','escrow_paid') and new.status in ('accepted','escrow_paid','picked_up','in_transit','delivered','released')) then
  select id_verified into v_verified from public.profiles where id=t.traveler_id for share;
  if v_verified is distinct from true then
   raise exception 'Online purchases require an identity-verified traveller.';
  end if;
 end if;
 if tg_op='INSERT' or (old.status='requested' and new.status='accepted') then
  if not t.accepts_shopping or t.shopping_receive_by<current_date then
   raise exception 'Choose a traveller accepting online purchases before their order deadline.';
  end if;
 end if;
 if tg_op='UPDATE' and old.status in ('requested','accepted','escrow_paid') and new.status in ('picked_up','in_transit','delivered','released') and not exists(select 1 from public.shopping_orders where match_id=new.id and received_at is not null) then
  raise exception 'Confirm that the online order arrived before collecting or delivering it.';
 end if;
 return new;
end $$;
revoke all on function private.guard_shopping_match() from public,anon,authenticated;

-- Requests can predate verification revocation. Check again before exposing a
-- receiving address, recording an order, or confirming shop receipt.
create function private.guard_shopping_order_verification() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_verified boolean;
begin
 select p.id_verified into v_verified
 from public.matches m join public.trips t on t.id=m.trip_id
 join public.profiles p on p.id=t.traveler_id
 where m.id=new.match_id for share of p;
 if v_verified is distinct from true then
  raise exception 'Online purchases require an identity-verified traveller.';
 end if;
 return new;
end $$;
revoke all on function private.guard_shopping_order_verification() from public,anon,authenticated;
create trigger shopping_orders_verified_traveller before insert or update on public.shopping_orders
for each row execute function private.guard_shopping_order_verification();
