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

-- Who is in one specific (private) room right now; needs the room code.
create or replace function public.room_members(r text)
  returns table (name text, status text, since timestamptz)
  language sql stable security definer set search_path = public as $$
  select p.name, p.status, p.since from public.study_presence p
  where public.has_pro() and p.room = r and p.updated_at > now() - interval '75 seconds'
$$;
revoke all on function public.room_members(text) from public, anon;
grant execute on function public.room_members(text) to authenticated;

-- Tidy up rows nobody has refreshed for a day.
select cron.schedule('sepra-presence-cleanup', '17 * * * *', $$delete from public.study_presence where updated_at < now() - interval '1 day'$$);

-- A shared Google Meet link for a public room: someone starts a Meet, pastes the link,
-- and everyone in the room sees a Join button. Only Meet links are accepted.
create table if not exists public.room_links (
  room       text primary key check (room like 'pub:%'),
  url        text not null check (url ~ '^https://meet\.google\.com/[a-z0-9?=&_-]{3,60}$'),
  set_by     text not null check (length(set_by) between 1 and 30),
  updated_at timestamptz not null default now()
);
alter table public.room_links enable row level security;

drop policy if exists "pro reads room links" on public.room_links;
create policy "pro reads room links" on public.room_links for select to authenticated using (public.has_pro());
drop policy if exists "pro sets room links" on public.room_links;
create policy "pro sets room links" on public.room_links for insert to authenticated with check (public.has_pro());
drop policy if exists "pro updates room links" on public.room_links;
create policy "pro updates room links" on public.room_links for update to authenticated using (public.has_pro()) with check (public.has_pro());
drop policy if exists "pro clears room links" on public.room_links;
create policy "pro clears room links" on public.room_links for delete to authenticated using (public.has_pro());

create or replace function public.room_links_stamp() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists room_links_stamp on public.room_links;
create trigger room_links_stamp before insert or update on public.room_links for each row execute function public.room_links_stamp();

revoke all on public.room_links from anon;
grant select, insert, update, delete on public.room_links to authenticated;
