-- 269: lit courts seen from far away (Dec 26, owner, with the map zoomed out from Detroit to Savannah: "Should be able to
-- see lit courts from this far away"). NOT RUN YET: needs the owner's OK.
--
-- In plain words: the app only knew about the courts within a few miles of where the map last rested, so a court glowing
-- in another town was never asked about. This adds one question: "which courts are lit in this part of the map?"
--   * Lit means what it already means: someone playing there now (green), or played on in the last days (gold).
--   * It decides nothing itself about who may see what. It finds courts with something recent, then keeps only those that
--     court_right_now and court_played_today, as they are, say something about to the person asking.
--   * It says only which courts, never who or how many.
--   * The 200 courts with the latest activity at most.
--
-- Only adds one function; older app versions never call it, and the app works without it (it then finds the courts with a
-- post or an open hit, but not those lit only by a logged session or by people there now). Safe to run more than once.
-- Undo: supabase/rollback/269_undo.sql.

begin;

do $$
begin
  if to_regprocedure('public.court_right_now(text[])') is null
     or to_regprocedure('public.court_played_today(text[], timestamptz)') is null
     or to_regclass('public.court_arrivals') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'practice_sessions' and column_name = 'lights_court') then
    raise exception 'Migration 269 stopped before changing anything: it needs 207, 257 and 260 first.';
  end if;
end $$;

create or replace function public.lit_courts_in(min_lat double precision, min_lng double precision, max_lat double precision, max_lng double precision, since timestamptz)
returns table (court_id text, name text, lat double precision, lng double precision, lit boolean, surface text, access text)
language sql stable security definer set search_path = public as $$
  with day as (select greatest(coalesce(since, now() - interval '24 hours'), now() - interval '194 hours') as t),
  act as (
    select p.court_id as cid, p.created_at as at from public.posts p, day
    where p.court_id is not null and p.created_at >= day.t and not p.archived and p.removed_at is null
    union all
    select h.place->>'id', h.starts_at from public.hit_requests h, day
    where h.place ? 'id' and h.starts_at >= day.t and h.starts_at <= now() and not h.cancelled
    union all
    select s.court_id, s.day::timestamptz from public.practice_sessions s, day
    where s.lights_court and s.court_id is not null and s.day >= (day.t - interval '1 day')::date
    union all
    select k.court_id, now() from public.court_checkins k where k.until > now()
    union all
    select a.court_id, now() from public.court_arrivals a where a.arrived_at > now() - interval '4 hours'
    union all
    select s.court_id, now() from public.court_status s where s.at_court and s.created_at > now() - interval '90 minutes'
  ), near as (
    select c.id, row_number() over (order by max(act.at) desc, c.id) as n
    from act join public.courts c on c.id = act.cid
    where auth.uid() is not null
      and c.lat between least(min_lat, max_lat) and greatest(min_lat, max_lat)
      and c.lng between least(min_lng, max_lng) and greatest(min_lng, max_lng)
    group by c.id
  ), fifty as (
    -- The two functions below take 50 courts at a time.
    select array_agg(id) as ids from near where n <= 200 group by (n - 1) / 50
  ), seen as (
    select t.court_id as cid from fifty f cross join lateral public.court_played_today(f.ids, since) t
    union
    select r.court_id from fifty f cross join lateral public.court_right_now(f.ids) r
    where r.playing > 0 or r.you_here or r.lit_status is not null or cardinality(r.friend_ids) > 0
  )
  select c.id, c.name, c.lat, c.lng, c.lit, c.surface, c.access::text
  from seen join public.courts c on c.id = seen.cid
$$;
revoke all on function public.lit_courts_in(double precision, double precision, double precision, double precision, timestamptz) from public, anon;
grant execute on function public.lit_courts_in(double precision, double precision, double precision, double precision, timestamptz) to authenticated;

notify pgrst, 'reload schema';

commit;
