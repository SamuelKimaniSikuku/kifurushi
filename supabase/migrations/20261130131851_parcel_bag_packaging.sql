-- Explicit bag choice; preserve existing parcels and their declaration snapshots.
alter table public.parcels drop constraint parcels_package_type_check;
alter table public.parcels add constraint parcels_package_type_check
 check (package_type in ('envelope','bag','small_box','large_box','suitcase','not_sure'));
