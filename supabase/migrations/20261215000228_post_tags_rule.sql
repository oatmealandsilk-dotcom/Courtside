-- CourtSide · migration 20261215000228: a post's tags keep the same rule as a
-- session's tags (Dec 15 sweep, post-3: Edit post's "Tag players" let anyone
-- tag a teen who doesn't follow them; DEC-19, strangers can't tag teens).
--
-- NOT APPLIED. The lead applies it. Run it in the Supabase SQL editor as one
-- piece. It is all-or-nothing: if a check below fails it stops, and nothing at
-- all changes. Safe to run more than once. Undo: supabase/rollback/228_undo.sql.
--
-- Written the same night as migration 227 (fix/mega-create, the composer's
-- "Tag people"), which keeps the teen part of this rule. This one uses the
-- same trigger and function names (guard_post_tags), so there is only ever
-- one: run after 227, it replaces it; run alone, it is all that is needed.
-- It needs nothing newer than migration 109, so it can be renumbered.
--
-- Ship order: any. The app on this branch already shows a lock on anyone it
-- may not tag on a post and leaves them off when the post is saved; this is
-- the server keeping the same rule for an app that is older or changed.
--
-- In plain words, what changes:
--
--   1. Tagging people on a post (posts.tagged_user_ids) follows exactly the
--      rule for tagging someone on a session (session_tag_refusal_for,
--      migration 109): someone not known to be an adult can only be tagged by
--      people they follow; nobody blocked either way; nobody whose account is
--      gone; not yourself; and not by an account that is suspended.
--   2. A name that breaks the rule is left off the post, and the post itself
--      still goes up (or saves) with everyone else on it. That person is never
--      told and the post never shows on their Tagged tab.
--   3. Only names newly added are looked at: everyone already tagged on a post
--      stays as they are, and taking a name off is never stopped.
--   4. Whether a new name can stay depends on their age only when they don't
--      follow the author. Each such answer counts towards the author's 300 a
--      day (age_rule_budget, migration 109), as every answer about someone's
--      age does. Past that, a new name like that is left off for everyone
--      alike, so a missing tag never says anything about anyone's age.
--
-- What does not change: tagging someone who follows you, the 20-name limit
-- (posts_tags_count), the alerts (notify_post_tags runs after this, so it only
-- ever sees the names kept), @mentions in the words, and session tags.
--
-- What changes, by name: the trigger guard_post_tags on posts and its function
-- public.guard_post_tags(), which only the server can call.

begin;
-- Never hold the app up waiting for a busy table: stop and try again instead.
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
begin
  if to_regclass('public.posts') is null or to_regclass('public.follows') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'tagged_user_ids')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'author_id')
     or to_regprocedure('public.session_tag_refusal_for(uuid, uuid)') is null
     or to_regprocedure('public.age_rule_budget(uuid[])') is null then
    raise exception 'Migration 228 stopped before changing anything: it needs posts with tags, follows, session_tag_refusal_for (migration 62) and age_rule_budget (migration 109).';
  end if;
end $$;

-- ------------------------------------------- 1. the rule, kept by the server
create or replace function public.guard_post_tags()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  before_tags uuid[] := '{}';
  kept uuid[] := '{}';
  asker uuid := auth.uid();
  who uuid;
  why text;
begin
  if cardinality(coalesce(new.tagged_user_ids, '{}')) = 0 then return new; end if;
  if tg_op = 'UPDATE' then before_tags := coalesce(old.tagged_user_ids, '{}'); end if;
  -- Kept in the order they were tagged, each once.
  foreach who in array new.tagged_user_ids loop
    continue when who is null or who = any (kept);
    -- Already on the post: stays (an edit never takes away a tag it had).
    if who = any (before_tags) then kept := kept || who; continue; end if;
    why := public.session_tag_refusal_for(new.author_id, who);
    -- An answer that depends on their age (they don't follow the author) costs one of the author's 300 a day,
    -- as tag_session's does (migration 109). Only when the author is the one saving: the server's own writes
    -- (no signed-in user) are checked without it.
    if (why is null or why = 'teen_closed')
       and asker is not null and asker = new.author_id
       and not exists (select 1 from public.follows f where f.follower_id = who and f.following_id = new.author_id)
       and not (who = any (public.age_rule_budget(array[who]))) then
      why := 'age_rule_limit';
    end if;
    if why is null then kept := kept || who; end if;
  end loop;
  new.tagged_user_ids := kept;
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
    raise exception 'Migration 228 stopped: the trigger is not on posts. Nothing was changed.';
  end if;
  if has_function_privilege('authenticated', 'public.guard_post_tags()', 'execute')
     or has_function_privilege('anon', 'public.guard_post_tags()', 'execute') then
    raise exception 'Migration 228 stopped: the app could call guard_post_tags. Nothing was changed.';
  end if;
end $$;

commit;
