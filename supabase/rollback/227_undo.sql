-- CourtSide · undo of migration 20261215000227: the server no longer leaves a
-- teen who doesn't follow the author off a post's tags (as before Dec 15).
-- The app itself keeps greying those names out; nothing else changes.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

drop trigger if exists guard_post_tags on public.posts;
drop function if exists public.guard_post_tags();

commit;
