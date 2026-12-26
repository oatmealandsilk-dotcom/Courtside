-- Undo 266: hit_when goes back to migration 187's, so an Anytime hit reads "at 11:59 PM" in alerts.
create or replace function public.hit_when(starts timestamptz, place jsonb)
returns text language plpgsql stable as $$
declare
  -- flexible_hits_187: the point from hit_point (a court's spot, else a flexible hit's rough area).
  lat double precision := (public.hit_point(place)).p_lat;
  lng double precision := (public.hit_point(place)).p_lng;
  tz text;
  d date;
  today date;
begin
  tz := case
    when lng is null then 'America/New_York'
    when lat < 23 and lng < -154 then 'Pacific/Honolulu'
    when lat > 51 and lng < -129 then 'America/Anchorage'
    when lng >= -87.5 then 'America/New_York'
    when lng >= -101.5 then 'America/Chicago'
    when lng >= -114.5 then 'America/Denver'
    else 'America/Los_Angeles' end;
  d := (starts at time zone tz)::date;
  today := (now() at time zone tz)::date;
  return case when d = today then 'today' when d = today + 1 then 'tomorrow' else to_char(starts at time zone tz, 'FMDay') end
    || ' at ' || to_char(starts at time zone tz, 'FMHH12:MI AM');
end $$;
