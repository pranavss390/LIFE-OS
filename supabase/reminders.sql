-- Sepra OS: email reminders, sent by the database on a 1-minute timer through Resend.
-- Run after schema.sql. Needs a Resend key stored in Vault under the name 'resend_key':
--   select vault.create_secret('re_...', 'resend_key');
-- Only reminders a user marks "Email" are stored here; the rest stay on their device.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table if not exists public.reminders (
  id           text primary key,
  email        text not null default public.current_email(),
  title        text not null,
  note         text not null default '',
  due_at       timestamptz not null,
  lead_minutes int not null default 0 check (lead_minutes between 0 and 10080),
  repeat       text not null default 'none' check (repeat in ('none', 'daily', 'weekly')),
  tz           text not null default 'UTC',
  next_send_at timestamptz,
  last_sent_at timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists reminders_next_send on public.reminders (next_send_at) where next_send_at is not null;

alter table public.reminders enable row level security;
drop policy if exists "own reminders" on public.reminders;
create policy "own reminders" on public.reminders for all to authenticated
  using (lower(email) = public.current_email())
  with check (lower(email) = public.current_email());

-- Work out when the email goes out: due time minus the lead, rolled forward for repeats.
create or replace function public.reminders_schedule() returns trigger
  language plpgsql as $$
declare step interval;
begin
  new.email := lower(new.email);
  if new.tz is null or not exists (select 1 from pg_timezone_names where name = new.tz) then new.tz := 'UTC'; end if;
  step := case new.repeat when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else null end;
  if step is not null then
    while new.due_at - make_interval(mins => new.lead_minutes) <= now() loop
      new.due_at := new.due_at + step;
    end loop;
  end if;
  new.next_send_at := new.due_at - make_interval(mins => new.lead_minutes);
  -- a one-off whose email time has already passed by more than an hour is never sent
  if step is null and new.next_send_at < now() - interval '1 hour' then new.next_send_at := null; end if;
  return new;
end $$;

drop trigger if exists reminders_schedule on public.reminders;
create trigger reminders_schedule before insert or update of due_at, lead_minutes, repeat, tz on public.reminders
  for each row execute function public.reminders_schedule();

create or replace function public.html_escape(t text) returns text
  language sql immutable as $$ select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;') $$;

-- Called every minute by pg_cron.
create or replace function public.send_due_reminders() returns int
  language plpgsql security definer set search_path = public, extensions as $$
declare
  r record;
  key text;
  sent int := 0;
  when_text text;
  lead_text text;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'resend_key' limit 1;
  if key is null then return 0; end if;

  for r in
    select * from public.reminders
    where next_send_at is not null and next_send_at <= now()
    order by next_send_at limit 100
    for update skip locked
  loop
    when_text := to_char(r.due_at at time zone r.tz, 'FMHH12:MI AM, FMDay FMDD FMMonth');
    lead_text := case
      when r.lead_minutes = 0 then 'now'
      when r.lead_minutes % 1440 = 0 then 'in ' || (r.lead_minutes / 1440) || case when r.lead_minutes = 1440 then ' day' else ' days' end
      when r.lead_minutes % 60 = 0 then 'in ' || (r.lead_minutes / 60) || case when r.lead_minutes = 60 then ' hour' else ' hours' end
      else 'in ' || r.lead_minutes || case when r.lead_minutes = 1 then ' minute' else ' minutes' end
    end;

    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', 'Sepra OS <reminders@sepra.in>',
        'to', jsonb_build_array(r.email),
        'subject', case when r.lead_minutes = 0 then '⏰ ' || r.title else '⏰ ' || r.title || ' · ' || lead_text end,
        'html',
          '<div style="background:#0D0F0E;padding:32px;font-family:Georgia,serif;color:#E5DEC9">'
          || '<p style="letter-spacing:3px;font-size:11px;color:#B89F5D;margin:0">SEPRA OS · REMINDER</p>'
          || '<h1 style="font-weight:normal;font-size:26px;margin:10px 0 6px">' || html_escape(r.title) || '</h1>'
          || '<p style="margin:0 0 16px;color:#B89F5D;font-family:Arial,sans-serif;font-size:14px">'
          || case when r.lead_minutes = 0 then 'Due now · ' else 'Due ' || lead_text || ' · ' end || html_escape(when_text) || '</p>'
          || case when r.note <> '' then '<p style="margin:0 0 20px;line-height:1.5">' || html_escape(r.note) || '</p>' else '' end
          || '<a href="https://sepra.in/#command-reminders" style="background:#B89F5D;color:#0D0F0E;padding:9px 20px;border-radius:8px;text-decoration:none;font-family:Arial,sans-serif;font-size:13px">Open Sepra OS</a>'
          || '</div>'
      )
    );
    sent := sent + 1;

    if r.repeat = 'none' then
      -- leave due_at out of this update so the scheduling trigger doesn't re-arm it
      update public.reminders set last_sent_at = now(), next_send_at = null where id = r.id;
    else
      -- moving due_at fires the trigger, which sets the next send time
      update public.reminders set last_sent_at = now(),
        due_at = due_at + case r.repeat when 'daily' then interval '1 day' else interval '7 days' end
      where id = r.id;
    end if;
  end loop;
  return sent;
end $$;

revoke all on function public.send_due_reminders() from public, anon, authenticated;

-- Run every minute (re-running this file replaces the job).
select cron.unschedule(jobid) from cron.job where jobname = 'life-os-reminders';
select cron.schedule('life-os-reminders', '* * * * *', 'select public.send_due_reminders()');
