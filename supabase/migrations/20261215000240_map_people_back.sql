-- CourtSide · migration 20261215000240: people back on the map, each by their own fresh yes.
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece, before the new iPhone build goes to App Review
-- (the reviewer's app talks to this server). All-or-nothing: if a check fails, it stops and nothing at all
-- changes. Safe to run more than once. Undo: supabase/rollback/240_undo.sql.
--
-- Why: the owner, Dec 15: "We are going to implement back every[thing] we had and we are going to explain to apple
-- exactly why it is within policy", and "Should be as much as Snapchat. They can still have the map even under 18,
-- friends can see exact spot like Snapchat". The app (src/features/players/mapPeople.ts) shows people again only in
-- an iPhone build from 32 on (build 31, the one Apple approved with nobody on the map, never), and on the website and
-- Android once their switch is turned on. This file is the server's half:
--
--  1. Nobody is on the new map until they say yes in it. "Show me on the map" (set_map_sharing, below) is the only
--     thing that writes the new yes (user_state.map_share_v = 2, with when: map_share_at). A yes saved any other way
--     (an older app's "Who can see you on the map?", or a direct write to the settings row) clears it again
--     (guard_map_share). So every old yes, from before people came off the map or since, counts for nothing here,
--     and an old app can never put anyone on the new map.
--  2. The new map (map_people) sends you only friends who follow each other with you, who said that new yes, with a
--     spot they shared after saying it, while it lasts (the rules of map_players, migration 189 to 206: their court
--     or exact spot). Nothing shared before the yes ever comes back.
--  2b. Under 18 too (the owner, Dec 15: "friends can see exact spot like Snapchat"): a teen's friends who follow each
--     other with them see their court or exact spot, as an adult's do, still never a stranger. Behind its own switch,
--     flag:teen-exact ('on'); to put teens back to a rough area (about 1 km) for everyone at once, one line:
--       update public.server_settings set value = 'off', updated_at = now() where key = 'flag:teen-exact';
--     (check_in_on_map keeps a teen's exact spot only while it is on and they have said the new yes; map_people shows
--     a teen's exact spot only while it is on.)
--  3. Older apps keep map_players, but now get anyone else at their rough area only (they draw nobody on a map; Open
--     to hit needs no more), and the last_seen table itself is readable only by its owner (no other way round).
--  4. "Show me on the map" off takes you off every friend's map at once: your pin, exact spot and recent rough
--     squares go (as Turn off on Up to hit), Flyby's visits go (migration 130's trigger), and, each behind its own
--     switch that starts on (server_settings, below; set one to 'off' to stop it covering that):
--       map-off:court-checkins  your "I'm playing here" / Light it up check-in ends, so no court shows you;
--       map-off:alerts          the alerts friends got about where you are (Up to hit, at a court) leave their
--                               Notifications (an alert already on a lock screen cannot be called back);
--       map-off:regulars        "friends who play here" on a court's card leaves out anyone not on the map.
--  5. A friend's face at a lit court (court_right_now) is shown only for a check-in made after that friend's new yes.
--     The anonymous counts are unchanged.
--  6. The server's own switch, flag:map-people (flag_on_for: 'off', 'admins', 'on'): whether you are sent anyone
--     else on the map at all. It starts 'admins': the admins and the App Review demo accounts (listed under
--     flag-people:map-people, found below by their handles reviewdemo1 and reviewdemo2). Release day, once Apple has
--     approved the new build:
--       update public.server_settings set value = 'on', updated_at = now() where key = 'flag:map-people';
--     If anything ever goes wrong, 'off' takes everyone off every map at once, with no app update:
--       update public.server_settings set value = 'off', updated_at = now() where key = 'flag:map-people';
--
-- Left as they are: check_out_of_map, check_in_at_court, set_map_visibility, every alert, Flyby,
-- open hits, every other table and grant. Who can see whom is unchanged: friends who follow each other only, never a
-- stranger, at any age; blocking and muting as before.

begin;

-- ------------------------------------------------------------------ 0. check
-- The four functions this file replaces are exactly as migrations 206, 207 and 189 left them (the md5 of each body),
-- or already as this file makes them (a re-run), and everything it leans on is in.
do $$
declare
  bad text;
begin
  select string_agg(w.sig, ', ') into bad
    from (values
      ('public.map_players(double precision, double precision, double precision, double precision)', '16609abeec95b432a3ec6262d632bc86', 'a3e8a997caddd9b6b2d7dbd18b508bbd'),
      ('public.court_right_now(text[])', 'c462c9ff3b1e6811fbf8a53b43905c1a', 'c05ea0ed98e78b06611205fe5392f9e9'),
      ('public.court_people_you_follow(text[])', 'dd81c1b2750c4a286c4562c202fc60ae', 'e505835359acc887f5cae8c6e82b81a6'),
      ('public.check_in_on_map(double precision, double precision, text, timestamp with time zone)', 'eda7ffc3ad7de9d6696420db3be87d7b', 'd1efc1e9dafb0446172bcdc2ceff0e42')
    ) as w(sig, was, now_is)
   where not exists (select 1 from pg_proc p where p.oid = to_regprocedure(w.sig) and md5(p.prosrc) in (w.was, w.now_is));
  if bad is not null then
    raise exception 'Migration 240 stopped before changing anything: % changed since it was written. Ask Claude to look.', bad;
  end if;
  if to_regprocedure('public.map_pair_ok(uuid, uuid, text)') is null
     or to_regprocedure('public.known_adult(uuid)') is null
     or to_regprocedure('public.flag_on_for(text, uuid)') is null
     or to_regprocedure('public.follow_each_other(uuid, uuid)') is null
     or to_regprocedure('public.shows_at_court(uuid, uuid)') is null
     or to_regprocedure('public.forget_court_visits()') is null
     or to_regclass('public.server_settings') is null
     or to_regclass('public.exact_spots') is null
     or to_regclass('public.court_checkins') is null
     or to_regclass('public.notifications') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'last_seen' and column_name = 'until')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'map_answered_at')
     or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'last_seen' and policyname = 'who sees a spot')
     or not exists (select 1 from pg_trigger where tgrelid = 'public.user_state'::regclass and tgname = 'forget_court_visits' and not tgisinternal) then
    raise exception 'Migration 240 stopped before changing anything: migrations 130 and 189 to 212 have to run first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the new yes
-- map_share_v: which version of "Show me on the map" your answer (yes or no) was given to; 2 is this one. Null: never
-- answered it (a yes from before reads as never asked). map_share_at: when you last said yes to it.
alter table public.user_state add column if not exists map_share_v smallint check (map_share_v is null or map_share_v = 2);
alter table public.user_state add column if not exists map_share_at timestamptz;
comment on column public.user_state.map_share_v is
  'Migration 240: 2 when map_visibility was last set by set_map_sharing ("Show me on the map"). Any other yes clears it.';
comment on column public.user_state.map_share_at is
  'Migration 240: when you last turned "Show me on the map" on. Only spots shared (and court check-ins made) since count.';

-- Only set_map_sharing writes them (it switches courtside.map_share on for that moment). Anything else keeps them as
-- they were, and a yes saved any other way clears them, so only a yes to this version's question counts.
create or replace function public.guard_map_share()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('courtside.map_share', true), '') = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    new.map_share_v := null;
    new.map_share_at := null;
    return new;
  end if;
  new.map_share_v := old.map_share_v;
  new.map_share_at := old.map_share_at;
  if new.map_visibility is distinct from old.map_visibility and coalesce(new.map_visibility, '') in ('nearby', 'mutuals') then
    new.map_share_v := null;
    new.map_share_at := null;
  end if;
  return new;
end $$;
revoke all on function public.guard_map_share() from public, anon, authenticated;
drop trigger if exists guard_map_share on public.user_state;
create trigger guard_map_share before insert or update on public.user_state
  for each row execute function public.guard_map_share();

-- ------------------------------------------------------------------ 2. the switches
-- flag:map-people: who is sent other people on the map ('admins' until release; see the top). The map-off ones: what
-- "Show me on the map" off covers besides your pin ('on' = covers it; any other value = leaves it as before).
insert into public.server_settings (key, value) values
  ('flag:map-people', 'admins'),
  ('map-off:court-checkins', 'on'),
  ('map-off:alerts', 'on'),
  ('map-off:regulars', 'on'),
  ('flag:teen-exact', 'on')
on conflict (key) do nothing;
-- The App Review demo accounts see people as admins do while flag:map-people is 'admins' (only if both are found).
insert into public.server_settings (key, value)
  select 'flag-people:map-people', string_agg(p.id::text, ',' order by p.handle)
    from public.profiles p where lower(p.handle) in ('reviewdemo1', 'reviewdemo2')
  having count(*) = 2
on conflict (key) do nothing;

create schema if not exists private;

-- Whether "Show me on the map" off covers this (server_settings 'map-off:<what>'); with no row it does.
create or replace function private.map_off_covers(what text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.server_settings where key = 'map-off:' || what), 'on') = 'on'
$$;
revoke all on function private.map_off_covers(text) from public, anon, authenticated;

-- Whether this person has "Show me on the map" on, in this version.
create or replace function private.shares_on_map(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_state s
                 where s.user_id = u and s.map_share_v = 2 and s.map_share_at is not null and s.map_visibility in ('nearby', 'mutuals'))
$$;
revoke all on function private.shares_on_map(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. "Show me on the map"
-- On: friends who follow each other with you may see the spots you share from now on (each one still only on your own
-- tap: Up to hit, I'm playing here). Off: off every friend's map at once, and whatever else the switches above cover.
-- A teen's answer is their own, as with set_map_visibility (map_answered_at). Returns what was kept.
create or replace function public.set_map_sharing(p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  adult boolean;
  said timestamptz := now();
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_on is null then raise exception 'on?'; end if;
  if p_on and exists (select 1 from public.profiles where id = me and suspended_at is not null) then raise exception 'suspended'; end if;
  adult := public.known_adult(me);
  perform set_config('courtside.map_state', 'on', true);
  perform set_config('courtside.map_share', 'on', true);
  insert into public.user_state as us (user_id, map_visibility, map_answered_at, map_share_v, map_share_at)
    values (me, case when p_on then 'mutuals' else 'none' end, case when adult then null else said end, 2, case when p_on then said end)
  on conflict (user_id) do update set
    map_visibility = excluded.map_visibility,
    map_answered_at = case when adult then us.map_answered_at else said end,
    map_share_v = 2,
    map_share_at = excluded.map_share_at;
  perform set_config('courtside.map_share', 'off', true);
  perform set_config('courtside.map_state', 'off', true);
  if not p_on then
    -- Off every friend's map at once: the pin, the exact spot, the recent rough squares (as check_out_of_map).
    -- Flyby's visits went with the answer itself (the user_state trigger forget_court_visits, migration 130).
    delete from public.last_seen where user_id = me;
    update public.exact_spots set lat = null, lng = null, court_id = null, cells = '[]'::jsonb where user_id = me;
    if private.map_off_covers('court-checkins') then
      delete from public.court_checkins where user_id = me;
    end if;
    if private.map_off_covers('alerts') then
      delete from public.notifications where actor_id = me and kind in ('map-friend-hit', 'friend-court');
      -- (Kept, with no distance: it is sent once ever, and its row is what says it was sent.)
      update public.notifications set preview = null where actor_id = me and kind = 'map-new-player' and preview is not null;
    end if;
  end if;
  return jsonb_build_object('on', p_on, 'at', case when p_on then said end);
end $$;
revoke all on function public.set_map_sharing(boolean) from public, anon;
grant execute on function public.set_map_sharing(boolean) to authenticated, service_role;

-- ------------------------------------------------------------------ 4. the new map
CREATE OR REPLACE FUNCTION public.map_people(min_lat double precision DEFAULT NULL::double precision, min_lng double precision DEFAULT NULL::double precision, max_lat double precision DEFAULT NULL::double precision, max_lng double precision DEFAULT NULL::double precision)
 RETURNS TABLE(user_id uuid, lat double precision, lng double precision, place text, court_id text, court_name text, city text, seen_at timestamp with time zone, open_until timestamp with time zone, mutual boolean, until timestamp with time zone, here_until timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- (The box is no longer used: you and your friends come back wherever they are, nobody else.)
  -- map_players as migration 206 left it, for apps with people back on the map (migration 240), and two rules more:
  -- the server's switch (flag:map-people) says whether you are sent anyone else at all, and a friend comes back only
  -- on a yes to this version's "Show me on the map" (map_share_v 2), with a spot shared since that yes.
  with me as (select auth.uid() as id, public.flag_on_for('map-people', auth.uid()) as people),
  cand as (
    select me.id as user_id from me where me.id is not null
    union
    select f.following_id from public.follows f join me on f.follower_id = me.id
      where me.people and exists (select 1 from public.follows b where b.follower_id = f.following_id and b.following_id = me.id)
  ),
  shown as (
    select s.user_id, s.lat, s.lng, s.city, s.seen_at, s.show_activity, s.until, s.user_id = me.id as mine
    from cand c join public.last_seen s on s.user_id = c.user_id cross join me
    where me.id is not null and s.until > now() and (
      s.user_id = me.id
      or (me.people and s.visibility <> 'none' and public.map_pair_ok(me.id, s.user_id, s.visibility)
          and exists (select 1 from public.user_state us join public.exact_spots xs on xs.user_id = us.user_id
                      where us.user_id = s.user_id and us.map_share_v = 2 and us.map_visibility in ('nearby', 'mutuals')
                        and us.map_share_at is not null and xs.seen_at >= us.map_share_at)))
  ),
  placed as (
    select sh.user_id, sh.city, sh.show_activity, sh.mine, sh.until, sh.seen_at, x.seen_at as real_at,
      sh.lat as rlat, sh.lng as rlng, x.lat as xlat, x.lng as xlng,
      kc.id as kid, kc.name as kname, kc.lat as klat, kc.lng as klng, k.until as kuntil,
      c.id as cid, c.name as cname, c.lat as clat, c.lng as clng,
      case
        -- A teen's court or exact spot only while flag:teen-exact is on (migration 240); off, their rough area.
        when not sh.mine and not public.known_adult(sh.user_id) and not public.flag_on_for('teen-exact', sh.user_id) then 'approx'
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
revoke all on function public.map_people(double precision, double precision, double precision, double precision) from public, anon;
grant execute on function public.map_people(double precision, double precision, double precision, double precision) to authenticated, service_role;

-- ------------------------------------------------------------------ 5. the old map, for older apps
-- (The same columns as 206's: replaced in place.)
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
        -- Anyone else, to an app from before people came back on the map (migration 240): their rough area only, never
        -- their court or exact spot. Those apps draw nobody on a map; Open to hit needs no more. (map_people: the rest.)
        when not sh.mine then 'approx'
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

-- Nobody reads anyone else's row of last_seen directly any more (the map functions above are the only way).
alter policy "who sees a spot" on public.last_seen using (user_id = auth.uid());

-- ------------------------------------------------------------------ 6. at a court
-- (The same columns as 207's: replaced in place.)
CREATE OR REPLACE FUNCTION public.court_right_now(ids text[])
 RETURNS TABLE(court_id text, status text, status_at timestamp with time zone, playing integer, friend_ids uuid[], you_here boolean, you_until timestamp with time zone, lit_status text, lit_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select auth.uid() as id, public.known_adult(auth.uid()) as adult, public.flag_on_for('map-people', auth.uid()) as people),
  wanted as (select distinct x as id from unnest(ids[1:50]) as x where x is not null),
  here as (
    select k.court_id, k.user_id, k.created_at, p.created_at < now() - interval '7 days' as settled,
      public.follow_each_other(me.id, k.user_id) as mutual,
      -- Named (a friend's face, their name at the court) only on a yes to this version's "Show me on the map", for a
      -- check-in made since that yes, while the server's switch is on for you (migration 240). Counts are unchanged.
      coalesce(me.people and us.map_share_v = 2 and us.map_share_at is not null and k.created_at >= us.map_share_at, false) as named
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
      array_agg(here.user_id order by here.created_at desc) filter (where here.mutual and here.named) as friends
    from here where here.court_id = w.id) h on true
  where me.id is not null
$function$;
revoke all on function public.court_right_now(text[]) from public, anon;
grant execute on function public.court_right_now(text[]) to authenticated, service_role;

-- (The same columns as 189's: replaced in place.)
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
      -- Only friends who have "Show me on the map" on in this version, while the server's switch is on for you
      -- (migration 240; map-off:regulars 'off' leaves anyone who follows each other with you, as before).
      and public.flag_on_for('map-people', auth.uid())
      and (not private.map_off_covers('regulars') or private.shares_on_map(a.uid))
    group by a.cid, a.uid
  )
  select cid, (array_agg(uid order by last desc))[1:5] from people group by cid
$$;
revoke all on function public.court_people_you_follow(text[]) from public, anon;
grant execute on function public.court_people_you_follow(text[]) to authenticated, service_role;

-- ------------------------------------------------------------------ 6b. a teen's spot (flag:teen-exact)
-- (As 189 left it, but a teen who said the new yes keeps their exact spot while flag:teen-exact is on.)
create or replace function public.check_in_on_map(p_lat double precision, p_lng double precision,
                                                  p_city text default null, p_until timestamptz default null)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  st public.user_state;
  prev public.exact_spots;
  sharing boolean;
  shown boolean;
  ends timestamptz;
  stamp bigint := floor(extract(epoch from now()))::bigint;
  -- About 250 m: how far outside a recent square you may go and keep it (as mark_last_seen did).
  m_lat constant double precision := 0.00225;
  m_lng double precision;
  e record;
  b record;
  pick_i integer;
  pick_j integer;
  keep jsonb := '[]'::jsonb;
  rough record;
begin
  if me is null then raise exception 'not signed in'; end if;
  -- (NaN counts as larger than any number, so it fails these too.)
  if p_lat is null or p_lng is null or not (abs(p_lat) <= 90) or not (abs(p_lng) <= 180) then raise exception 'where?'; end if;
  if exists (select 1 from public.profiles where id = me and suspended_at is not null) then raise exception 'suspended'; end if;
  select * into st from public.user_state where user_id = me;
  -- A yes to "Can friends see your check-ins?" first; a teen's must be their own (map_answered_at).
  if coalesce(st.map_visibility, '') not in ('nearby', 'mutuals')
     or (not public.known_adult(me) and not public.minor_shares_spot(me)) then
    raise exception 'ask_first';
  end if;
  ends := least(greatest(coalesce(p_until, now() + interval '2 hours'), now() + interval '15 minutes'), now() + interval '16 hours');

  select * into prev from public.exact_spots where user_id = me for update;
  -- Exact for a known adult; for a teen too (owner, Dec 15: "friends can see exact spot like Snapchat") once they
  -- have said this version's yes, while the server's flag:teen-exact is on (migration 240). Otherwise a teen's
  -- friends see their rough area (migration 78).
  sharing := public.known_adult(me) or (public.flag_on_for('teen-exact', me) and private.shares_on_map(me));
  shown := coalesce(st.show_activity, true);
  m_lng := m_lat / greatest(cos(radians(p_lat)), 0.2);
  -- The rough square, as mark_last_seen chose it: a recent one you are in or near, else the one you are in now.
  for e in
    select (x->>'i')::integer as i, (x->>'j')::integer as j, (x->>'t')::bigint as t
    from jsonb_array_elements(coalesce(prev.cells, '[]'::jsonb)) with ordinality as a(x, n)
    order by n
  loop
    continue when e.t is null or e.t < stamp - 30 * 86400;
    if pick_i is null then
      select * into b from public.map_cell_box(me, e.i, e.j);
      if p_lat between b.lat0 - m_lat and b.lat1 + m_lat and p_lng between b.lng0 - m_lng and b.lng1 + m_lng then
        pick_i := e.i; pick_j := e.j;
        continue;
      end if;
    end if;
    if jsonb_array_length(keep) < 7 then keep := keep || jsonb_build_array(jsonb_build_object('i', e.i, 'j', e.j, 't', e.t)); end if;
  end loop;
  if pick_i is null then select c.ci, c.cj into pick_i, pick_j from public.map_cell(me, p_lat, p_lng) c; end if;
  keep := jsonb_build_array(jsonb_build_object('i', pick_i, 'j', pick_j, 't', stamp)) || keep;
  select * into rough from public.map_rough(me, pick_i, pick_j, (now() at time zone 'utc')::date);

  insert into public.exact_spots (user_id, lat, lng, court_id, seen_at, cells)
  values (me,
    case when sharing then round(p_lat::numeric, 4)::double precision end,
    case when sharing then round(p_lng::numeric, 4)::double precision end,
    case when sharing then public.court_at(p_lat, p_lng) end,
    now(), keep)
  on conflict (user_id) do update
    set lat = excluded.lat, lng = excluded.lng, court_id = excluded.court_id, seen_at = excluded.seen_at, cells = excluded.cells;
  insert into public.last_seen (user_id, lat, lng, city, seen_at, show_activity, visibility, until)
  values (me, rough.lat, rough.lng, left(nullif(btrim(p_city), ''), 80),
    case when shown then now() else public.coarse_day(now()) end, shown, st.map_visibility, ends)
  on conflict (user_id) do update
    set lat = excluded.lat, lng = excluded.lng, city = excluded.city, seen_at = excluded.seen_at,
        show_activity = excluded.show_activity, visibility = excluded.visibility, until = excluded.until;
  return ends;
end $$;
revoke all on function public.check_in_on_map(double precision, double precision, text, timestamp with time zone) from public, anon;
grant execute on function public.check_in_on_map(double precision, double precision, text, timestamp with time zone) to authenticated, service_role;

-- ------------------------------------------------------------------ 7. check again
do $$
declare
  bad text;
begin
  select string_agg(w.sig, ', ') into bad
    from (values
      ('public.map_players(double precision, double precision, double precision, double precision)', 'a3e8a997caddd9b6b2d7dbd18b508bbd'),
      ('public.map_people(double precision, double precision, double precision, double precision)', 'b2fcbf8bab737fdc4bdf19a23c7be23c'),
      ('public.court_right_now(text[])', 'c05ea0ed98e78b06611205fe5392f9e9'),
      ('public.court_people_you_follow(text[])', 'e505835359acc887f5cae8c6e82b81a6'),
      ('public.check_in_on_map(double precision, double precision, text, timestamp with time zone)', 'd1efc1e9dafb0446172bcdc2ceff0e42')
    ) as w(sig, m)
   where not exists (select 1 from pg_proc p where p.oid = to_regprocedure(w.sig) and md5(p.prosrc) = w.m and p.prosecdef);
  if bad is not null then
    raise exception 'Migration 240 stopped: % did not come out as written. Nothing changed.', bad;
  end if;
  if not has_function_privilege('authenticated', 'public.set_map_sharing(boolean)', 'execute')
     or has_function_privilege('anon', 'public.set_map_sharing(boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.map_people(double precision, double precision, double precision, double precision)', 'execute')
     or has_function_privilege('anon', 'public.map_people(double precision, double precision, double precision, double precision)', 'execute')
     or has_function_privilege('anon', 'public.map_players(double precision, double precision, double precision, double precision)', 'execute')
     or has_function_privilege('anon', 'public.court_right_now(text[])', 'execute')
     or has_function_privilege('anon', 'public.court_people_you_follow(text[])', 'execute')
     or has_function_privilege('anon', 'public.check_in_on_map(double precision, double precision, text, timestamp with time zone)', 'execute')
     or not has_function_privilege('authenticated', 'public.check_in_on_map(double precision, double precision, text, timestamp with time zone)', 'execute')
     or has_function_privilege('authenticated', 'private.map_off_covers(text)', 'execute')
     or has_function_privilege('authenticated', 'private.shares_on_map(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.guard_map_share()', 'execute') then
    raise exception 'Migration 240 stopped: who may call the functions came out wrong. Nothing changed.';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.user_state'::regclass and tgname = 'guard_map_share' and not tgisinternal)
     or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'last_seen' and policyname = 'who sees a spot'
                    and replace(qual, ' ', '') = '(user_id=auth.uid())')
     or (select value from public.server_settings where key = 'flag:map-people') is null
     or (select value from public.server_settings where key = 'flag:teen-exact') is null then
    raise exception 'Migration 240 stopped: the settings guard, the last_seen rule or the switch came out wrong. Nothing changed.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- Read-only, to look afterwards:
-- select key, value from public.server_settings where key like 'flag%map-people' or key = 'flag:teen-exact' or key like 'map-off:%';
-- select count(*) filter (where map_share_v = 2 and map_visibility = 'mutuals') as sharing from public.user_state;
