-- CourtSide · migration 20261216000234: COROS, a fourth tracker for tennis
-- sessions, beside Fitbit, Oura and Polar (owner, Dec 16: "corous needs to be
-- another build we add for like linking health tracker").
--
-- NOT APPLIED. The lead applies it. Run it in the Supabase SQL editor as one
-- piece. It is all-or-nothing: if a check below fails it stops, and nothing at
-- all changes. Safe to run more than once. Undo: supabase/rollback/234_undo.sql.
--
-- NOT TRIED ON THE REAL DATABASE YET. Tried Dec 16 on an empty Postgres copy
-- holding migration 69's lists and 185's (or 220's) functions word for word:
-- it ran, a second run changed nothing, and its undo put every function back
-- exactly (the same md5 220 checks) and every list back letter for letter.
-- Its checks stop it before anything changes if the live functions or rules
-- are not what it expects.
--
-- Not needed until COROS gives CourtSide its keys (COROS's Partner API takes
-- an application; docs/trackers-setup.md, "COROS"). Until those keys are in
-- the server's secrets the trackers function answers {on: false} for COROS,
-- the app shows no COROS row, and nothing can send a COROS session, with or
-- without this file.
--
-- Ship order: after migration 220 if 220 is going in. 220 checks
-- record_activity word for word, so after this file has added 'coros' to it,
-- 220 would stop (changing nothing). This file works on either 185's
-- record_activity or 220's. 220's own undo checks record_activity the same
-- way, so it too stops while 'coros' is in it: run supabase/rollback/234_undo.sql
-- first, then 220's undo, then this file again. supabase/rollback/185_undo.sql
-- does not check: it puts record_activity and note_detected_activity back
-- without 'coros', so run this file again after it.
-- Numbered 234 so it can't clash with another file written the same night;
-- it needs nothing newer than 185, so it can be renumbered.
--
-- In plain words, what changes:
--
--   1. A new switch, 'flag:tennis-coros', starts 'admins' (only admin
--      accounts, for testing), or 'off' when Polar's switch is off. It stays
--      that way until the addresses marked "CONFIRM" in the trackers function
--      have been checked against COROS's docs and one real COROS tennis
--      session. To open it to everyone:
--        update server_settings set value = 'on', updated_at = now() where key = 'flag:tennis-coros';
--   2. Tennis sessions, connections and sign-in keys may come from 'coros',
--      as they do from 'polar' (the same four lists of trackers, migration 69).
--   3. A COROS tennis session goes through record_activity like Polar's: the
--      same checks, the same duplicate rule, gone after 30 days. Its alert
--      says "from your COROS". Disconnecting COROS removes what it sent
--      (forget_tracker_data), as it does for the other three.
--
-- What does not change: tennis_allowed, activity_allowed, flag_on_for,
-- my_flags, the hourly sync (184), the auto log (185, 193) and posts' session
-- numbers already work by the tracker's name, so they take COROS as they are.
--
-- What changes, by name, each exactly as it is live apart from its list of
-- trackers (the live definition is read and only that list is changed):
--   record_activity: accepts 'coros'.
--   note_detected_activity: "from your COROS".
--   forget_tracker_data: removes COROS's sessions too.
--   Check rules detected_activities_source_check,
--   health_connections_provider_check, tracker_tokens_provider_check and
--   tracker_pending_provider_check: 'coros' added to the end of each list.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
declare
  f record;
  c record;
  d text;
begin
  if to_regclass('public.tracker_tokens') is null or to_regclass('public.tracker_pending') is null
     or to_regclass('public.detected_activities') is null or to_regclass('public.health_connections') is null
     or to_regclass('public.server_settings') is null
     or to_regprocedure('public.record_activity(uuid,text,text,jsonb,boolean)') is null
     or to_regprocedure('public.note_detected_activity(uuid,boolean,boolean)') is null
     or to_regprocedure('public.forget_tracker_data(uuid,text)') is null
     or to_regprocedure('public.tennis_allowed(uuid,text)') is null then
    raise exception 'Migration 234 stopped before changing anything: it needs the trackers (migrations 58, 69 and 185).';
  end if;
  -- Each function holds its list of trackers exactly once (or already has COROS: run again).
  for f in select * from (values
    ('record_activity(uuid,text,text,jsonb,boolean)', $l$'fitbit', 'oura', 'polar')$l$),
    ('note_detected_activity(uuid,boolean,boolean)', $l$when 'polar' then 'your Polar'$l$),
    ('forget_tracker_data(uuid,text)', $l$prov not in ('fitbit', 'oura', 'polar')$l$)
  ) as t(fn, line) loop
    d := pg_get_functiondef(to_regprocedure('public.' || f.fn));
    if position($l$'coros'$l$ in d) = 0 and (char_length(d) - char_length(replace(d, f.line, ''))) / char_length(f.line) <> 1 then
      raise exception 'Migration 234 stopped before changing anything: % has changed since this file was written (its list of trackers is not where it was). Ask Claude to look.', f.fn;
    end if;
  end loop;
  -- Each rule exists, and its list ends with 'polar' (or already has COROS).
  for c in select * from (values
    ('public.detected_activities', 'detected_activities_source_check'),
    ('public.health_connections', 'health_connections_provider_check'),
    ('public.tracker_tokens', 'tracker_tokens_provider_check'),
    ('public.tracker_pending', 'tracker_pending_provider_check')
  ) as t(tbl, con) loop
    select pg_get_constraintdef(p.oid) into d from pg_constraint p where p.conrelid = c.tbl::regclass and p.conname = c.con;
    if d is null then
      raise exception 'Migration 234 stopped before changing anything: the rule % is missing. Ask Claude to look.', c.con;
    end if;
    if position($l$'coros'$l$ in d) = 0 and (char_length(d) - char_length(replace(d, $l$'polar'::text]$l$, ''))) / char_length($l$'polar'::text]$l$) <> 1 then
      raise exception 'Migration 234 stopped before changing anything: the rule % is not as migration 69 left it (%). Ask Claude to look.', c.con, d;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- 1. switch
-- Never more open than admins to start: the COROS addresses are confirmed only after COROS approves CourtSide.
insert into public.server_settings (key, value)
select 'flag:tennis-coros', case coalesce((select value from public.server_settings where key = 'flag:tennis-polar'), 'off') when 'off' then 'off' else 'admins' end
on conflict (key) do nothing;

-- ------------------------------------------------- 2. 'coros' in every list
do $$
declare
  c record;
  d text;
begin
  for c in select * from (values
    ('public.detected_activities', 'detected_activities_source_check'),
    ('public.health_connections', 'health_connections_provider_check'),
    ('public.tracker_tokens', 'tracker_tokens_provider_check'),
    ('public.tracker_pending', 'tracker_pending_provider_check')
  ) as t(tbl, con) loop
    select pg_get_constraintdef(p.oid) into d from pg_constraint p where p.conrelid = c.tbl::regclass and p.conname = c.con;
    if position($l$'coros'$l$ in d) = 0 then
      execute format('alter table %s drop constraint %I', c.tbl, c.con);
      execute format('alter table %s add constraint %I %s', c.tbl, c.con, replace(d, $l$'polar'::text]$l$, $l$'polar'::text, 'coros'::text]$l$));
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------- 3. functions
-- The live definitions, with only their list of trackers changed (privileges stay as they are).
do $$
declare
  d text;
begin
  d := pg_get_functiondef('public.record_activity(uuid,text,text,jsonb,boolean)'::regprocedure);
  if position($l$'coros'$l$ in d) = 0 then
    execute replace(d, $l$'fitbit', 'oura', 'polar')$l$, $l$'fitbit', 'oura', 'polar', 'coros')$l$);
  end if;

  d := pg_get_functiondef('public.note_detected_activity(uuid,boolean,boolean)'::regprocedure);
  if position($l$'coros'$l$ in d) = 0 then
    execute replace(d, $l$when 'polar' then 'your Polar'$l$, $l$when 'polar' then 'your Polar'
                           when 'coros' then 'your COROS'$l$);
  end if;

  d := pg_get_functiondef('public.forget_tracker_data(uuid,text)'::regprocedure);
  if position($l$'coros'$l$ in d) = 0 then
    execute replace(d, $l$prov not in ('fitbit', 'oura', 'polar')$l$, $l$prov not in ('fitbit', 'oura', 'polar', 'coros')$l$);
  end if;
end $$;

-- ------------------------------------------------------------------ 4. checks
do $$
declare
  c record;
begin
  if position($l$'polar', 'coros')$l$ in pg_get_functiondef('public.record_activity(uuid,text,text,jsonb,boolean)'::regprocedure)) = 0
     or position($l$when 'coros' then 'your COROS'$l$ in pg_get_functiondef('public.note_detected_activity(uuid,boolean,boolean)'::regprocedure)) = 0
     or position($l$'polar', 'coros')$l$ in pg_get_functiondef('public.forget_tracker_data(uuid,text)'::regprocedure)) = 0 then
    raise exception 'Migration 234 stopped: a function does not have COROS in its list. Nothing was changed.';
  end if;
  for c in select * from (values
    ('public.detected_activities', 'detected_activities_source_check'),
    ('public.health_connections', 'health_connections_provider_check'),
    ('public.tracker_tokens', 'tracker_tokens_provider_check'),
    ('public.tracker_pending', 'tracker_pending_provider_check')
  ) as t(tbl, con) loop
    if position($l$'coros'$l$ in coalesce((select pg_get_constraintdef(p.oid) from pg_constraint p where p.conrelid = c.tbl::regclass and p.conname = c.con), '')) = 0 then
      raise exception 'Migration 234 stopped: the rule % does not take COROS. Nothing was changed.', c.con;
    end if;
  end loop;
  -- Still server only: the app can never read the keys or file a session itself.
  if has_table_privilege('authenticated', 'public.tracker_tokens', 'select') or has_table_privilege('anon', 'public.tracker_tokens', 'select')
     or has_table_privilege('authenticated', 'public.tracker_pending', 'select')
     or has_function_privilege('authenticated', 'public.record_activity(uuid,text,text,jsonb,boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.forget_tracker_data(uuid,text)', 'execute')
     or not has_function_privilege('service_role', 'public.record_activity(uuid,text,text,jsonb,boolean)', 'execute') then
    raise exception 'Migration 234 stopped: who may use the keys or file sessions is not as migration 69 left it. Nothing was changed.';
  end if;
  if not exists (select 1 from public.server_settings where key = 'flag:tennis-coros') then
    raise exception 'Migration 234 stopped: the COROS switch is missing. Nothing was changed.';
  end if;
end $$;

commit;

-- ------------------------------------------------- checks to run afterwards
-- Read-only. Paste one at a time into the SQL editor (remove the leading "-- ").
--
-- (a) The switches (expect tennis-coros as 'admins', or 'off' when Polar's is off):
-- select key, value from server_settings where key like 'flag:tennis-%' order by 1;
--
-- (b) The four lists take COROS (expect four rows, each ending in 'coros'):
-- select conname, pg_get_constraintdef(oid) from pg_constraint where conname in ('detected_activities_source_check', 'health_connections_provider_check', 'tracker_tokens_provider_check', 'tracker_pending_provider_check');
