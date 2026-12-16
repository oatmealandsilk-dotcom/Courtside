-- CourtSide · undo of migration 20261215000233: toggle_reply_helpful goes back
-- to migration 124's, word for word (a coach could mark his own reply Helpful
-- again on the server). The app itself keeps showing your own reply's count as
-- plain words; nothing else changes.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

create or replace function public.toggle_reply_helpful(r uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if public.is_suspended(auth.uid()) then raise exception 'suspended'; end if;
  update public.coach_replies
    set helpful_by = case when auth.uid() = any(helpful_by) then array_remove(helpful_by, auth.uid()) else array_append(helpful_by, auth.uid()) end
    where id = r;
end $$;
grant execute on function public.toggle_reply_helpful(uuid) to authenticated;

commit;
