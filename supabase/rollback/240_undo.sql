-- CourtSide · undo of migration 20261215000240: the server as migrations 206, 207 and 189 left it.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run more than once.
-- What it does: map_players, court_right_now and court_people_you_follow come back exactly as before; map_people,
-- set_map_sharing, the settings guard, the two helpers, the switches and the two settings columns go (everyone's
-- "Show me on the map" answer with them); the last_seen read rule is as migration 109 left it.
-- An app with people on the map then shows only you (map_people is gone) and cannot turn sharing on: nobody is
-- shown to anyone. To stop showing people without undoing anything, set flag:map-people to 'off' instead.

begin;

do $$
begin
  if not exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.map_players(double precision, double precision, double precision, double precision)') and md5(p.prosrc) in ('a3e8a997caddd9b6b2d7dbd18b508bbd', '16609abeec95b432a3ec6262d632bc86'))
     or not exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.court_right_now(text[])') and md5(p.prosrc) in ('c05ea0ed98e78b06611205fe5392f9e9', 'c462c9ff3b1e6811fbf8a53b43905c1a'))
     or not exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.court_people_you_follow(text[])') and md5(p.prosrc) in ('e505835359acc887f5cae8c6e82b81a6', 'dd81c1b2750c4a286c4562c202fc60ae')) then
    raise exception 'Undo 240 stopped before changing anything: a function changed since migration 240. Ask Claude to look.';
  end if;
end $$;

CREATE OR REPLACE FUNCTION public.map_players(min_lat double precision DEFAULT NULL::double precision, min_lng double precision DEFAULT NULL::double precision, max_lat double precision DEFAULT NULL::double precision, max_lng double precision DEFAULT NULL::double precision)
 RETURNS TABLE(user_id uuid, lat double precision, lng double precision, place text, court_id text, court_name text, city text, seen_at timestamp with time zone, open_until timestamp with time zone, mutual boolean, until timestamp with time zone, here_until timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- (The box is no longer used: you and your friends come back wherever they are, nobody else.)
  with me as (select auth.uid() as id),
  cand as (
    select me.id as user_id from me where me.id is not null
    union
    select f.following_id from public.follows f join me on f.follower_id = me.id
      where exists (select 1 from public.follows b where b.follower_id = f.following_id and b.following_id = me.id)
  ),
  shown as (
    select s.user_id, s.lat, s.lng, s.city, s.seen_at, s.show_activity, s.until, s.user_id = me.id as mine
    from cand c join public.last_seen s on s.user_id = c.user_id cross join me
    where me.id is not null and s.until > now() and (
      s.user_id = me.id
      or (s.visibility <> 'none' and public.map_pair_ok(me.id, s.user_id, s.visibility)))
  ),
  placed as (
    select sh.user_id, sh.city, sh.show_activity, sh.mine, sh.until, sh.seen_at, x.seen_at as real_at,
      sh.lat as rlat, sh.lng as rlng, x.lat as xlat, x.lng as xlng,
      kc.id as kid, kc.name as kname, kc.lat as klat, kc.lng as klng, k.until as kuntil,
      c.id as cid, c.name as cname, c.lat as clat, c.lng as clng,
      case
        when x.lat is null then 'approx'
        -- Their spot as fresh as the check-in is long: 2 hours, or up to 4 when they chose longer (migration 204).
        when kc.id is not null and x.seen_at > now() - greatest(interval '2 hours', k.until - k.created_at)
             and public.km_between(x.lat, x.lng, kc.lat, kc.lng) <= (
               -- A big place reaches further (migration 206): over 4 courts, 0.15 mi and 0.01 mi more for each
               -- court past 4, at most 0.35 mi (the app's atCourtMiles); up to 4 courts, 150 m as before. Its
               -- courts: same-named ones within 800 m (an unnamed court: any within 250 m).
               select case when count(*) > 4 then least(0.35, 0.15 + 0.01 * (count(*) - 4)) * 1.609344 else 0.15 end
               from public.courts o
               where o.lat between kc.lat - 0.008 and kc.lat + 0.008
                 and o.lng between kc.lng - 0.008 / greatest(cos(radians(kc.lat)), 0.2) and kc.lng + 0.008 / greatest(cos(radians(kc.lat)), 0.2)
                 and case when kc.name is null then public.km_between(o.lat, o.lng, kc.lat, kc.lng) <= 0.25
                          else o.name = kc.name and public.km_between(o.lat, o.lng, kc.lat, kc.lng) <= 0.8 end) then 'checkin'
        when c.id is not null then 'court'
        else 'exact'
      end as how
    from shown sh
    left join public.exact_spots x on x.user_id = sh.user_id
    left join public.court_checkins k on k.user_id = sh.user_id and k.until > now()
    left join public.courts kc on kc.id = k.court_id and kc.access <> 'private'
    left join public.courts c on c.id = x.court_id and c.access in ('public', 'pay')
  ),
  pos as (
    select pl.user_id, pl.mine, pl.until, pl.city,
      case pl.how when 'checkin' then pl.klat when 'court' then pl.clat when 'exact' then pl.xlat else pl.rlat end as lat,
      case pl.how when 'checkin' then pl.klng when 'court' then pl.clng when 'exact' then pl.xlng else pl.rlng end as lng,
      case pl.how when 'checkin' then 'court' when 'court' then 'court' when 'exact' then 'exact' else 'approx' end as place,
      case pl.how when 'checkin' then pl.kid when 'court' then pl.cid end as court_id,
      case pl.how when 'checkin' then pl.kname when 'court' then pl.cname end as court_name,
      case when pl.mine then coalesce(pl.real_at, pl.seen_at) when pl.show_activity then pl.seen_at end as seen_at,
      -- Playing at the court until then ("here till 6:30pm"), as they chose it (migration 204).
      case when pl.how = 'checkin' then pl.kuntil end as here_until
    from placed pl
  )
  select o.user_id, o.lat, o.lng, o.place, o.court_id, o.court_name, o.city, o.seen_at,
    case when greatest(p.open_to_hit_until, us.open_to_hit_until) > now() then greatest(p.open_to_hit_until, us.open_to_hit_until) end,
    not o.mine,
    case when o.mine then o.until end,
    o.here_until
  from pos o join public.profiles p on p.id = o.user_id
  left join public.user_state us on us.user_id = o.user_id
  -- (Those who hide their activity status come last, so the order cannot tell when they were seen.)
  order by o.mine desc, o.seen_at desc nulls last, o.user_id
  limit 2000
$function$;
revoke all on function public.map_players(double precision, double precision, double precision, double precision) from public, anon;
grant execute on function public.map_players(double precision, double precision, double precision, double precision) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.court_right_now(ids text[])
 RETURNS TABLE(court_id text, status text, status_at timestamp with time zone, playing integer, friend_ids uuid[], you_here boolean, you_until timestamp with time zone, lit_status text, lit_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select auth.uid() as id, public.known_adult(auth.uid()) as adult),
  wanted as (select distinct x as id from unnest(ids[1:50]) as x where x is not null),
  here as (
    select k.court_id, k.user_id, k.created_at, p.created_at < now() - interval '7 days' as settled,
      public.follow_each_other(me.id, k.user_id) as mutual
    from public.court_checkins k
    join public.profiles p on p.id = k.user_id
    left join public.user_state us on us.user_id = k.user_id
    cross join me
    where k.court_id in (select id from wanted) and k.until > now() and k.user_id <> me.id
      and public.known_adult(k.user_id)
      -- Only someone who said yes to "Who can see you on the map?" counts (migration 191); no answer is not a yes.
      and us.map_visibility in ('nearby', 'mutuals')
      and not public.is_blocked_between(me.id, k.user_id)
  )
  select w.id, st.status, st.created_at,
    case when me.adult and coalesce(h.settled, 0) >= 2 then h.n else 0 end,
    case when me.adult then coalesce(h.friends, '{}'::uuid[]) else '{}'::uuid[] end,
    exists (select 1 from public.court_checkins k where k.user_id = me.id and k.court_id = w.id and k.until > now()),
    -- When yours there ends, so "You're here · till 6:30pm" survives the app reopening (migration 204).
    (select k.until from public.court_checkins k where k.user_id = me.id and k.court_id = w.id and k.until > now()),
    -- The latest answer given AT the court (migration 207): only this lights it up on the map, and only while the
    -- latest answer of all still says Busy or Full: a calmer one (Free, Wet, Locked) from anyone turns it off.
    case when st.status in ('wait', 'full') then lt.status end, case when st.status in ('wait', 'full') then lt.created_at end
  from wanted w cross join me
  left join lateral (
    select s.status, s.created_at from public.court_status s
    where s.court_id = w.id and s.created_at > now() - interval '90 minutes'
    order by s.created_at desc limit 1) st on true
  left join lateral (
    select s.status, s.created_at from public.court_status s
    where s.court_id = w.id and s.at_court and s.created_at > now() - interval '90 minutes'
    order by s.created_at desc limit 1) lt on true
  left join lateral (
    select count(*)::int as n, (count(*) filter (where here.settled))::int as settled,
      array_agg(here.user_id order by here.created_at desc) filter (where here.mutual) as friends
    from here where here.court_id = w.id) h on true
  where me.id is not null
$function$;
revoke all on function public.court_right_now(text[]) from public, anon;
grant execute on function public.court_right_now(text[]) to authenticated, service_role;

create or replace function public.court_people_you_follow(ids text[])
returns table(court_id text, user_ids uuid[])
language sql stable security definer set search_path = public as $$
  with wanted as (select distinct x as id from unnest(ids[1:50]) as x where x is not null),
  acts as (
    select p.court_id as cid, p.author_id as uid, p.created_at as at from public.posts p
    where p.court_id in (select id from wanted) and p.created_at > now() - interval '90 days' and not p.archived and p.removed_at is null
    union all
    select h.place->>'id', h.author_id, h.created_at from public.hit_requests h
    where h.place->>'id' in (select id from wanted) and h.created_at > now() - interval '90 days' and not h.cancelled
      and (h.audience = 'everyone' or public.hit_reaches(auth.uid(), h.id))
    union all
    select h.place->>'id', j.user_id, j.created_at from public.hit_joins j join public.hit_requests h on h.id = j.hit_id
    where h.place->>'id' in (select id from wanted) and j.created_at > now() - interval '90 days' and not h.cancelled
      and (h.audience = 'everyone' or public.hit_reaches(auth.uid(), h.id))
  ), people as (
    select a.cid, a.uid, max(a.at) as last from acts a
    where a.uid <> auth.uid()
      and public.follow_each_other(auth.uid(), a.uid)
      and public.shows_at_court(auth.uid(), a.uid)
    group by a.cid, a.uid
  )
  select cid, (array_agg(uid order by last desc))[1:5] from people group by cid
$$;
revoke all on function public.court_people_you_follow(text[]) from public, anon;
grant execute on function public.court_people_you_follow(text[]) to authenticated, service_role;

alter policy "who sees a spot" on public.last_seen
  using ((user_id = auth.uid()) or private.spot_shown_to_you(user_id));

drop function if exists public.map_people(double precision, double precision, double precision, double precision);
drop function if exists public.set_map_sharing(boolean);
drop function if exists private.shares_on_map(uuid);
drop function if exists private.map_off_covers(text);
drop trigger if exists guard_map_share on public.user_state;
drop function if exists public.guard_map_share();
alter table public.user_state drop column if exists map_share_v;
alter table public.user_state drop column if exists map_share_at;
delete from public.server_settings
 where key in ('flag:map-people', 'flag-people:map-people', 'map-off:court-checkins', 'map-off:alerts', 'map-off:regulars');

do $$
begin
  if md5((select prosrc from pg_proc where oid = to_regprocedure('public.map_players(double precision, double precision, double precision, double precision)'))) is distinct from '16609abeec95b432a3ec6262d632bc86'
     or md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_right_now(text[])'))) is distinct from 'c462c9ff3b1e6811fbf8a53b43905c1a'
     or md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_people_you_follow(text[])'))) is distinct from 'dd81c1b2750c4a286c4562c202fc60ae'
     or to_regprocedure('public.map_people(double precision, double precision, double precision, double precision)') is not null
     or to_regprocedure('public.set_map_sharing(boolean)') is not null then
    raise exception 'Undo 240 did not come out as written. Nothing changed.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
