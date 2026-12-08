-- Side Quests schema: profiles, pairing, missions, blocks.
-- Run in the Supabase SQL editor (or `supabase db push`).

create extension if not exists pgcrypto;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Player' check (char_length(display_name) between 1 and 30),
  invite_code text not null unique,
  partner_id uuid references public.profiles(id) on delete set null,
  push_token text,
  created_at timestamptz not null default now()
);

-- 6-char code, no look-alike characters
create or replace function public.new_invite_code() returns text
language plpgsql as $$
declare
  chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where invite_code = code);
  end loop;
  return code;
end $$;

-- Create a profile for every new auth user
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, invite_code)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), 'Player'),
    public.new_invite_code()
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "read self and partner" on public.profiles for select
  using (id = auth.uid() or partner_id = auth.uid());

create policy "update self" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Users may only change their name and push token directly; pairing goes through functions.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, push_token) on public.profiles to authenticated;

-- ---------- blocks ----------
create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
alter table public.blocks enable row level security;
create policy "own blocks" on public.blocks for select using (blocker_id = auth.uid());

-- ---------- missions ----------
create table public.missions (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  note text check (char_length(note) <= 200),
  place text check (char_length(place) <= 120),
  category text not null default 'heart',
  reward int not null default 2 check (reward between 1 and 5),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  status text not null default 'open' check (status in ('open', 'active', 'done', 'declined')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  done_at timestamptz
);
create index missions_to_idx on public.missions (to_id, status);
create index missions_from_idx on public.missions (from_id, status);

alter table public.missions enable row level security;

create policy "see my missions" on public.missions for select
  using (from_id = auth.uid() or to_id = auth.uid());

create policy "send to my partner" on public.missions for insert
  with check (
    from_id = auth.uid()
    and to_id = (select partner_id from public.profiles where id = auth.uid())
    and status = 'open'
  );

create policy "update my missions" on public.missions for update
  using (from_id = auth.uid() or to_id = auth.uid());

create policy "sender deletes" on public.missions for delete
  using (from_id = auth.uid());

-- Enforce who may change what, and stamp times.
-- unpair() runs as the function owner (not "authenticated") and may close missions.
create or replace function public.mission_guard() returns trigger
language plpgsql as $$
begin
  if new.from_id <> old.from_id or new.to_id <> old.to_id or new.created_at <> old.created_at then
    raise exception 'cannot reassign a mission';
  end if;

  if new.status <> old.status then
    if new.status = 'declined' and old.status in ('open', 'active')
       and auth.uid() in (old.from_id, old.to_id)
       and current_user <> 'authenticated' then
      return new; -- closed by unpair()
    end if;
    if auth.uid() <> old.to_id then
      raise exception 'only the recipient can change status';
    end if;
    if not (
      (old.status = 'open' and new.status in ('active', 'declined')) or
      (old.status = 'active' and new.status in ('done', 'open'))
    ) then
      raise exception 'invalid status change % -> %', old.status, new.status;
    end if;
    if new.status = 'active' then new.accepted_at := now(); end if;
    if new.status = 'done' then new.done_at := now(); end if;
  end if;

  if (new.title, new.note, new.place, new.category, new.reward, new.lat, new.lng)
     is distinct from (old.title, old.note, old.place, old.category, old.reward, old.lat, old.lng) then
    if auth.uid() <> old.from_id or old.status <> 'open' then
      raise exception 'only the sender can edit an open mission';
    end if;
  end if;
  return new;
end $$;

create trigger missions_guard before update on public.missions
  for each row execute function public.mission_guard();

-- ---------- pairing ----------
create or replace function public.pair_with(code text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
  them public.profiles;
begin
  select * into me from profiles where id = auth.uid() for update;
  if me.id is null then raise exception 'not signed in'; end if;
  if me.partner_id is not null then raise exception 'You are already paired. Unpair first.'; end if;

  select * into them from profiles where invite_code = upper(trim(code)) for update;
  if them.id is null then raise exception 'No one has that code.'; end if;
  if them.id = me.id then raise exception 'That is your own code.'; end if;
  if them.partner_id is not null then raise exception 'That person is already paired.'; end if;
  if exists (select 1 from blocks where (blocker_id = them.id and blocked_id = me.id)
                                     or (blocker_id = me.id and blocked_id = them.id)) then
    raise exception 'No one has that code.';
  end if;

  update profiles set partner_id = them.id where id = me.id;
  update profiles set partner_id = me.id where id = them.id;
  -- fresh code so the old one can't be reused
  update profiles set invite_code = new_invite_code() where id = them.id;

  select * into them from profiles where id = them.id;
  return them;
end $$;

create or replace function public.unpair(block boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  p uuid;
begin
  select partner_id into p from profiles where id = auth.uid();
  if p is null then return; end if;
  update profiles set partner_id = null where id in (auth.uid(), p);
  -- close anything still open between the two
  update missions set status = 'declined'
    where status in ('open', 'active')
      and ((from_id = auth.uid() and to_id = p) or (from_id = p and to_id = auth.uid()));
  if block then
    insert into blocks (blocker_id, blocked_id) values (auth.uid(), p) on conflict do nothing;
  end if;
end $$;

create or replace function public.new_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  c := new_invite_code();
  update profiles set invite_code = c where id = auth.uid();
  return c;
end $$;

revoke execute on function public.pair_with(text), public.unpair(boolean), public.new_code() from anon, public;
grant execute on function public.pair_with(text), public.unpair(boolean), public.new_code() to authenticated;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.missions, public.profiles;
