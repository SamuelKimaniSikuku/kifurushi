-- One receipt follow-up after a traveller-reported arrival, using the existing hourly job.
-- Existing notification keys, cooldowns and fresh eligibility checks prevent repeat emails.
create or replace function private.delivery_followup_candidates(p_match_id uuid default null)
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
   coalesce((select min(u.created_at) from public.transit_updates u
     where u.match_id=m.id and u.author_id=t.traveler_id and u.stage='arrived'),
     case when m.status='delivered' then coalesce((select max(e.created_at) from private.delivery_events e
       where e.match_id=m.id and e.status='delivered'),m.updated_at) end) as arrived_at,
   (m.status in ('picked_up','in_transit','delivered','released') or exists(
     select 1 from public.transit_updates u where u.match_id=m.id and u.author_id=t.traveler_id
       and u.stage in ('collected','in_transit','arrived'))) as journey_started,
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
    when c.status<>'released' and c.arrived_at is not null and member.uid=c.sender_id then 'receipt'
    -- Physical progress can precede the older handover checklist status.
    when c.journey_started then null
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
   end as next_stage
  from context c cross join lateral (values(c.sender_id),(c.traveler_id)) member(uid)
  where (c.arrived_at between now()-interval '14 days' and now()-interval '24 hours'
    and c.status<>'released') or (c.stage_at<=now()-interval '24 hours' and (
   (c.status in('accepted','released') and c.stage_at>=now()-interval '14 days')
   or (c.status='escrow_paid' and c.collection_day between current_date-3 and current_date+3)
  ) and (c.arrived_at is null or c.status='released'))
 )
 select a.id,a.uid,a.next_stage,a.route,coalesce(pr.lang,'en'),
  (select case when a.next_stage in('contents','inspection','collection') then o.collection_date when a.next_stage='receipt' then o.delivery_date end from private.delivery_offers o where o.match_id=a.id and o.status='accepted')
 from actions a join public.profiles pr on pr.id=a.uid
 where a.next_stage is not null
  and not exists(select 1 from public.notification_deliveries n
   where n.dedup_key='delivery-followup/'||a.id::text||'/'||a.next_stage||'/'||a.uid::text and n.status='sent')
 order by coalesce(a.arrived_at,a.stage_at),a.id,a.uid
 limit 200;
end $$;


-- A real sender receipt can complete tracking without inventing parcel checks.
-- Invite future completions only, once per member; no historical email backfill.
create function private.invite_platform_review_after_receipt() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.outcome<>'received' then return new; end if;
 if tg_op='UPDATE' and old.outcome='received' then return new; end if;
 insert into private.platform_review_invites(user_id,match_id)
 select member.uid,m.id from public.matches m
 join public.trips t on t.id=m.trip_id join public.parcels p on p.id=m.parcel_id
 cross join lateral (values(t.traveler_id),(p.sender_id)) member(uid)
 where m.id=new.match_id and p.sender_id=new.user_id
  and m.status in('accepted','escrow_paid','picked_up','in_transit','delivered','released')
  and not exists(select 1 from public.platform_reviews r where r.user_id=member.uid)
 on conflict(user_id) do nothing;
 return new;
end $$;
revoke all on function private.invite_platform_review_after_receipt() from public,anon,authenticated,service_role;
create trigger delivery_feedback_invite_platform_review
 after insert or update of outcome on private.delivery_feedback
 for each row execute function private.invite_platform_review_after_receipt();

create or replace function private.platform_review_followup_candidates(p_user_id uuid default null)
returns table(recipient_id uuid,match_id uuid,lang text)
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role required'; end if;
 return query select i.user_id,i.match_id,coalesce(pr.lang,'en')
 from private.platform_review_invites i
 join public.matches m on m.id=i.match_id
 join public.parcels p on p.id=m.parcel_id
 join public.profiles pr on pr.id=i.user_id
 where (p_user_id is null or i.user_id=p_user_id)
  and i.invited_at between now()-interval '14 days' and now()-interval '3 days'
  and (m.status='released' or (m.status in('accepted','escrow_paid','picked_up','in_transit','delivered')
    and exists(select 1 from private.delivery_feedback f
      where f.match_id=m.id and f.user_id=p.sender_id and f.outcome='received')))
  and not p.safety_hold
  and not exists(select 1 from public.match_safety_refusals r where r.match_id=m.id)
  and not exists(select 1 from public.platform_reviews r where r.user_id=i.user_id)
  and not exists(select 1 from private.account_restrictions r where r.user_id=i.user_id)
  and not exists(select 1 from private.delivery_reports r where r.match_id=i.match_id and r.status<>'resolved')
  and not exists(select 1 from private.delivery_feedback f where f.match_id=i.match_id and f.outcome<>'received')
  and not exists(select 1 from public.notification_deliveries n
   where n.dedup_key='platform-review-reminder/'||i.user_id::text and n.status='sent')
 order by i.invited_at,i.user_id limit 200;
end $$;

revoke all on function private.delivery_followup_candidates(uuid),private.platform_review_followup_candidates(uuid) from public,anon,authenticated;
grant execute on function private.delivery_followup_candidates(uuid),private.platform_review_followup_candidates(uuid) to service_role;
