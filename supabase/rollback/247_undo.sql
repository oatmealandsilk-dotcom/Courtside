-- CourtSide · undo for migration 20261218000247_delete_own_coach_reply.
--
-- NOT A MIGRATION (it belongs in supabase/rollback/, outside supabase/migrations
-- on purpose). Run it in the Supabase SQL editor as one piece only to take 247
-- back out. All-or-nothing; safe to run more than once.
--
-- It removes the rule that lets a coach (or an admin) delete a coach reply, so
-- the database refuses those deletes again, as before 247. Replies already
-- deleted stay deleted. The table's delete privilege is left as it was before
-- 247 (Supabase grants it by default; the rule above is what decides).
-- Nothing else is touched.

begin;
set local lock_timeout = '5s';

drop policy if exists "delete your own coach reply" on public.coach_replies;

commit;
