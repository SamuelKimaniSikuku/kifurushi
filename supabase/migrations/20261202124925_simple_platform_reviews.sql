-- Platform feedback is separate from public member/delivery ratings.
create table public.platform_reviews (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 rating smallint not null check (rating between 1 and 5),
 comment text not null default '' check (char_length(comment) <= 300),
 feature_consent boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.platform_reviews enable row level security;
revoke all on public.platform_reviews from public, anon, authenticated;
grant select on public.platform_reviews to authenticated;
grant insert (rating,comment,feature_consent), update (rating,comment,feature_consent)
 on public.platform_reviews to authenticated;
grant all on public.platform_reviews to service_role;
create policy platform_reviews_read_own on public.platform_reviews for select to authenticated
 using (user_id=(select auth.uid()));
create policy platform_reviews_insert_own on public.platform_reviews for insert to authenticated
 with check (user_id=(select auth.uid()));
create policy platform_reviews_update_own on public.platform_reviews for update to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create function private.platform_review_updated_at() returns trigger
language plpgsql security invoker set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
revoke all on function private.platform_review_updated_at() from public,anon,authenticated;
create trigger platform_review_updated_at before update on public.platform_reviews
 for each row execute function private.platform_review_updated_at();
create index platform_reviews_created_at_idx on public.platform_reviews(created_at desc);

create function private.admin_platform_reviews(p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() or coalesce(auth.jwt()->>'aal','')<>'aal2' then
  raise exception 'Administrator authentication required';
 end if;
 return coalesce((select jsonb_agg(to_jsonb(r)) from (
  select v.*,p.full_name as member_name from public.platform_reviews v
  left join public.profiles p on p.id=v.user_id
  where p_before is null or v.created_at<p_before order by v.created_at desc limit 100
 ) r),'[]'::jsonb);
end $$;
create function public.admin_platform_reviews(p_before timestamptz default null)
returns jsonb language sql security invoker set search_path='' as $$
 select private.admin_platform_reviews(p_before)
$$;
revoke all on function private.admin_platform_reviews(timestamptz),public.admin_platform_reviews(timestamptz) from public,anon;
grant execute on function private.admin_platform_reviews(timestamptz),public.admin_platform_reviews(timestamptz) to authenticated;

-- Only future completions create invitations; never bulk-email historical users.
-- One invitation/reminder per member, even if they complete several deliveries.
create table private.platform_review_invites (
 user_id uuid primary key references auth.users(id) on delete cascade,
 match_id uuid not null references public.matches(id) on delete cascade,
 invited_at timestamptz not null default now()
);
alter table private.platform_review_invites enable row level security;
revoke all on private.platform_review_invites from public,anon,authenticated;
grant all on private.platform_review_invites to service_role;
create index platform_review_invites_match_idx on private.platform_review_invites(match_id);
create function private.invite_platform_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status='released' and old.status is distinct from new.status then
  insert into private.platform_review_invites(user_id,match_id)
  select member.uid,new.id from public.trips t join public.parcels p on p.id=new.parcel_id
   cross join lateral (values(t.traveler_id),(p.sender_id)) member(uid)
  where t.id=new.trip_id and not exists(select 1 from public.platform_reviews r where r.user_id=member.uid)
  on conflict(user_id) do nothing;
 end if;
 return new;
end $$;
revoke all on function private.invite_platform_review() from public,anon,authenticated;
create trigger matches_invite_platform_review after update of status on public.matches
 for each row execute function private.invite_platform_review();

create function private.platform_review_followup_candidates(p_user_id uuid default null)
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
  and m.status='released' and not p.safety_hold
  and not exists(select 1 from public.platform_reviews r where r.user_id=i.user_id)
  and not exists(select 1 from private.account_restrictions r where r.user_id=i.user_id)
  and not exists(select 1 from private.delivery_reports r where r.match_id=i.match_id and r.status<>'resolved')
  and not exists(select 1 from private.delivery_feedback f where f.match_id=i.match_id and f.outcome<>'received')
  and not exists(select 1 from public.notification_deliveries n
   where n.dedup_key='platform-review-reminder/'||i.user_id::text and n.status='sent')
 order by i.invited_at,i.user_id limit 200;
end $$;
create function public.platform_review_followup_candidates(p_user_id uuid default null)
returns table(recipient_id uuid,match_id uuid,lang text)
language sql security invoker set search_path='' as $$
 select * from private.platform_review_followup_candidates(p_user_id)
$$;
revoke all on function private.platform_review_followup_candidates(uuid),public.platform_review_followup_candidates(uuid) from public,anon,authenticated;
grant execute on function private.platform_review_followup_candidates(uuid),public.platform_review_followup_candidates(uuid) to service_role;
