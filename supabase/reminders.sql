-- Sepra OS: reminders that arrive with every tab closed, sent by the database on a 1-minute timer.
-- Run after schema.sql (re-running is safe). Two ways out, each switched on by its Vault secrets:
--   Email through Resend:
--     select vault.create_secret('re_...', 'resend_key');
--   Closed-tab alerts (Web Push) through the send-push Edge Function:
--     select vault.create_secret('https://YOUR-PROJECT.supabase.co/functions/v1/send-push', 'push_url');
--     select vault.create_secret('a-long-random-string', 'push_secret');   -- same value as the function's PUSH_SECRET
-- Only reminders a user marks "Email", or "Alert" on a device with closed-tab alerts on, are stored here;
-- the rest stay on their device.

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
-- which ways this reminder goes out (older app versions only sent email, hence the defaults)
alter table public.reminders add column if not exists send_email boolean not null default true;
alter table public.reminders add column if not exists send_push  boolean not null default false;
create index if not exists reminders_next_send on public.reminders (next_send_at) where next_send_at is not null;

alter table public.reminders enable row level security;
drop policy if exists "own reminders" on public.reminders;
create policy "own reminders" on public.reminders for all to authenticated
  using (lower(email) = public.current_email())
  with check (lower(email) = public.current_email());

-- Each device that switches on closed-tab alerts stores its push address here.
create table if not exists public.push_subscriptions (
  endpoint     text primary key,
  email        text not null default public.current_email(),
  p256dh       text not null,
  auth         text not null,
  user_agent   text not null default '',
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists push_subscriptions_email on public.push_subscriptions (email);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own push subscriptions" on public.push_subscriptions;
create policy "own push subscriptions" on public.push_subscriptions for all to authenticated
  using (lower(email) = public.current_email())
  with check (lower(email) = public.current_email());

-- A device re-subscribing after another account used it takes the address over for the new account.
create or replace function public.push_subscriptions_claim() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  new.email := public.current_email();
  delete from public.push_subscriptions where endpoint = new.endpoint and email <> new.email;
  return new;
end $$;
drop trigger if exists push_subscriptions_claim on public.push_subscriptions;
create trigger push_subscriptions_claim before insert on public.push_subscriptions
  for each row execute function public.push_subscriptions_claim();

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
  push_url text;
  push_secret text;
  sent int := 0;
  when_text text;
  lead_text text;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'resend_key' limit 1;
  select decrypted_secret into push_url from vault.decrypted_secrets where name = 'push_url' limit 1;
  select decrypted_secret into push_secret from vault.decrypted_secrets where name = 'push_secret' limit 1;
  if push_url is null or push_secret is null then push_url := null; end if;
  if key is null and push_url is null then return 0; end if;

  for r in
    select * from public.reminders
    where next_send_at is not null and next_send_at <= now()
      -- a way out that isn't set up yet leaves the reminder waiting rather than dropping it
      and ((send_email and key is not null) or (send_push and push_url is not null))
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

    if r.send_push and push_url is not null then
      perform net.http_post(
        url := push_url,
        headers := jsonb_build_object('x-push-secret', push_secret, 'Content-Type', 'application/json'),
        body := jsonb_build_object(
          'email', r.email,
          'title', 'Sepra OS · ' || r.title,
          'body', case when r.lead_minutes = 0 then 'Due now · ' else 'Due ' || lead_text || ' · ' end || when_text
                  || case when r.note <> '' then E'\n' || r.note else '' end,
          'tag', r.id,
          'url', './#command-reminders'
        )
      );
    end if;

    if r.send_email and key is not null then
      perform net.http_post(
        url := 'https://api.resend.com/emails',
        headers := jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
        body := jsonb_build_object(
          'from', 'Sepra OS <reminders@sepra.in>',
          'to', jsonb_build_array(r.email),
          'subject', case when r.lead_minutes = 0 then r.title || ' · due now' else r.title || ' · ' || lead_text end,
          'html',
            '<div style="background:#ECE7DB;padding:28px 16px;font-family:Georgia,''Times New Roman'',serif;color:#151311">'
            || '<div style="max-width:520px;margin:0 auto">'
            || '<div style="text-align:center"><img src="https://sepra.in/email-nameplate.png" width="300" height="56" alt="The Sepra" style="display:inline-block;border:0"></div>'
            || '<div style="border-top:1px solid #151311;border-bottom:3px double #151311;margin:10px 0 22px;padding:5px 0;font-family:''Arial Narrow'',Arial,sans-serif;font-size:12px;font-weight:bold;text-align:center">'
            || html_escape(to_char(r.due_at at time zone r.tz, 'FMDay, FMDD FMMonth YYYY')) || ' &middot; Reminder</div>'
            || '<p style="margin:0 0 6px;font-family:''Arial Narrow'',Arial,sans-serif;font-size:13px;font-weight:bold;color:#C4311D">'
            || case when r.lead_minutes = 0 then 'Due now' else 'Due ' || lead_text end || '</p>'
            || '<h1 style="margin:0 0 10px;font-size:34px;line-height:1.05;font-weight:bold;letter-spacing:-0.5px">' || html_escape(r.title) || '</h1>'
            || '<p style="margin:0 0 18px;font-size:17px;font-style:italic;color:#4A4640">' || html_escape(when_text) || '</p>'
            || case when r.note <> '' then '<p style="margin:0 0 20px;padding-top:14px;border-top:1px solid #B9B2A3;font-size:16px;line-height:1.55">' || html_escape(r.note) || '</p>' else '' end
            || '<p style="margin:0 0 26px"><a href="https://sepra.in/#command-reminders" style="color:#C4311D;font-family:''Arial Narrow'',Arial,sans-serif;font-size:14px;font-weight:bold;text-decoration:underline">Open in Sepra OS</a></p>'
            || '<p style="margin:0;padding-top:10px;border-top:1px solid #151311;font-family:''Arial Narrow'',Arial,sans-serif;font-size:11px;color:#6B665C;text-align:center">Printed for you by Sepra OS. Change or stop this reminder in the app.</p>'
            || '</div></div>'
        )
      );
    end if;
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
