-- CourtSide · migration 20261230000307: "When are you free?"
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece. All-or-nothing: if a check fails, it stops and nothing at all
-- changes. Safe to run more than once. Undo: supabase/rollback/307_undo.sql.
--
-- Why: the owner, Dec 30, passing on a player: "an easy way that people can set when they're free to hit either day to day
-- week to week or certain times per week". A small grid in the app (mornings, afternoons and evenings, by day), for every
-- week or for the next 7 days.
--
-- What it does with them:
--   * When one of those times comes, the person's own "Up to hit" ring turns on by itself, till that time ends. It is the
--     same ring they turn on by hand, seen by the same people (an adult's by players in their town; anyone else's only by
--     friends who follow each other with them). Turned off by hand, it stays off till their next time. A ring already on is
--     left as it is. Quietly: turning on by itself sets off no "is up for a hit" alert to their friends (the weekly look back for
--     someone who has been away may still mention it, as it would any ring that is on). Only for someone who
--     opened the app in the last two weeks.
--   * When someone posts a hit open to everyone at one of those times, within their distance and at their level, they hear
--     about it, with the alert there already is for a hit that fits ('hit-match'); clearing the times stops them. Adults only, at most
--     3 of those a day for one person and 25 people for one hit.
-- What it does not do: show the times to anyone. Only the person themselves can read them (my_free_times); others see the
-- ring while it is on, as they do today.
--
-- free_times: one row per person. slots: day * 3 + part (Monday 0 to Sunday 6; morning 0, afternoon 1, evening 2).
--   morning 6am to 12pm, afternoon 12pm to 5pm, evening 5pm to 10pm, on the clock where the person was when they saved them.
-- Needs: 110 (app opens), 187 (hit_point), 280 (group-only hits), 285 (hit_when), and the scheduler (pg_cron).
-- Ship order: before the website that has the page. An older app never asks for any of it.

begin;

do $$
begin
  if to_regclass('public.app_opens') is null or to_regclass('public.alert_fanouts') is null or to_regprocedure('public.hit_point(jsonb)') is null
     or to_regprocedure('private.hit_when(timestamptz, jsonb, uuid)') is null or to_regprocedure('private.hit_zone(jsonb, uuid)') is null
     or to_regprocedure('private.safe_tz(text)') is null
     or to_regprocedure('public.known_adult(uuid)') is null or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.file_notification(uuid, uuid, text, text, text, text, boolean, interval)') is null
     or (select count(*) from information_schema.columns where table_schema = 'public'
           and ((table_name = 'hit_requests' and column_name in ('audience', 'group_only', 'auto_posted', 'repeat_days'))
             or (table_name = 'user_state' and column_name = 'open_to_hit_until'))) <> 5 then
    raise exception 'Migration 307 stopped before changing anything: something it needs is missing.';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'Migration 307 stopped before changing anything: the scheduler (pg_cron) is off, so no ring would ever turn on by itself.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. the times
create table if not exists public.free_times (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  slots      smallint[] not null check (cardinality(slots) between 1 and 21 and slots <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]::smallint[]),
  -- The last day they count for, for "the next 7 days"; null for every week.
  until_day  date,
  tz         text not null,
  -- How far they'd go for a hit, for the alerts.
  miles      smallint not null default 15 check (miles between 1 and 100),
  -- The free time the ring has been seen to for already (its start), so it turns on once; and till when it was turned on.
  seen_from  timestamptz,
  lit_until  timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists free_times_slots_idx on public.free_times using gin (slots);
alter table public.free_times enable row level security;
revoke all on public.free_times from public, anon, authenticated;

-- Which part of the day an hour is in: 0 morning, 1 afternoon, 2 evening, null in the night.
create or replace function private.free_part(hour integer) returns integer
language sql immutable set search_path = public as $$
  select case when hour between 6 and 11 then 0 when hour between 12 and 16 then 1 when hour between 17 and 21 then 2 end
$$;
revoke all on function private.free_part(integer) from public, anon, authenticated;

-- The free time going on at a moment, from its start to its end: parts of one day side by side are one. No row when there is none.
create or replace function private.free_now(t public.free_times, at timestamptz) returns table (starts timestamptz, ends timestamptz)
language plpgsql stable set search_path = public as $$
declare
  here timestamp := at at time zone t.tz;
  day date := here::date;
  dow integer := extract(isodow from here)::integer - 1;
  first integer := private.free_part(extract(hour from here)::integer);
  last integer := first;
  opens constant interval[] := array['6 hours', '12 hours', '17 hours', '22 hours']::interval[];
begin
  if first is null or (t.until_day is not null and day > t.until_day) or not (dow * 3 + first)::smallint = any (t.slots) then return; end if;
  while first > 0 and (dow * 3 + first - 1)::smallint = any (t.slots) loop first := first - 1; end loop;
  while last < 2 and (dow * 3 + last + 1)::smallint = any (t.slots) loop last := last + 1; end loop;
  starts := (day + opens[first + 1]) at time zone t.tz;
  ends := (day + opens[last + 2]) at time zone t.tz;
  return next;
end $$;
revoke all on function private.free_now(public.free_times, timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------- 2. the ring
-- Till when someone's ring is on (a teen's is kept in their settings row: keep_open_to_hit_private).
create or replace function private.ring_until(who uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest((select open_to_hit_until from public.profiles where id = who), (select open_to_hit_until from public.user_state where user_id = who))
$$;
revoke all on function private.ring_until(uuid) from public, anon, authenticated;

-- Turns it on till then (or off, with null), with no alert to anyone: today's "is up for a hit" is written down as told for the
-- moment it takes, then taken out again, so one they turn on by hand later still tells their friends.
create or replace function private.set_ring_quietly(who uuid, till timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare
  held text[];
begin
  with put as (
    insert into public.alert_fanouts (actor_id, source) values (who, 'up:' || current_date), (who, 'up-friends:' || current_date)
      on conflict do nothing returning source)
  select array_agg(source) into held from put;
  update public.profiles set open_to_hit_until = till where id = who;
  delete from public.alert_fanouts where actor_id = who and source = any (held);
end $$;
revoke all on function private.set_ring_quietly(uuid, timestamptz) from public, anon, authenticated;

-- Every ten minutes: the rings of everyone whose free time has begun. Returns how many it turned on.
create or replace function public.light_free_times(at timestamptz default now()) returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  lit integer := 0;
begin
  for r in
    select t.user_id, n.starts, n.ends
      from public.free_times t cross join lateral private.free_now(t, at) n
     where t.seen_from is distinct from n.starts and n.ends > at + interval '5 minutes'
       and exists (select 1 from public.app_opens o where o.user_id = t.user_id and o.day >= at::date - 14)
       and not public.is_suspended(t.user_id)
     order by t.user_id
  loop
    begin
      if private.ring_until(r.user_id) > at then
        update public.free_times set seen_from = r.starts, lit_until = null where user_id = r.user_id;
      else
        update public.free_times set seen_from = r.starts, lit_until = r.ends where user_id = r.user_id;
        perform private.set_ring_quietly(r.user_id, r.ends);
        lit := lit + 1;
      end if;
    exception when others then
      -- One that would not turn on never holds up the rest.
      raise warning 'free times ring for %: %', r.user_id, sqlerrm;
    end;
  end loop;
  -- "The next 7 days" that are over.
  delete from public.free_times where until_day < at::date - 2;
  return lit;
end $$;
revoke all on function public.light_free_times(timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------- 3. what the app asks
-- Your own, or null when there are none (or the 7 days are over). "ring": till when your ring is on.
create or replace function public.my_free_times() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slots', to_jsonb(t.slots), 'everyWeek', t.until_day is null, 'untilDay', t.until_day, 'miles', t.miles, 'ring', private.ring_until(t.user_id))
    from public.free_times t
   where t.user_id = auth.uid() and (t.until_day is null or t.until_day >= (now() at time zone t.tz)::date)
$$;
revoke all on function public.my_free_times() from public, anon;
grant execute on function public.my_free_times() to authenticated;

-- Saves them: every week, or for the 7 days from today. None at all takes them away. Picked for right now, your ring is on at once.
create or replace function public.set_free_times(p_slots integer[], p_every_week boolean, p_tz text, p_miles integer default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  zone text := coalesce(private.safe_tz(p_tz), 'America/New_York');
  picked smallint[];
  was public.free_times;
  mine public.free_times;
  before record;
  current record;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'not signed in' using errcode = '42501'; end if;
  if public.is_suspended(me) then raise exception 'suspended' using errcode = '42501'; end if;
  -- No times sent (null, not an empty list): only how far, for whoever has some.
  if p_slots is null then
    update public.free_times set miles = least(greatest(coalesce(p_miles, miles), 1), 100), updated_at = now() where user_id = me;
    return coalesce(public.my_free_times(), jsonb_build_object('slots', '[]'::jsonb, 'ring', private.ring_until(me)));
  end if;
  if cardinality(p_slots) > 63 then raise exception 'too many times' using errcode = '22023'; end if;
  select array_agg(distinct s order by s) into picked from unnest(p_slots) s;
  if exists (select 1 from unnest(picked) s where s is null or s not between 0 and 20) then raise exception 'no such time' using errcode = '22023'; end if;

  select * into was from public.free_times where user_id = me for update;
  if was.user_id is not null then select * into before from private.free_now(was, now()) limit 1; else select null::timestamptz as starts, null::timestamptz as ends into before; end if;

  if picked is null then
    delete from public.free_times where user_id = me;
    select null::timestamptz as starts, null::timestamptz as ends into current;
  else
    insert into public.free_times as f (user_id, slots, until_day, tz, miles)
      values (me, picked, case when p_every_week then null else (now() at time zone zone)::date + 6 end, zone, least(greatest(coalesce(p_miles, 15), 1), 100))
      on conflict (user_id) do update set slots = excluded.slots, until_day = excluded.until_day, tz = excluded.tz,
        miles = case when p_miles is null then f.miles else excluded.miles end, updated_at = now()
      returning * into mine;
    select * into current from private.free_now(mine, now()) limit 1;
  end if;

  if current.ends is not null and before.ends is null then
    -- Free right now, and just said so: on, unless it is on already.
    if private.ring_until(me) > now() then
      update public.free_times set seen_from = current.starts, lit_until = null where user_id = me;
    else
      update public.free_times set seen_from = current.starts, lit_until = current.ends where user_id = me;
      perform private.set_ring_quietly(me, current.ends);
    end if;
  elsif before.ends is not null and was.lit_until is not null and private.ring_until(me) = was.lit_until and current.ends is distinct from was.lit_until then
    -- It was on for a time they have just changed or taken off: it follows. (One they set by hand is left alone.)
    if picked is not null then update public.free_times set seen_from = current.starts, lit_until = current.ends where user_id = me; end if;
    perform private.set_ring_quietly(me, current.ends);
  elsif current.starts is not null and was.seen_from = before.starts then
    -- Already seen to: turned off by hand, it stays off.
    update public.free_times set seen_from = current.starts where user_id = me;
  end if;
  return coalesce(public.my_free_times(), jsonb_build_object('slots', '[]'::jsonb, 'ring', private.ring_until(me)));
end $$;
revoke all on function public.set_free_times(integer[], boolean, text, integer) from public, anon;
grant execute on function public.set_free_times(integer[], boolean, text, integer) to authenticated;

-- ------------------------------------------------------------- 4. a hit at one of those times
create or replace function public.tell_who_is_free() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  poster public.profiles;
  lat1 double precision := (public.hit_point(new.place)).p_lat;
  lng1 double precision := (public.hit_point(new.place)).p_lng;
  anytime boolean := extract(second from new.starts_at)::int = 59;
  -- An Anytime hit is saved on its day's last second: twelve hours before is that day.
  moment timestamptz := new.starts_at - case when anytime then interval '12 hours' else interval '0' end;
  sys text;
  words text;
  r record;
begin
  if new.cancelled or new.group_only or new.starts_at < now() or lat1 is null or lng1 is null then return new; end if;
  select * into poster from public.profiles where id = new.author_id;
  if not found or not public.known_adult(new.author_id) then return new; end if;
  sys := coalesce(poster.profile->>'skillSystem', '');
  words := private.hit_when(new.starts_at, new.place, new.author_id) || ' · ' || coalesce(new.place->>'name', 'a court');
  for r in
    select x.user_id from (
      select t.user_id, t.miles, public.km_between(lat1, lng1, coalesce(s.lat, p.city_lat), coalesce(s.lng, p.city_lng)) as km
        from public.free_times t
        join public.profiles p on p.id = t.user_id
        left join public.last_seen s on s.user_id = t.user_id
        cross join lateral (select moment at time zone t.tz as at) w
        cross join lateral (select (extract(isodow from w.at)::integer - 1) * 3 as day, private.free_part(extract(hour from w.at)::integer) as part) d
       where t.user_id <> new.author_id
         and (t.until_day is null or w.at::date <= t.until_day)
         and case when anytime then t.slots && array[d.day, d.day + 1, d.day + 2]::smallint[] else (d.day + d.part)::smallint = any (t.slots) end
         and coalesce(s.lat, p.city_lat) is not null and coalesce(s.lng, p.city_lng) is not null
         and (new.level_min is null
              or (coalesce(p.profile->>'skillSystem', '') = sys
                  and nullif(p.profile->>'rating', '')::numeric between new.level_min and coalesce(new.level_max, 99)))) x
     where x.km <= x.miles * 1.609344
       and public.known_adult(x.user_id) and not public.is_suspended(x.user_id)
       and not public.is_blocked_between(x.user_id, new.author_id)
       and exists (select 1 from public.app_opens o where o.user_id = x.user_id and o.day >= current_date - 30)
       -- Not twice about one hit (their ring, or one like it, may have told them already), and at most 3 a day.
       and not exists (select 1 from public.notifications n where n.user_id = x.user_id and n.target_id = new.id::text)
       -- (Someone who follows the court was told a moment ago, in this same step: that one is about the court, not the hit.)
       and not exists (select 1 from public.notifications n where n.user_id = x.user_id and n.actor_id = new.author_id
                         and n.kind = 'court-activity' and n.target_id = new.place->>'id' and n.created_at = now())
       and (select count(*) from public.notifications n where n.user_id = x.user_id and n.kind = 'hit-match' and n.created_at > now() - interval '1 day') < 3
     order by x.km limit 25
  loop
    perform public.file_notification(r.user_id, new.author_id, 'hit-match', new.id::text, 'hit-request', words, true);
  end loop;
  return new;
exception when others then
  -- An alert never stops the hit.
  raise warning 'free times alerts for hit %: %', new.id, sqlerrm;
  return new;
end $$;
revoke all on function public.tell_who_is_free() from public, anon, authenticated;
-- By name after tell_hit_matches and tell_map_about_hit, so whoever they told is not told again. For the same hits as they are.
drop trigger if exists tell_who_is_free on public.hit_requests;
create trigger tell_who_is_free after insert on public.hit_requests
  for each row when (new.audience = 'everyone' and not (new.auto_posted and new.repeat_days is not distinct from 1))
  execute function public.tell_who_is_free();
drop trigger if exists tell_who_is_free_on_open on public.hit_requests;
create trigger tell_who_is_free_on_open after update of audience on public.hit_requests
  for each row when (old.audience <> 'everyone' and new.audience = 'everyone')
  execute function public.tell_who_is_free();

select cron.schedule('courtside-free-times', '*/10 * * * *', 'select public.light_free_times()');

-- ------------------------------------------------------------- 5. last check
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.free_times'::regclass)
     or exists (select 1 from pg_policy where polrelid = 'public.free_times'::regclass)
     or has_table_privilege('anon', 'public.free_times', 'select') or has_table_privilege('authenticated', 'public.free_times', 'select')
     or has_table_privilege('authenticated', 'public.free_times', 'insert') or has_table_privilege('authenticated', 'public.free_times', 'update')
     or has_function_privilege('anon', 'public.my_free_times()', 'execute')
     or has_function_privilege('anon', 'public.set_free_times(integer[], boolean, text, integer)', 'execute')
     or has_function_privilege('authenticated', 'public.light_free_times(timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'private.set_ring_quietly(uuid, timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'private.ring_until(uuid)', 'execute') then
    raise exception 'Migration 307 stopped: the result was not as planned; nothing was changed.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only check: expect one row, */10 * * * *:
-- select jobname, schedule from cron.job where jobname = 'courtside-free-times';
