-- 260: a logged session lights its court gold (Dec 22, owner: "If u log a session somewhere … it should light up the
-- court you were at … if you log a session manually … if it is [from today], then it will light it up yellow").
--
-- In plain words:
--   1. practice_sessions.lights_court (off by default): the player's own "Light it up" on Log a session, next to
--      the court it was played at (court_id, migration 130).
--   2. court_played_today (the gold courts, migrations 205, 213, 245) also counts those sessions: the court glows
--      for the session's day, fading over the week, exactly as a public post there makes it glow.
--   Never who: a session adds nobody to author_ids (the list the app uses to hide people you muted), so no name, face
--   or count reaches anyone. Only adults (known_adult), never while suspended, never for someone who chose No one on
--   the map (map_visibility 'none'), never for a private account, never a fitness session, never someone blocked
--   either way or muted (the same checks as a post, shows_at_court and below).
-- Undo: supabase/rollback/260_undo.sql.

do $$
begin
  if md5(pg_get_functiondef('public.court_played_today(text[],timestamptz)'::regprocedure)) <> '3d30c20155318f512a1b40dc167806b9'
     and pg_get_functiondef('public.court_played_today(text[],timestamptz)'::regprocedure) !~ 'lights_court' then
    raise exception 'Migration 260 stopped before changing anything: court_played_today changed since it was written.';
  end if;
end $$;

alter table public.practice_sessions add column if not exists lights_court boolean not null default false;

create or replace function public.court_played_today(ids text[], since timestamp with time zone)
 returns table(court_id text, posts integer, hits integer, last_at timestamp with time zone, author_ids uuid[])
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with me as (select auth.uid() as id),
  day as (select greatest(coalesce(since, now() - interval '24 hours'), now() - interval '194 hours') as t),
  wanted as (select distinct x as id from unnest(ids[1:50]) as x where x is not null),
  mine as (
    select coalesce((select us.muted_ids from public.user_state us, me where us.user_id = me.id), '{}'::text[]) as muted
  ),
  act as (
    select p.court_id as cid, 1 as is_post, p.author_id as uid, p.created_at as at, false as quiet
    from public.posts p, day
    where p.court_id in (select id from wanted)
      and p.created_at >= day.t and p.created_at <= now() + interval '5 minutes'
      and not p.archived and p.removed_at is null and p.group_id is null
      and not p.auto_logged and not p.auto_held
      and (p.author_id = (select id from me)
           or not exists (select 1 from public.post_demotions d where d.post_id = p.id))
    union all
    select h.place->>'id', 0, h.author_id, h.starts_at, false
    from public.hit_requests h, day
    where h.place->>'id' in (select id from wanted)
      and h.audience = 'everyone' and not h.cancelled
      and h.starts_at >= day.t and h.starts_at <= now()
    union all
    -- A session the player chose to light it with (migration 260): counted as a post, never named. Its moment is when
    -- it was logged on the day it was played, else midday of that day (a session logged later for an earlier day).
    select ps.court_id, 1, ps.user_id,
           case when ps.created_at::date = ps.day then ps.created_at else ps.day::timestamptz + interval '12 hours' end,
           true
    from public.practice_sessions ps, day
    where ps.lights_court and ps.court_id in (select id from wanted)
      and ps.kind <> 'fitness'
      and ps.day >= (day.t - interval '1 day')::date and ps.day <= current_date + 1
      and public.known_adult(ps.user_id) and not public.is_suspended(ps.user_id)
      and not exists (select 1 from public.user_state us where us.user_id = ps.user_id and us.map_visibility = 'none')
  ), timed as (
    select * from act, day where act.at >= day.t and act.at <= now() + interval '5 minutes'
  ), shown as (
    select a.* from timed a, me, mine
    where me.id is not null
      and public.shows_at_court(me.id, a.uid)
      and (a.uid = me.id or (
        exists (select 1 from public.profiles pr where pr.id = a.uid and not coalesce(pr.is_private, false) and pr.suspended_at is null)
        and not (a.uid::text = any (mine.muted))
        and not exists (select 1 from public.user_state t where t.user_id = a.uid and me.id::text = any (coalesce(t.muted_ids, '{}')))))
  )
  select cid, sum(is_post)::int, (count(*) - sum(is_post))::int, max(at),
         coalesce((array_agg(distinct uid) filter (where not quiet))[1:20], '{}'::uuid[])
  from shown group by cid
$function$;
