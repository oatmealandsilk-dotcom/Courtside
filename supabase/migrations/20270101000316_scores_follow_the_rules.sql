-- CourtSide · migration 316: how posts do in feeds, answered only about posts the asker may open (Jan 1, 2027).
--
-- LIVE since Jan 1, 2027, 2:22 AM Eastern, on the owner's OK. All-or-nothing, and safe to run more than once. Undo:
-- supabase/rollback/316_undo.sql. Needs 295. To run 295 again: 316_undo.sql first, this one again after. If 295 is undone,
-- this one can't go back in until 295 is.
--
-- In plain words: a phone asks how the posts in its feed are doing (how many people saw each, for how long), to put the feed
-- in order. There are two ways to ask. The new one (295) answers by the rules on posts, as whoever asks. The old one, which
-- phones with an older app still use, now hands the question to the new one, so both go by the same rules.
--
-- What stays: who may call it (signed-in people only), the shape of the answer, and the numbers, for the newest 1000 posts
-- the person may open. What goes: the lines about posts they may not open, and, once there are more than 1000 posts, the
-- ones older than those 1000, which a phone hardly ever holds. No app uses those lines. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
declare
  reads text;
begin
  if to_regprocedure('public.feed_post_scores(uuid[], integer)') is null or to_regprocedure('private.feed_counts(uuid[])') is null then
    raise exception 'Migration 316 stopped before changing anything: run 295 first.';
  end if;
  -- The way it hands over to has to be the one that reads posts as whoever asks.
  if (select prosecdef from pg_proc where oid = to_regprocedure('public.feed_post_scores(uuid[], integer)')) then
    raise exception 'Migration 316 stopped before changing anything: the new way of asking does not go by the rules on posts here.';
  end if;
  select md5(regexp_replace(prosrc, '\s', '', 'g')) into reads from pg_proc where oid = to_regprocedure('public.feed_post_scores()');
  if reads is null or reads not in ('c9a4efd4150757278af6f0fc82a62b2c', '53b2d6d6d05a7b2904a19f3b0413c559') then
    raise exception 'Migration 316 stopped before changing anything: feed_post_scores is missing or reads differently from when this was written.';
  end if;
end $$;

create or replace function public.feed_post_scores()
returns table(post_id text, viewers integer, looks integer, watch_seconds real, skips integer, profile_taps integer, seen_by_me boolean, my_last_seen timestamptz)
language sql stable security invoker set search_path = public set jit = off as $$
  select * from public.feed_post_scores('{}'::uuid[], 1000)
$$;
-- (create or replace keeps who may call it; said again, so that it is right whatever was there.)
revoke all on function public.feed_post_scores() from public, anon;
grant execute on function public.feed_post_scores() to authenticated;

commit;

-- Afterwards, a read-only check: expect false, true, false.
-- select (select prosecdef from pg_proc where oid = 'public.feed_post_scores()'::regprocedure),
--        has_function_privilege('authenticated', 'public.feed_post_scores()', 'execute'),
--        has_function_privilege('anon', 'public.feed_post_scores()', 'execute');
