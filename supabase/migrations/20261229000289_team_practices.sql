-- CourtSide · migration 289: practices (Dec 29, owner: "a whole system where a coach can see who's coming to practice").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece: if a check fails, nothing changes.
-- Safe to run more than once. Undo: supabase/rollback/289_undo.sql. Needs 60, 67, 76, 98, 106 and 117.
--
-- In plain words: whoever runs a group (an admin of it, known to be an adult) can set its practices: which days of the
-- week, when, where, and until what date. Everyone in the group is asked if they are coming, a few days before each one.
-- They say yes or can't, with a few words why if they like. The coach sees who is coming, who can't and who has not
-- answered, can remind those, can answer for someone who told them in person, and marks who was there.
--
-- Who sees what (teams have teenagers in them):
--   * A practice's time and place: only people in that group, never signed-out visitors, never anyone blocked with the coach.
--   * Setting practices turns on "Ask to join" for the group, and it stays on while it has any, so a stranger can't let
--     themselves in and read when and where its players will be.
--   * Who is coming: the coach has the whole list. A player sees how many, and the names only of people they follow, so
--     the count is all a new face in the group gets.
--   * Why someone can't come: the coach who set the practice, nobody else, and it is wiped a few days after.
--   * Taken out of the group (or leaving it): your answers go. The coach leaving, or no longer running it, ends the practices.
--
-- Nothing here is a hit: no map, no open list, no "near you" alerts, no chat of its own.
-- Phone alerts open the group's page (/g/<id>), which every version of the app has.
--
-- The app calls: set_practice, my_practices, answer_practice, mark_practice, remind_practice, save_practice,
-- call_off_practice, stop_practice. pg_cron calls ask_practices at 35 past every hour.
-- Errors the app relies on, word for word: not_admin, adults_only, blocked_words, bad_practice, too_many, not_found,
-- practice_over, practice_full, too_soon, slow_down, has_practices, suspended.
begin;

do $$
begin
  if to_regclass('public.feed_group_members') is null or to_regprocedure('public.is_feed_group_admin(uuid, uuid)') is null
     or to_regprocedure('public.known_adult(uuid)') is null or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.is_suspended(uuid)') is null or to_regprocedure('public.words_found(text, text)') is null
     or to_regprocedure('public.clean_group_text(text, integer)') is null or to_regprocedure('public.send_push(uuid, text, text, text)') is null then
    raise exception 'Migration 289 stopped before changing anything: something it needs is missing.';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'Migration 289 stopped before changing anything: the scheduler (pg_cron) is off, so nobody would be asked.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. what is kept
create table if not exists public.team_practices (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.feed_groups (id) on delete cascade,
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  -- Days of the week, Monday 1 to Sunday 7, by the clock on the coach's wall.
  days        smallint[] not null check (cardinality(days) between 1 and 7 and days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  start_min   smallint not null check (start_min between 0 and 1439),
  minutes     smallint not null check (minutes between 15 and 480),
  tz          text not null,
  starts_on   date not null,
  until       date not null check (until >= starts_on and until <= starts_on + 370),
  place       jsonb not null,
  courts      smallint check (courts between 1 and 50),
  max_players smallint check (max_players between 1 and 200),
  -- How many days before each one the team is asked, at 9 in the morning.
  ask_days    smallint not null default 2 check (ask_days between 0 and 7),
  note        text check (note is null or char_length(note) <= 280),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz
);
create index if not exists team_practices_group on public.team_practices (group_id) where ended_at is null;
create index if not exists team_practices_coach on public.team_practices (coach_id) where ended_at is null;

-- One day of it, once something has happened to that day.
create table if not exists public.team_practice_days (
  practice_id uuid not null references public.team_practices (id) on delete cascade,
  day         date not null,
  asked_at    timestamptz,
  reminded_at timestamptz,
  called_off  boolean not null default false,
  saved_at    timestamptz,
  primary key (practice_id, day)
);

create table if not exists public.team_practice_answers (
  practice_id uuid not null references public.team_practices (id) on delete cascade,
  day         date not null,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- Null: they never said, and the coach only marked whether they were there.
  coming      boolean,
  why         text check (why is null or char_length(why) <= 80),
  by_coach    boolean not null default false,
  came        boolean,
  answered_at timestamptz not null default now(),
  -- When they were last told that it moved, so a coach trying out times never sends one alert after another.
  told_at     timestamptz,
  primary key (practice_id, day, user_id)
);
create index if not exists team_practice_answers_user on public.team_practice_answers (user_id);

alter table public.team_practices enable row level security;
alter table public.team_practice_days enable row level security;
alter table public.team_practice_answers enable row level security;
-- Read and changed only through the functions below.
revoke all on public.team_practices, public.team_practice_days, public.team_practice_answers from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. helpers (nobody can call these directly)
-- When that day's practice starts. Null when there is none that day.
create or replace function public.practice_start(p public.team_practices, d date)
returns timestamptz language sql stable set search_path = public as $$
  select case when d between p.starts_on and p.until and extract(isodow from d)::smallint = any (p.days)
    then (d::timestamp + make_interval(mins => p.start_min::int)) at time zone p.tz end;
$$;

-- The players of it: everyone in the group but the coach, anyone the coach is blocked with, and suspended accounts.
create or replace function public.practice_team(p public.team_practices)
returns table (user_id uuid, joined_at timestamptz) language sql stable security definer set search_path = public as $$
  select m.user_id, m.joined_at from public.feed_group_members m
   where m.group_id = p.group_id and m.user_id <> p.coach_id
     and not public.is_blocked_between(p.coach_id, m.user_id) and not public.is_suspended(m.user_id);
$$;

-- "Thursday, Jan 7 at 4:00pm", for phone alerts.
create or replace function public.practice_when(p public.team_practices, d date)
returns text language sql stable set search_path = public as $$
  select to_char(d, 'FMDay, Mon FMDD') || ' at ' || to_char(d::timestamp + make_interval(mins => p.start_min::int), 'FMHH12:MIam');
$$;

-- When the team is asked about a day: 9 in the morning, that many days before. Not the same morning for one that starts
-- by 10, when it would come too late to answer.
create or replace function public.practice_ask_days(p public.team_practices)
returns int language sql immutable set search_path = public as $$
  select case when p.start_min <= 600 then greatest(p.ask_days, 1) else p.ask_days end::int;
$$;

-- One phone alert, unless they muted or blocked the coach. Never stops what called it.
create or replace function public.practice_alert(p public.team_practices, who uuid, body text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.user_state s where s.user_id = who
      and (p.coach_id::text = any (coalesce(s.blocked_ids, '{}')) or p.coach_id::text = any (coalesce(s.muted_ids, '{}')))) then return; end if;
  perform public.send_push(who, (select g.name from public.feed_groups g where g.id = p.group_id), body, '/g/' || p.group_id);
exception when others then
  raise warning 'practice alert: %', sqlerrm;
end $$;

-- The practice, held still, for the coach who set it and still runs the group. Anyone else: as if it were not there.
create or replace function public.practice_of_mine(which uuid)
returns public.team_practices language plpgsql security definer set search_path = public as $$
declare
  p public.team_practices;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into p from public.team_practices where id = which and coach_id = auth.uid() and ended_at is null for update;
  if not found or not public.is_feed_group_admin(p.group_id, auth.uid()) then raise exception 'not_found'; end if;
  if public.is_suspended(auth.uid()) then raise exception 'suspended'; end if;
  return p;
end $$;

-- It has ended: whoever said yes to a day still to come is told. Nothing when the whole group is gone.
create or replace function public.practice_tell_ended(p public.team_practices)
returns void language plpgsql security definer set search_path = public as $$
declare
  who uuid;
begin
  if not exists (select 1 from public.feed_groups g where g.id = p.group_id) then return; end if;
  for who in select distinct a.user_id from public.team_practice_answers a join public.practice_team(p) t on t.user_id = a.user_id
      where a.practice_id = p.id and a.coming and public.practice_start(p, a.day) > now()
        and not exists (select 1 from public.team_practice_days x where x.practice_id = p.id and x.day = a.day and x.called_off) loop
    perform public.practice_alert(p, who, 'Your practices with this coach have ended. The ones you said yes to are off.');
  end loop;
end $$;

-- Ends one: they are told, then the answers go, reasons and all.
create or replace function public.practice_end(which uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.team_practices;
begin
  update public.team_practices set ended_at = now() where id = which and ended_at is null returning * into p;
  if not found then return; end if;
  perform public.practice_tell_ended(p);
  delete from public.team_practice_answers where practice_id = which;
end $$;

-- The coach's account deleted: the practice goes with it, and they are told all the same.
create or replace function public.practice_deleted()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.ended_at is null then perform public.practice_tell_ended(old); end if;
  return old;
exception when others then
  raise warning 'practice deleted: %', sqlerrm;
  return old;
end $$;
drop trigger if exists practice_deleted on public.team_practices;
create trigger practice_deleted before delete on public.team_practices for each row execute function public.practice_deleted();

revoke all on function public.practice_deleted() from public, anon, authenticated;
revoke all on function public.practice_tell_ended(public.team_practices) from public, anon, authenticated;
revoke all on function public.practice_ask_days(public.team_practices) from public, anon, authenticated;
revoke all on function public.practice_end(uuid) from public, anon, authenticated;
revoke all on function public.practice_start(public.team_practices, date) from public, anon, authenticated;
revoke all on function public.practice_team(public.team_practices) from public, anon, authenticated;
revoke all on function public.practice_when(public.team_practices, date) from public, anon, authenticated;
revoke all on function public.practice_alert(public.team_practices, uuid, text) from public, anon, authenticated;
revoke all on function public.practice_of_mine(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. the group stays a team
-- While a group has practices, people have to ask to join it.
create or replace function public.practice_group_asks()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.ask_to_join and old.ask_to_join and exists (
    select 1 from public.team_practices t where t.group_id = new.id and t.ended_at is null and t.until >= (now() at time zone t.tz)::date) then
    -- Saved together with a new name or description, those are kept and asking stays on: a phone app from before this step
    -- would only say "didn't go through" and lose them.
    if (new.name, new.description) is distinct from (old.name, old.description) then
      new.ask_to_join := true;
      return new;
    end if;
    raise exception 'has_practices';
  end if;
  return new;
end $$;
revoke all on function public.practice_group_asks() from public, anon, authenticated;
drop trigger if exists practice_group_asks on public.feed_groups;
create trigger practice_group_asks before update of ask_to_join on public.feed_groups
  for each row execute function public.practice_group_asks();

-- Out of the group: your answers go, and practices you coach there end. No longer running it: they end too.
create or replace function public.practice_member_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.role = 'admin' then return null; end if;
  perform public.practice_end(t.id) from public.team_practices t where t.group_id = old.group_id and t.coach_id = old.user_id and t.ended_at is null;
  if tg_op = 'DELETE' then
    delete from public.team_practice_answers a using public.team_practices t
      where a.practice_id = t.id and t.group_id = old.group_id and a.user_id = old.user_id;
  end if;
  return null;
end $$;
revoke all on function public.practice_member_changed() from public, anon, authenticated;
drop trigger if exists practice_member_changed on public.feed_group_members;
create trigger practice_member_changed after delete or update of role on public.feed_group_members
  for each row execute function public.practice_member_changed();

-- ------------------------------------------------------------------ 4. what the app calls
-- Sets a group's practice, or changes one (`which`). Answers already given stay with their day.
create or replace function public.set_practice(g uuid, which uuid, p_days int[], p_start int, p_minutes int, p_tz text, p_from date, p_until date,
  p_place jsonb, p_courts int, p_max int, p_ask int, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  was public.team_practices;
  p public.team_practices;
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 280)), '');
  v_name text := public.clean_group_text(p_place ->> 'name', 120);
  v_place jsonb;
  v_days smallint[];
  who uuid;
  told uuid[] := '{}';
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  if not public.is_feed_group_admin(g, me) then raise exception 'not_admin'; end if;
  if not public.known_adult(me) then raise exception 'adults_only'; end if;
  if public.words_found(v_note, 'severe') or public.words_found(v_name, 'severe') then raise exception 'blocked_words'; end if;
  select array_agg(distinct x::smallint order by x::smallint) into v_days from unnest(p_days) x where x between 1 and 7;
  if v_days is null or v_name is null or p_start is null or p_start not between 0 and 1439 or p_minutes is null or p_minutes not between 15 and 480
     or p_from is null or p_until is null or p_until < p_from or p_until > p_from + 370
     or p_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz)
     or p_courts not between 1 and 50 or p_max not between 1 and 200 or p_ask is null or p_ask not between 0 and 7 then
    raise exception 'bad_practice';
  end if;
  -- A practice being changed may have started long ago; a new one can't.
  if which is null and p_from < (now() at time zone p_tz)::date then raise exception 'bad_practice'; end if;
  -- Only these four, whatever else was sent.
  begin
    v_place := jsonb_strip_nulls(jsonb_build_object('name', v_name, 'id', left(p_place ->> 'id', 80),
      'lat', (p_place ->> 'lat')::double precision, 'lng', (p_place ->> 'lng')::double precision));
  exception when others then raise exception 'bad_practice'; end;

  -- One at a time per group, so the most can't be passed by a burst.
  perform 1 from public.feed_groups f where f.id = g for no key update;
  if which is not null then
    was := public.practice_of_mine(which);
    if was.group_id <> g then raise exception 'not_found'; end if;
    update public.team_practices set days = v_days, start_min = p_start, minutes = p_minutes, tz = p_tz, starts_on = p_from, until = p_until,
        place = v_place, courts = p_courts, max_players = p_max, ask_days = p_ask, note = v_note
      where id = which returning * into p;
  else
    if (select count(*) from public.team_practices t where t.group_id = g and t.ended_at is null and t.until >= (now() at time zone t.tz)::date) >= 10 then
      raise exception 'too_many';
    end if;
    if (select count(*) from public.team_practices t where t.coach_id = me and t.created_at > now() - interval '1 day') >= 20 then raise exception 'slow_down'; end if;
    insert into public.team_practices (group_id, coach_id, days, start_min, minutes, tz, starts_on, until, place, courts, max_players, ask_days, note)
      values (g, me, v_days, p_start, p_minutes, p_tz, p_from, p_until, v_place, p_courts, p_max, p_ask, v_note) returning * into p;
  end if;
  if not exists (select 1 from generate_series(greatest(p.starts_on, (now() at time zone p.tz)::date),
                   least(p.until, greatest(p.starts_on, (now() at time zone p.tz)::date) + 7), interval '1 day') x
                 where public.practice_start(p, x::date) > now()) then
    raise exception 'bad_practice';
  end if;
  update public.feed_groups set ask_to_join = true where id = g and not ask_to_join;

  -- Moved, or their day is no longer one of them: whoever said yes is told, at most once in ten minutes.
  if which is not null then
    for who in update public.team_practice_answers a set told_at = now()
       where a.practice_id = p.id and a.coming and public.practice_start(was, a.day) > now()
         and ((was.start_min, was.tz, was.place) is distinct from (p.start_min, p.tz, p.place) or public.practice_start(p, a.day) is null)
         and not exists (select 1 from public.team_practice_days x where x.practice_id = p.id and x.day = a.day and x.called_off)
         and not exists (select 1 from public.team_practice_answers b where b.practice_id = p.id and b.user_id = a.user_id and b.told_at > now() - interval '10 minutes')
       returning a.user_id loop
      if not (who = any (told)) then
        told := told || who;
        if exists (select 1 from public.practice_team(p) t where t.user_id = who) then
          perform public.practice_alert(p, who, 'Your practice has changed. Check the new day, time and place.');
        end if;
      end if;
    end loop;
    -- Answers to a day it no longer has are kept, unseen: put back by a coach who slipped, the day has them again.
  end if;
  return p.id;
end $$;

-- Practices from now to two weeks on, in every group you are in. A coach's own come with the whole team, and stay two
-- days after, to mark who was there.
create or replace function public.my_practices()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'practiceId', s.id, 'groupId', s.group_id, 'day', s.day, 'startsAt', s.at, 'minutes', s.minutes, 'place', s.place,
        'courts', s.courts, 'maxPlayers', s.max_players, 'note', s.note, 'coachId', s.coach_id,
        'days', to_jsonb(s.days), 'startMin', s.start_min, 'tz', s.tz, 'from', s.starts_on, 'until', s.until, 'askDays', s.ask_days,
        'calledOff', coalesce(s.called_off, false), 'saved', s.saved_at is not null, 'remindedAt', case when s.mine then s.reminded_at end,
        'yours', s.mine,
        'answer', (select a.coming from public.team_practice_answers a where a.practice_id = s.id and a.day = s.day and a.user_id = me),
        'why', (select a.why from public.team_practice_answers a where a.practice_id = s.id and a.day = s.day and a.user_id = me),
        'team', (select count(*) from public.practice_team(s.p)),
        'coming', (select count(*) from public.practice_team(s.p) t join public.team_practice_answers a
                     on a.practice_id = s.id and a.day = s.day and a.user_id = t.user_id where a.coming),
        -- Only people you follow, by name.
        'names', case when s.mine then '[]'::jsonb else (select coalesce(jsonb_agg(t.user_id order by t.joined_at), '[]'::jsonb)
                     from public.practice_team(s.p) t join public.team_practice_answers a on a.practice_id = s.id and a.day = s.day and a.user_id = t.user_id
                    where a.coming and t.user_id <> me and not public.is_blocked_between(me, t.user_id)
                      and exists (select 1 from public.follows f where f.follower_id = me and f.following_id = t.user_id)) end,
        'players', case when s.mine then (select coalesce(jsonb_agg(jsonb_build_object(
                       'id', t.user_id, 'coming', a.coming, 'why', a.why, 'came', a.came) order by t.joined_at, t.user_id), '[]'::jsonb)
                     from public.practice_team(s.p) t left join public.team_practice_answers a on a.practice_id = s.id and a.day = s.day and a.user_id = t.user_id) end
      ) order by s.at, s.id)
    from (
      select p.*, p as p, x.d::date as day, public.practice_start(p, x.d::date) as at, d.called_off, d.saved_at, d.reminded_at, p.coach_id = me as mine
        from public.team_practices p
        join public.feed_group_members m on m.group_id = p.group_id and m.user_id = me
        cross join lateral generate_series((now() at time zone p.tz)::date - 2, (now() at time zone p.tz)::date + 14, interval '1 day') x(d)
        left join public.team_practice_days d on d.practice_id = p.id and d.day = x.d::date
       where p.ended_at is null and public.practice_start(p, x.d::date) is not null
         and (p.coach_id = me or not public.is_blocked_between(me, p.coach_id))
         and (p.coach_id <> me or m.role = 'admin')
         and (p.coach_id = me or public.practice_start(p, x.d::date) + make_interval(mins => p.minutes::int) > now())
    ) s), '[]'::jsonb);
end $$;

-- Coming, or not (with a few words why, for the coach alone).
create or replace function public.answer_practice(which uuid, d date, yes boolean, p_why text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  p public.team_practices;
  v_why text := case when yes then null else public.clean_group_text(p_why, 80) end;
begin
  if me is null then raise exception 'not signed in'; end if;
  if yes is null then raise exception 'bad_practice'; end if;
  -- Held, so two people can't both take the last place.
  select * into p from public.team_practices where id = which and ended_at is null for update;
  if not found or not exists (select 1 from public.practice_team(p) t where t.user_id = me) then raise exception 'not_found'; end if;
  if public.practice_start(p, d) is null or public.practice_start(p, d) <= now() or d > (now() at time zone p.tz)::date + 15
     or exists (select 1 from public.team_practice_days x where x.practice_id = which and x.day = d and x.called_off) then
    raise exception 'practice_over';
  end if;
  if public.words_found(v_why, 'severe') then raise exception 'blocked_words'; end if;
  if yes and p.max_players is not null and (
    select count(*) from public.practice_team(p) t join public.team_practice_answers a on a.practice_id = which and a.day = d and a.user_id = t.user_id
     where a.coming and t.user_id <> me) >= p.max_players then
    raise exception 'practice_full';
  end if;
  insert into public.team_practice_answers (practice_id, day, user_id, coming, why) values (which, d, me, yes, v_why)
    on conflict (practice_id, day, user_id) do update set coming = excluded.coming, why = excluded.why, by_coach = false, answered_at = now();
end $$;

-- The coach answers for someone who told them in person.
create or replace function public.mark_practice(which uuid, d date, who uuid, yes boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.team_practices := public.practice_of_mine(which);
begin
  if yes is null or not exists (select 1 from public.practice_team(p) t where t.user_id = who) then raise exception 'not_found'; end if;
  if public.practice_start(p, d) is null or public.practice_start(p, d) <= now() or d > (now() at time zone p.tz)::date + 15 then raise exception 'practice_over'; end if;
  insert into public.team_practice_answers (practice_id, day, user_id, coming, by_coach) values (which, d, who, yes, true)
    on conflict (practice_id, day, user_id) do update set coming = excluded.coming, why = null, by_coach = true, answered_at = now();
end $$;

-- An alert to whoever has not answered; how many. At most once every six hours for a practice.
create or replace function public.remind_practice(which uuid, d date)
returns int language plpgsql security definer set search_path = public as $$
declare
  p public.team_practices := public.practice_of_mine(which);
  who uuid;
  n int := 0;
begin
  if public.practice_start(p, d) is null or public.practice_start(p, d) <= now() or d > (now() at time zone p.tz)::date + 15
     or exists (select 1 from public.team_practice_days x where x.practice_id = which and x.day = d and x.called_off) then
    raise exception 'practice_over';
  end if;
  if exists (select 1 from public.team_practice_days x where x.practice_id = which and x.day = d and x.reminded_at > now() - interval '6 hours') then
    raise exception 'too_soon';
  end if;
  insert into public.team_practice_days (practice_id, day, asked_at, reminded_at) values (which, d, now(), now())
    on conflict (practice_id, day) do update set reminded_at = now(), asked_at = coalesce(team_practice_days.asked_at, now());
  for who in select t.user_id from public.practice_team(p) t
      where not exists (select 1 from public.team_practice_answers a where a.practice_id = which and a.day = d and a.user_id = t.user_id and a.coming is not null) loop
    perform public.practice_alert(p, who, 'Your coach is waiting for your answer: are you coming ' || public.practice_when(p, d) || '? Answer on the website, or tell your coach.');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Who was there: from half an hour before it starts until two days after.
create or replace function public.save_practice(which uuid, d date, here uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.team_practices := public.practice_of_mine(which);
  at timestamptz := public.practice_start(p, d);
begin
  if at is null or now() < at - interval '30 minutes' or d < (now() at time zone p.tz)::date - 2
     or exists (select 1 from public.team_practice_days x where x.practice_id = which and x.day = d and x.called_off) then
    raise exception 'practice_over';
  end if;
  insert into public.team_practice_answers (practice_id, day, user_id, coming, came)
    select which, d, t.user_id, null, t.user_id = any (coalesce(here, '{}')) from public.practice_team(p) t
    on conflict (practice_id, day, user_id) do update set came = excluded.came;
  insert into public.team_practice_days (practice_id, day, saved_at) values (which, d, now())
    on conflict (practice_id, day) do update set saved_at = now();
end $$;

-- One day is off. Everyone who has not said they can't come is told.
create or replace function public.call_off_practice(which uuid, d date)
returns void language plpgsql security definer set search_path = public as $$
declare
  p public.team_practices := public.practice_of_mine(which);
  who uuid;
begin
  if public.practice_start(p, d) is null or public.practice_start(p, d) <= now() or d > (now() at time zone p.tz)::date + 15 then raise exception 'practice_over'; end if;
  if exists (select 1 from public.team_practice_days x where x.practice_id = which and x.day = d and x.called_off) then return; end if;
  insert into public.team_practice_days (practice_id, day, called_off) values (which, d, true)
    on conflict (practice_id, day) do update set called_off = true;
  for who in select t.user_id from public.practice_team(p) t
      where not exists (select 1 from public.team_practice_answers a where a.practice_id = which and a.day = d and a.user_id = t.user_id and a.coming is false) loop
    perform public.practice_alert(p, who, 'Practice is off: ' || public.practice_when(p, d) || '.');
  end loop;
end $$;

-- No more of them. Whoever said yes to one still to come is told.
create or replace function public.stop_practice(which uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.practice_of_mine(which);
  perform public.practice_end(which);
end $$;

-- ------------------------------------------------------------------ 5. asking the team
create or replace function public.ask_practices(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = public as $$
declare
  p public.team_practices;
  d date;
  today date;
  who uuid;
  n int := 0;
begin
  -- Why someone couldn't come is nobody's business once the coach can't see that day any more.
  update public.team_practice_answers set why = null where why is not null and day < (p_now at time zone 'UTC')::date - 4;
  for p in select * from public.team_practices t where t.ended_at is null and t.until >= (p_now at time zone t.tz)::date order by t.created_at loop
    begin
      -- By day where the practice is.
      continue when extract(hour from p_now at time zone p.tz) not between 9 and 19;
      continue when public.is_suspended(p.coach_id);
      today := (p_now at time zone p.tz)::date;
      for d in select x::date from generate_series(today, today + public.practice_ask_days(p), interval '1 day') x loop
        continue when coalesce(public.practice_start(p, d) <= p_now, true);
        insert into public.team_practice_days as x (practice_id, day, asked_at) values (p.id, d, p_now)
          on conflict (practice_id, day) do update set asked_at = p_now where x.asked_at is null and not x.called_off;
        continue when not found;
        for who in select t.user_id from public.practice_team(p) t
            where not exists (select 1 from public.team_practice_answers a where a.practice_id = p.id and a.day = d and a.user_id = t.user_id and a.coming is not null) loop
          perform public.practice_alert(p, who, 'Practice ' || public.practice_when(p, d) || '. Are you coming? Answer on the website, or tell your coach.');
          n := n + 1;
        end loop;
      end loop;
    exception when others then
      raise warning 'asking for practice %: %', p.id, sqlerrm;
    end;
  end loop;
  return n;
end $$;
revoke all on function public.ask_practices(timestamptz) from public, anon, authenticated;

select cron.schedule('courtside-ask-practices', '35 * * * *', 'select public.ask_practices()');

do $$
declare
  f text;
begin
  foreach f in array array['set_practice(uuid, uuid, int[], int, int, text, date, date, jsonb, int, int, int, text)', 'my_practices()',
    'answer_practice(uuid, date, boolean, text)', 'mark_practice(uuid, date, uuid, boolean)', 'remind_practice(uuid, date)',
    'save_practice(uuid, date, uuid[])', 'call_off_practice(uuid, date)', 'stop_practice(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
    if has_function_privilege('anon', 'public.' || f, 'execute') then raise exception 'Migration 289 stopped: anyone could call %.', f; end if;
  end loop;
  if has_table_privilege('authenticated', 'public.team_practices', 'select') or has_table_privilege('authenticated', 'public.team_practice_answers', 'select')
     or has_table_privilege('authenticated', 'public.team_practice_days', 'select') or has_function_privilege('authenticated', 'public.ask_practices(timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'public.practice_of_mine(uuid)', 'execute') then
    raise exception 'Migration 289 stopped: the result was not as planned; nothing was changed.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only check: expect one row, 35 * * * *:
-- select jobname, schedule from cron.job where jobname = 'courtside-ask-practices';
