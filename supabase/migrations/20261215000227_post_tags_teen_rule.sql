-- CourtSide · migration 20261215000227: a post can't tag a teen who doesn't
-- follow its author (Dec 15 sweep: the post's "Tag people" let anyone tag a
-- teen, while a session's "Who you played" already refused it).
--
-- NOT APPLIED. The lead applies it. Run it in the Supabase SQL editor as one
-- piece. It is all-or-nothing: if a check below fails it stops, and nothing at
-- all changes. Safe to run more than once. Undo: supabase/rollback/227_undo.sql.
--
-- Numbered 227 so it can't clash with another file written the same night. It
-- needs nothing newer than migration 109, so it can be renumbered to follow
-- whatever goes live before it.
--
-- Ship order: any. The app on the same branch already greys out (with a lock)
-- anyone it may not tag on a post; this is the server keeping the same rule for
-- an app that is older or changed.
--
-- In plain words, what changes:
--
--   1. Tagging people on a post (posts.tagged_user_ids) follows the rule that
--      tagging someone on a session, messaging them and adding them to a group
--      already follow: someone not known to be an adult (a teen, or an account
--      with no birthday on file) can only be tagged by people they follow.
--   2. A name that breaks the rule is left off the post, and the post itself
--      still goes up (or saves) with everyone else on it. That person is never
--      told and the post never shows on their Tagged tab. (Refusing the whole
--      post instead would read as "check your connection" in the app, and the
--      post would keep failing.)
--   3. Only names newly added are looked at: everyone already tagged on a post
--      stays as they are, and taking a name off is never stopped.
--
-- What does not change: tagging a known adult, the 20-name limit
-- (posts_tags_count), the alerts (notify_post_tags runs after this, so it only
-- ever sees the names kept), @mentions in the words, and session tags.
--
-- What changes, by name: a new trigger on posts, guard_post_tags, and its
-- function public.guard_post_tags(), which only the server can call.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
begin
  if to_regclass('public.posts') is null or to_regclass('public.follows') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'tagged_user_ids')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'author_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'follows' and column_name = 'follower_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'follows' and column_name = 'following_id')
     or to_regprocedure('public.known_adult(uuid)') is null then
    raise exception 'Migration 227 stopped before changing anything: it needs posts with tags, follows and known_adult (migrations 1 and 60).';
  end if;
end $$;

-- ------------------------------------------- 1. the rule, kept by the server
-- The same test as session_tag_refusal_for's 'teen_closed' (migration 109):
-- not known to be an adult, and not following the one who tags.
create or replace function public.guard_post_tags()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  before_tags uuid[] := '{}';
begin
  if cardinality(coalesce(new.tagged_user_ids, '{}')) = 0 then return new; end if;
  if tg_op = 'UPDATE' then before_tags := coalesce(old.tagged_user_ids, '{}'); end if;
  -- Kept in the order they were tagged: a name already on the post, the author,
  -- a known adult, or someone who follows the author. Anyone else is left off.
  new.tagged_user_ids := array(
    select x.t from unnest(new.tagged_user_ids) with ordinality as x(t, n)
    where x.t = any(before_tags)
       or x.t = new.author_id
       or public.known_adult(x.t)
       or exists (select 1 from public.follows f where f.follower_id = x.t and f.following_id = new.author_id)
    order by x.n
  );
  return new;
end $$;
revoke all on function public.guard_post_tags() from public, anon, authenticated;

drop trigger if exists guard_post_tags on public.posts;
create trigger guard_post_tags before insert or update of tagged_user_ids on public.posts
  for each row execute function public.guard_post_tags();

-- ------------------------------------------------------------------ 2. checks
do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.posts'::regclass and tgname = 'guard_post_tags' and not tgisinternal) then
    raise exception 'Migration 227 stopped: the trigger is not on posts. Nothing was changed.';
  end if;
  if has_function_privilege('authenticated', 'public.guard_post_tags()', 'execute')
     or has_function_privilege('anon', 'public.guard_post_tags()', 'execute') then
    raise exception 'Migration 227 stopped: the app could call guard_post_tags. Nothing was changed.';
  end if;
end $$;

commit;
