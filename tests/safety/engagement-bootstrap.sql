-- Fresh disposable PostgreSQL only; existing bootstrap has no live email hooks.
\set ON_ERROR_STOP on
\ir matching-bootstrap.sql
alter table public.profiles add column if not exists lang text default 'en';
\ir ../../supabase/migrations/20261019080415_delivery_feedback_and_reviews.sql
\ir ../../supabase/migrations/20261109104216_match_listing_context.sql
\ir ../../supabase/migrations/20261120101420_delivery_return_reminders.sql
\ir ../../supabase/migrations/20261126183815_structured_delivery_offers.sql
\ir ../../supabase/migrations/20261127134829_parcel_contents_preferences.sql
\ir ../../supabase/migrations/20261130111750_delivery_engagement.sql
\ir ../../supabase/migrations/20261130131851_parcel_bag_packaging.sql
\ir ../../supabase/migrations/20261130191848_accept_with_extra_capacity.sql
