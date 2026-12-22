-- 258: Garmin connected directly (Dec 22, owner: "get started on garmin").
--
-- NOT APPLIED. Run it only once Garmin has approved CourtSide's application
-- (docs/garmin-setup.md). Nothing in the app needs it before then. Run it in
-- the Supabase SQL editor as one piece: it is all-or-nothing, so if a check
-- below fails it stops and nothing at all changes. Safe to run more than once.
-- Undo: supabase/rollback/258_undo.sql.
--
-- NOT TRIED ON THE REAL DATABASE YET.
--
-- Ship order: after 220 (session_length), which checks record_activity word
-- for word and would refuse to run after this one. This file stops if 220 is
-- not in.
--
-- In plain words, what changes:
--   1. One more on/off switch, 'flag:tennis-garmin', that starts OFF for
--      everybody (admins too). Garmin also stays hidden in the app until its
--      keys are in the server's secrets. To try it with admin accounts only:
--        update public.server_settings set value = 'admins', updated_at = now() where key = 'flag:tennis-garmin';
--   2. 'garmin' becomes an allowed source everywhere Fitbit, Oura and Polar
--      already are: a tracker session (detected_activities), a connection on
--      the Health page (health_connections), a player's Garmin keys
--      (tracker_tokens, server only) and a sign-in waiting to be collected
--      (tracker_pending, server only).
--   3. Three existing functions learn the word 'garmin', and nothing else:
--      record_activity (accepts a Garmin session), note_detected_activity
--      (the alert says "from your Garmin" instead of "from your tracker"), and
--      forget_tracker_data (Disconnect removes what Garmin sent, as it does
--      for Polar). Each is changed by swapping one exact piece of its live
--      text, so whatever else is live in it stays as it is; if that piece is
--      not there exactly once, this file stops before changing anything.
--   4. A lookup by Garmin's own id for a player (tracker_tokens.member_id):
--      Garmin's pushes name only that id, and the garmin function finds the
--      CourtSide account from it.
--
-- What does not change: who can see a session (only its player), the 30-day
-- limit, the duplicate rule (the same match from Garmin and the Apple Watch
-- files one alert), the 20-minute rule for logging itself. The tracker help
-- reminders (migration 248) leave Garmin out on purpose: Garmin sends sessions
-- itself, so days without one only mean days without tennis.

begin;

-- ------------------------------------------------------------------ 0. check
do $$
declare
  c record;
  d text;
begin
  if to_regclass('public.tracker_tokens') is null or to_regclass('public.tracker_pending') is null
     or to_regclass('public.detected_activities') is null or to_regclass('public.health_connections') is null
     or to_regprocedure('public.record_activity(uuid,text,text,jsonb,boolean)') is null
     or to_regprocedure('public.note_detected_activity(uuid,boolean,boolean)') is null
     or to_regprocedure('public.forget_tracker_data(uuid,text)') is null
     or to_regprocedure('public.tennis_allowed(uuid,text)') is null then
    raise exception 'Migration 258 stopped before changing anything: it needs the trackers (migrations 58, 69 and 185).';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'practice_sessions' and column_name = 'tracker_minutes') then
    raise exception 'Migration 258 stopped before changing anything: run migration 220 (session_length) first.';
  end if;
  -- Each piece of text this file swaps must be there exactly once (or already swapped: run again).
  for c in select * from (values
    ('record_activity(uuid,text,text,jsonb,boolean)', $t$'fitbit', 'oura', 'polar')$t$, $t$'fitbit', 'oura', 'polar', 'garmin')$t$),
    ('note_detected_activity(uuid,boolean,boolean)', $t$else 'your tracker' end$t$, $t$when 'garmin' then 'your Garmin'
                           else 'your tracker' end$t$),
    ('forget_tracker_data(uuid,text)', $t$if prov not in ('fitbit', 'oura', 'polar') then return; end if;$t$, $t$if prov not in ('fitbit', 'oura', 'polar', 'garmin') then return; end if;$t$)
  ) as t(fn, was, now_) loop
    d := pg_get_functiondef(to_regprocedure('public.' || c.fn));
    if position(c.now_ in d) = 0 and (length(d) - length(replace(d, c.was, ''))) / length(c.was) <> 1 then
      raise exception 'Migration 258 stopped before changing anything: % is not as this file expects. Ask Claude to look.', c.fn;
    end if;
  end loop;
end $$;

-- --------------------------------------------------------------- 1. switch
-- Off, whatever the other trackers' switches say: Garmin opens only when the owner says so.
insert into public.server_settings (key, value) values ('flag:tennis-garmin', 'off')
on conflict (key) do nothing;

-- ---------------------------------------------------------- 2. the source
alter table public.detected_activities drop constraint if exists detected_activities_source_check;
alter table public.detected_activities add constraint detected_activities_source_check
  check (source in ('whoop', 'apple-health', 'health-connect', 'fitbit', 'oura', 'polar', 'garmin'));

alter table public.health_connections drop constraint if exists health_connections_provider_check;
alter table public.health_connections add constraint health_connections_provider_check
  check (provider in ('apple-health', 'whoop', 'cronometer', 'myfitnesspal', 'fitbit', 'oura', 'polar', 'garmin'));

-- tracker_tokens and tracker_pending got their provider rule inside create table (migration 69), so
-- Postgres named it; it is found by what it checks and put back, by name, with Garmin in it.
do $$
declare
  tbl text;
  r record;
begin
  foreach tbl in array array['tracker_tokens', 'tracker_pending'] loop
    for r in select conname from pg_constraint
              where conrelid = ('public.' || tbl)::regclass and contype = 'c' and pg_get_constraintdef(oid) ~ '\mprovider\M' loop
      execute format('alter table public.%I drop constraint %I', tbl, r.conname);
    end loop;
    execute format('alter table public.%I add constraint %I check (provider in (%L, %L, %L, %L))',
                   tbl, tbl || '_provider_check', 'fitbit', 'oura', 'polar', 'garmin');
  end loop;
end $$;

-- Garmin's pushes name only Garmin's id for the player.
create index if not exists tracker_tokens_member on public.tracker_tokens (provider, member_id);

-- ------------------------------------------------------- 3. the functions
-- The same three swaps as checked in part 0; each one is the live function with that one piece changed.
do $$
declare
  c record;
  d text;
begin
  for c in select * from (values
    ('record_activity(uuid,text,text,jsonb,boolean)', $t$'fitbit', 'oura', 'polar')$t$, $t$'fitbit', 'oura', 'polar', 'garmin')$t$),
    ('note_detected_activity(uuid,boolean,boolean)', $t$else 'your tracker' end$t$, $t$when 'garmin' then 'your Garmin'
                           else 'your tracker' end$t$),
    ('forget_tracker_data(uuid,text)', $t$if prov not in ('fitbit', 'oura', 'polar') then return; end if;$t$, $t$if prov not in ('fitbit', 'oura', 'polar', 'garmin') then return; end if;$t$)
  ) as t(fn, was, now_) loop
    d := pg_get_functiondef(to_regprocedure('public.' || c.fn));
    if position(c.now_ in d) = 0 then
      execute replace(d, c.was, c.now_);
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------- 4. last check
do $$
declare
  f text;
  r record;
begin
  foreach f in array array['record_activity(uuid,text,text,jsonb,boolean)', 'note_detected_activity(uuid,boolean,boolean)', 'forget_tracker_data(uuid,text)'] loop
    select p.prosecdef as definer, p.proconfig as config, pg_get_functiondef(p.oid) ~ 'garmin' as knows,
           has_function_privilege('anon', p.oid, 'execute') as anon,
           has_function_privilege('authenticated', p.oid, 'execute') as signed_in
      into r from pg_proc p where p.oid = to_regprocedure('public.' || f);
    if not r.knows or not r.definer or r.config is distinct from array['search_path=public'] then
      raise exception 'Migration 258 stopped: % is not as it should be. Nothing was changed.', f;
    end if;
    -- Server only, as before.
    if r.anon or r.signed_in then
      raise exception 'Migration 258 stopped: who may call % is wrong. Nothing was changed.', f;
    end if;
  end loop;
  if (select value from public.server_settings where key = 'flag:tennis-garmin') is null then
    raise exception 'Migration 258 stopped: the Garmin switch is missing. Nothing was changed.';
  end if;
end $$;

notify pgrst, 'reload schema';

commit;

-- --------------------------------------------------- 5. checks to run afterwards
-- Read-only. Paste one at a time into the SQL editor (remove the leading "-- ").
-- (a) The switch (expect 'off' until the owner turns it on):
-- select value from public.server_settings where key = 'flag:tennis-garmin';
-- (b) Garmin is an allowed source (expect 4 rows):
-- select conrelid::regclass, conname from pg_constraint where contype = 'c' and pg_get_constraintdef(oid) like '%garmin%';
-- (c) Nobody is connected yet (expect 0):
-- select count(*) from public.tracker_tokens where provider = 'garmin';
