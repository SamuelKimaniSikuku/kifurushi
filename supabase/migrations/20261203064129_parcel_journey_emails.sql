-- One durable sender notification per physical milestone, across both the
-- traveller-report flow and the guarded booking-status flow. No historical mail.
create table private.parcel_journey_emails (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  stage text not null check(stage in ('collected','in_transit','arrived')),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  recipient_email text not null,
  lang text not null,
  traveler_name text not null,
  route text not null,
  parcel_label text not null,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check(status in ('pending','sent','skipped','failed')),
  attempts integer not null default 0,
  first_attempt_at timestamptz,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  finished_at timestamptz,
  unique(match_id,stage)
);
create index parcel_journey_emails_due on private.parcel_journey_emails(next_attempt_at)
  where status='pending';
alter table private.parcel_journey_emails enable row level security;
revoke all on private.parcel_journey_emails from public,anon,authenticated;
grant usage on schema private to service_role;
grant select,update on private.parcel_journey_emails to service_role;
create policy "service processes parcel email queue" on private.parcel_journey_emails
  to service_role using(true) with check(true);

create function private.enqueue_parcel_journey_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_match uuid; v_stage text;
begin
  if tg_table_name='transit_updates' then
    v_match:=new.match_id; v_stage:=new.stage;
  else
    if new.status is not distinct from old.status then return new; end if;
    v_match:=new.id;
    v_stage:=case new.status when 'picked_up' then 'collected' when 'in_transit' then 'in_transit' when 'delivered' then 'arrived' end;
  end if;
  if v_stage is null then return new; end if;
  insert into private.parcel_journey_emails(match_id,stage,recipient_id,recipient_email,lang,traveler_name,route,parcel_label)
  select m.id,v_stage,p.sender_id,u.email,
    case when sender.lang in ('en','fr','sw') then sender.lang else 'en' end,
    coalesce(nullif(traveler.full_name,''),'Kifurushi traveller'),
    t.from_city||' → '||t.to_city,left(coalesce(nullif(p.description,''),'Parcel'),160)
  from public.matches m join public.trips t on t.id=m.trip_id
  join public.parcels p on p.id=m.parcel_id
  join public.profiles sender on sender.id=p.sender_id
  join public.profiles traveler on traveler.id=t.traveler_id
  join auth.users u on u.id=p.sender_id
  where m.id=v_match and m.status in ('accepted','escrow_paid','picked_up','in_transit','delivered')
    and nullif(u.email,'') is not null and u.email !~* '\+test'
    -- If this stage was already emailed by the old worker, do not repeat it.
    and not exists(select 1 from public.notification_deliveries n where n.match_id=m.id
      and n.recipient_id=p.sender_id and n.status='sent' and n.kind=case v_stage
        when 'collected' then 'match_picked_up' when 'in_transit' then 'match_in_transit' else 'match_delivered' end)
  on conflict(match_id,stage) do nothing;
  return new;
end $$;
revoke all on function private.enqueue_parcel_journey_email() from public,anon,authenticated;
create trigger transit_updates_queue_email after insert on public.transit_updates
  for each row when(new.stage is not null) execute function private.enqueue_parcel_journey_email();
create trigger matches_queue_journey_email after update of status on public.matches
  for each row execute function private.enqueue_parcel_journey_email();

-- These three events now use the durable queue, not the older one-shot webhook.
-- Every other request, acceptance, message and completion email remains intact.
drop trigger matches_notify_event on public.matches;
create trigger matches_notify_event after insert or update on public.matches
  for each row when(new.status not in ('picked_up','in_transit','delivered'))
  execute function public.notify_match_event();

create function private.claim_parcel_journey_emails() returns jsonb
-- Service-only worker needs to check private holds without exposing their details.
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  -- Do not deliver old progress after a cancellation, complaint or confirmed receipt.
  update private.parcel_journey_emails q set status='skipped',finished_at=now()
  where q.status='pending' and exists(
    select 1 from public.matches m join public.parcels p on p.id=m.parcel_id
    where m.id=q.match_id and (m.status not in ('accepted','escrow_paid','picked_up','in_transit','delivered')
      or p.safety_hold
      or exists(select 1 from private.delivery_feedback f where f.match_id=m.id)
      or exists(select 1 from private.delivery_reports r where r.match_id=m.id and r.status<>'resolved')
      or exists(select 1 from public.match_safety_refusals r where r.match_id=m.id)));
  -- The provider retains idempotency keys for 24 hours. Never blindly resend
  -- an uncertain result outside that window. Failed items remain for support.
  update private.parcel_journey_emails set status='failed',finished_at=now()
  where status='pending' and (attempts>=12 or first_attempt_at<now()-interval '23 hours');
  with due as (
    select q.id from private.parcel_journey_emails q
    where q.status='pending' and q.next_attempt_at<=now()
      and not exists(select 1 from private.parcel_journey_emails earlier
        where earlier.match_id=q.match_id and earlier.status='pending'
          and case earlier.stage when 'collected' then 1 when 'in_transit' then 2 else 3 end
            < case q.stage when 'collected' then 1 when 'in_transit' then 2 else 3 end)
    order by q.created_at
    for update of q skip locked limit 10
  ), claimed as (
    update private.parcel_journey_emails q set attempts=attempts+1,
      first_attempt_at=coalesce(first_attempt_at,now()),next_attempt_at=now()+interval '11 minutes',lease=gen_random_uuid()
    from due where q.id=due.id returning q.*
  ) select coalesce(jsonb_agg(to_jsonb(claimed) order by created_at,
      case stage when 'collected' then 1 when 'in_transit' then 2 else 3 end),'[]'::jsonb) into result from claimed;
  return result;
end $$;
create function public.claim_parcel_journey_emails() returns jsonb
language sql security invoker set search_path='' as $$select private.claim_parcel_journey_emails()$$;

create function private.finish_parcel_journey_email(p_id uuid,p_lease uuid,p_sent boolean) returns void
language sql security invoker set search_path='' as $$
  update private.parcel_journey_emails set status=case when p_sent then 'sent' else 'pending' end,
    finished_at=case when p_sent then now() else null end,
    next_attempt_at=now()+interval '5 minutes',lease=null
  where id=p_id and lease=p_lease and status='pending';
$$;
create function public.finish_parcel_journey_email(p_id uuid,p_lease uuid,p_sent boolean) returns void
language sql security invoker set search_path='' as $$select private.finish_parcel_journey_email(p_id,p_lease,p_sent)$$;
revoke all on function private.claim_parcel_journey_emails(),public.claim_parcel_journey_emails(),
  private.finish_parcel_journey_email(uuid,uuid,boolean),public.finish_parcel_journey_email(uuid,uuid,boolean)
  from public,anon,authenticated;
grant execute on function private.claim_parcel_journey_emails(),public.claim_parcel_journey_emails(),
  private.finish_parcel_journey_email(uuid,uuid,boolean),public.finish_parcel_journey_email(uuid,uuid,boolean) to service_role;

-- Store the existing internal webhook credential in Vault without printing it
-- or copying a credential into this migration. It remains scoped to email hooks.
do $$
declare hook text;
begin
  if not exists(select 1 from vault.secrets where name='parcel_journey_email_hook') then
    hook:=(regexp_match(pg_get_functiondef('public.notify_match_event()'::regprocedure),
      $pattern$'x-hook-secret',\s*'([^']+)'$pattern$))[1];
    if nullif(hook,'') is null then raise exception 'Configure the parcel journey email hook in Vault before applying'; end if;
    perform vault.create_secret(hook,'parcel_journey_email_hook','Internal parcel journey email dispatcher');
  end if;
end $$;

create function private.dispatch_parcel_journey_emails() returns void
language plpgsql security invoker set search_path='' as $$
begin
  if exists(select 1 from private.parcel_journey_emails where status='pending' and next_attempt_at<=now()) then
    perform net.http_post(
      url:='https://bltaaidjhpkmwnsprenu.supabase.co/functions/v1/parcel-journey-emails',
      headers:=jsonb_build_object('Content-Type','application/json','x-hook-secret',
        (select decrypted_secret from vault.decrypted_secrets where name='parcel_journey_email_hook')),
      body:='{}'::jsonb,timeout_milliseconds:=10000);
  end if;
end $$;
revoke all on function private.dispatch_parcel_journey_emails() from public,anon,authenticated,service_role;
select cron.schedule('kifurushi-parcel-journey-emails','* * * * *','select private.dispatch_parcel_journey_emails()');
