-- 12-hour reminders: a timer runs every 15 minutes and asks the notify function
-- to nudge anyone with a mission from their partner that's been waiting 12+ hours.
create extension if not exists pg_cron;
create extension if not exists pg_net;

alter table public.missions add column if not exists reminded_at timestamptz;

-- Secret the timer uses to prove itself to the notify function. It never leaves the database.
insert into public.app_secrets (name, value)
values ('cron', jsonb_build_object('secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
on conflict (name) do nothing;

select cron.schedule(
  'side-quests-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://ficuywzpvzttgekafrcg.supabase.co/functions/v1/notify',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('reminders', true, 'secret', (select value->>'secret' from public.app_secrets where name = 'cron'))
  );
  $$
);
