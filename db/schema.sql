-- PaperBot storage (Postgres / Supabase). Only the server uses these tables, with the service key:
-- row security is on with no policies, and the public API roles have no rights.
create table if not exists public.pb_state (
  name      text primary key,
  data      text not null,
  saved_at  timestamptz not null default now()
);
create table if not exists public.pb_candles (
  instrument_key text        not null,
  tf             text        not null check (tf in ('1m', '1d')),
  period         date        not null,          -- first day of the month (1m) or of the decade (1d)
  bars           integer     not null,
  first_t        bigint,
  last_t         bigint,
  complete       boolean     not null default false,
  data           bytea,                         -- gzipped column deltas, see lab/pgstore.js
  updated_at     timestamptz not null default now(),
  primary key (instrument_key, tf, period)
);
alter table public.pb_state enable row level security;
alter table public.pb_candles enable row level security;
revoke all on public.pb_state, public.pb_candles from anon, authenticated;
grant select, insert, update, delete on public.pb_state, public.pb_candles to service_role;
create or replace function public.pb_db_bytes() returns bigint
  language sql security invoker set search_path = '' as $$ select pg_catalog.pg_database_size(pg_catalog.current_database()) $$;
revoke execute on function public.pb_db_bytes() from public, anon, authenticated;
grant execute on function public.pb_db_bytes() to service_role;
