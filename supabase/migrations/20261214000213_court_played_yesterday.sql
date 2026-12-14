-- CourtSide · migration 20261214000213: "Played yesterday" on the map.
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece. All-or-nothing:
-- if a check fails, it stops and nothing at all changes. Safe to run more than
-- once. Undo: supabase/rollback/213_undo.sql.
--
-- Why (owner, Dec 14): Yes to "Keep a court gold the next day too, saying
-- 'Played yesterday'? Today the glow ends at midnight." A court with something
-- public there yesterday now stays gold through the end of today, its glow
-- calmer, and says so. The app asks court_played_today (migration 205) for both
-- days in one question, since the player's own midnight of yesterday, and the
-- answer's latest time (last_at) says which of the two days a court is.
--
-- What it changes, the one thing: how far back court_played_today goes at most,
-- from 26 hours to 50. Yesterday's midnight is at most 49 hours back (two days,
-- one of them the 25-hour day the clocks go back), so 50 always reaches it.
--
-- Nothing else changes: the same question and the same answer, column for
-- column, the same grants, and every rule about what is never counted, word for
-- word (private, suspended, blocked and muted accounts, teens beyond the court
-- rule, posts to one group, put away, taken down or pushed to the bottom,
-- sessions that logged themselves, hits that are invite-only, called off or not
-- started). An app from before this sends its own midnight of today, at most 25
-- hours back, so its answer is the same with 26 hours or 50.
-- Ship order: any order. Before this runs, the app's question is simply answered
-- 26 hours back: a court from earlier yesterday than that is not gold yet.

begin;

-- ------------------------------------------------------------------ 0. check
-- The function as migration 205 left it, or as this one does (a second run).
do $$
begin
  if coalesce(md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_played_today(text[], timestamptz)'))), '') not in ('efeaaa3d40e6b5a1834ce75a876b49c3', '7bd891d39039b2b3aef53019fb68c476') then
    raise exception 'Migration 213 stopped before changing anything: court_played_today is not as migration 205 left it. Ask Claude to look.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. the reader
create or replace function public.court_played_today(ids text[], since timestamptz)
returns table (court_id text, posts integer, hits integer, last_at timestamptz, author_ids uuid[])
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  day as (select greatest(coalesce(since, now() - interval '24 hours'), now() - interval '50 hours') as t),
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
  if coalesce(md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_played_today(text[], timestamptz)'))), '') <> '7bd891d39039b2b3aef53019fb68c476'
     or has_function_privilege('anon', 'public.court_played_today(text[], timestamptz)', 'execute')
     or not has_function_privilege('authenticated', 'public.court_played_today(text[], timestamptz)', 'execute') then
    raise exception 'Migration 213 stopped: the result was not as planned. Nothing was changed.';
  end if;
end $$;

notify pgrst, 'reload schema';

commit;
