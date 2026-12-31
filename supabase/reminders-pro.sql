-- Sepra: only accounts with Pro can add or change reminders kept on the server (bug B21).
-- The app already asks for Pro; this makes the database insist too. Reading and deleting your own
-- stays open, so someone whose Pro has ended can still clear theirs.
-- Don't run this if reminders become free for everyone. Run after sync.sql, which makes has_pro().

drop policy if exists "own reminders" on public.reminders;
drop policy if exists "read own reminders" on public.reminders;
create policy "read own reminders" on public.reminders for select to authenticated
  using (lower(email) = public.current_email());
drop policy if exists "delete own reminders" on public.reminders;
create policy "delete own reminders" on public.reminders for delete to authenticated
  using (lower(email) = public.current_email());
drop policy if exists "pro adds reminders" on public.reminders;
create policy "pro adds reminders" on public.reminders for insert to authenticated
  with check (lower(email) = public.current_email() and public.has_pro());
drop policy if exists "pro changes reminders" on public.reminders;
create policy "pro changes reminders" on public.reminders for update to authenticated
  using (lower(email) = public.current_email())
  with check (lower(email) = public.current_email() and public.has_pro());
