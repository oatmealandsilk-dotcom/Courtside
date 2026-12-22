-- Undo 258: Garmin is no longer a direct source. Everything Garmin sent is removed first (its sessions,
-- their alerts, its numbers on posts, the keys), the same as every Garmin player pressing Disconnect;
-- practice sessions players logged stay, as their own day and minutes. Then the three functions get
-- their one piece of text back, the lists lose 'garmin', and the switch goes. All-or-nothing.
-- Undeploy the garmin function first (Supabase → Edge Functions → garmin → delete), so no push arrives meanwhile.
begin;

do $$
declare
  u uuid;
begin
  for u in select distinct user_id from (
             select user_id from public.detected_activities where source = 'garmin'
             union select user_id from public.tracker_tokens where provider = 'garmin'
             union select user_id from public.tracker_pending where provider = 'garmin') x loop
    perform public.forget_tracker_data(u, 'garmin');
  end loop;
end $$;
delete from public.tracker_tokens where provider = 'garmin';
delete from public.tracker_pending where provider = 'garmin';
delete from public.health_connections where provider = 'garmin';

do $$
declare
  c record;
  d text;
begin
  for c in select * from (values
    ('record_activity(uuid,text,text,jsonb,boolean)', $t$'fitbit', 'oura', 'polar', 'garmin')$t$, $t$'fitbit', 'oura', 'polar')$t$),
    ('note_detected_activity(uuid,boolean,boolean)', $t$when 'garmin' then 'your Garmin'
                           else 'your tracker' end$t$, $t$else 'your tracker' end$t$),
    ('forget_tracker_data(uuid,text)', $t$if prov not in ('fitbit', 'oura', 'polar', 'garmin') then return; end if;$t$, $t$if prov not in ('fitbit', 'oura', 'polar') then return; end if;$t$)
  ) as t(fn, was, now_) loop
    d := pg_get_functiondef(to_regprocedure('public.' || c.fn));
    if position(c.was in d) > 0 then
      execute replace(d, c.was, c.now_);
    end if;
    if pg_get_functiondef(to_regprocedure('public.' || c.fn)) ~ 'garmin' then
      raise exception 'Undo 258 stopped: % still names Garmin. Nothing was changed. Ask Claude to look.', c.fn;
    end if;
  end loop;
end $$;

drop index if exists public.tracker_tokens_member;

alter table public.detected_activities drop constraint if exists detected_activities_source_check;
alter table public.detected_activities add constraint detected_activities_source_check
  check (source in ('whoop', 'apple-health', 'health-connect', 'fitbit', 'oura', 'polar'));
alter table public.health_connections drop constraint if exists health_connections_provider_check;
alter table public.health_connections add constraint health_connections_provider_check
  check (provider in ('apple-health', 'whoop', 'cronometer', 'myfitnesspal', 'fitbit', 'oura', 'polar'));
alter table public.tracker_tokens drop constraint if exists tracker_tokens_provider_check;
alter table public.tracker_tokens add constraint tracker_tokens_provider_check check (provider in ('fitbit', 'oura', 'polar'));
alter table public.tracker_pending drop constraint if exists tracker_pending_provider_check;
alter table public.tracker_pending add constraint tracker_pending_provider_check check (provider in ('fitbit', 'oura', 'polar'));

delete from public.server_settings where key = 'flag:tennis-garmin';

notify pgrst, 'reload schema';
commit;
