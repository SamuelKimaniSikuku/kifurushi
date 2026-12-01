-- Fresh disposable database only; no live notification hooks.
\set ON_ERROR_STOP on
\ir engagement-bootstrap.sql
\ir ../../supabase/migrations/20261201175948_online_shopping_deliveries.sql
