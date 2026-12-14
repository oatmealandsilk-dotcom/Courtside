-- CourtSide · undo for migration 20261214000213_court_played_yesterday (213).
--
-- NOT A MIGRATION (it lives outside supabase/migrations on purpose). Run it in
-- the Supabase SQL editor as one piece only to take 213 back out.
-- All-or-nothing; safe to run more than once.
--
-- It puts court_played_today back to 26 hours at most, exactly as migration 205
-- made it, and changes nothing else. Nothing was stored by 213. The app copes
-- either way: with PLAYED_YESTERDAY still on (src/features/places/playedToday.ts),
-- "Played yesterday" then shows only for what was there in the last 26 hours.

begin;

do $$
begin
  if coalesce(md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_played_today(text[], timestamptz)'))), '') not in ('7bd891d39039b2b3aef53019fb68c476', 'efeaaa3d40e6b5a1834ce75a876b49c3') then
    raise exception 'Undo 213 stopped before changing anything: court_played_today is not as migration 213 left it. Ask Claude to look.';
  end if;
end $$;

create or replace function public.court_played_today(ids text[], since timestamptz)
returns table (court_id text, posts integer, hits integer, last_at timestamptz, author_ids uuid[])
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  day as (select greatest(coalesce(since, now() - interval '24 hours'), now() - interval '26 hours') as t),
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

do $$
begin
  if coalesce(md5((select prosrc from pg_proc where oid = to_regprocedure('public.court_played_today(text[], timestamptz)'))), '') <> 'efeaaa3d40e6b5a1834ce75a876b49c3'
     or has_function_privilege('anon', 'public.court_played_today(text[], timestamptz)', 'execute')
     or not has_function_privilege('authenticated', 'public.court_played_today(text[], timestamptz)', 'execute') then
    raise exception 'Undo 213 stopped: the result was not as planned. Nothing was changed.';
  end if;
end $$;

notify pgrst, 'reload schema';

commit;
