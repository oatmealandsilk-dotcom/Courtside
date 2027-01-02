-- Step 319. RAN LIVE Jan 1, 2027, check right. Don't run it again. Undo: supabase/rollback/319_undo.sql
-- Who follows whom, for a private account, is for the people it let in, as its page in the app already has it.
--
-- A follow is shown to the two people in it; to everybody else signed in only when they may see both of them: a public
-- account, or a private one they follow. Blocked either way, or suspended: not shown. The numbers on a profile stay.
-- The app asks for other people's follows in one place (a follow list as it opens, and "mutual" in search) and already
-- says "No one to show here" for a list it gets nothing of. Every database function that reads follows runs with its own
-- rights, so none of them changes.
-- Needs the steps up to 316. Before or after 299b, either way. Run the whole file at once.
-- The last line should answer: 1 | t | f

begin;
set local lock_timeout = '2s';

-- Everybody whose follows are not for whoever is asking.
create or replace function private.follows_hidden_from_me()
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.id from public.profiles p
  where (p.suspended_at is not null
     or (p.is_private and not exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = p.id)))
    and p.id is distinct from auth.uid()
  union all select b.blocked_id from public.blocks b where b.blocker_id = auth.uid()
  union all select b.blocker_id from public.blocks b where b.blocked_id = auth.uid()
$$;
revoke all on function private.follows_hidden_from_me() from public, anon;
grant execute on function private.follows_hidden_from_me() to authenticated;

drop policy if exists "follows are public" on public.follows;
drop policy if exists "follows of people you may see" on public.follows;
create policy "follows of people you may see" on public.follows for select to authenticated
  using (
    follower_id = (select auth.uid()) or following_id = (select auth.uid())
    or (follower_id not in (select private.follows_hidden_from_me())
        and following_id not in (select private.follows_hidden_from_me()))
  );

commit;

select count(*) filter (where policyname = 'follows of people you may see') as new_rule,
       has_schema_privilege('authenticated', 'private', 'usage') as can_ask,
       coalesce(bool_or(policyname = 'follows are public'), false) as old_rule_left
from pg_policies where schemaname = 'public' and tablename = 'follows' and cmd = 'SELECT';
