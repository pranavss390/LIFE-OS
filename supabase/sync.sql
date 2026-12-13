-- Sepra OS: Pro sync. Each account's saved data, one row per storage key.
-- Run after schema.sql. Safe to run again.
--
-- Only the signed-in account can read or write its own rows, and only while
-- it has an active Pro pass. Rows are deleted with the account.

create table if not exists public.user_data (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key        text not null check (key like 'lifeos:%' and length(key) <= 200),
  value      text check (value is null or octet_length(value) <= 2000000),
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index if not exists user_data_changes on public.user_data (user_id, updated_at);

alter table public.user_data enable row level security;

-- Active Pro pass on the signed-in account.
create or replace function public.has_pro() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.pro_passes
    where lower(email) = public.current_email() and not revoked and ends_on >= current_date
  )
$$;

-- Server clock decides updated_at; each account may store up to 50 MB.
create or replace function public.user_data_stamp() returns trigger
  language plpgsql security definer set search_path = public as $$
declare used bigint;
begin
  new.updated_at := clock_timestamp();
  select coalesce(sum(octet_length(value)), 0) into used
    from public.user_data where user_id = new.user_id and key <> new.key;
  if used + coalesce(octet_length(new.value), 0) > 50000000 then
    raise exception 'sync_quota';
  end if;
  return new;
end $$;

drop trigger if exists user_data_stamp on public.user_data;
create trigger user_data_stamp before insert or update on public.user_data
  for each row execute function public.user_data_stamp();

drop policy if exists "own data with pro" on public.user_data;
create policy "own data with pro" on public.user_data for all to authenticated
  using (user_id = auth.uid() and public.has_pro())
  with check (user_id = auth.uid() and public.has_pro());

revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;
