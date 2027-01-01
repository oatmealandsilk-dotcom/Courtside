-- Undo of 316: feed_post_scores() as 295 left it. Safe to run more than once. Run it before running 295 again.
begin;
set local lock_timeout = '5s';
create or replace function public.feed_post_scores()
returns table(post_id text, viewers integer, looks integer, watch_seconds real, skips integer, profile_taps integer, seen_by_me boolean, my_last_seen timestamptz)
language sql stable security definer set search_path = public set jit = off as $$
  select * from private.feed_counts(array(
    select p.id from public.posts p
    where (select auth.uid()) is not null and p.removed_at is null and not p.archived and p.group_id is null
      and (not p.auto_logged or public.auto_post_shown(p.id))
      and exists (select 1 from public.feed_signals f where f.target_id = p.id::text and f.target_kind = 'post')
    order by p.created_at desc, p.id::text
    limit 1000))
$$;
revoke all on function public.feed_post_scores() from public, anon;
grant execute on function public.feed_post_scores() to authenticated;
commit;
