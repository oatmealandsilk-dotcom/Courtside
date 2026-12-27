-- 266: a hit set for "Anytime" reads that way in alerts (Dec 25, owner: "Schedule a hit could also be able to do a day at
-- anytime").
--
-- In plain words: the app saves an Anytime hit's start as the last second of its day (23:59:59); every other start is on a
-- whole minute. Until this runs, alerts about one say "Saturday at 11:59 PM"; after it they say "Saturday anytime".
-- Only the words change: no table, no rule and no saved hit is touched.
-- hit_when is as migration 187 left it, with the one new case. Its day is read twelve hours before that last second, so a
-- court in another time zone than the poster's phone still gets the right day.
-- Undo: supabase/rollback/266_undo.sql.

do $$
begin
  if to_regprocedure('public.hit_when(timestamp with time zone, jsonb)') is null or to_regprocedure('public.hit_point(jsonb)') is null then
    raise exception 'Migration 266 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

create or replace function public.hit_when(starts timestamptz, place jsonb)
returns text language plpgsql stable as $$
declare
  -- flexible_hits_187: the point from hit_point (a court's spot, else a flexible hit's rough area).
  lat double precision := (public.hit_point(place)).p_lat;
  lng double precision := (public.hit_point(place)).p_lng;
  tz text;
  d date;
  today date;
  -- hit_anytime_266: saved on the day's last second, so its seconds say it.
  anytime boolean := extract(second from starts)::int = 59;
begin
  tz := case
    when lng is null then 'America/New_York'
    when lat < 23 and lng < -154 then 'Pacific/Honolulu'
    when lat > 51 and lng < -129 then 'America/Anchorage'
    when lng >= -87.5 then 'America/New_York'
    when lng >= -101.5 then 'America/Chicago'
    when lng >= -114.5 then 'America/Denver'
    else 'America/Los_Angeles' end;
  d := ((starts - case when anytime then interval '12 hours' else interval '0' end) at time zone tz)::date;
  today := (now() at time zone tz)::date;
  return case when d = today then 'today' when d = today + 1 then 'tomorrow' else to_char(d, 'FMDay') end
    || case when anytime then ' anytime' else ' at ' || to_char(starts at time zone tz, 'FMHH12:MI AM') end;
end $$;
