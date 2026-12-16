-- CourtSide · migration 20261215000233: a coach can't mark his own reply
-- Helpful (Dec 15 sweep: Helpful showed on every reply, your own included, so a
-- coach could raise his own count, and the most helpful reply is the one the
-- Coaching tab quotes).
--
-- NOT APPLIED. The lead applies it, through the owner's normal ship path for
-- database changes. Run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing: if a check below fails it stops, and nothing at all changes.
-- Safe to run more than once. Undo: supabase/rollback/233_undo.sql.
--
-- Numbered 233 so it can't clash with another file written the same night. It
-- needs nothing newer than migration 124, so it can be renumbered to follow
-- whatever goes live before it.
--
-- Ship order: any. The app on the same branch already shows your own reply's
-- count as plain words, with no Helpful button; this is the server keeping the
-- same rule for an app that is older or changed.
--
-- In plain words, what changes:
--
--   1. Marking a reply Helpful does nothing when the reply is your own: its
--      count stays as it was and nobody is told.
--   2. A mark a coach put on his own reply before this can still be taken back
--      (the step the other way is never stopped). Marks already there stay as
--      they are: nothing is removed by this file.
--
-- What does not change: marking anyone else's reply, taking a mark back, a
-- suspended account still can't mark (124), and who can see the replies.
--
-- What changes, by name: public.toggle_reply_helpful(uuid), word for word as
-- migration 124 left it apart from the line marked 233.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
begin
  if to_regclass('public.coach_replies') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coach_replies' and column_name = 'coach_user_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coach_replies' and column_name = 'helpful_by')
     or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.toggle_reply_helpful(uuid)') is null then
    raise exception 'Migration 233 stopped before changing anything: it needs coach_replies, is_suspended and toggle_reply_helpful (migrations 8, 115 and 124).';
  end if;
end $$;

-- -------------------------------------------------- 1. never your own reply
create or replace function public.toggle_reply_helpful(r uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if public.is_suspended(auth.uid()) then raise exception 'suspended'; end if;
  update public.coach_replies
    set helpful_by = case when auth.uid() = any(helpful_by) then array_remove(helpful_by, auth.uid()) else array_append(helpful_by, auth.uid()) end
    where id = r
      and (auth.uid() = any(helpful_by) or coach_user_id <> auth.uid()); -- 233: a mark goes on someone else's reply only
end $$;
grant execute on function public.toggle_reply_helpful(uuid) to authenticated;

-- ------------------------------------------------------------------ 2. checks
do $$
begin
  if position('coach_user_id <> auth.uid()' in pg_get_functiondef('public.toggle_reply_helpful(uuid)'::regprocedure)) = 0 then
    raise exception 'Migration 233 stopped: toggle_reply_helpful does not have the new line. Nothing was changed.';
  end if;
  if not has_function_privilege('authenticated', 'public.toggle_reply_helpful(uuid)', 'execute') then
    raise exception 'Migration 233 stopped: the app could no longer mark replies helpful. Nothing was changed.';
  end if;
end $$;

commit;
