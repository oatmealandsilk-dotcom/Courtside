-- CourtSide · migration 20261218000247: a coach can delete their own reply to
-- an Ask-a-coach question.
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece, before (or with)
-- the app update from branch feat/coach-take-down: until then the app's
-- "Delete reply" is refused by the database, the reply comes back on the
-- coach's phone and a message says it couldn't be deleted. All-or-nothing;
-- safe to run more than once. Undo: supabase/rollback/247_undo.sql.
--
-- The owner, Dec 18: "Coach should be able to take down their tips etc".
--
-- Migration 08 let a verified coach reply to a public coach question
-- (public.coach_replies) but gave no rule for deleting one, so the database
-- refuses every delete: a coach had no way to take back what they wrote.
-- From here, the same as a player's own coach question (migration 57):
--   * the coach who wrote a reply can delete it;
--   * an admin can too;
--   * nobody else can, signed in or not.
--
-- What goes with it, all already in place: an open "ask for a review" of it
-- (review_on_delete, migration 139) and a Hidden words hold on it
-- (words_unhold, migration 117). Nothing else points at a reply: alerts and
-- reports carry its id only as text, so an old "a coach answered" alert opens
-- the question, which is still there. Admins' "Take down" (migration 108)
-- stays as it is: it hides a reply and tells its coach why; this one is the
-- coach's own choice and removes it.

begin;
set local lock_timeout = '5s';

drop policy if exists "delete your own coach reply" on public.coach_replies;
create policy "delete your own coach reply" on public.coach_replies for delete to authenticated
  using (auth.uid() = coach_user_id or public.is_admin());
grant delete on public.coach_replies to authenticated;

commit;
