-- Web version: store each person's browser push subscription.
alter table public.profiles add column if not exists web_push jsonb;
grant update (display_name, push_token, web_push) on public.profiles to authenticated;
