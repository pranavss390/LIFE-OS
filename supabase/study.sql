-- Sepra OS: "Study together" presence. Who is in which study room right now.
-- Run after schema.sql and sync.sql (needs has_pro()). Safe to run again.
--
-- A row holds only a display name, a room and a status. No email, no notes.
-- Only Pro members can read or write. Public rooms ("pub:...") are listed for
-- every Pro member; private rooms ("priv:<hash>") can only be looked up by
-- someone who already knows the room code.

create table if not exists public.study_presence (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  room       text not null check (length(room) between 1 and 80),
  name       text not null check (length(name) between 1 and 30),
  status     text not null default 'focus' check (status in ('focus', 'break', 'idle')),
  since      timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.study_presence enable row level security;

create or replace function public.study_presence_stamp() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' or new.room is distinct from old.room then new.since := clock_timestamp(); end if;
  return new;
end $$;

drop trigger if exists study_presence_stamp on public.study_presence;
create trigger study_presence_stamp before insert or update on public.study_presence
  for each row execute function public.study_presence_stamp();

drop policy if exists "pro sees public rooms" on public.study_presence;
create policy "pro sees public rooms" on public.study_presence for select to authenticated
  using (public.has_pro() and (room like 'pub:%' or user_id = auth.uid()));

drop policy if exists "pro writes own presence" on public.study_presence;
create policy "pro writes own presence" on public.study_presence for insert to authenticated
  with check (user_id = auth.uid() and public.has_pro());

drop policy if exists "pro updates own presence" on public.study_presence;
create policy "pro updates own presence" on public.study_presence for update to authenticated
  using (user_id = auth.uid() and public.has_pro()) with check (user_id = auth.uid() and public.has_pro());

drop policy if exists "own presence delete" on public.study_presence;
create policy "own presence delete" on public.study_presence for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.study_presence from anon;
grant select, insert, update, delete on public.study_presence to authenticated;

-- Who is in one specific (private) room: room_members(), further down with the lookup throttle.

-- Tidy up rows nobody has refreshed for a day.
select cron.schedule('sepra-presence-cleanup', '17 * * * *', $$delete from public.study_presence where updated_at < now() - interval '1 day'$$);

-- A shared call link for a room. Public rooms take a Google Meet link; a private room takes any
-- https link (Meet, Zoom, Discord, ...). Public rows are readable by Pro members; private rows are only
-- reachable through the functions below, which need the room code's hash.
create table if not exists public.room_links (
  room       text primary key check (room like 'pub:%' or room like 'priv:%'),
  url        text not null,
  set_by     text not null check (length(set_by) between 1 and 30),
  updated_at timestamptz not null default now()
);
alter table public.room_links drop constraint if exists room_links_url_check;
alter table public.room_links drop constraint if exists room_links_url_ok;
alter table public.room_links add constraint room_links_url_ok check (
  (room like 'pub:%' and url ~ '^https://meet\.google\.com/[a-z0-9_-]{3,60}$')
  or (room like 'priv:%' and url ~ '^https://[^[:space:]]{4,300}$')
);
alter table public.room_links enable row level security;

drop policy if exists "pro reads room links" on public.room_links;
create policy "pro reads room links" on public.room_links for select to authenticated using (public.has_pro() and room like 'pub:%');
drop policy if exists "pro sets room links" on public.room_links;
create policy "pro sets room links" on public.room_links for insert to authenticated with check (public.has_pro() and room like 'pub:%');
drop policy if exists "pro updates room links" on public.room_links;
create policy "pro updates room links" on public.room_links for update to authenticated using (public.has_pro() and room like 'pub:%') with check (public.has_pro() and room like 'pub:%');
drop policy if exists "pro clears room links" on public.room_links;
create policy "pro clears room links" on public.room_links for delete to authenticated using (public.has_pro() and room like 'pub:%');

create or replace function public.room_links_stamp() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists room_links_stamp on public.room_links;
create trigger room_links_stamp before insert or update on public.room_links for each row execute function public.room_links_stamp();

revoke all on public.room_links from anon;
grant select, insert, update, delete on public.room_links to authenticated;

-- Private-room links are read and set through get_room_link(), set_room_link() and clear_room_link(),
-- further down with the lookup throttle.

-- Private-room links nobody has touched for a day are tidied away too.
select cron.schedule('sepra-links-cleanup', '23 * * * *', $$delete from public.room_links where updated_at < now() - interval '1 day'$$);

-- ── Privè: a members-only room opened with a code that only the owner sets (in the Mint). ──
-- The code is stored salted and hashed, checked here on the server, and wrong guesses are throttled.
create table if not exists public.app_settings (key text primary key, value text not null);
alter table public.app_settings enable row level security;           -- no policies: only the functions below touch it
revoke all on public.app_settings from anon, authenticated;

create table if not exists public.prive_tries (user_id uuid not null, at timestamptz not null default now());
alter table public.prive_tries enable row level security;
revoke all on public.prive_tries from anon, authenticated;
create index if not exists prive_tries_user on public.prive_tries (user_id, at);

create or replace function public.prive_hash(c text, salt text) returns text
  language sql immutable security definer set search_path = public, extensions as $$
  select encode(extensions.digest(convert_to(salt || ':' || c, 'UTF8'), 'sha256'), 'hex')
$$;
revoke all on function public.prive_hash(text, text) from public, anon, authenticated;

create or replace function public.set_prive_code(c text) returns void
  language plpgsql security definer set search_path = public as $$
declare s text := encode(extensions.gen_random_bytes(12), 'hex');
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if length(trim(c)) < 8 or length(c) > 40 then raise exception 'code_short'; end if;
  insert into public.app_settings (key, value) values ('prive_salt', s)
    on conflict (key) do update set value = excluded.value;
  insert into public.app_settings (key, value) values ('prive_hash', public.prive_hash(trim(c), s))
    on conflict (key) do update set value = excluded.value;
  delete from public.prive_tries;
end $$;

create or replace function public.check_prive_code(c text) returns boolean
  language plpgsql security definer set search_path = public as $$
declare s text; h text; me uuid := auth.uid();
begin
  if me is null or not public.has_pro() then return false; end if;
  if (select count(*) from public.prive_tries where user_id = me and at > now() - interval '15 minutes') >= 5 then raise exception 'too_many'; end if;
  select value into s from public.app_settings where key = 'prive_salt';
  select value into h from public.app_settings where key = 'prive_hash';
  if h is not null and public.prive_hash(trim(c), s) = h then
    delete from public.prive_tries where user_id = me;
    return true;
  end if;
  insert into public.prive_tries (user_id) values (me);
  return false;
end $$;
revoke all on function public.set_prive_code(text), public.check_prive_code(text) from public, anon;
grant execute on function public.set_prive_code(text), public.check_prive_code(text) to authenticated;
select cron.schedule('sepra-prive-tries-cleanup', '31 * * * *', $$delete from public.prive_tries where at < now() - interval '1 day'$$);

-- Who has opened Privè (owner-only view in the Mint). Kept 90 days.
create table if not exists public.prive_joins (user_id uuid not null, email text not null, at timestamptz not null default now());
alter table public.prive_joins enable row level security;
revoke all on public.prive_joins from anon, authenticated;
create index if not exists prive_joins_at on public.prive_joins (at);

create or replace function public.check_prive_code(c text) returns boolean
  language plpgsql security definer set search_path = public as $$
declare s text; h text; me uuid := auth.uid();
begin
  if me is null or not public.has_pro() then return false; end if;
  if (select count(*) from public.prive_tries where user_id = me and at > now() - interval '15 minutes') >= 5 then raise exception 'too_many'; end if;
  select value into s from public.app_settings where key = 'prive_salt';
  select value into h from public.app_settings where key = 'prive_hash';
  if h is not null and public.prive_hash(trim(c), s) = h then
    delete from public.prive_tries where user_id = me;
    insert into public.prive_joins (user_id, email) values (me, coalesce(public.current_email(), ''));
    return true;
  end if;
  insert into public.prive_tries (user_id) values (me);
  return false;
end $$;

create or replace function public.prive_usage()
  returns table (email text, joins bigint, last_at timestamptz)
  language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select j.email, count(*), max(j.at) from public.prive_joins j
    where j.at > now() - interval '30 days' group by j.email order by max(j.at) desc;
end $$;
revoke all on function public.prive_usage() from public, anon;
grant execute on function public.prive_usage() to authenticated;
select cron.schedule('sepra-prive-joins-cleanup', '41 * * * *', $$delete from public.prive_joins where at < now() - interval '90 days'$$);

-- ── Private-room lookups are throttled, so room codes can't be guessed by trying many. ──
-- Each account may look up at most 20 different private rooms in 15 minutes. Staying in one room
-- (the page refreshes it every few seconds) counts once.
create table if not exists public.room_tries (
  user_id uuid not null,
  room    text not null,
  at      timestamptz not null default now(),
  primary key (user_id, room)
);
alter table public.room_tries enable row level security;           -- no policies: only the functions below touch it
revoke all on public.room_tries from anon, authenticated;

create or replace function public.room_probe(r text) returns void
  language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not allowed'; end if;
  if r not like 'priv:%' then return; end if;
  if not exists (select 1 from public.room_tries where user_id = me and room = r and at > now() - interval '15 minutes')
     and (select count(*) from public.room_tries where user_id = me and at > now() - interval '15 minutes') >= 20 then
    raise exception 'too_many';
  end if;
  insert into public.room_tries (user_id, room) values (me, r)
    on conflict (user_id, room) do update set at = case when public.room_tries.at > now() - interval '15 minutes' then public.room_tries.at else now() end;
end $$;
revoke all on function public.room_probe(text) from public, anon, authenticated;

-- The three private-room functions, now through room_probe (plpgsql, so they can record the lookup).

create or replace function public.room_members(r text)
  returns table (name text, status text, since timestamptz)
  language plpgsql security definer set search_path = public as $$
begin
  if not public.has_pro() then return; end if;
  perform public.room_probe(r);
  return query select p.name, p.status, p.since from public.study_presence p
    where p.room = r and p.updated_at > now() - interval '75 seconds';
end $$;


create or replace function public.get_room_link(r text)
  returns table (url text, set_by text, updated_at timestamptz)
  language plpgsql security definer set search_path = public as $$
begin
  if not public.has_pro() or r not like 'priv:%' then return; end if;
  perform public.room_probe(r);
  return query select l.url, l.set_by, l.updated_at from public.room_links l where l.room = r;
end $$;

create or replace function public.set_room_link(r text, u text, n text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not public.has_pro() or r not like 'priv:%' then raise exception 'not allowed'; end if;
  perform public.room_probe(r);
  insert into public.room_links (room, url, set_by) values (r, u, left(n, 30))
  on conflict (room) do update set url = excluded.url, set_by = excluded.set_by;
end $$;

create or replace function public.clear_room_link(r text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if public.has_pro() and r like 'priv:%' then
    perform public.room_probe(r);
    delete from public.room_links where room = r;
  end if;
end $$;

revoke all on function public.room_members(text), public.get_room_link(text), public.set_room_link(text, text, text), public.clear_room_link(text) from public, anon;
grant execute on function public.room_members(text), public.get_room_link(text), public.set_room_link(text, text, text), public.clear_room_link(text) to authenticated;
select cron.schedule('sepra-room-tries-cleanup', '47 * * * *', $$delete from public.room_tries where at < now() - interval '1 day'$$);
