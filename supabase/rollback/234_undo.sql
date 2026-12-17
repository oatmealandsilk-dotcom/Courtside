-- CourtSide · undo of migration 20261216000234: COROS taken back out.
--
-- NOT A MIGRATION (it lives outside supabase/migrations on purpose). Run it in
-- the Supabase SQL editor as one piece, only to take COROS back out. It is
-- all-or-nothing; safe to run more than once.
--
-- What it does, in order:
--   1. The COROS switch goes (the app reads a missing switch as off, so no
--      COROS row shows and no new COROS sign-in can start).
--   2. Anyone who connected COROS is disconnected the way the Disconnect
--      button does it: COROS's tennis sessions, their alerts and their stats on
--      posts are removed (forget_tracker_data), then COROS's keys and
--      connections. Sessions players already logged stay, as their own day and
--      minutes. Nothing is said to COROS itself: to also hand the sign-ins back
--      to COROS, have players press Disconnect before this runs.
--   3. record_activity, note_detected_activity and forget_tracker_data go back
--      to their live definitions without 'coros' (only that list changes).
--   4. The four lists of trackers go back to ending with 'polar'.

begin;
set local lock_timeout = '5s';

-- ---------------------------------------------------------------- 1. switch
delete from public.server_settings where key = 'flag:tennis-coros';

-- ------------------------------------------- 2. every COROS connection goes
do $$
declare
  u uuid;
begin
  if to_regprocedure('public.forget_tracker_data(uuid,text)') is not null
     and position($l$'coros'$l$ in pg_get_functiondef('public.forget_tracker_data(uuid,text)'::regprocedure)) > 0 then
    for u in select user_id from public.health_connections where provider = 'coros'
             union select user_id from public.tracker_tokens where provider = 'coros'
             union select user_id from public.detected_activities where source = 'coros' loop
      perform public.forget_tracker_data(u, 'coros');
    end loop;
  end if;
  delete from public.detected_activities where source = 'coros';
  delete from public.tracker_pending where provider = 'coros';
  delete from public.tracker_tokens where provider = 'coros';
  delete from public.health_connections where provider = 'coros';
end $$;

-- ------------------------------------------------------------- 3. functions
do $$
declare
  d text;
begin
  d := pg_get_functiondef('public.record_activity(uuid,text,text,jsonb,boolean)'::regprocedure);
  if position($l$'polar', 'coros')$l$ in d) > 0 then
    execute replace(d, $l$'fitbit', 'oura', 'polar', 'coros')$l$, $l$'fitbit', 'oura', 'polar')$l$);
  end if;

  d := pg_get_functiondef('public.note_detected_activity(uuid,boolean,boolean)'::regprocedure);
  if position($l$when 'coros' then 'your COROS'$l$ in d) > 0 then
    execute replace(d, $l$when 'polar' then 'your Polar'
                           when 'coros' then 'your COROS'$l$, $l$when 'polar' then 'your Polar'$l$);
  end if;

  d := pg_get_functiondef('public.forget_tracker_data(uuid,text)'::regprocedure);
  if position($l$'polar', 'coros')$l$ in d) > 0 then
    execute replace(d, $l$prov not in ('fitbit', 'oura', 'polar', 'coros')$l$, $l$prov not in ('fitbit', 'oura', 'polar')$l$);
  end if;
end $$;

-- ----------------------------------------------------------------- 4. lists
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
    if position($l$, 'coros'::text]$l$ in coalesce(d, '')) > 0 then
      execute format('alter table %s drop constraint %I', c.tbl, c.con);
      execute format('alter table %s add constraint %I %s', c.tbl, c.con, replace(d, $l$, 'coros'::text]$l$, ']'));
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------------ 5. check
do $$
begin
  if position($l$'coros'$l$ in pg_get_functiondef('public.record_activity(uuid,text,text,jsonb,boolean)'::regprocedure)) > 0
     or position($l$'coros'$l$ in pg_get_functiondef('public.note_detected_activity(uuid,boolean,boolean)'::regprocedure)) > 0
     or position($l$'coros'$l$ in pg_get_functiondef('public.forget_tracker_data(uuid,text)'::regprocedure)) > 0
     or exists (select 1 from pg_constraint where conname in ('detected_activities_source_check', 'health_connections_provider_check', 'tracker_tokens_provider_check', 'tracker_pending_provider_check')
                and position($l$'coros'$l$ in pg_get_constraintdef(oid)) > 0) then
    raise exception 'Undo of 234 stopped: COROS is still in a list (its text is not as 234 left it). Nothing was changed. Ask Claude to look.';
  end if;
end $$;

commit;
