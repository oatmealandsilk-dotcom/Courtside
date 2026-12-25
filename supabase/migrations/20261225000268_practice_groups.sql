-- 268: practice groups (Dec 25, owner: "in the groups they have group streaks wherever at the beginning of the week
-- that's how many days are gonna play that week and then if they … miss a hit in the whole group streak goes back to
-- zero"). NOT RUN YET: needs the owner's OK. Takes the place of 265 (crews), which never ran and is gone.
--
-- In plain words: a practice group is one of your ordinary groups (migration 67). Each person in it says how many days
-- they will play this week, Monday to Sunday. If everyone does, the group's streak goes up a week; if anyone doesn't,
-- it starts again at 0.
--   * One practice group per person. A day counts once however many sessions are on it; gym and runs don't count.
--   * Your number carries over until you change it. On Monday it can be anything. After that it can go up, but a
--     lower one starts next Monday, so nobody drops out of a week they are about to miss.
--   * Someone who first picks after Monday counts from next Monday, so half a week never breaks a streak.
--   * A week is settled a day after its Sunday, so Sunday's tennis can be logged on Monday. Once settled it stays,
--     whoever joins, leaves or deletes a session later.
--   * People in the group see each other's COUNT of days and number, never the sessions (those stay private).
--   * A group of one has no weeks: a streak needs two people counting.
--
-- The app calls my_practice_group(monday) and set_practice_days(group, monday, days); `monday` is this week's Monday
-- on the player's own calendar. Needs 39 and 67. Only adds things; older app versions never ask for them.
-- Safe to run more than once. Undo: supabase/rollback/268_undo.sql.

do $$
begin
  if to_regclass('public.feed_group_members') is null or to_regclass('public.practice_sessions') is null
     or to_regprocedure('public.blocked_with(uuid)') is null then
    raise exception 'Migration 268 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. what is kept
create table if not exists public.practice_group_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  group_id uuid not null references public.feed_groups (id) on delete cascade,
  -- The Monday of the first week they count in.
  counts_from date not null,
  created_at timestamptz not null default now()
);
create index if not exists practice_group_members_group on public.practice_group_members (group_id);

-- A number of days, from the week it starts in until a later one.
create table if not exists public.practice_group_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.feed_groups (id) on delete cascade,
  week date not null,
  days int not null check (days between 1 and 7),
  primary key (user_id, group_id, week)
);

-- How each finished week went.
create table if not exists public.practice_group_weeks (
  group_id uuid not null references public.feed_groups (id) on delete cascade,
  week date not null,
  made boolean not null,
  primary key (group_id, week)
);

alter table public.practice_group_members enable row level security;
alter table public.practice_group_days enable row level security;
alter table public.practice_group_weeks enable row level security;
-- Read and changed only through the functions below.
revoke all on public.practice_group_members, public.practice_group_days, public.practice_group_weeks from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. helpers (nobody can call these directly)
create or replace function public.practice_days_done(who uuid, monday date)
returns int language sql stable security definer set search_path = public as $$
  select count(distinct day)::int from public.practice_sessions
   where user_id = who and day >= monday and day < monday + 7 and kind <> 'fitness';
$$;

create or replace function public.practice_days_goal(who uuid, g uuid, monday date)
returns int language sql stable security definer set search_path = public as $$
  select days from public.practice_group_days
   where user_id = who and group_id = g and week <= monday order by week desc limit 1;
$$;

-- Whether everyone counting that week did their days. Null when fewer than two people were.
create or replace function public.practice_week_made(g uuid, monday date)
returns boolean language sql stable security definer set search_path = public as $$
  select case when count(*) >= 2
    then bool_and(public.practice_days_done(m.user_id, monday) >= coalesce(public.practice_days_goal(m.user_id, g, monday), 1)) end
    from public.practice_group_members m where m.group_id = g and m.counts_from <= monday;
$$;

-- Writes down every finished week not written down yet. The whole world is past Sunday once it is Tuesday in UTC.
create or replace function public.settle_practice_group(g uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  w date;
begin
  select greatest(min(counts_from), today - 371) into w from public.practice_group_members where group_id = g;
  if w is null then return; end if;
  w := date_trunc('week', w)::date;
  select greatest(w, coalesce(max(week) + 7, w)) into w from public.practice_group_weeks where group_id = g;
  while w + 8 <= today loop
    insert into public.practice_group_weeks (group_id, week, made)
      select g, w, x.made from (select public.practice_week_made(g, w) as made) x where x.made is not null
      on conflict (group_id, week) do nothing;
    w := w + 7;
  end loop;
end $$;

-- Leaving a group (or being taken out) ends your part in its weeks. Finished weeks are written down first.
create or replace function public.practice_group_left()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.practice_group_members where user_id = old.user_id and group_id = old.group_id) then
    perform public.settle_practice_group(old.group_id);
    delete from public.practice_group_members where user_id = old.user_id and group_id = old.group_id;
    delete from public.practice_group_days where user_id = old.user_id and group_id = old.group_id;
  end if;
  return old;
end $$;
drop trigger if exists practice_group_left on public.feed_group_members;
create trigger practice_group_left before delete on public.feed_group_members
  for each row execute function public.practice_group_left();

create or replace function public.check_practice_monday(monday date)
returns void language plpgsql stable set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  if monday is null or extract(isodow from monday) <> 1 or monday > today + 1 or monday < today - 7 then
    raise exception 'bad_week';
  end if;
end $$;

revoke all on function public.practice_days_done(uuid, date) from public, anon, authenticated;
revoke all on function public.practice_days_goal(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.practice_week_made(uuid, date) from public, anon, authenticated;
revoke all on function public.settle_practice_group(uuid) from public, anon, authenticated;
revoke all on function public.practice_group_left() from public, anon, authenticated;
revoke all on function public.check_practice_monday(date) from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. what the app calls
-- Your practice group's week. Null when you have none.
create or replace function public.my_practice_group(monday date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  g uuid;
  last_miss date;
  streak int;
  this_made boolean;
  last_made boolean;
  last_open boolean := false;
begin
  if me is null then return null; end if;
  perform public.check_practice_monday(monday);
  select group_id into g from public.practice_group_members where user_id = me;
  if g is null then return null; end if;
  perform public.settle_practice_group(g);

  select max(week) into last_miss from public.practice_group_weeks where group_id = g and not made;
  select count(*)::int into streak from public.practice_group_weeks
   where group_id = g and made and week < monday and (last_miss is null or week > last_miss);
  -- Last week, while it can still be logged.
  if not exists (select 1 from public.practice_group_weeks where group_id = g and week = monday - 7) and monday + 1 > today then
    last_made := public.practice_week_made(g, monday - 7);
    if last_made then streak := streak + 1; end if;
    last_open := last_made is false;
  end if;
  this_made := coalesce(public.practice_week_made(g, monday), false);
  if this_made and not last_open then streak := streak + 1; end if;

  return jsonb_build_object(
    'groupId', g, 'streak', streak, 'thisWeekMade', this_made, 'lastWeekOpen', last_open,
    'rows', (select jsonb_agg(jsonb_build_object(
        'id', x.user_id, 'done', x.done, 'goal', x.goal, 'counts', x.counts, 'picked', x.picked, 'next', x.next)
        order by x.user_id = me desc, x.goal is null, x.joined_at)
      from (
        select fm.user_id, fm.joined_at,
          case when pm.user_id is null then 0 else public.practice_days_done(fm.user_id, monday) end as done,
          case when pm.user_id is not null then public.practice_days_goal(fm.user_id, g, monday) end as goal,
          coalesce(pm.counts_from <= monday, false) as counts,
          exists (select 1 from public.practice_group_days d where d.user_id = fm.user_id and d.group_id = g and d.week = monday) as picked,
          case when fm.user_id = me then (select d.days from public.practice_group_days d
            where d.user_id = me and d.group_id = g and d.week = monday + 7) end as next
        from public.feed_group_members fm
        left join public.practice_group_members pm on pm.user_id = fm.user_id and pm.group_id = g
        where fm.group_id = g and (fm.user_id = me or not public.blocked_with(fm.user_id))
        order by fm.user_id = me desc, pm.user_id is null, fm.joined_at
        limit 60
      ) x));
end $$;

-- Your number of days, and which of your groups is your practice group. 'now' when it is for this week, 'next' when it
-- starts next Monday. Errors the app relies on, word for word: 'not_member', 'bad_days', 'bad_week'.
create or replace function public.set_practice_days(g uuid, monday date, n int)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  fresh boolean := (now() at time zone 'utc')::date <= monday + 1;
  was public.practice_group_members;
  goal int;
begin
  if me is null then raise exception 'not signed in'; end if;
  perform public.check_practice_monday(monday);
  if n is null or n < 1 or n > 7 then raise exception 'bad_days'; end if;
  perform pg_advisory_xact_lock(hashtextextended('practice_days:' || me::text, 268));
  if not exists (select 1 from public.feed_group_members where group_id = g and user_id = me) then raise exception 'not_member'; end if;

  select * into was from public.practice_group_members where user_id = me;
  if was.user_id is null or was.group_id <> g then
    if was.user_id is not null then
      perform public.settle_practice_group(was.group_id);
      delete from public.practice_group_days where user_id = me and group_id = was.group_id;
    end if;
    -- The new group's own finished weeks, before this person is in it.
    perform public.settle_practice_group(g);
    insert into public.practice_group_members (user_id, group_id, counts_from)
      values (me, g, case when fresh then monday else monday + 7 end)
      on conflict (user_id) do update set group_id = excluded.group_id, counts_from = excluded.counts_from, created_at = now();
    insert into public.practice_group_days (user_id, group_id, week, days) values (me, g, monday, n)
      on conflict (user_id, group_id, week) do update set days = excluded.days;
    return case when fresh then 'now' else 'next' end;
  end if;

  goal := public.practice_days_goal(me, g, monday);
  if fresh or goal is null or n >= goal or was.counts_from > monday then
    delete from public.practice_group_days where user_id = me and group_id = g and week > monday;
    insert into public.practice_group_days (user_id, group_id, week, days) values (me, g, monday, n)
      on conflict (user_id, group_id, week) do update set days = excluded.days;
    return case when was.counts_from > monday then 'next' else 'now' end;
  end if;
  insert into public.practice_group_days (user_id, group_id, week, days) values (me, g, monday + 7, n)
    on conflict (user_id, group_id, week) do update set days = excluded.days;
  return 'next';
end $$;

revoke all on function public.my_practice_group(date) from public, anon;
revoke all on function public.set_practice_days(uuid, date, int) from public, anon;
grant execute on function public.my_practice_group(date) to authenticated;
grant execute on function public.set_practice_days(uuid, date, int) to authenticated;
