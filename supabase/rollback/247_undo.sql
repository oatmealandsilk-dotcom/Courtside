-- CourtSide · undo for migration 20261218000247_tracker_help_nudges.
--
-- NOT A MIGRATION (it belongs in supabase/rollback/, outside supabase/migrations
-- on purpose). Run it in the Supabase SQL editor as one piece only to take 247
-- back out. All-or-nothing; safe to run more than once.
--
-- It stops the 'courtside-tracker-help-nudges' job and removes
-- send_tracker_help_nudges(). The "Tracker reminders" switch
-- (user_state.push_tracker_help) is kept, so what each player chose is not
-- lost; with no job it does nothing, and the app still shows it. Alerts already
-- sent stay sent, and their nudges rows stay (kind 'tracker-help'), so running
-- 247 again never sends one twice. The reminders inside the app do not need
-- the database and stay. Nothing else is touched.

begin;
set local lock_timeout = '5s';

-- The job first, so it never runs half-way through this.
do $$
begin
  if to_regnamespace('cron') is not null and exists (select 1 from cron.job where jobname = 'courtside-tracker-help-nudges') then
    perform cron.unschedule('courtside-tracker-help-nudges');
  end if;
end $$;

drop function if exists public.send_tracker_help_nudges(timestamptz, boolean);

do $$
begin
  if to_regprocedure('public.send_tracker_help_nudges(timestamp with time zone, boolean)') is not null
     or (to_regnamespace('cron') is not null and exists (select 1 from cron.job where jobname = 'courtside-tracker-help-nudges')) then
    raise exception 'Undo 247 stopped: something it removes is still there; nothing was changed.';
  end if;
end $$;

commit;
