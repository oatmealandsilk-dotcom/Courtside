-- Undo 272: the group number and its alerts go, with who had said yes. Days, streaks and groups stay.
-- If migration 275 (the Tuesday recap) is in, undo it first.
begin;
do $$
begin
  if to_regprocedure('public.send_group_recaps(timestamptz)') is not null then
    raise exception 'Undo of 272 stopped before changing anything: migration 275 (the Tuesday group recap) uses it. Run supabase/rollback/275_undo.sql first.';
  end if;
end $$;
drop trigger if exists tell_practice_group on public.practice_sessions;
drop function if exists public.tell_practice_group();
drop function if exists public.set_group_hours(uuid, boolean, boolean);
drop function if exists public.group_hours(date);
drop function if exists public.group_hours_start(uuid, date);
drop function if exists public.group_hour_weeks(uuid, date);
drop function if exists public.group_hours_shown(uuid, date, uuid);
drop function if exists public.group_hours_people(uuid, date);
drop trigger if exists practice_group_moved on public.practice_group_members;
drop function if exists public.practice_group_moved();
drop table if exists public.practice_group_alerts;
alter table if exists public.practice_group_members drop column if exists hours_on, drop column if exists alerts;
commit;
