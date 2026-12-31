-- 306: which days (Dec 30, owner, of the page that opens the groups feature: "decide on a practice schedule for the week
-- and it's like hold to keep your promise"). NOT RUN YET: needs the owner's OK. (298 to 305 are kept for other work.)
--
-- In plain words: a promise to a practice group (268) was a number of days. It can now also say which ones, Tuesday and
-- Saturday, so the group can see who is playing when. The NUMBER is still all that counts for the streak: a day can be
-- swapped, and 268's own rules are not touched.
--   * A plan picked after Monday, by someone whose week already counts, is for next week and never changes this one.
--   * It carries over week by week as the number does, until the number changes without saying which days.
--   * Only people in the group see it, never anyone blocked. Someone not known to be an adult shows theirs only to people
--     they follow who follow them back; to anyone else it reads as no days picked.
--   * Days of the week only: never a time, a place or a session.
--
-- The app calls practice_plans(group, monday) and set_practice_plan(group, monday, days); practice_plans(null, monday)
-- says whether you have ever picked your days, and the app reads its being here at all as "this step has run".
-- Needs 268, 109 (known_adult) and 285 (own_day: what day it is for someone), so it runs after 285. Only adds things; older app versions never ask for them.
-- Safe to run more than once. Undo: supabase/rollback/306_undo.sql.
begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.practice_group_days') is null or to_regprocedure('public.set_practice_days(uuid, date, int)') is null
     or to_regprocedure('public.known_adult(uuid)') is null or to_regprocedure('public.blocked_with(uuid)') is null
     or to_regprocedure('private.own_day(uuid, date)') is null then
    raise exception 'Migration 306 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- 1 is Monday, 7 is Sunday. Null: a number only. The table is still read and changed only through functions (268).
alter table public.practice_group_days add column if not exists plan smallint[];

-- The days someone has said for a week: the latest promise up to then, if it named its days and its number still agrees.
create or replace function public.practice_plan_for(who uuid, g uuid, monday date)
returns smallint[] language sql stable security definer set search_path = public as $$
  select case when cardinality(d.plan) = d.days then d.plan end from public.practice_group_days d
   where d.user_id = who and d.group_id = g and d.week <= monday order by d.week desc limit 1;
$$;
revoke all on function public.practice_plan_for(uuid, uuid, date) from public, anon, authenticated;

create or replace function public.practice_plans(g uuid, monday date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return null; end if;
  perform public.check_practice_monday(monday);
  if g is null then
    return jsonb_build_object('planned', exists (select 1 from public.practice_group_days where user_id = me and plan is not null));
  end if;
  if not exists (select 1 from public.feed_group_members where group_id = g and user_id = me) then raise exception 'not_member'; end if;
  return jsonb_build_object('planned', exists (select 1 from public.practice_group_days where user_id = me and plan is not null),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.user_id, 'now', x.this_week, 'next', x.next_week, 'last', x.last_week) order by x.user_id = me desc, x.created_at)
      from (
        select pm.user_id, pm.created_at,
          case when s.ok and pm.counts_from <= monday then public.practice_plan_for(pm.user_id, g, monday) end as this_week,
          case when s.ok then public.practice_plan_for(pm.user_id, g, monday + 7) end as next_week,
          -- Whether last week counted for them, so the look back at it never shows someone who came in after.
          pm.counts_from < monday as last_week
        from public.practice_group_members pm
        join public.feed_group_members fm on fm.group_id = g and fm.user_id = pm.user_id
        cross join lateral (select pm.user_id = me or public.known_adult(pm.user_id) or (
          exists (select 1 from public.follows f where f.follower_id = pm.user_id and f.following_id = me)
          and exists (select 1 from public.follows f where f.follower_id = me and f.following_id = pm.user_id)) as ok) s
        where pm.group_id = g and (pm.user_id = me or not public.blocked_with(pm.user_id))
        order by pm.user_id = me desc, pm.created_at
        limit 60
      ) x), '[]'::jsonb));
end $$;

-- The days you will play. 'now' when they are for this week, 'next' when they start next Monday. Errors as in 268.
create or replace function public.set_practice_plan(g uuid, monday date, days int[])
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  -- Their own day (285). Someone whose time zone is not known: the furthest ahead it is anywhere, so never a week that may be under way.
  today date := private.own_day(auth.uid(), (now() at time zone 'Etc/GMT-14')::date);
  fresh boolean := today <= monday;
  picked smallint[];
  n int;
  said text;
begin
  if me is null then raise exception 'not signed in'; end if;
  perform public.check_practice_monday(monday);
  -- A week already over: what it would start next Monday is this week, halfway through.
  if today > monday + 7 then raise exception 'bad_week'; end if;
  select array_agg(distinct d::smallint order by d::smallint) into picked from unnest(days) d where d between 1 and 7;
  n := coalesce(cardinality(picked), 0);
  if n < 1 or n <> cardinality(days) then raise exception 'bad_days'; end if;
  perform pg_advisory_xact_lock(hashtextextended('practice_days:' || me::text, 268));
  if not exists (select 1 from public.feed_group_members where group_id = g and user_id = me) then raise exception 'not_member'; end if;

  -- In the middle of a week that counts: this week keeps the number it has.
  if not fresh and exists (select 1 from public.practice_group_members m where m.user_id = me and m.group_id = g and m.counts_from <= monday) then
    said := 'next';
  else
    said := public.set_practice_days(g, monday, n);
    -- 268 lets a day more pass for Monday when it does not know the time zone. Here that week has begun: it counts from the next.
    if said = 'now' and not fresh then
      update public.practice_group_members set counts_from = monday + 7 where user_id = me and group_id = g;
      delete from public.practice_group_days where user_id = me and group_id = g and week = monday;
      said := 'next';
    end if;
  end if;
  insert into public.practice_group_days (user_id, group_id, week, days, plan)
    values (me, g, case when said = 'now' then monday else monday + 7 end, n, picked)
    on conflict (user_id, group_id, week) do update set days = excluded.days, plan = excluded.plan;
  return said;
end $$;

revoke all on function public.practice_plans(uuid, date) from public, anon;
revoke all on function public.set_practice_plan(uuid, date, int[]) from public, anon;
grant execute on function public.practice_plans(uuid, date) to authenticated;
grant execute on function public.set_practice_plan(uuid, date, int[]) to authenticated;
commit;

-- Check (read only): should say true, true, false.
-- select has_function_privilege('authenticated', 'public.practice_plans(uuid, date)', 'execute'),
--        has_function_privilege('authenticated', 'public.set_practice_plan(uuid, date, int[])', 'execute'),
--        has_function_privilege('anon', 'public.practice_plans(uuid, date)', 'execute');
