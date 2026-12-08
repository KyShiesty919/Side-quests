-- Explicit table access for signed-in users (newer Supabase projects don't grant this automatically).
-- Row-level security still decides which rows each person can see or change.
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, push_token, web_push) on public.profiles to authenticated;
grant select, insert, update, delete on public.missions to authenticated;
grant select on public.blocks to authenticated;
