-- Sepra: lets a signed-in person delete their own account and everything kept for them.
-- Run once in the Supabase SQL editor, after the other files. Safe to run again.
-- Until it is run, the "Delete your account" button says it isn't switched on and changes nothing.

create or replace function public.delete_my_account() returns void
  language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  em text := public.current_email();
begin
  if me is null or em = '' then raise exception 'not_signed_in'; end if;
  if public.is_admin() then raise exception 'owner_account'; end if;
  delete from public.reminders          where lower(email) = em;
  delete from public.push_subscriptions where lower(email) = em;
  delete from public.pro_passes         where lower(email) = em;
  -- a used code stays used, without saying who used it
  update public.pro_codes set claimed_by = 'deleted' where lower(claimed_by) = em;
  if to_regclass('public.prive_tries') is not null then delete from public.prive_tries where user_id = me; end if;
  -- synced entries (user_data) and study room presence go with the account
  delete from auth.users where id = me;
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
