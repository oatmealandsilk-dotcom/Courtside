-- CourtSide · undo of migration 20261215000228: the server no longer checks
-- the people tagged on a post (as before Dec 15). The app itself keeps showing
-- the lock and leaving those names off; nothing else changes.
--
-- It shares its trigger with migration 227 (guard_post_tags), so this takes
-- that one away too. To keep 227's teen rule, run migration 227 again after it.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

drop trigger if exists guard_post_tags on public.posts;
drop function if exists public.guard_post_tags();

commit;
