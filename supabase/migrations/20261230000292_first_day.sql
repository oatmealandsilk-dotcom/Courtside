-- CourtSide · migration 292: the first day ("What brings you to CourtSide?").
--
-- NOT APPLIED: needs the owner's OK.
--
-- HOW TO RUN IT: Supabase, SQL Editor, paste the whole file, Run, as one piece. All-or-nothing, and safe to run more than
-- once. Needs 193, 280 and everything before them. It can go before or after 285. Run it BEFORE the app that uses it goes
-- live: without it a kept photo is saved on the day it was added, not the day picked, and that is not put right later.
-- Undo: supabase/rollback/292_undo.sql.
--
-- In plain words:
--   1. A new player's answer to "What brings you to CourtSide?" can be kept on their account, for the admins' count.
--   2. "Hits like yours": a hit set for Anytime on a day now also meets hits with a time on that same day. Until now only
--      hits within two hours of each other were matched, and Anytime counts as the last second of its day. Everyone the
--      match already leaves out (blocks, anyone not known to be an adult, too far, another level, full) is still left out.
--   3. The admins' "did something on their first day" also counts posting or joining a hit, following someone, voting,
--      writing a message and logging a session; before, only posts, questions and answers. So the number goes up the day
--      this runs without anyone having done more. A follow made for them by an invite does not count.
--   4. A photo kept for yourself from the start is not your "first post", so your next one still gets its welcome
--      (unless you shared the kept one: then that was it, with no welcome of its own).
--
--   5. That photo can carry the day it was taken (up to three years back, never ahead). Until now the server wrote the moment
--      of saving over every post's day. Only a post kept for yourself from the start may: anything others see on arrival is
--      still stamped with the real moment, and a post's day still can't be changed afterwards. And only a day from before the
--      account was 20 hours old: a date can never pass for a later visit, which is what an invite is counted by.
--
-- What changes, by name: the check profiles_first_move_check; the functions tell_hit_matches_open, first_day_stats,
-- mark_first_post and stamp_new_row; new, for the server alone: private.anytime_that_day. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.tell_hit_matches_open()') is null or to_regprocedure('public.first_day_stats()') is null
     or to_regprocedure('public.mark_first_post()') is null or to_regprocedure('public.stamp_new_row()') is null
     or to_regclass('public.poll_votes') is null or to_regclass('public.hit_joins') is null
     or not exists (select 1 from pg_attribute where attrelid = 'public.posts'::regclass and attname = 'auto_logged' and not attisdropped)
     or not exists (select 1 from pg_attribute where attrelid = 'public.hit_requests'::regclass and attname = 'auto_posted' and not attisdropped)
     or not exists (select 1 from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'referred_by' and not attisdropped) then
    raise exception 'Migration 292 stopped before changing anything: something it needs is missing. Run the steps up to 281 first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the answers
alter table public.profiles drop constraint if exists profiles_first_move_check;
alter table public.profiles add constraint profiles_first_move_check
  check (first_move is null or first_move in ('post', 'instant', 'answer', 'ask', 'later', 'invite', 'follow', 'find',
                                              'hits', 'people', 'talk', 'memories', 'look'));

-- ------------------------------------------------------------------ 2. Anytime meets the day
-- Whether one of two starts is an Anytime (the last second of its day: features/hits/anytime) and the other is on that day.
-- The day is the poster's own: the 24 hours that end with it.
create or replace function private.anytime_that_day(a timestamptz, b timestamptz) returns boolean
language sql immutable set search_path = public as $$
  select (extract(second from a) = 59 and b > a - interval '1 day' and b <= a)
      or (extract(second from b) = 59 and a > b - interval '1 day' and a <= b);
$$;
revoke all on function private.anytime_that_day(timestamptz, timestamptz) from public, anon, authenticated;

do $$
declare
  was constant text := 'and abs(extract(epoch from (h.starts_at - new.starts_at))) <= 2 * 3600';
  now_is constant text := 'and (abs(extract(epoch from (h.starts_at - new.starts_at))) <= 2 * 3600 or private.anytime_that_day(h.starts_at, new.starts_at))';
  def text := pg_get_functiondef('public.tell_hit_matches_open()'::regprocedure);
begin
  if position(now_is in def) = 0 then
    if (length(def) - length(replace(def, was, ''))) / length(was) <> 1 then
      raise exception 'Migration 292 stopped, and nothing was changed: tell_hit_matches_open reads differently from when this was written.';
    end if;
    execute replace(def, was, now_is);
  end if;
end $$;

-- ------------------------------------------------------------------ 3. what counts as doing something
create or replace function public.first_day_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with people as (
    select p.id, p.created_at, p.created_at + interval '1 day' as until, p.first_move, p.referred_by from public.profiles p
    where p.created_at >= now() - interval '120 days'
  ), marked as (
    select pe.*,
      (exists (select 1 from public.posts x where x.author_id = pe.id and not x.auto_logged and x.created_at < pe.until)
        or exists (select 1 from public.questions q where q.author_id = pe.id and q.created_at < pe.until)
        or exists (select 1 from public.answers a where a.author_id = pe.id and a.created_at < pe.until)) as did_post,
      (exists (select 1 from public.hit_requests h where h.author_id = pe.id and not h.auto_posted and h.created_at < pe.until)
        or exists (select 1 from public.hit_joins j where j.user_id = pe.id and j.created_at < pe.until)) as did_hit,
      exists (select 1 from public.follows f where f.follower_id = pe.id and f.following_id is distinct from pe.referred_by and f.created_at < pe.until) as did_follow,
      exists (select 1 from public.poll_votes v where v.user_id = pe.id and v.created_at < pe.until) as did_vote,
      exists (select 1 from public.messages m where m.sender_id = pe.id and m.kind <> 'system' and m.created_at < pe.until) as did_message,
      exists (select 1 from public.practice_sessions s where s.user_id = pe.id and not s.auto_logged and s.created_at < pe.until) as did_log,
      (exists (select 1 from public.feed_signals f where f.user_id = pe.id
                 and (f.last_seen_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days'
                      or f.first_seen_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days'))
        or exists (select 1 from public.posts x where x.author_id = pe.id and not x.auto_logged and x.created_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days')
        or exists (select 1 from public.answers a where a.author_id = pe.id and a.created_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days')) as back
    from people pe
  ), told as (
    select m.*, (did_post or did_hit or did_follow or did_vote or did_message or did_log) as moved, m.created_at >= now() - interval '30 days' as new30
    from marked m
  )
  select jsonb_build_object(
    'new30', count(*) filter (where new30),
    'moved30', count(*) filter (where new30 and moved),
    'cohort', count(*) filter (where created_at <= now() - interval '14 days'),
    'movers', count(*) filter (where created_at <= now() - interval '14 days' and moved),
    'moversBack', count(*) filter (where created_at <= now() - interval '14 days' and moved and back),
    'othersBack', count(*) filter (where created_at <= now() - interval '14 days' and not moved and back),
    -- What they did, last 30 days: someone who did two things is in both.
    'did', jsonb_build_object(
      'hit', count(*) filter (where new30 and did_hit),
      'follow', count(*) filter (where new30 and did_follow),
      'vote', count(*) filter (where new30 and did_vote),
      'message', count(*) filter (where new30 and did_message),
      'log', count(*) filter (where new30 and did_log),
      'post', count(*) filter (where new30 and did_post)),
    'picked', (select coalesce(jsonb_object_agg(k, (select count(*) from told t where t.first_move = k)), '{}'::jsonb)
                 from unnest(array['post', 'instant', 'answer', 'ask', 'later', 'invite', 'follow', 'find',
                                   'hits', 'people', 'talk', 'memories', 'look']) k)
  ) into out from told;
  return out;
end $$;
revoke all on function public.first_day_stats() from public, anon;
grant execute on function public.first_day_stats() to authenticated;

-- ------------------------------------------------------------------ 4. a photo kept for yourself is not your first post
create or replace function public.mark_first_post()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- 193: a session that logged itself is never a first post, and never stops the player's own first one being it.
  -- 292: nor is a photo kept for yourself from the start.
  new.is_first := not new.auto_logged and not new.archived
    and not exists (select 1 from public.posts p where p.author_id = new.author_id and not p.auto_logged and (p.is_first or not p.archived));
  return new;
end $$;

-- ------------------------------------------------------------------ 5. a kept photo keeps its day
do $$
declare
  was constant text := 'new.created_at := now();';
  now_is constant text := $w$-- 292: a photo kept for yourself from the start keeps the day it was taken; everything else is now.
  if tg_table_name = 'posts' then
    if new.archived is not true or new.auto_logged or new.group_id is not null or new.created_at is null
       or new.created_at > now() or new.created_at < now() - interval '3 years'
       or not exists (select 1 from public.profiles p where p.id = new.author_id and new.created_at < p.created_at + interval '20 hours') then new.created_at := now(); end if;
  else new.created_at := now(); end if;$w$;
  def text := pg_get_functiondef('public.stamp_new_row()'::regprocedure);
begin
  if position('-- 292:' in def) = 0 then
    if (length(def) - length(replace(def, was, ''))) / length(was) <> 1 then
      raise exception 'Migration 292 stopped, and nothing was changed: stamp_new_row reads differently from when this was written.';
    end if;
    execute replace(def, was, now_is);
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only checks. Expect true, true, false (tomorrow at 6 is not today's Anytime), then true three times:
-- select private.anytime_that_day('2027-01-07 23:59:59-05', '2027-01-07 18:00-05'), private.anytime_that_day('2027-01-07 08:00-05', '2027-01-07 23:59:59-05'),
--        private.anytime_that_day('2027-01-07 23:59:59-05', '2027-01-08 18:00-05');
-- select proname, position('anytime_that_day' in prosrc) > 0 or position('did_hit' in prosrc) > 0 or position('292:' in prosrc) > 0 as is_in from pg_proc
--  where proname in ('tell_hit_matches_open', 'first_day_stats', 'stamp_new_row') and pronamespace = 'public'::regnamespace;
