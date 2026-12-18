-- CourtSide · undo for migration 20261218000246_add_photo_nudge.
--
-- NOT A MIGRATION (it belongs in supabase/rollback/, outside supabase/migrations
-- on purpose). Run it in the Supabase SQL editor as one piece only to take 246
-- back out. All-or-nothing; safe to run more than once.
--
-- It stops the 'courtside-add-photo-nudges' job and removes
-- send_add_photo_nudges(), add_photo_ready() and its list,
-- public.add_photo_phones (the app calls add_photo_ready() once a launch and
-- ignores it being gone). The "Add a photo reminders" switch
-- (user_state.push_add_photo) is kept, so what each player chose is not lost;
-- with no job it does nothing, and the app still shows it. Alerts already sent
-- stay sent, and their nudges rows stay (kind 'add-photo'), so running 246
-- again never sends one twice. Nothing else is touched.

begin;
set local lock_timeout = '5s';

-- The job first, so it never runs half-way through this.
do $$
begin
  if to_regnamespace('cron') is not null and exists (select 1 from cron.job where jobname = 'courtside-add-photo-nudges') then
    perform cron.unschedule('courtside-add-photo-nudges');
  end if;
end $$;

drop function if exists public.send_add_photo_nudges(timestamptz, boolean);
drop function if exists public.add_photo_ready();
drop table if exists public.add_photo_phones;

do $$
begin
  if to_regprocedure('public.send_add_photo_nudges(timestamp with time zone, boolean)') is not null
     or to_regprocedure('public.add_photo_ready()') is not null or to_regclass('public.add_photo_phones') is not null
     or (to_regnamespace('cron') is not null and exists (select 1 from cron.job where jobname = 'courtside-add-photo-nudges')) then
    raise exception 'Undo 246 stopped: something it removes is still there; nothing was changed.';
  end if;
end $$;

commit;
