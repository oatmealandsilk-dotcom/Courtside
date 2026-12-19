-- CourtSide · migration 20261218000247: one phone alert when a player's
-- watch is not getting their sessions in.
--
-- NOT APPLIED. Rehearsed against the live database inside a transaction that
-- rolled back (Dec 18). Run it in the Supabase SQL editor as one piece only
-- after the owner's yes (it sends real alerts). All-or-nothing: if a check
-- fails, it stops and nothing at all changes. Safe to run more than once.
-- Undo: supabase/rollback/247_undo.sql.
--
-- The owner, Dec 18: "Also could we give them reminders to turn it on etc if
-- it's off" (a player with a Fitbit had connected Apple Health, never Fitbit,
-- and his sessions had no heart rate or calories).
--
-- The app already says it in the app (features/activity/trackerHelp: a card on
-- the Tennis profile and a row in Notifications, each on two days at most).
-- This is the one alert for someone who does not open the app to see it:
--
--  'workouts': Apple Health connected 3+ days ago for tennis, its other
--    numbers in (health_days), and not one workout from it, with no other
--    tracker bringing sessions in, from a player who logs tennis by hand.
--    Workouts is most likely off for CourtSide in the iPhone's Health settings.
--    "No workouts have come in from Apple Health. Tap to see how to turn them on."
--  'reconnect': Fitbit, Oura or Polar connected a day or more, with its
--    sessions off (the trackers function turns them off when the tracker
--    refuses the sign-in) or no sync for 3 days (it syncs every half hour);
--    WHOOP with its sessions off and its sign-in not renewed for a week.
--    "<Fitbit> isn't syncing. Tap to reconnect it."
--
-- The tap opens the Health page ('/health', an address every version of the
-- app can open): the steps for Workouts are under the Apple Watch row, and
-- Reconnect under the tracker's (older versions: its Turn on).
--
-- Once per player per reminder, ever (public.nudges, kind 'tracker-help', ref
-- 'workouts:apple-health' or 'reconnect:<tracker>'), and never two of these
-- within 14 days. On their terms, as every reminder (private.nudge_ok,
-- migration 170): only between 9am and 9pm their time (never at night), never
-- on a day another reminder went out, only with a phone that takes alerts,
-- never to a suspended account. Only where the source's switch is on for them
-- (public.flag_on_for). Off with its own switch, Settings → Notifications →
-- "Tracker reminders" (user_state.push_tracker_help, on to start; the app
-- shows the switch once this column is there).
--
-- No heart rate, length or place on the lock screen; training words only,
-- never medical advice.
--
-- New: user_state.push_tracker_help, public.send_tracker_help_nudges() and its
-- hourly job. Left as they are: every table's rows, who sees anything, every
-- other alert.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
declare
  r record;
  -- As read from the live database on Dec 18.
  want jsonb := '{
    "private.nudge_ok": "adc4d103bdf2614750836502a20fe093",
    "private.send_nudge": "37d2a560f48535dc551f9ab24b46de85",
    "public.send_push": "1350721d1183cbbf2084a10017aa11ab"
  }';
begin
  if to_regclass('public.nudges') is null or to_regclass('public.user_state') is null
     or to_regclass('public.health_connections') is null or to_regclass('public.health_days') is null
     or to_regclass('public.detected_activities') is null or to_regclass('public.practice_sessions') is null
     or to_regclass('public.whoop_tokens') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'tz')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'health_connections' and column_name = 'connected_at')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'practice_sessions' and column_name = 'auto_logged')
     or to_regprocedure('public.flag_on_for(text, uuid)') is null
     or to_regprocedure('private.nudge_ok(uuid, timestamp with time zone)') is null
     or to_regprocedure('private.send_nudge(uuid, text, text, text, text, timestamp with time zone)') is null then
    raise exception 'Migration 20261218000247 stopped before changing anything: the reminders (170), trackers (58, 69) and sessions that log themselves (185) have to run first.';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'push_tracker_help' and data_type <> 'boolean') then
    raise exception 'Migration 20261218000247 stopped before changing anything: user_state already has a push_tracker_help column that is not a yes/no.';
  end if;
  for r in select k.key as fn, k.value #>> '{}' as ok,
                  (select max(md5(p.prosrc)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = split_part(k.key, '.', 1) and p.proname = split_part(k.key, '.', 2)) as now_is
             from jsonb_each(want) k loop
    if r.now_is is distinct from r.ok then
      raise exception 'Migration 20261218000247 stopped before changing anything: % changed since it was read on Dec 18. This file must be brought up to date with that change first.', r.fn;
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------ 1. the switch
-- Settings → Notifications → "Tracker reminders". On to start.
alter table public.user_state add column if not exists push_tracker_help boolean not null default true;

-- ------------------------------------------------------------- 2. the alert
-- Who would get it now (or gets it: p_dry_run false), in the exact words.
-- Run by the hourly job below; nobody else can call it.
create or replace function public.send_tracker_help_nudges(p_now timestamptz default now(), p_dry_run boolean default false)
returns table (who uuid, kind text, words text, link text)
language plpgsql volatile security definer set search_path = public as $$
declare
  r record;
  l constant text := '/health';
begin
  for r in
    with due as (
      -- A tracker not sending sessions (most pressing first: order 1).
      select hc.user_id as u, 1 as ord, 'reconnect:' || hc.provider as ref,
             (case hc.provider when 'fitbit' then 'Fitbit' when 'oura' then 'Oura' when 'polar' then 'Polar' else 'WHOOP' end)
               || ' isn’t syncing. Tap to reconnect it.' as w
        from public.health_connections hc
       where hc.provider in ('fitbit', 'oura', 'polar', 'whoop')
         and hc.connected_at <= p_now - interval '1 day'
         and (
           (hc.provider <> 'whoop'
             and public.flag_on_for('tennis-' || hc.provider, hc.user_id)
             and (hc.reads_workouts is not true or hc.last_synced_at is null or hc.last_synced_at < p_now - interval '3 days'))
           or (hc.provider = 'whoop'
             and (public.flag_on_for('tennis-whoop', hc.user_id) or public.flag_on_for('workouts-whoop', hc.user_id))
             and hc.reads_workouts is not true
             and exists (select 1 from public.whoop_tokens wt where wt.user_id = hc.user_id and wt.expires_at < p_now - interval '7 days')))
      union all
      -- Apple Health with never a workout (order 2).
      select hc.user_id, 2, 'workouts:apple-health',
             'No workouts have come in from Apple Health. Tap to see how to turn them on.'
        from public.health_connections hc
       where hc.provider = 'apple-health'
         and hc.reads_workouts is true
         and hc.connected_at <= p_now - interval '3 days'
         and (public.flag_on_for('tennis-apple', hc.user_id) or public.flag_on_for('workouts-apple', hc.user_id))
         -- Its other numbers come in: the connection itself works.
         and exists (select 1 from public.health_days h where h.user_id = hc.user_id)
         -- Not one workout from it, and nothing logged from any tracker.
         and not exists (select 1 from public.detected_activities d where d.user_id = hc.user_id and d.source = 'apple-health')
         and not exists (select 1 from public.practice_sessions s where s.user_id = hc.user_id and (s.activity_id is not null or s.auto_logged is true))
         -- No other tracker brings sessions in.
         and not exists (select 1 from public.health_connections o where o.user_id = hc.user_id
                           and o.provider in ('whoop', 'fitbit', 'oura', 'polar') and o.reads_workouts is true)
         -- They play: tennis logged by hand.
         and exists (select 1 from public.practice_sessions s where s.user_id = hc.user_id
                       and s.activity_id is null and s.auto_logged is not true and s.from_session_id is null and s.kind <> 'fitness')
    )
    select distinct on (d.u) d.u, d.ref, d.w
      from due d
      join public.user_state us on us.user_id = d.u
     where us.push_tracker_help is not false
       and us.tz is not null
       -- Once per reminder, ever.
       and not exists (select 1 from public.nudges n where n.user_id = d.u and n.kind = 'tracker-help' and n.ref = d.ref)
       -- Never two of these within two weeks.
       and not exists (select 1 from public.nudges n where n.user_id = d.u and n.kind = 'tracker-help' and n.sent_at > p_now - interval '14 days')
     order by d.u, d.ord, d.ref
  loop
    begin
      -- 9am to 9pm their time, one reminder a day, a phone that takes alerts, not suspended.
      continue when not private.nudge_ok(r.u, p_now);
      if not p_dry_run then
        -- Once per reminder (the nudges row's key): a second run sends nothing.
        continue when not private.send_nudge(r.u, 'tracker-help', r.ref, r.w, l, p_now);
      end if;
      who := r.u; kind := split_part(r.ref, ':', 1); words := r.w; link := l;
      return next;
    exception when others then
      raise warning 'tracker help nudge for %: %', r.u, sqlerrm;
    end;
  end loop;
  return;
end $$;
revoke all on function public.send_tracker_help_nudges(timestamptz, boolean) from public, anon, authenticated;

-- ------------------------------------------------------------- 3. the job
-- At 35 past every hour (between the other reminders). Scheduling the same
-- name again replaces it. Where pg_cron is off this says so and carries on.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('courtside-tracker-help-nudges', '35 * * * *', 'select count(*) from public.send_tracker_help_nudges()');
  else
    raise notice 'pg_cron not turned on: no tracker reminders until it is';
  end if;
exception when others then
  raise notice 'pg_cron not set up (%): no tracker reminders until it is', sqlerrm;
end $$;

-- ------------------------------------------------------------- 4. last check
do $$
begin
  if to_regprocedure('public.send_tracker_help_nudges(timestamp with time zone, boolean)') is null
     or has_function_privilege('anon', 'public.send_tracker_help_nudges(timestamp with time zone, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.send_tracker_help_nudges(timestamp with time zone, boolean)', 'execute')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'push_tracker_help') then
    raise exception 'Migration 20261218000247 stopped: the result was not as planned; nothing was changed.';
  end if;
end $$;

commit;
