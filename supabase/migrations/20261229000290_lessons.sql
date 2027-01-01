-- CourtSide · migration 290: private lessons (Dec 29, owner: "very very good for scheduling lessons for coaches").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece: if a check fails, nothing changes.
-- Safe to run more than once. Undo: supabase/rollback/290_undo.sql. Needs 35, 98, 109, 117, 124, 164 and 201.
--
-- In plain words: an approved coach says which hours they teach, at which park, for how long and for how much. A player
-- picks a free time on the coach's page and it is theirs at once. Either can cancel until it starts, and the other is
-- told. Both get a reminder the day before. The coach can also put in a lesson booked outside the app, so nobody takes
-- that time. After a lesson, the player can review the coach. No money moves here: the price is only what the coach says,
-- paid to them in person.
--
-- Who sees what:
--   * A coach's hours, park and prices: anyone who can see their page, signed-out visitors with the link included (as
--     guest_coaches has it), and only while the coach has them switched on and is listed. The app says so before they do.
--   * Which times are free, never who has the others, or that they are taken by a lesson at all.
--   * A lesson: its player and its coach, nobody else. The note, and whether it is for a child, the same.
--   * Only known adults set hours or book. A child's lesson is booked by their parent; no name or age is asked for.
--   * Blocked either way: no times, and lessons still to come are cancelled. Suspended: the same.
--
-- Phone alerts and Notifications rows use kinds every version of the app knows ('booking', 'hit-called-off'), told apart
-- by target_kind 'lesson'. An older app opens Notifications for them, and its Coach studio.
--
-- The app calls: lesson_page (visitors too), open_lessons, my_lessons, set_lesson_setup, set_lesson_day_off, book_lesson,
-- hold_lesson_time, cancel_lesson. pg_cron calls remind_lessons at 50 past every hour.
-- Errors the app relies on, word for word: adults_only, not_coach, bad_hours, blocked_words, time_taken, too_many,
-- slow_down, not_found, lesson_over, suspended, own_lesson, offer_gone.
begin;

do $$
begin
  if to_regclass('public.coaches') is null or to_regclass('public.coach_reviews') is null or to_regclass('public.blocks') is null
     or to_regprocedure('public.known_adult(uuid)') is null or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.is_suspended(uuid)') is null or to_regprocedure('public.words_found(text, text)') is null
     or to_regprocedure('public.clean_group_text(text, integer)') is null or to_regprocedure('public.send_push(uuid, text, text, text)') is null
     or to_regprocedure('public.share_open(uuid)') is null or to_regprocedure('private.guest_words(text)') is null
     or to_regprocedure('public.file_notification(uuid, uuid, text, text, text, text, boolean, interval)') is null then
    raise exception 'Migration 290 stopped before changing anything: something it needs is missing.';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'Migration 290 stopped before changing anything: the scheduler (pg_cron) is off, so nobody would be reminded.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. what is kept
create table if not exists public.lesson_setups (
  coach_id     uuid primary key references public.coaches (id) on delete cascade,
  -- Taking lessons: off, nobody sees any of this but the coach. Lessons already booked stay.
  is_open      boolean not null default false,
  place        jsonb not null,
  -- [{"day": 1, "from": 960, "to": 1140}]: Monday 1 to Sunday 7, minutes after midnight by the clock where the coach is.
  hours        jsonb not null default '[]'::jsonb,
  tz           text not null,
  -- [{"minutes": 60, "price": 6000, "duo": 3500, "group": 2000}]: cents. price: one player, or null for "ask me". duo and
  -- group: each, for two and for four who come together; null when the coach does not offer it.
  offers       jsonb not null,
  notice_hours smallint not null default 12 check (notice_hours between 0 and 72),
  days_off     date[] not null default '{}' check (cardinality(days_off) <= 60),
  note         text check (note is null or char_length(note) <= 200),
  updated_at   timestamptz not null default now()
);

create table if not exists public.lessons (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid not null references public.coaches (id) on delete cascade,
  -- Null: a time the coach put in themselves, for someone who booked outside the app (`held_for` says who, for them alone).
  player_id    uuid references public.profiles (id) on delete cascade,
  held_for     text check (held_for is null or char_length(held_for) <= 60),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null check (ends_at > starts_at),
  tz           text not null,
  -- How many come (one books for all of them), and the price for all of them together.
  people       smallint not null default 1 check (people in (1, 2, 4)),
  price_cents  int check (price_cents between 0 and 400000),
  place        jsonb not null,
  for_child    boolean not null default false,
  note         text check (note is null or char_length(note) <= 280),
  cancelled_at timestamptz,
  -- 'coach', 'player', or 'courtside' (a block, a suspension).
  cancelled_by text check (cancelled_by in ('coach', 'player', 'courtside')),
  reminded_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists lessons_coach on public.lessons (coach_id, starts_at);
create index if not exists lessons_player on public.lessons (player_id, starts_at);
create index if not exists lessons_to_remind on public.lessons (starts_at) where reminded_at is null and cancelled_at is null;

alter table public.lesson_setups enable row level security;
alter table public.lessons enable row level security;
-- Read and changed only through the functions below.
revoke all on public.lesson_setups, public.lessons from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. helpers (nobody can call these directly)
-- "Thu, Jan 7 at 4:00pm", by the clock where the lesson is.
create or replace function public.lesson_when(l public.lessons)
returns text language sql stable set search_path = public as $$
  select to_char(l.starts_at at time zone l.tz, 'FMDy, Mon FMDD') || ' at ' || to_char(l.starts_at at time zone l.tz, 'FMHH12:MIam');
$$;

-- The free starts for a lesson of this length, soonest first, three weeks on. One after another from the start of each
-- stretch of hours, so a day fills up without gaps too short to teach in.
create or replace function public.lesson_times(s public.lesson_setups, p_minutes int, p_most int)
returns setof timestamptz language sql stable security definer set search_path = public as $$
  select distinct x.at
  from generate_series(0, 21) n
    cross join lateral (select (now() at time zone s.tz)::date + n as day) d
    join lateral jsonb_to_recordset(s.hours) as h("day" int, "from" int, "to" int) on h."day" = extract(isodow from d.day)::int
    cross join lateral generate_series(h."from", h."to" - p_minutes, p_minutes) m
    cross join lateral (select (d.day::timestamp + make_interval(mins => m)) at time zone s.tz as at) x
  where not (d.day = any (s.days_off))
    and x.at > now() + make_interval(hours => s.notice_hours::int) and x.at > now()
    and not exists (select 1 from public.lessons l where l.coach_id = s.coach_id and l.cancelled_at is null
                      and l.starts_at < x.at + make_interval(mins => p_minutes) and l.ends_at > x.at)
  order by 1 limit p_most;
$$;

-- Whether `viewer` (null: a visitor) may see this coach's times.
create or replace function public.lesson_open_to(s public.lesson_setups, viewer uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select s.is_open and c.listed and public.known_adult(c.user_id) and not public.is_suspended(c.user_id)
      and case when viewer is null then public.share_open(c.user_id) else not public.is_blocked_between(c.user_id, viewer) end
    from public.coaches c where c.id = s.coach_id), false);
$$;

-- A phone alert that never stops what called it.
create or replace function public.lesson_alert(who uuid, title text, words text, link text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if who is null then return; end if;
  perform public.send_push(who, title, words, link);
exception when others then
  raise warning 'lesson alert: %', sqlerrm;
end $$;

-- A lesson that is off without either side cancelling it (a block, a suspension, an account deleted): a phone alert, and a
-- row in Notifications for people on the website, who get no alerts. The row is from yourself to yourself, as a tracker's
-- session is, so it says neither who nor why, and nothing about a block hides it.
create or replace function public.lesson_is_off(who uuid, l public.lessons, words text, link text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if who is null or not exists (select 1 from public.profiles where id = who) then return; end if;
  insert into public.notifications (user_id, actor_id, kind, target_id, target_kind, preview)
    values (who, who, 'hit-called-off', l.id::text, 'lesson', public.lesson_when(l));
  perform public.lesson_alert(who, 'Lesson cancelled', words || public.lesson_when(l) || ' is off.', link);
exception when others then
  raise warning 'lesson is off: %', sqlerrm;
end $$;

-- Cancelled by nobody in it (a block, a suspension): both sides just hear that it is off, never why.
create or replace function public.lessons_off(p_coach_user uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  l public.lessons;
  c uuid;
begin
  for l in update public.lessons x set cancelled_at = now(), cancelled_by = 'courtside'
      from public.coaches k
      where k.id = x.coach_id and x.cancelled_at is null and x.starts_at > now() and x.player_id is not null
        and (p_coach_user is null or k.user_id = p_coach_user) and (p_player is null or x.player_id = p_player)
        and (p_coach_user is not null or p_player is not null)
      returning x.* loop
    select k.user_id into c from public.coaches k where k.id = l.coach_id;
    perform public.lesson_is_off(l.player_id, l, 'Your lesson on ', '/coaches');
    perform public.lesson_is_off(c, l, 'The lesson on ', '/coach-studio');
  end loop;
end $$;

create or replace function public.lessons_on_block()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.lessons_off(new.blocker_id, new.blocked_id);
  perform public.lessons_off(new.blocked_id, new.blocker_id);
  return null;
exception when others then
  raise warning 'lessons on block: %', sqlerrm;
  return null;
end $$;
drop trigger if exists lessons_on_block on public.blocks;
create trigger lessons_on_block after insert on public.blocks for each row execute function public.lessons_on_block();

create or replace function public.lessons_on_suspend()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.lessons_off(new.id, null);
  perform public.lessons_off(null, new.id);
  return null;
exception when others then
  raise warning 'lessons on suspend: %', sqlerrm;
  return null;
end $$;
drop trigger if exists lessons_on_suspend on public.profiles;
create trigger lessons_on_suspend after update of suspended_at on public.profiles for each row
  when (new.suspended_at is not null and old.suspended_at is null) execute function public.lessons_on_suspend();

-- An account deleted with a lesson still to come: whoever is left hears that it is off.
create or replace function public.lesson_deleted()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c uuid;
begin
  if old.cancelled_at is null and old.starts_at > now() and old.player_id is not null then
    select k.user_id into c from public.coaches k where k.id = old.coach_id;
    perform public.lesson_is_off(old.player_id, old, 'Your lesson on ', '/coaches');
    perform public.lesson_is_off(c, old, 'The lesson on ', '/coach-studio');
  end if;
  return old;
exception when others then
  raise warning 'lesson deleted: %', sqlerrm;
  return old;
end $$;
drop trigger if exists lesson_deleted on public.lessons;
create trigger lesson_deleted before delete on public.lessons for each row execute function public.lesson_deleted();

-- ------------------------------------------------------------------ 3. what the app calls
-- A coach's lessons, as their page shows them: where, how long, how much, and the free times. Null: not taking any (or not for you).
create or replace function public.lesson_page(p_coach uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  s public.lesson_setups;
begin
  select * into s from public.lesson_setups where coach_id = p_coach;
  if not found or not public.lesson_open_to(s, me) then return null; end if;
  return jsonb_build_object(
    'coachId', s.coach_id, 'tz', s.tz, 'noticeHours', s.notice_hours,
    'place', case when me is null then s.place || jsonb_build_object('name', private.guest_words(s.place ->> 'name')) else s.place end,
    'note', case when me is null then private.guest_words(s.note) else s.note end,
    'offers', (select jsonb_agg(jsonb_build_object('minutes', o.minutes, 'price', o.price, 'duo', o.duo, 'group', o."group",
        'times', coalesce((select jsonb_agg(t order by t) from public.lesson_times(s, o.minutes, 400) t), '[]'::jsonb)) order by o.minutes)
      from jsonb_to_recordset(s.offers) as o(minutes int, price int, duo int, "group" int)));
end $$;

-- Coaches with a free time, for the open hits list. Only for people who could book one.
create or replace function public.open_lessons()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not public.known_adult(me) or public.is_suspended(me) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('coachId', x.coach_id, 'coachUserId', x.user_id, 'place', x.place, 'tz', x.tz,
        'minutes', x.minutes, 'price', x.price, 'next', x.times) order by x.times ->> 0)
    from (
      select s.coach_id, c.user_id, s.place, s.tz, o.minutes, o.price, o.times
      from (select z.* from public.lesson_setups z where z.is_open order by z.updated_at desc limit 200) s
        join public.coaches c on c.id = s.coach_id and c.user_id <> me
        -- An hour if it has a time left, else the shortest length that has one.
        cross join lateral (select q.minutes, q.price, w.times
          from (select * from jsonb_to_recordset(s.offers) as r(minutes int, price int) order by (r.minutes = 60) desc, r.minutes) q
            cross join lateral (select jsonb_agg(t order by t) as times from public.lesson_times(s, q.minutes, 3) t) w
          where w.times is not null limit 1) o
      where public.lesson_open_to(s, me)
    ) x), '[]'::jsonb);
end $$;

-- Your lessons, as a player and as a coach, from a month back; and, for a coach, how yours are set up.
create or replace function public.my_lessons()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return null; end if;
  return jsonb_build_object(
    'setup', (select jsonb_build_object('open', s.is_open, 'place', s.place, 'hours', s.hours, 'tz', s.tz, 'offers', s.offers,
        'noticeHours', s.notice_hours, 'daysOff', to_jsonb(s.days_off), 'note', s.note)
      from public.lesson_setups s join public.coaches c on c.id = s.coach_id where c.user_id = me),
    'lessons', coalesce((select jsonb_agg(z.l order by z.at) from (
      select l.starts_at as at, jsonb_build_object('id', l.id, 'coachId', l.coach_id, 'coachUserId', c.user_id, 'playerId', l.player_id,
          'heldFor', case when c.user_id = me then l.held_for end, 'startsAt', l.starts_at, 'endsAt', l.ends_at, 'tz', l.tz, 'price', l.price_cents, 'people', l.people,
          'place', l.place, 'forChild', l.for_child, 'note', l.note, 'cancelledBy', l.cancelled_by, 'yours', c.user_id = me) as l
      from public.lessons l join public.coaches c on c.id = l.coach_id
      where (c.user_id = me or l.player_id = me) and l.ends_at > now() - interval '30 days'
        -- A cancelled one stays until its time has gone by, so nobody turns up; of those with someone blocked, only one the block called off.
        and (l.cancelled_at is null or l.ends_at > now())
        and (l.player_id is null or l.cancelled_by = 'courtside' or not public.is_blocked_between(c.user_id, l.player_id))
      -- The ones still to come first, soonest first, should there ever be more than this.
      order by (l.ends_at > now()) desc, abs(extract(epoch from l.starts_at - now())) limit 400) z), '[]'::jsonb));
end $$;

-- How a coach's lessons are set up, all of it at once.
create or replace function public.set_lesson_setup(p_open boolean, p_place jsonb, p_hours jsonb, p_tz text, p_offers jsonb, p_notice int, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  coach uuid;
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 200)), '');
  v_name text := public.clean_group_text(p_place ->> 'name', 120);
  v_place jsonb;
  v_hours jsonb;
  v_offers jsonb;
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  select id into coach from public.coaches where user_id = me;
  if coach is null then raise exception 'not_coach'; end if;
  if not public.known_adult(me) then raise exception 'adults_only'; end if;
  if public.words_found(v_note, 'severe') or public.words_found(v_name, 'severe') then raise exception 'blocked_words'; end if;
  begin
    v_place := jsonb_strip_nulls(jsonb_build_object('name', v_name, 'id', left(p_place ->> 'id', 80),
      'lat', (p_place ->> 'lat')::double precision, 'lng', (p_place ->> 'lng')::double precision));
    select coalesce(jsonb_agg(jsonb_build_object('day', h."day", 'from', h."from", 'to', h."to") order by h."day", h."from"), '[]'::jsonb) into v_hours
      from jsonb_to_recordset(p_hours) as h("day" int, "from" int, "to" int);
    select jsonb_agg(jsonb_build_object('minutes', o.minutes, 'price', o.price, 'duo', o.duo, 'group', o."group") order by o.minutes) into v_offers
      from jsonb_to_recordset(p_offers) as o(minutes int, price int, duo int, "group" int);
  exception when others then raise exception 'bad_hours'; end;
  if v_name is null or v_offers is null or jsonb_array_length(v_offers) > 4 or jsonb_array_length(v_hours) > 21
     or p_notice is null or p_notice not between 0 and 72
     or p_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz)
     or exists (select 1 from jsonb_to_recordset(v_hours) as h("day" int, "from" int, "to" int)
                 where h."day" is null or h."from" is null or h."to" is null or h."day" not between 1 and 7 or h."from" < 0 or h."to" > 1440 or h."to" - h."from" < 30)
     or exists (select 1 from jsonb_to_recordset(v_offers) as o(minutes int, price int, duo int, "group" int)
                 where o.minutes is null or o.minutes not in (30, 45, 60, 75, 90, 120) or o.price not between 0 and 100000
                   or o.duo not between 0 and 100000 or o."group" not between 0 and 100000)
     or (select count(*) <> count(distinct o.minutes) from jsonb_to_recordset(v_offers) as o(minutes int, price int))
     or (coalesce(p_open, false) and jsonb_array_length(v_hours) = 0) then
    raise exception 'bad_hours';
  end if;
  insert into public.lesson_setups as s (coach_id, is_open, place, hours, tz, offers, notice_hours, note)
    values (coach, coalesce(p_open, false), v_place, v_hours, p_tz, v_offers, p_notice, v_note)
    on conflict (coach_id) do update set is_open = excluded.is_open, place = excluded.place, hours = excluded.hours, tz = excluded.tz,
      offers = excluded.offers, notice_hours = excluded.notice_hours, note = excluded.note, updated_at = now(),
      days_off = array(select x from unnest(s.days_off) x where x >= (now() at time zone excluded.tz)::date);
end $$;

-- A day off (or back on). Lessons already booked that day stay: the coach cancels those one by one.
create or replace function public.set_lesson_day_off(p_day date, p_off boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_day is null or p_day not between current_date - 1 and current_date + 90 then raise exception 'bad_hours'; end if;
  update public.lesson_setups s set days_off = array(
      select distinct x from unnest(case when p_off then s.days_off || p_day else array_remove(s.days_off, p_day) end) x
      where x >= (now() at time zone s.tz)::date order by x), updated_at = now()
    from public.coaches c where c.id = s.coach_id and c.user_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
end $$;

-- A free time becomes yours. Checked and written with the coach's setup held still, so two people never get the same one.
create or replace function public.book_lesson(p_coach uuid, p_start timestamptz, p_minutes int, p_people int, p_price int, p_place text, p_child boolean, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  s public.lesson_setups;
  l public.lessons;
  coach_user uuid;
  v_price int;
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 280)), '');
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  if not public.known_adult(me) then raise exception 'adults_only'; end if;
  if public.words_found(v_note, 'severe') then raise exception 'blocked_words'; end if;
  select user_id into coach_user from public.coaches where id = p_coach;
  if coach_user = me then raise exception 'own_lesson'; end if;
  -- One booking at a time per player too, so the limits below can't be passed by a burst.
  perform pg_advisory_xact_lock(hashtextextended('lesson-player:' || me::text, 0));
  select * into s from public.lesson_setups where coach_id = p_coach for update;
  if not found or not public.lesson_open_to(s, me) then raise exception 'not_found'; end if;
  select case p_people when 1 then o.price when 2 then o.duo * 2 when 4 then o."group" * 4 end into v_price
    from jsonb_to_recordset(s.offers) as o(minutes int, price int, duo int, "group" int)
    where o.minutes = p_minutes and (p_people = 1 or (p_people = 2 and o.duo is not null) or (p_people = 4 and o."group" is not null));
  -- Gone, or another price or park than on the player's screen (`p_price`, `p_place`): never booked for what nobody showed them.
  if not found or v_price is distinct from p_price or s.place ->> 'name' is distinct from p_place then raise exception 'offer_gone'; end if;
  if (select count(*) from public.lessons x where x.player_id = me and x.coach_id = p_coach and x.cancelled_at is null and x.starts_at > now()) >= 8 then
    raise exception 'too_many';
  end if;
  if (select count(*) from public.lessons x where x.player_id = me and x.created_at > now() - interval '1 day') >= 12 then raise exception 'slow_down'; end if;
  if not exists (select 1 from public.lesson_times(s, p_minutes, 5000) t where t = p_start) then raise exception 'time_taken'; end if;
  insert into public.lessons (coach_id, player_id, starts_at, ends_at, tz, people, price_cents, place, for_child, note)
    values (p_coach, me, p_start, p_start + make_interval(mins => p_minutes), s.tz, p_people, v_price, s.place, coalesce(p_child, false), v_note) returning * into l;
  perform public.file_notification(coach_user, me, 'booking', l.id::text, 'lesson', public.lesson_when(l), false);
  return l.id;
end $$;

-- A lesson the coach booked outside the app: nobody else gets that time.
create or replace function public.hold_lesson_time(p_start timestamptz, p_minutes int, p_for text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  s public.lesson_setups;
  v_for text := public.clean_group_text(p_for, 60);
  made uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  if public.words_found(v_for, 'severe') then raise exception 'blocked_words'; end if;
  select x.* into s from public.lesson_setups x join public.coaches c on c.id = x.coach_id where c.user_id = me for update of x;
  if not found then raise exception 'not_found'; end if;
  if p_start is null or p_start <= now() or p_start > now() + interval '90 days' or p_minutes is null or p_minutes not between 15 and 480 then raise exception 'bad_hours'; end if;
  if exists (select 1 from public.lessons l where l.coach_id = s.coach_id and l.cancelled_at is null
               and l.starts_at < p_start + make_interval(mins => p_minutes) and l.ends_at > p_start) then raise exception 'time_taken'; end if;
  if (select count(*) from public.lessons l where l.coach_id = s.coach_id and l.player_id is null and l.starts_at > now()) >= 200 then raise exception 'too_many'; end if;
  insert into public.lessons (coach_id, held_for, starts_at, ends_at, tz, place)
    values (s.coach_id, v_for, p_start, p_start + make_interval(mins => p_minutes), s.tz, s.place) returning id into made;
  return made;
end $$;

-- Either side, until it starts. The time is free again. One the coach put in themselves just goes.
create or replace function public.cancel_lesson(p_lesson uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  l public.lessons;
  coach_user uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select x.* into l from public.lessons x where x.id = p_lesson for update;
  select c.user_id into coach_user from public.coaches c where c.id = l.coach_id;
  if l.id is null or (me is distinct from l.player_id and me is distinct from coach_user) then raise exception 'not_found'; end if;
  if l.cancelled_at is not null then return; end if;
  if l.player_id is null then delete from public.lessons where id = l.id; return; end if;
  if l.starts_at <= now() then raise exception 'lesson_over'; end if;
  update public.lessons set cancelled_at = now(), cancelled_by = case when me = coach_user then 'coach' else 'player' end where id = l.id;
  perform public.file_notification(case when me = coach_user then l.player_id else coach_user end, me, 'hit-called-off', l.id::text, 'lesson', public.lesson_when(l), false);
end $$;

-- ------------------------------------------------------------------ 4. alerts
-- A lesson's alert says so. Added where the function stands, so whatever else it learned since stays.
do $$
declare
  src text := pg_get_functiondef('public.push_for_notification()'::regprocedure);
  hook text := 'if new.kind = ''posted'' or new.user_id = new.actor_id then return new; end if;';
begin
  if position('new.target_kind = ''lesson''' in src) > 0 then return; end if;
  if (length(src) - length(replace(src, hook, ''))) / length(hook) <> 1 then
    raise exception 'Migration 290 stopped: the phone alerts function is not as expected. Ask Claude to look.';
  end if;
  execute replace(src, hook, hook || E'\n' ||
$add$  -- A private lesson booked or cancelled (migration 290).
  if new.target_kind = 'lesson' then
    select coalesce(nullif(name, ''), handle, 'Someone') into who from public.profiles where id = new.actor_id;
    perform public.send_push(new.user_id, case when new.kind = 'booking' then 'New lesson' else 'Lesson cancelled' end,
      coalesce(who, 'Someone') || case when new.kind = 'booking' then ' booked ' else ' cancelled ' end || coalesce(new.preview, 'a lesson'),
      case when exists (select 1 from public.coaches c join public.lessons l on l.coach_id = c.id where l.id::text = new.target_id and c.user_id = new.user_id)
        then '/coach-studio' else '/coaches' end);
    return new;
  end if;$add$);
end $$;

-- The day before (or a few hours before, for one booked late), by day where the lesson is.
create or replace function public.remind_lessons(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = public as $$
declare
  l public.lessons;
  coach_user uuid;
  coach_name text;
  player_name text;
  words text;
  n int := 0;
begin
  for l in update public.lessons x set reminded_at = p_now
      where x.reminded_at is null and x.cancelled_at is null and x.player_id is not null
        and x.starts_at > p_now + interval '1 hour' and x.starts_at <= p_now + interval '24 hours' and x.created_at < p_now - interval '2 hours'
        and extract(hour from p_now at time zone x.tz) between 8 and 20
      returning x.* loop
    begin
      select c.user_id, split_part(p.name, ' ', 1) into coach_user, coach_name from public.coaches c join public.profiles p on p.id = c.user_id where c.id = l.coach_id;
      select split_part(p.name, ' ', 1) into player_name from public.profiles p where p.id = l.player_id;
      words := case when (l.starts_at at time zone l.tz)::date = (p_now at time zone l.tz)::date then 'Today at ' else 'Tomorrow at ' end
        || to_char(l.starts_at at time zone l.tz, 'FMHH12:MIam') || ', ' || (l.place ->> 'name') || '.';
      perform public.lesson_alert(l.player_id, 'Your lesson with ' || coalesce(nullif(coach_name, ''), 'your coach'), words, '/coaches');
      perform public.lesson_alert(coach_user, 'Your lesson with ' || coalesce(nullif(player_name, ''), 'a player'), words, '/coach-studio');
      n := n + 1;
    exception when others then
      raise warning 'reminding about lesson %: %', l.id, sqlerrm;
    end;
  end loop;
  return n;
end $$;

select cron.schedule('courtside-remind-lessons', '50 * * * *', 'select public.remind_lessons()');

-- ------------------------------------------------------------------ 5. reviews
-- Someone a coach has answered, or who has had a lesson with them, can review them.
drop policy if exists "review a coach who answered you" on public.coach_reviews;
drop policy if exists "review a coach who taught you" on public.coach_reviews;
create or replace function public.had_lesson_with(p_coach uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lessons l where l.coach_id = p_coach and l.player_id = auth.uid() and l.cancelled_at is null and l.ends_at <= now());
$$;
create policy "review a coach who taught you" on public.coach_reviews for insert with check (
  auth.uid() = author_id and (
    exists (select 1 from public.coaching_requests r where r.user_id = auth.uid() and r.coach_id = coach_reviews.coach_id::text and r.status = 'answered')
    or public.had_lesson_with(coach_id)));

-- ------------------------------------------------------------------ 6. who may call what
do $$
declare
  f text;
begin
  foreach f in array array['lesson_when(public.lessons)', 'lesson_times(public.lesson_setups, int, int)', 'lesson_open_to(public.lesson_setups, uuid)',
    'lesson_alert(uuid, text, text, text)', 'lesson_is_off(uuid, public.lessons, text, text)', 'lessons_off(uuid, uuid)', 'lessons_on_block()', 'lessons_on_suspend()', 'lesson_deleted()', 'remind_lessons(timestamptz)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    if has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'Migration 290 stopped: anyone could call %.', f; end if;
  end loop;
  foreach f in array array['open_lessons()', 'my_lessons()', 'set_lesson_setup(boolean, jsonb, jsonb, text, jsonb, int, text)', 'set_lesson_day_off(date, boolean)',
    'book_lesson(uuid, timestamptz, int, int, int, text, boolean, text)', 'hold_lesson_time(timestamptz, int, text)', 'cancel_lesson(uuid)', 'had_lesson_with(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
    if has_function_privilege('anon', 'public.' || f, 'execute') then raise exception 'Migration 290 stopped: a visitor could call %.', f; end if;
  end loop;
  revoke all on function public.lesson_page(uuid) from public;
  grant execute on function public.lesson_page(uuid) to anon, authenticated;
  if has_table_privilege('authenticated', 'public.lessons', 'select') or has_table_privilege('authenticated', 'public.lesson_setups', 'select')
     or has_table_privilege('anon', 'public.lessons', 'select') or has_table_privilege('anon', 'public.lesson_setups', 'select') then
    raise exception 'Migration 290 stopped: the result was not as planned; nothing was changed.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only check: expect one row, 50 * * * *:
-- select jobname, schedule from cron.job where jobname = 'courtside-remind-lessons';
