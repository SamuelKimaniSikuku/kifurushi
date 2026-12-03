-- Disposable PostgreSQL only. No external network or real email delivery.
\set ON_ERROR_STOP on
\ir shopping-bootstrap.sql
\ir ../../supabase/migrations/20261202185351_parcel_journey_tracking.sql
create schema vault;
create table vault.secrets(name text,decrypted_secret text);
insert into vault.secrets values('parcel_journey_email_hook','local-test-secret');
create view vault.decrypted_secrets as select * from vault.secrets;
create schema cron;
create table test.scheduled_jobs(name text,schedule text,command text);
create function cron.schedule(text,text,text) returns bigint language sql as $$
  insert into test.scheduled_jobs values($1,$2,$3) returning 1::bigint;
$$;
create schema net;
create table test.http_requests(url text,body jsonb);
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer)
returns bigint language sql as $$insert into test.http_requests values(url,body) returning 1::bigint$$;
create table test.legacy_emails(event text);
create function public.notify_match_event() returns trigger language plpgsql security definer as $$
begin insert into test.legacy_emails values(new.status); return new; end $$;
create trigger matches_notify_event after insert or update on public.matches
for each row execute function public.notify_match_event();
grant usage on schema test to service_role;
grant execute on all functions in schema test to service_role;
\ir ../../supabase/migrations/20261203064129_parcel_journey_emails.sql
