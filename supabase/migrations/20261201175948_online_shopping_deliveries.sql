-- Online purchases reuse parcel bookings. Addresses and tracking are never public listing data.
alter table public.trips add column accepts_shopping boolean not null default false,
 add column shopping_receive_by date,
 add constraint trips_shopping_deadline check ((accepts_shopping and shopping_receive_by is not null and shopping_receive_by<depart_date) or (not accepts_shopping and shopping_receive_by is null));
grant update(accepts_shopping,shopping_receive_by) on public.trips to authenticated;
alter table public.parcels add column purchase_mode text not null default 'parcel' check(purchase_mode in ('parcel','online_purchase')),
 add column product_url text,
 add constraint parcels_shopping_product check ((purchase_mode='parcel' and product_url is null) or
 (purchase_mode='online_purchase' and product_url is not null and length(product_url)<=2000 and product_url ~ '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$' and item_count is not null and item_count between 1 and 10000));

create table public.shopping_orders (
 match_id uuid primary key references public.matches(id) on delete cascade,
 receive_by date not null,
 receiving_address text check(length(receiving_address) between 10 and 1000),
 tracking_reference text check(length(tracking_reference) between 1 and 300),
 expected_date date,
 ordered_at timestamptz,
 received_at timestamptz,
 received_weight_kg numeric check(received_weight_kg>0 and received_weight_kg<=1000),
 photo_paths text[] not null default '{}',
 updated_at timestamptz not null default now(),
 check(expected_date is null or expected_date<=receive_by),
 check(ordered_at is null or (receiving_address is not null and expected_date is not null)),
 check(received_at is null or (ordered_at is not null and received_weight_kg is not null and cardinality(photo_paths)>0))
);
alter table public.shopping_orders enable row level security;
revoke all on public.shopping_orders from anon,authenticated;
grant select on public.shopping_orders to authenticated;
grant all on public.shopping_orders to service_role;

create function private.can_read_shopping(p_match uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.matches m join public.trips t on t.id=m.trip_id join public.parcels p on p.id=m.parcel_id
 where m.id=p_match and m.status in ('accepted','escrow_paid','picked_up','in_transit','delivered','released','disputed')
 and auth.uid() in (p.sender_id,t.traveler_id));
$$;
revoke all on function private.can_read_shopping(uuid) from public,anon;
grant execute on function private.can_read_shopping(uuid) to authenticated;
create policy "confirmed shopping participants read order" on public.shopping_orders for select to authenticated using(private.can_read_shopping(match_id));
create policy "shopping participants read receipt evidence" on storage.objects for select to authenticated using(
 bucket_id='parcel-evidence' and exists(select 1 from public.shopping_orders o where name=any(o.photo_paths)));

create function private.guard_shopping_listing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='parcels' then
  if (new.purchase_mode,new.product_url) is distinct from (old.purchase_mode,old.product_url) and exists(select 1 from public.matches where parcel_id=old.id and status in ('accepted','escrow_paid','picked_up','in_transit','delivered','released','disputed')) then
   raise exception 'Cancel the booking before changing the online purchase.';
  end if;
 else
  if (new.accepts_shopping,new.shopping_receive_by) is distinct from (old.accepts_shopping,old.shopping_receive_by) and exists(select 1 from public.matches m join public.shopping_orders o on o.match_id=m.id where m.trip_id=old.id and m.status in ('accepted','escrow_paid','picked_up','in_transit','delivered','disputed')) then
   raise exception 'Resolve accepted online purchases before changing their receiving deadline.';
  end if;
 end if;
 return new;
end $$;
revoke all on function private.guard_shopping_listing() from public,anon,authenticated;
create trigger parcels_shopping_lock before update on public.parcels for each row execute function private.guard_shopping_listing();
create trigger trips_shopping_lock before update on public.trips for each row execute function private.guard_shopping_listing();

create function private.guard_shopping_match() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.parcels; t public.trips;
begin
 if tg_op='UPDATE' and new.status=old.status then return new; end if;
 select * into p from public.parcels where id=new.parcel_id for update;
 if p.purchase_mode<>'online_purchase' then return new; end if;
 select * into t from public.trips where id=new.trip_id for update;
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
create trigger matches_shopping_guard before insert or update on public.matches for each row execute function private.guard_shopping_match();

create function private.start_shopping_order() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='accepted' and old.status='requested' then
  insert into public.shopping_orders(match_id,receive_by)
  select new.id,t.shopping_receive_by from public.trips t join public.parcels p on p.id=new.parcel_id where t.id=new.trip_id and p.purchase_mode='online_purchase'
  on conflict(match_id) do nothing;
 end if;
 return new;
end $$;
revoke all on function private.start_shopping_order() from public,anon,authenticated;
create trigger matches_start_shopping after update on public.matches for each row execute function private.start_shopping_order();

-- A single authenticated action entry point, with actor and state checks under locks.
create function private.update_shopping_order(p_match uuid,p_action text,p_details jsonb default '{}') returns public.shopping_orders
language plpgsql security definer set search_path='' as $$
declare m public.matches; t public.trips; p public.parcels; o public.shopping_orders; v_address text; v_expected date; v_tracking text; v_weight numeric; v_photos text[]; v_message text;
begin
 if auth.uid() is null then raise exception 'Sign in to update this order.'; end if;
 select * into m from public.matches where id=p_match for update;
 if not found then raise exception 'Booking unavailable.'; end if;
 select * into p from public.parcels where id=m.parcel_id;
 select * into t from public.trips where id=m.trip_id;
 if auth.uid() not in (p.sender_id,t.traveler_id) then raise exception 'Only the booking participants can update this order.'; end if;
 if p.purchase_mode<>'online_purchase' or m.status not in ('accepted','escrow_paid') then raise exception 'This order cannot be changed at this stage.'; end if;
 if exists(select 1 from private.account_restrictions where user_id in(p.sender_id,t.traveler_id)) or p.safety_hold or exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved') then raise exception 'Resolve the report or restriction before updating this order.'; end if;
 select * into o from public.shopping_orders where match_id=m.id for update;
 if not found then raise exception 'Order unavailable. Refresh the booking.'; end if;
 if p_action='address' then
  if auth.uid()<>t.traveler_id then raise exception 'Only the traveller can share a receiving address.'; end if;
  if o.ordered_at is not null then raise exception 'The address is locked after ordering. Discuss changes in Messages.'; end if;
  if o.receive_by<current_date then raise exception 'The receiving deadline has passed.'; end if;
  v_address=nullif(trim(p_details->>'address'),'');
  if v_address is null or length(v_address) not between 10 and 1000 then raise exception 'Enter a complete receiving address.'; end if;
  if o.receiving_address is not distinct from v_address then return o; end if;
  update public.shopping_orders set receiving_address=v_address,updated_at=now() where match_id=m.id returning * into o;
  v_message='The traveller shared a private receiving address. Open Online purchase in this booking before ordering.';
 elsif p_action='ordered' then
  if auth.uid()<>p.sender_id then raise exception 'Only the buyer can record their order.'; end if;
  if o.received_at is not null then raise exception 'The traveller already received this order.'; end if;
  if o.receiving_address is null then raise exception 'Wait for the traveller to share their address before ordering.'; end if;
  v_expected=(p_details->>'expectedDate')::date;
  v_tracking=nullif(trim(p_details->>'tracking'),'');
  if o.ordered_at is null and (v_expected is null or v_expected<current_date or v_expected>o.receive_by) then raise exception 'Choose an arrival date on or before the receiving deadline.'; end if;
  if o.ordered_at is not null and v_expected is distinct from o.expected_date then raise exception 'The expected date is already recorded. Report a delay in the booking.'; end if;
  if length(v_tracking)>300 then raise exception 'Tracking details are too long.'; end if;
  if o.ordered_at is not null and o.tracking_reference is not distinct from v_tracking then return o; end if;
  v_message=case when o.ordered_at is null then 'The buyer placed their online order. Open Online purchase in this booking for the expected arrival.' else 'The buyer updated the private order tracking details.' end;
  update public.shopping_orders set ordered_at=coalesce(ordered_at,now()),expected_date=coalesce(expected_date,v_expected),tracking_reference=v_tracking,updated_at=now() where match_id=m.id returning * into o;
 elsif p_action='received' then
  if auth.uid()<>t.traveler_id then raise exception 'Only the traveller can confirm the order arrived.'; end if;
  if o.received_at is not null then return o; end if;
  if o.ordered_at is null then raise exception 'The buyer must record the order first.'; end if;
  if coalesce((p_details->>'contentsChecked')::boolean,false) is not true then raise exception 'Check that the contents match the agreed items.'; end if;
  v_weight=(p_details->>'weightKg')::numeric;
  if v_weight is null or v_weight::text in ('NaN','Infinity','-Infinity') or v_weight<=0 or v_weight>1000 then raise exception 'Enter the actual packed weight.'; end if;
  select array(select jsonb_array_elements_text(p_details->'photoPaths')) into v_photos;
  perform private.validate_evidence(v_photos,true);
  update public.shopping_orders set received_at=now(),received_weight_kg=v_weight,photo_paths=v_photos,updated_at=now() where match_id=m.id returning * into o;
  v_message='The online order arrived with the traveller. Photos and actual weight are in this booking. Final delivery still needs to be confirmed.';
 else raise exception 'Unknown shopping action.';
 end if;
 insert into public.messages(match_id,sender_id,body) values(m.id,auth.uid(),v_message);
 return o;
end $$;
create function public.update_shopping_order(p_match uuid,p_action text,p_details jsonb default '{}') returns public.shopping_orders
language sql security invoker set search_path='' as $$select private.update_shopping_order(p_match,p_action,p_details)$$;
revoke all on function private.update_shopping_order(uuid,text,jsonb),public.update_shopping_order(uuid,text,jsonb) from public,anon;
grant execute on function private.update_shopping_order(uuid,text,jsonb),public.update_shopping_order(uuid,text,jsonb) to authenticated;

CREATE OR REPLACE FUNCTION private.save_parcel(p_parcel jsonb, p_items jsonb, p_photo_paths text[], p_attested boolean, p_parcel_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid := coalesce(p_parcel_id,gen_random_uuid()); p public.parcels;
begin
  if auth.uid() is null or not public.is_active_member(auth.uid()) then raise exception 'Sign in with an active membership.'; end if;
  if p_parcel->>'itemCount' is not null and (p_parcel->>'itemCount')::numeric <> trunc((p_parcel->>'itemCount')::numeric) then raise exception 'Use a whole number of items.'; end if;
  if p_parcel_id is null then
    insert into public.parcels(id,sender_id,from_country,from_city,to_country,to_city,needed_by,weight_kg,categories,description,budget_usd,item_count,package_type,weight_kind,purchase_mode,product_url)
    values(v_id,auth.uid(),p_parcel->>'fromCountry',trim(p_parcel->>'fromCity'),p_parcel->>'toCountry',trim(p_parcel->>'toCity'),
      (p_parcel->>'neededBy')::date,(p_parcel->>'weightKg')::numeric,array(select jsonb_array_elements_text(p_parcel->'categories')),
      trim(p_parcel->>'description'),(p_parcel->>'budgetUsd')::numeric,(p_parcel->>'itemCount')::integer,p_parcel->>'packageType',case when (p_parcel->>'weightKg')::numeric > 0 then p_parcel->>'weightKind' end,coalesce(p_parcel->>'purchaseMode','parcel'),nullif(trim(p_parcel->>'productUrl'),''));
  else
    select * into p from public.parcels where id=v_id for update;
    if p.sender_id is distinct from auth.uid() then raise exception 'Only the sender can update this parcel.'; end if;
    if p.safety_hold or p.status <> 'open' then raise exception 'Cancel the active match before editing this parcel. Safety holds require support review.'; end if;
    update public.parcels set from_country=p_parcel->>'fromCountry',from_city=trim(p_parcel->>'fromCity'),
      to_country=p_parcel->>'toCountry',to_city=trim(p_parcel->>'toCity'),needed_by=(p_parcel->>'neededBy')::date,
      weight_kg=(p_parcel->>'weightKg')::numeric,categories=array(select jsonb_array_elements_text(p_parcel->'categories')),
      description=trim(p_parcel->>'description'),budget_usd=(p_parcel->>'budgetUsd')::numeric,
      item_count=case when p_parcel ? 'itemCount' then (p_parcel->>'itemCount')::integer else p.item_count end,
      package_type=case when p_parcel ? 'packageType' then p_parcel->>'packageType' else p.package_type end,
      weight_kind=case when (p_parcel->>'weightKg')::numeric > 0 then case when p_parcel ? 'weightKind' then p_parcel->>'weightKind' else p.weight_kind end end  ,purchase_mode=coalesce(p_parcel->>'purchaseMode',p.purchase_mode),product_url=case when p_parcel ? 'productUrl' then nullif(trim(p_parcel->>'productUrl'),'') else p.product_url end where id=v_id;
  end if;
  perform private.declare_parcel(v_id,p_items,p_photo_paths,p_attested);
  return v_id;
end;
$function$
;
