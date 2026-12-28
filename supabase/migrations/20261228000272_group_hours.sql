-- CourtSide · migration 272: the group number (Dec 27, owner picked "The group number", "but also find a way to include
-- pics and videos like memories").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece: if the check fails, nothing
-- changes. Safe to run more than once. Undo: supabase/rollback/272_undo.sql. Needs 208 and 268.
--
-- In plain words: a practice group sees one number, the hours its people have played between them, over eight weeks, and
-- the eight weeks before that to beat.
--   * Nobody's hours are in it until that person says so (hours_on, off for everyone already in a practice group). Turned
--     off, or the group left, they come out again, past weeks too. Moving to another practice group asks again.
--   * Only from the Monday someone starts counting in the group (counts_from). Gym and runs don't count.
--   * The app is given one total for each week, this one as it goes, the same for everyone in the group. It is never given
--     a session or one person's hours, but someone watching the total move may work out how long another person played.
--     The page says so before you add yours, and that the weeks since you joined come with them.
--   * With only one person's hours in, only that person sees the number.
--   * Blocked either way with someone whose hours are in it: you see no number (never the total less theirs, which would
--     give theirs away).
--   * Photos and videos are not touched here: the page shows posts already in the group's own feed.
-- Phone alerts, each with the person's own switch (alerts):
--   * "You're the last one left": everyone else has played their days. Once a week.
--   * "You've passed last time": the number went past the eight weeks before. Once per eight weeks, only to people
--     whose hours are in it.
--
-- The app calls group_hours(monday) and set_group_hours(share, tell). Older apps never ask for them.
begin;

do $$
begin
  if to_regclass('public.practice_group_members') is null
     or to_regprocedure('public.check_practice_monday(date)') is null
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.send_push_grouped(uuid, text, text, text, text)') is null then
    raise exception 'Migration 272 stopped before changing anything: migrations 208 and 268 have to run first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. what each person said
alter table public.practice_group_members add column if not exists hours_on boolean not null default false;
alter table public.practice_group_members add column if not exists alerts boolean not null default true;

-- A yes is for one group: a new practice group asks again.
create or replace function public.practice_group_moved()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.group_id <> old.group_id then new.hours_on := false; end if;
  return new;
end $$;
revoke all on function public.practice_group_moved() from public, anon, authenticated;
drop trigger if exists practice_group_moved on public.practice_group_members;
create trigger practice_group_moved before update on public.practice_group_members
  for each row execute function public.practice_group_moved();

-- Alerts already sent, so none is sent twice.
create table if not exists public.practice_group_alerts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.feed_groups (id) on delete cascade,
  kind text not null check (kind in ('last', 'passed')),
  starts date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, group_id, kind, starts)
);
alter table public.practice_group_alerts enable row level security;
revoke all on public.practice_group_alerts from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. helpers (nobody can call these directly)
-- The group's weeks up to this one: minutes played, and days played (each person's own).
create or replace function public.group_hour_weeks(g uuid, monday date)
returns table (week date, minutes int, days int) language sql stable security definer set search_path = public as $$
  select date_trunc('week', s.day)::date, sum(s.minutes)::int, count(distinct (s.user_id, s.day))::int
    from public.practice_group_members m
    join public.practice_sessions s on s.user_id = m.user_id
   where m.group_id = g and m.hours_on
     and s.kind <> 'fitness'
     and s.day >= greatest(m.counts_from, monday - 364) and s.day < monday + 7
   group by 1;
$$;
revoke all on function public.group_hour_weeks(uuid, date) from public, anon, authenticated;

-- Who has hours in the number: they said yes, and have tennis in the weeks it covers.
create or replace function public.group_hours_people(g uuid, monday date)
returns setof uuid language sql stable security definer set search_path = public as $$
  select m.user_id from public.practice_group_members m
   where m.group_id = g and m.hours_on and exists (select 1 from public.practice_sessions s
     where s.user_id = m.user_id and s.kind <> 'fitness' and s.day >= greatest(m.counts_from, monday - 364) and s.day < monday + 7);
$$;
revoke all on function public.group_hours_people(uuid, date) from public, anon, authenticated;

-- Whether `viewer` may see the number: at least two people's hours in it, or only their own, and nobody who said yes is
-- someone they are blocked with.
create or replace function public.group_hours_shown(g uuid, monday date, viewer uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (select count(*) >= 2 or coalesce(bool_and(p = viewer), false) from public.group_hours_people(g, monday) p)
    and not exists (select 1 from public.practice_group_members m where m.group_id = g and m.hours_on and public.is_blocked_between(viewer, m.user_id));
$$;
revoke all on function public.group_hours_shown(uuid, date, uuid) from public, anon, authenticated;

-- The Monday this eight weeks began: counted from the week the group was made.
create or replace function public.group_hours_start(g uuid, monday date)
returns date language sql stable security definer set search_path = public as $$
  select case when x.first >= monday then monday else x.first + 56 * ((monday - x.first) / 56) end
    from (select date_trunc('week', created_at at time zone 'utc')::date as first from public.feed_groups where id = g) x;
$$;
revoke all on function public.group_hours_start(uuid, date) from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. what the app calls
-- Your practice group's number. Null when you have no practice group.
create or replace function public.group_hours(monday date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mine public.practice_group_members;
  start date;
  shown boolean;
  weeks jsonb;
  before jsonb;
  best jsonb;
  most jsonb;
begin
  if me is null then return null; end if;
  perform public.check_practice_monday(monday);
  select * into mine from public.practice_group_members where user_id = me;
  if mine.user_id is null then return null; end if;
  start := public.group_hours_start(mine.group_id, monday);
  shown := public.group_hours_shown(mine.group_id, monday, me);
  if shown then
  with w as materialized (select * from public.group_hour_weeks(mine.group_id, monday))
  select
    (select jsonb_agg(coalesce(w.minutes, 0) order by i) from generate_series(0, (monday - start) / 7) i left join w on w.week = start + i * 7),
    (select case when sum(w.minutes) > 0 then jsonb_agg(coalesce(w.minutes, 0) order by i) end from generate_series(0, 7) i left join w on w.week = start - 56 + i * 7),
    (select jsonb_build_object('week', w.week, 'n', w.minutes) from w order by w.minutes desc, w.week desc limit 1),
    (select jsonb_build_object('week', w.week, 'n', w.days) from w order by w.days desc, w.week desc limit 1)
    into weeks, before, best, most;
  end if;
  return jsonb_build_object(
    'groupId', mine.group_id, 'on', mine.hours_on, 'alerts', mine.alerts, 'countsFrom', mine.counts_from,
    'start', start, 'shown', shown, 'weeks', coalesce(weeks, '[]'::jsonb), 'before', before, 'bestWeek', best, 'mostDays', most,
    'people', case when shown then (select count(*)::int from public.group_hours_people(mine.group_id, monday)) else 0 end);
end $$;

-- Your two switches in the practice group you are in; null leaves one as it is. False when you have no practice group.
-- `g` is the group the page was showing, so a yes never lands on another one.
create or replace function public.set_group_hours(g uuid, share boolean, tell boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.practice_group_members set hours_on = coalesce(share, hours_on), alerts = coalesce(tell, alerts)
   where user_id = auth.uid() and group_id = g;
  return found;
end $$;
revoke all on function public.group_hours(date) from public, anon;
revoke all on function public.set_group_hours(uuid, boolean, boolean) from public, anon;
grant execute on function public.group_hours(date) to authenticated;
grant execute on function public.set_group_hours(uuid, boolean, boolean) to authenticated;

-- ------------------------------------------------------------------ 4. the alerts
create or replace function public.tell_practice_group()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  g uuid;
  group_name text;
  who text;
  wk date := date_trunc('week', new.day)::date;
  today date := (now() at time zone 'utc')::date;
  start date;
  counting int;
  waiting uuid[];
  target uuid;
  togo int;
  r record;
  now_sum int;
  was_sum int;
begin
  -- Only this week's tennis: something logged from long ago tells nobody anything.
  if new.kind = 'fitness' or wk < date_trunc('week', today - 1)::date or new.day > today + 1 then return null; end if;
  select m.group_id, f.name, split_part(btrim(coalesce(p.name, '')), ' ', 1) into g, group_name, who
    from public.practice_group_members m
    join public.feed_groups f on f.id = m.group_id
    join public.profiles p on p.id = m.user_id
   where m.user_id = new.user_id and m.counts_from <= wk;
  if g is null or public.is_suspended(new.user_id) then return null; end if;

  -- You are done, and one person is left.
  select count(*)::int, array_agg(m.user_id) filter (where public.practice_days_done(m.user_id, wk) < coalesce(public.practice_days_goal(m.user_id, g, wk), 1))
    into counting, waiting
    from public.practice_group_members m where m.group_id = g and m.counts_from <= wk;
  if counting >= 2 and cardinality(waiting) = 1 and waiting[1] <> new.user_id then
    target := waiting[1];
    togo := coalesce(public.practice_days_goal(target, g, wk), 1) - public.practice_days_done(target, wk);
    -- Never when there are fewer days left than they need.
    if togo <= wk + 7 - greatest(new.day, today - 1)
       and exists (select 1 from public.practice_group_members m where m.user_id = target and m.alerts)
       and not public.is_blocked_between(new.user_id, target) then
      insert into public.practice_group_alerts (user_id, group_id, kind, starts) values (target, g, 'last', wk) on conflict do nothing;
      if found then
        perform public.send_push_grouped(target, group_name,
          case when who = '' or exists (select 1 from public.user_state u where u.user_id = target and new.user_id::text = any (coalesce(u.muted_ids, '{}'))) then 'Everyone else is done for the week.' else who || ' is done for the week.' end
            || ' You’re the last one left, with ' || togo || case when togo = 1 then ' day' else ' days' end || ' to go.',
          '/practice-group', 'practice-last-' || g::text);
      end if;
    end if;
  end if;

  -- The number went past the eight weeks before.
  start := public.group_hours_start(g, wk);
  if exists (select 1 from public.practice_group_members m where m.user_id = new.user_id and m.hours_on) then
    for r in select m.user_id from public.practice_group_members m
              where m.group_id = g and m.hours_on and m.alerts and m.user_id <> new.user_id
                and public.group_hours_shown(g, wk, m.user_id)
                and not exists (select 1 from public.practice_group_alerts a
                  where a.user_id = m.user_id and a.group_id = g and a.kind = 'passed' and a.starts = start)
              limit 60 loop
      select coalesce(sum(w.minutes) filter (where w.week >= start), 0), coalesce(sum(w.minutes) filter (where w.week >= start - 56 and w.week < start), 0)
        into now_sum, was_sum from public.group_hour_weeks(g, wk) w;
      if was_sum > 0 and now_sum > was_sum then
        insert into public.practice_group_alerts (user_id, group_id, kind, starts) values (r.user_id, g, 'passed', start) on conflict do nothing;
        if found then
          perform public.send_push_grouped(r.user_id, group_name,
            'You’ve all passed last time’s ' || case when was_sum < 120 then was_sum || ' minutes' else (was_sum / 60) || ' hours' end || '.',
            '/practice-group', 'practice-passed-' || g::text);
        end if;
      end if;
    end loop;
  end if;
  return null;
exception when others then
  -- An alert never stops a session being logged.
  return null;
end $$;
revoke all on function public.tell_practice_group() from public, anon, authenticated;
drop trigger if exists tell_practice_group on public.practice_sessions;
create trigger tell_practice_group after insert on public.practice_sessions
  for each row execute function public.tell_practice_group();

commit;
