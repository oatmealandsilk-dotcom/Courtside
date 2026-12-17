-- CourtSide · migration 20261217000245: courts stay gold for up to 7 days on the map.
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece. All-or-nothing:
-- if a check fails, it stops and nothing at all changes. Safe to run more than
-- once. Undo: supabase/rollback/245_undo.sql.
--
-- Why (owner, Dec 17): "Also I think for lit courts. We should have like up to
-- 7 days ago. To make it really pop. Yellow is just there and then it gets more
-- and more faint as it's closer to 7 days ago". A court with something public
-- there (a post tagged there, or an open hit there everyone could see) stays
-- gold on the map for 7 days, fainter each day (src/features/places/playedToday.ts,
-- LIT_DAYS; admins first, LIT_DAYS_FOR). The app asks court_played_today
-- (migration 205) since the player's own midnight 7 days back, and the answer's
-- latest time (last_at) says how many days ago each court was last played on.
--
-- What it changes, the one thing: how far back court_played_today goes at most,
-- from 50 hours to 194. Midnight 7 days back is at most 193 hours away (7 days
-- and the rest of today, one of them the 25-hour day the clocks go back), so
-- 194 always reaches it.
--
-- Nothing else changes: the same question and the same answer, column for
-- column, the same grants, and every rule about what is never counted, word for
-- word (private, suspended, blocked and muted accounts, teens beyond the court
-- rule, posts to one group, put away, taken down or pushed to the bottom,
-- sessions that logged themselves, hits that are invite-only, called off or not
-- started). Only what was already public goes into it: no check-in history is
-- read (check-ins are kept 2 days at most, court_visits, and never named). An
-- app from before this sends its own midnight of yesterday, at most 49 hours
-- back, so its answer is the same with 50 hours or 194.
-- Ship order: any order. Before this runs, an admin's question is simply
-- answered 50 hours back: courts from 2 to 7 days ago are not gold yet.

begin;

-- ------------------------------------------------------------------ 0. check
-- The function as migration 213 left it, or as this one does (a second run).
do $$
begin
  if coalesce(md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_played_today(text[], timestamptz)'))), '') not in ('7bd891d39039b2b3aef53019fb68c476', 'e524cc2a4e74747e88bd8371a535698d') then
    raise exception 'Migration 245 stopped before changing anything: court_played_today is not as migration 213 left it. Ask Claude to look.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. the reader
create or replace function public.court_played_today(ids text[], since timestamptz)
returns table (court_id text, posts integer, hits integer, last_at timestamptz, author_ids uuid[])
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  day as (select greatest(coalesce(since, now() - interval '24 hours'), now() - interval '194 hours') as t),
  wanted as (select distinct x as id from unnest(ids[1:50]) as x where x is not null),
  mine as (
    select coalesce((select us.muted_ids from public.user_state us, me where us.user_id = me.id), '{}'::text[]) as muted
  ),
  act as (
    select p.court_id as cid, 1 as is_post, p.author_id as uid, p.created_at as at
    from public.posts p, day
    where p.court_id in (select id from wanted)
      and p.created_at >= day.t and p.created_at <= now() + interval '5 minutes'
      and not p.archived and p.removed_at is null and p.group_id is null
      and not p.auto_logged and not p.auto_held
      and (p.author_id = (select id from me)
           or not exists (select 1 from public.post_demotions d where d.post_id = p.id))
    union all
    select h.place->>'id', 0, h.author_id, h.starts_at
    from public.hit_requests h, day
    where h.place->>'id' in (select id from wanted)
      and h.audience = 'everyone' and not h.cancelled
      and h.starts_at >= day.t and h.starts_at <= now()
  ), shown as (
    select a.* from act a, me, mine
    where me.id is not null
      and public.shows_at_court(me.id, a.uid)
      and (a.uid = me.id or (
        exists (select 1 from public.profiles pr where pr.id = a.uid and not coalesce(pr.is_private, false) and pr.suspended_at is null)
        and not (a.uid::text = any (mine.muted))
        and not exists (select 1 from public.user_state t where t.user_id = a.uid and me.id::text = any (coalesce(t.muted_ids, '{}')))))
  )
  select cid, sum(is_post)::int, (count(*) - sum(is_post))::int, max(at), (array_agg(distinct uid))[1:20]
  from shown group by cid
$$;

revoke all on function public.court_played_today(text[], timestamptz) from public, anon, authenticated;
grant execute on function public.court_played_today(text[], timestamptz) to authenticated;

-- ------------------------------------------------------------ 2. the result
do $$
begin
  if coalesce(md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_played_today(text[], timestamptz)'))), '') <> 'e524cc2a4e74747e88bd8371a535698d'
     or has_function_privilege('anon', 'public.court_played_today(text[], timestamptz)', 'execute')
     or not has_function_privilege('authenticated', 'public.court_played_today(text[], timestamptz)', 'execute') then
    raise exception 'Migration 245 stopped: the result was not as planned. Nothing was changed.';
  end if;
end $$;

notify pgrst, 'reload schema';

commit;
