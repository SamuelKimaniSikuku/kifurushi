-- A receipt may be confirmed after all journey updates have already been emailed.
-- Wake the existing minute job for peer review invitations independently.
create or replace function private.dispatch_parcel_journey_emails() returns void
language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from private.parcel_journey_emails where status='pending' and next_attempt_at<=now())
 or exists(
  select 1 from private.delivery_review_invites i
  join public.matches m on m.id=i.match_id join public.parcels p on p.id=m.parcel_id
  where i.invited_at>now()-interval '23 hours'
   and (m.status='released' or (m.status in('accepted','escrow_paid','picked_up','in_transit','delivered')
    and exists(select 1 from private.delivery_feedback f where f.match_id=m.id and f.user_id=p.sender_id and f.outcome='received')))
   and not p.safety_hold
   and not exists(select 1 from public.reviews r where r.match_id=i.match_id and r.author_id=i.recipient_id)
   and not exists(select 1 from public.notification_deliveries n where n.status='sent' and (
     n.dedup_key='delivery-followup/'||i.match_id::text||'/review/'||i.recipient_id::text
     or (n.match_id=i.match_id and n.recipient_id=i.recipient_id and n.kind='match_released')))
 ) then
  perform net.http_post(
   url:='https://bltaaidjhpkmwnsprenu.supabase.co/functions/v1/parcel-journey-emails',
   headers:=jsonb_build_object('Content-Type','application/json','x-hook-secret',
     (select decrypted_secret from vault.decrypted_secrets where name='parcel_journey_email_hook')),
   body:='{}'::jsonb,timeout_milliseconds:=60000);
 end if;
end $$;
