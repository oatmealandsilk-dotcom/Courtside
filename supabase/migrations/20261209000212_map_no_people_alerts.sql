-- CourtSide · migration 20261209000212: no phone alert promises a person on the map.
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece. All-or-nothing:
-- if a check fails, it stops and nothing at all changes. Safe to run more than
-- once. Undo: supabase/rollback/212_undo.sql.
--
-- Why: Apple rejected build 29 on Dec 4 under 5.1.2(i) (people's locations on a
-- map). The owner, Dec 6: "I requested a call, we can take off some stuff on the
-- map for now then". The app's switch MAP_PEOPLE (src/features/players/mapPeople.ts)
-- is 'off': nobody else is ever drawn on a map. Three phone alerts still said so,
-- and two opened the map aimed at a friend:
--   * "Robert (you follow) is up for a hit today" (tell_followers_up_for_hit):
--       "2 mi from you. See them on the map."  ->  "2 mi from you. Say hi."
--       opened /map?user=…&lat=…&lng=…        ->  opens their profile (/user/…)
--   * "A friend new to CourtSide checked in" (tell_adults_new_player):
--       "2 mi from you. Say hi on the map."    ->  "2 mi from you. Say hi."
--       opened the map on their exact spot     ->  opens their profile
--   * "Robert is playing at Rowena Courts" (tell_friends_at_court):
--       "Till 6pm. See them on the map." / "Playing now. See them on the map."
--                                               ->  "Till 6pm." / "Playing now."
--       opened the map on that court           ->  opens the (newest) friend's profile
-- Nothing else changes: who hears, when, how often, every switch, the titles,
-- the rows in Notifications (the app opens those on the profile already).
-- Ship order: any order (the app already handles both kinds of link).

begin;

-- ------------------------------------------------------------------ 0. check
do $$
begin
  if md5((select prosrc from pg_proc where oid = to_regprocedure('public.tell_followers_up_for_hit()'))) not in ('b72440b06c45afe6dd3ea4667796798a', '077e283aa437192630c2e37557a5f568') then
    raise exception 'Migration 212 stopped before changing anything: tell_followers_up_for_hit is not as the earlier migrations left it. Ask Claude to look.';
  end if;
  if md5((select prosrc from pg_proc where oid = to_regprocedure('public.tell_adults_new_player()'))) not in ('7e44fe562f1092d35c40219e4484612e', 'f8925c5099a208f73cef22fd2321250c') then
    raise exception 'Migration 212 stopped before changing anything: tell_adults_new_player is not as the earlier migrations left it. Ask Claude to look.';
  end if;
  if md5((select prosrc from pg_proc where oid = to_regprocedure('public.tell_friends_at_court()'))) not in ('b9f34f584d4adb12eec686dc5d4aa969', 'd9f37eee669d62e576505ee956eb453c') then
    raise exception 'Migration 212 stopped before changing anything: tell_friends_at_court is not as the earlier migrations left it. Ask Claude to look.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the three alerts
create or replace function public.tell_followers_up_for_hit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  spot public.last_seen;
  who text;
  r record;
  sent boolean := false;
  src text := 'up:' || current_date;
begin
  if new.open_to_hit_until is null or new.open_to_hit_until <= now() then return new; end if;
  if old.open_to_hit_until is not null and old.open_to_hit_until > now() then return new; end if;
  if not public.known_adult(new.id) then return new; end if;
  select * into spot from public.last_seen where user_id = new.id;
  if spot.user_id is null then return new; end if;
  if not public.fanout_allowed(new.id, src) then return new; end if;
  who := coalesce(nullif(new.name, ''), new.handle);
  begin
    for r in
      select x.id, x.km from (
        select f.follower_id as id, public.km_between(spot.lat, spot.lng, s.lat, s.lng) as km
        from public.follows f
        join public.last_seen s on s.user_id = f.follower_id and s.seen_at > now() - interval '30 days'
        where f.following_id = new.id and public.km_between(spot.lat, spot.lng, s.lat, s.lng) <= 50
          and public.known_adult(f.follower_id)
          and public.spot_shown_to(f.follower_id, new.id)
        order by 2 limit 200) x
      order by x.id
    loop
      if public.send_map_alert(r.id, new.id, 'map-friend-hit', new.id::text, 'profile',
        public.miles_text(r.km) || ' from you',
        who || ' (you follow) is up for a hit today',
        public.miles_text(r.km) || ' from you. Say hi.',
        '/user/' || new.id) then sent := true; end if;
    end loop;
    if sent then perform public.note_fanout(new.id, src); end if;
  exception when others then
    raise warning 'map alerts for open-to-hit %: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.tell_followers_up_for_hit() from public, anon, authenticated;

create or replace function public.tell_adults_new_player()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  joined timestamptz;
  r record;
begin
  if not public.known_adult(new.user_id) then return new; end if;
  select created_at into joined from public.profiles where id = new.user_id;
  if joined is null or joined < now() - interval '14 days' then return new; end if;
  if exists (select 1 from public.notifications where actor_id = new.user_id and kind = 'map-new-player') then return new; end if;
  begin
    for r in
      select x.id, x.km from (
        select s.user_id as id, public.km_between(new.lat, new.lng, s.lat, s.lng) as km
        from public.last_seen s
        where s.user_id <> new.user_id and s.seen_at > now() - interval '30 days' and s.until > now()
          and public.known_adult(s.user_id)
          and public.km_between(new.lat, new.lng, s.lat, s.lng) <= 50
          and not exists (select 1 from public.notifications n where n.user_id = s.user_id and n.actor_id = new.user_id and n.kind = 'joined')
          and public.spot_shown_to(s.user_id, new.user_id)
          -- (201) Friends only: they follow each other.
          and public.follow_each_other(s.user_id, new.user_id)
        order by 2 limit 50) x
      order by x.id
    loop
      perform public.send_map_alert(r.id, new.user_id, 'map-new-player', new.user_id::text, 'profile',
        public.miles_text(r.km) || ' from you',
        'A friend new to CourtSide checked in',
        public.miles_text(r.km) || ' from you. Say hi.',
        '/user/' || new.user_id);
    end loop;
  exception when others then
    raise warning 'map alerts for new player %: %', new.user_id, sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.tell_adults_new_player() from public, anon, authenticated;

create or replace function public.tell_friends_at_court()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  actor uuid := new.user_id;
  c public.courts;
  who text;
  place text;
  href text;
  r record;
  zone text;
  till text;
  others uuid[];
  other_name text;
  nid uuid;
  title text;
  body text;
  sent boolean := false;
begin
  -- A new check-in, or a move to another court. The same court while the check-in there is still running
  -- (a longer stay, "I'm playing here" tapped again) says nothing.
  if tg_op = 'UPDATE' and old.court_id = new.court_id and old.until > now() then return null; end if;
  if new.until <= now() then return null; end if;
  if not public.known_adult(actor) or public.is_suspended(actor) then return null; end if;
  -- The same session at the same court tells friends once: nothing within 2 hours of the last alert for it
  -- (a re-tap after "I'm done", a check-in replacing one that just ran out). A new session later sends again.
  if exists (select 1 from public.friend_court_sends s where s.actor_id = actor and s.court_id = new.court_id
             and s.sent_at > now() - interval '2 hours') then
    return null;
  end if;
  select * into c from public.courts where id = new.court_id;
  if c.id is null or c.access = 'private' then return null; end if;
  select coalesce(nullif(btrim(p.name), ''), p.handle) into who from public.profiles p where p.id = actor;
  who := coalesce(nullif(who, ''), 'A friend');
  place := coalesce(nullif(btrim(c.name), ''), 'a court');
  href := '/user/' || actor;
  begin
    for r in
      select x.id from (
        select f.follower_id as id, public.km_between(c.lat, c.lng, s.lat, s.lng) as km
        from public.follows f
        join public.last_seen s on s.user_id = f.follower_id and s.seen_at > now() - interval '30 days'
        where f.following_id = actor and f.follower_id <> actor
          and public.km_between(c.lat, c.lng, s.lat, s.lng) <= 50
          and public.follow_each_other(f.follower_id, actor)
          and public.spot_shown_to(f.follower_id, actor)
        order by 2 limit 200) x
      order by x.id
    loop
      continue when public.is_blocked_between(r.id, actor);
      continue when exists (select 1 from public.user_state us where us.user_id = r.id
                            and (us.push_map_friends is false
                                 or actor::text = any (coalesce(us.blocked_ids, '{}'))
                                 or actor::text = any (coalesce(us.muted_ids, '{}'))));
      continue when exists (select 1 from public.user_state us where us.user_id = actor and r.id::text = any (coalesce(us.blocked_ids, '{}')));
      -- Not known to be an adult: only when their own map already shows you on this court.
      continue when not public.known_adult(r.id) and not exists (
        select 1 from public.exact_spots xs where xs.user_id = actor
          and xs.seen_at > now() - greatest(interval '2 hours', new.until - new.created_at)
          and public.km_between(xs.lat, xs.lng, c.lat, c.lng) <= 0.15);
      -- Up to hit at a court: "is up for a hit today" went a moment ago; not this one too.
      continue when exists (select 1 from public.notifications n where n.user_id = r.id and n.actor_id = actor
                            and n.kind = 'map-friend-hit' and n.created_at > now() - interval '10 minutes');
      begin
        -- Other friends this person was told about at this court in the last hour, still playing there.
        select coalesce(array_agg(y.actor_id order by y.at desc), '{}') into others from (
          select n.actor_id, max(n.created_at) as at
          from public.notifications n
          join public.court_checkins k on k.user_id = n.actor_id and k.court_id = c.id and k.until > now()
          where n.user_id = r.id and n.kind = 'friend-court' and n.target_id = c.id and n.actor_id <> actor
            and n.created_at > now() - interval '60 minutes'
            and not public.is_blocked_between(r.id, n.actor_id)
            and public.spot_shown_to(r.id, n.actor_id)
            -- (Not known to be an adult: only friends their map still shows on this court, as above.)
            and (public.known_adult(r.id) or exists (
              select 1 from public.exact_spots xs where xs.user_id = n.actor_id
                and xs.seen_at > now() - greatest(interval '2 hours', k.until - k.created_at)
                and public.km_between(xs.lat, xs.lng, c.lat, c.lng) <= 0.15))
          group by n.actor_id) y;
        nid := null;
        insert into public.notifications (user_id, actor_id, kind, target_id, target_kind, preview)
          values (r.id, actor, 'friend-court', c.id, 'court', left(place, 80))
          returning id into nid;
        -- Not filed (a check on notifications turned it away): no phone alert either.
        continue when nid is null;
        if cardinality(others) = 0 then
          title := who || ' is playing at ' || place;
          select us.tz into zone from public.user_state us where us.user_id = r.id;
          till := null;
          if zone is not null then
            begin
              till := replace(to_char(new.until at time zone zone, 'FMHH12:MIam'), ':00', '');
            exception when others then
              till := null;
            end;
          end if;
          body := case when till is not null then 'Till ' || till || '.' else 'Playing now.' end;
        else
          select coalesce(nullif(btrim(p.name), ''), p.handle) into other_name from public.profiles p where p.id = others[1];
          other_name := coalesce(nullif(other_name, ''), 'a friend');
          title := case when cardinality(others) = 1 then who || ' and ' || other_name
                        else who || ', ' || other_name || ' and ' || (cardinality(others) - 1)
                             || case when cardinality(others) - 1 = 1 then ' other' else ' others' end
                   end || ' are playing at ' || place;
          body := 'Playing now.';
        end if;
        perform public.send_push_grouped(r.id, title, body, href, 'friend-court-' || c.id);
        sent := true;
      exception when others then
        raise warning 'friend court alert % to %: %', actor, r.id, sqlerrm;
      end;
    end loop;
    if sent then
      insert into public.friend_court_sends as s (actor_id, court_id, sent_at) values (actor, c.id, now())
        on conflict (actor_id, court_id) do update set sent_at = excluded.sent_at;
      delete from public.friend_court_sends where actor_id = actor and sent_at < now() - interval '2 days';
    end if;
  exception when others then
    raise warning 'friend court alerts for %: %', actor, sqlerrm;
  end;
  return null;
exception when others then
  -- Never stops the check-in that set it off.
  raise warning 'friend court alerts for %: %', new.user_id, sqlerrm;
  return null;
end $$;
revoke all on function public.tell_friends_at_court() from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. afterwards
do $$
begin
  if md5((select prosrc from pg_proc where oid = to_regprocedure('public.tell_followers_up_for_hit()'))) is distinct from '077e283aa437192630c2e37557a5f568'
     or md5((select prosrc from pg_proc where oid = to_regprocedure('public.tell_adults_new_player()'))) is distinct from 'f8925c5099a208f73cef22fd2321250c'
     or md5((select prosrc from pg_proc where oid = to_regprocedure('public.tell_friends_at_court()'))) is distinct from 'd9f37eee669d62e576505ee956eb453c' then
    raise exception 'Migration 212 did not finish: a function is not as written.';
  end if;
end $$;

commit;
