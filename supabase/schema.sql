-- Sepra OS: accounts and Pro passes.
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- It's safe to run again; it only adds what's missing.
--
-- Afterwards, make yourself the owner (run in the SQL Editor, with your own email):
--   insert into public.admins (email) values ('you@example.com');
-- Your email is never written into the app's code.

-- Owners: can make codes and manage passes on the #mint page.
create table if not exists public.admins (
  email text primary key
);

-- One Pro pass per account (email). ends_on is the last day it works.
create table if not exists public.pro_passes (
  email      text primary key,
  name       text not null default '',
  ends_on    date not null,
  code       text,
  granted_at timestamptz not null default now(),
  revoked    boolean not null default false
);

-- Single-use redeem codes. Once claimed, a code belongs to that email.
create table if not exists public.pro_codes (
  code       text primary key,
  name       text not null default '',
  ends_on    date not null,
  created_at timestamptz not null default now(),
  claimed_by text,
  claimed_at timestamptz
);

alter table public.admins     enable row level security;
alter table public.pro_passes enable row level security;
alter table public.pro_codes  enable row level security;

create or replace function public.current_email() returns text
  language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = public.current_email())
$$;

-- admins: owners can see the list; nobody can change it from the app.
drop policy if exists "admins read" on public.admins;
create policy "admins read" on public.admins for select to authenticated using (public.is_admin());

-- pro_passes: you can read your own pass; owners can read and change all.
drop policy if exists "own pass" on public.pro_passes;
create policy "own pass" on public.pro_passes for select to authenticated
  using (lower(email) = public.current_email() or public.is_admin());
drop policy if exists "owners manage passes" on public.pro_passes;
create policy "owners manage passes" on public.pro_passes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- pro_codes: owners only. Friends redeem through redeem_code() below.
drop policy if exists "owners manage codes" on public.pro_codes;
create policy "owners manage codes" on public.pro_codes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Redeem a code for the signed-in account. Errors: code_invalid, code_used, code_ended, not_signed_in.
create or replace function public.redeem_code(p_code text) returns public.pro_passes
  language plpgsql security definer set search_path = public as $$
declare
  em text := public.current_email();
  c  public.pro_codes;
  r  public.pro_passes;
begin
  if em = '' then raise exception 'not_signed_in'; end if;
  select * into c from public.pro_codes where code = upper(trim(p_code)) for update;
  if not found then raise exception 'code_invalid'; end if;
  if c.claimed_by is not null and c.claimed_by <> em then raise exception 'code_used'; end if;
  if c.ends_on < current_date then raise exception 'code_ended'; end if;

  update public.pro_codes set claimed_by = em, claimed_at = coalesce(claimed_at, now()) where code = c.code;

  insert into public.pro_passes (email, name, ends_on, code)
  values (em, c.name, c.ends_on, c.code)
  on conflict (email) do update
    set name = excluded.name,
        ends_on = greatest(public.pro_passes.ends_on, excluded.ends_on),
        code = excluded.code,
        revoked = false
  returning * into r;
  return r;
end $$;

revoke all on function public.redeem_code(text) from public, anon;
grant execute on function public.redeem_code(text) to authenticated;
grant execute on function public.is_admin() to authenticated;
