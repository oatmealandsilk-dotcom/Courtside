-- Undo 260: the gold courts count posts and open hits only again (court_played_today exactly as it was before 260),
-- and the Light it up mark comes off sessions. If migration 269 (lit courts seen from far away) is in, undo it first.
begin;
do $$
begin
  if to_regprocedure('public.lit_courts_in(double precision, double precision, double precision, double precision, timestamptz)') is not null then
    raise exception 'Undo of 260 stopped before changing anything: migration 269 (lit courts seen from far away) uses it. Run supabase/rollback/269_undo.sql first.';
  end if;
end $$;
CREATE OR REPLACE FUNCTION public.court_played_today(ids text[], since timestamp with time zone)
 RETURNS TABLE(court_id text, posts integer, hits integer, last_at timestamp with time zone, author_ids uuid[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

alter table public.practice_sessions drop column if exists lights_court;
commit;
