-- Keep the agreed product visible after public parcel discovery hides a booked listing.
-- Existing participant-only order RLS and write restrictions also protect this snapshot.
alter table public.shopping_orders add column product_url text;
update public.shopping_orders o set product_url=p.product_url
from public.matches m join public.parcels p on p.id=m.parcel_id where m.id=o.match_id;
alter table public.shopping_orders alter column product_url set not null;

create or replace function private.start_shopping_order() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='accepted' and old.status='requested' then
  insert into public.shopping_orders(match_id,receive_by,product_url)
  select new.id,t.shopping_receive_by,p.product_url from public.trips t join public.parcels p on p.id=new.parcel_id where t.id=new.trip_id and p.purchase_mode='online_purchase'
  on conflict(match_id) do nothing;
 end if;
 return new;
end $$;
revoke all on function private.start_shopping_order() from public,anon,authenticated;
