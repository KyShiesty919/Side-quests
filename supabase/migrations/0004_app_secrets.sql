-- Server-only settings (the push notification key pair). No one but the server can read it.
create table if not exists public.app_secrets (name text primary key, value jsonb not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
