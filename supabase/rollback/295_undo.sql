-- Undo 295: every rule reads as it did, every function says what it says in the words it had, and the new ones and the indexes
-- are gone. Nobody sees anything more or less for it: the app is only slower again. An app that asks the new way
-- (feed_post_scores with ids, posts_naming) is told there is no such function, and asks the old way.
-- All-or-nothing, and safe to run more than once. It does not matter which of 285, 287 and 289 to 294 are in.
begin;
set local lock_timeout = '5s';
set local search_path = public, extensions; -- (so that the rules below are spelled out the same way wherever this is run)

-- ------------------------------------------------------------------ the tables, all of them or none
-- From here on the app waits. Holding one table while waiting for the next is how two questions end up waiting for each
-- other: when one is not free within a third of a second they are all let go, and it tries again a moment later.
do $$
declare
  tries int := 0;
begin
  loop
    begin
      set local lock_timeout = '300ms';
      lock table public.messages, public.conversations, public.conversation_members, public.post_likes, public.comments, public.posts,
        public.polls, public.answers, public.questions, public.player_streaks, public.tips, public.hit_invites, public.hit_joins, public.hit_requests,
        public.story_views, public.story_likes, public.story_comments, public.stories,
        public.coach_reviews, public.coach_replies, public.coach_questions, public.coaches in access exclusive mode;
      lock table public.profiles in share mode;
      set local lock_timeout = '5s';
      exit;
    exception when lock_not_available or deadlock_detected then
      tries := tries + 1;
      if tries = 60 then
        raise exception 'The undo of 295 stopped, and nothing was changed: the app was too busy to let go of its tables. Run it again at a quieter moment.';
      end if;
      perform pg_sleep(0.1);
    end;
  end loop;
end $$;

-- ------------------------------------------------------------------ the rules
alter policy "members see their conversations" on public.conversations using (public.is_member(id));
alter policy "members see who is in it" on public.conversation_members using (public.is_member(conversation_id));
alter policy "members read messages" on public.messages using (public.is_member(conversation_id));
alter policy "blocked chats are hidden" on public.messages using (NOT public.chat_is_blocked(conversation_id));
alter policy "read live posts" on public.posts using ((NOT archived OR auth.uid() = author_id) AND CASE WHEN group_id IS NULL THEN public.can_view(author_id) OR (auth.uid() = ANY (tagged_user_ids)) OR (session -> 'with'::text) @> jsonb_build_array(jsonb_build_object('id', auth.uid())) ELSE auth.uid() = author_id OR public.in_feed_group(group_id) OR public.is_admin() END AND NOT public.blocked_with(author_id) AND (removed_at IS NULL OR auth.uid() = author_id OR public.is_admin()));
alter policy "suspended accounts are hidden" on public.posts using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "likes are public" on public.post_likes using ((EXISTS ( SELECT 1 FROM public.posts p WHERE p.id = post_likes.post_id)));
alter policy "comments are public" on public.comments using (NOT public.blocked_with(author_id) AND (parent_id IS NULL OR NOT public.blocked_with(public.author_of_comment(parent_id))) AND (EXISTS ( SELECT 1 FROM public.posts p WHERE p.id = comments.post_id)) AND (removed_at IS NULL OR auth.uid() = author_id OR public.is_admin()) AND (parent_id IS NULL OR NOT public.comment_hidden(parent_id)));
alter policy "suspended accounts are hidden" on public.comments using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "hidden words stay between two" on public.comments using (NOT private.words_hidden_here('comment'::text, id, parent_id));
alter policy "threads are public" on public.questions using (NOT public.blocked_with(author_id) AND (removed_at IS NULL OR auth.uid() = author_id OR public.is_admin()));
alter policy "suspended accounts are hidden" on public.questions using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "answers are public" on public.answers using (NOT public.blocked_with(author_id) AND (removed_at IS NULL OR auth.uid() = author_id OR public.is_admin()) AND NOT public.question_hidden(question_id));
alter policy "suspended accounts are hidden" on public.answers using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "hidden words stay between two" on public.answers using (NOT private.words_hidden_here('answer'::text, id, parent_answer_id));
alter policy "polls are public" on public.polls using (NOT public.question_hidden(question_id));
alter policy "streaks show where stats do" on public.player_streaks using (public.can_view(user_id) AND NOT public.blocked_with(user_id));
alter policy "blocked people are hidden" on public.tips using (NOT public.blocked_with(user_id));
alter policy "suspended accounts are hidden" on public.tips using (NOT public.is_suspended(user_id) OR auth.uid() = user_id OR public.is_admin());
alter policy "hits are visible" on public.hit_requests using (auth.uid() IS NOT NULL AND NOT public.blocked_with(author_id) AND (author_id = auth.uid() OR private.hit_shown_to_you(id)));
alter policy "hits wait for their invite" on public.hit_requests using (audience = 'everyone'::text OR author_id = auth.uid() OR public.hit_reaches_you(id));
alter policy "suspended accounts are hidden" on public.hit_requests using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "joins are visible" on public.hit_joins using ((EXISTS ( SELECT 1 FROM public.hit_requests h WHERE h.id = hit_joins.hit_id)) AND private.join_shown_to_you(hit_id, user_id));
alter policy "suspended accounts are hidden" on public.hit_joins using (NOT public.is_suspended(user_id) OR auth.uid() = user_id OR public.is_admin());
alter policy "hit invites: yours or your hit's" on public.hit_invites using (user_id = auth.uid() OR (EXISTS ( SELECT 1 FROM public.hit_requests h WHERE h.id = hit_invites.hit_id AND h.author_id = auth.uid())));
alter policy "read live stories" on public.stories using ((NOT archived AND expires_at > now() OR auth.uid() = author_id) AND public.can_view(author_id) AND NOT public.blocked_with(author_id) AND (removed_at IS NULL OR auth.uid() = author_id OR public.is_admin()));
alter policy "suspended accounts are hidden" on public.stories using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "hit comments are public" on public.story_comments using (NOT public.blocked_with(author_id) AND (parent_id IS NULL OR NOT public.blocked_with(public.author_of_hit_comment(parent_id))) AND (EXISTS ( SELECT 1 FROM public.stories s WHERE s.id = story_comments.story_id)) AND (removed_at IS NULL OR auth.uid() = author_id OR public.is_admin()) AND (parent_id IS NULL OR NOT public.hit_comment_hidden(parent_id)));
alter policy "suspended accounts are hidden" on public.story_comments using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "hidden words stay between two" on public.story_comments using (NOT private.words_hidden_here('hit-comment'::text, id, parent_id));
alter policy "hit likes are public" on public.story_likes using ((EXISTS ( SELECT 1 FROM public.stories s WHERE s.id = story_likes.story_id)));
alter policy "story viewers for the author" on public.story_views using (auth.uid() = user_id OR auth.uid() = public.author_of_hit(story_id));
alter policy "coach questions are public" on public.coach_questions using (removed_at IS NULL OR auth.uid() = author_id OR public.is_admin());
alter policy "blocked people are hidden" on public.coach_questions using (NOT public.blocked_with(author_id));
alter policy "suspended accounts are hidden" on public.coach_questions using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "coach replies are public" on public.coach_replies using ((removed_at IS NULL OR auth.uid() = coach_user_id OR public.is_admin()) AND NOT public.coach_question_hidden(question_id));
alter policy "blocked people are hidden" on public.coach_replies using (NOT public.blocked_with(coach_user_id));
alter policy "suspended accounts are hidden" on public.coach_replies using (NOT public.is_suspended(coach_user_id) OR auth.uid() = coach_user_id OR public.is_admin());
alter policy "hidden words stay between two" on public.coach_replies using (NOT private.words_hidden_here('coach-reply'::text, id, NULL::uuid));
alter policy "suspended accounts are hidden" on public.coach_reviews using (NOT public.is_suspended(author_id) OR auth.uid() = author_id OR public.is_admin());
alter policy "listed coaches are public" on public.coaches using (listed AND NOT public.is_suspended(user_id) OR user_id = auth.uid() OR public.is_admin());

-- ------------------------------------------------------------------ the functions that were there, in the words they had
CREATE OR REPLACE FUNCTION public.share_open(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select u is not null
     and exists (select 1 from public.profiles p where p.id = u and not p.is_private and p.suspended_at is null)
     and public.known_adult(u)
$function$;

CREATE OR REPLACE FUNCTION public.share_open_to_me(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.share_open(u)
     and (auth.uid() is null or not public.is_blocked_between(auth.uid(), u))
$function$;

CREATE OR REPLACE FUNCTION public.hit_is_open(hit uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.hit_requests h
    where h.id = hit and (
      h.audience = 'everyone'
      or (h.audience = 'invite_first' and h.opens_at is not null and now() >= h.opens_at
          and (select count(*) from public.hit_joins j where j.hit_id = h.id) < h.spots)))
$function$;

CREATE OR REPLACE FUNCTION public.hit_reaches(viewer uuid, hit uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select viewer is not null and exists (
    select 1 from public.hit_requests h
    where h.id = hit and (
      h.author_id = viewer
      or public.hit_is_open(h.id)
      or exists (select 1 from public.hit_invites i where i.hit_id = h.id and i.user_id = viewer)
      or exists (select 1 from public.hit_joins j where j.hit_id = h.id and j.user_id = viewer)
      or (h.include_groups and public.share_a_feed_group(h.author_id, viewer))))
$function$;

CREATE OR REPLACE FUNCTION public.hit_reaches_you(hit uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.hit_reaches(auth.uid(), hit)
$function$;

CREATE OR REPLACE FUNCTION public.shows_at_court(viewer uuid, author uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select viewer is not null and author is not null and (viewer = author or (
    not public.is_blocked_between(viewer, author)
    and exists (
      select 1 from public.profiles p where p.id = author
        and (not p.is_private or exists (select 1 from public.follows f where f.follower_id = viewer and f.following_id = author))
        and (public.known_adult(author) or public.follow_each_other(viewer, author)))))
$function$;

CREATE OR REPLACE FUNCTION private.guest_answer_ok(a answers)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- guest_164
  select a.id is not null
     and a.removed_at is null
     and public.share_open(a.author_id)
     and not exists (select 1 from public.comment_word_holds w where w.kind = 'answer' and w.item_id in (a.id, a.parent_answer_id))
$function$;

CREATE OR REPLACE FUNCTION private.guest_comment_ok(c comments)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- guest_164
  select c.id is not null
     and c.removed_at is null
     and public.share_open(c.author_id)
     and not exists (select 1 from public.comment_word_holds w where w.kind = 'comment' and w.item_id in (c.id, c.parent_id))
     and (c.parent_id is null or exists (
       select 1 from public.comments x where x.id = c.parent_id and x.removed_at is null and public.share_open(x.author_id)))
     and (c.reply_to_id is null or exists (
       select 1 from public.comments y where y.id = c.reply_to_id and y.removed_at is null and public.share_open(y.author_id)))
$function$;

CREATE OR REPLACE FUNCTION public.feed_post_scores()
 RETURNS TABLE(post_id text, viewers integer, looks integer, watch_seconds real, skips integer, profile_taps integer, seen_by_me boolean, my_last_seen timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select f.target_id,
         (count(*) filter (where f.times_seen > 0 and f.user_id <> p.author_id))::int,
         coalesce(sum(f.times_seen) filter (where f.user_id <> p.author_id), 0)::int,
         coalesce(sum(f.watch_seconds) filter (where f.user_id <> p.author_id), 0)::real,
         coalesce(sum(f.skips) filter (where f.user_id <> p.author_id), 0)::int,
         coalesce(sum(f.profile_taps) filter (where f.user_id <> p.author_id), 0)::int,
         coalesce(bool_or(f.user_id = auth.uid() and f.times_seen > 0), false),
         max(f.last_seen_at) filter (where f.user_id = auth.uid() and f.times_seen > 0)
  from public.feed_signals f
  join public.posts p on p.id::text = f.target_id
  where f.target_kind = 'post' and auth.uid() is not null and p.removed_at is null
    and not p.archived and p.group_id is null
    -- 193: a session that logged itself, only to the people who see it.
    and (not p.auto_logged or public.auto_post_shown(p.id))
  group by f.target_id
  -- Newest posts first: the API hands back at most 1000 rows, so once more
  -- posts than that have been looked at, the ones it leaves out are the
  -- oldest, never a random handful of new ones you have already seen.
  order by max(p.created_at) desc, f.target_id
$function$;

CREATE OR REPLACE FUNCTION public.players_in_town()
 RETURNS TABLE(user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select p.id, p.city_lat, p.city_lng,
           lower(btrim(split_part(coalesce(p.location, ''), ',', 1))) as town,
           public.known_adult(p.id) as adult
    from public.profiles p
    where auth.uid() is not null and p.id = auth.uid()
  )
  select p.id
  from public.profiles p cross join me
  where p.id <> me.id
    and p.suspended_at is null
    and not public.is_blocked_between(me.id, p.id)
    -- In your town: by the towns' centres when both were picked from the search, else by the town's name.
    and case
      when me.city_lat is not null and me.city_lng is not null and p.city_lat is not null and p.city_lng is not null
        then public.km_between(me.city_lat, me.city_lng, p.city_lat, p.city_lng) <= 48.28
      else me.town <> '' and lower(btrim(split_part(coalesce(p.location, ''), ',', 1))) = me.town
    end
    -- Friends who follow each other with you, any age; a stranger only a known adult, and only to a known adult.
    and (public.follow_each_other(me.id, p.id) or (me.adult and public.known_adult(p.id)))
  order by coalesce((select max(o.day) from public.app_opens o where o.user_id = p.id), p.created_at::date) desc,
           p.created_at desc, p.id
  limit 60
$function$;

CREATE OR REPLACE FUNCTION public.court_rings(min_lat double precision, min_lng double precision, max_lat double precision, max_lng double precision)
 RETURNS TABLE(court_id text, name text, lat double precision, lng double precision, posts integer, hits integer, last_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with act as (
    select p.court_id as cid, 1 as is_post, p.created_at as at from public.posts p
    where p.court_id is not null and p.created_at > now() - interval '7 days' and not p.archived and p.removed_at is null
      and public.shows_at_court(auth.uid(), p.author_id)
    union all
    select h.place->>'id', 0, h.created_at from public.hit_requests h
    where h.place ? 'id' and h.created_at > now() - interval '7 days' and not h.cancelled
      and public.shows_at_court(auth.uid(), h.author_id)
      and (h.audience = 'everyone' or public.hit_reaches(auth.uid(), h.id))
  ), per as (
    select cid, sum(is_post)::int as posts, (count(*) - sum(is_post))::int as hits, max(at) as last_at from act group by cid
  )
  select c.id, c.name, c.lat, c.lng, per.posts, per.hits, per.last_at
  from per join public.courts c on c.id = per.cid
  where c.lat between least(min_lat, max_lat) and greatest(min_lat, max_lat)
    and c.lng between least(min_lng, max_lng) and greatest(min_lng, max_lng)
  order by per.last_at desc
  limit 300
$function$;

CREATE OR REPLACE FUNCTION public.set_my_time_zone(p_tz text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_tz is null or char_length(p_tz) not between 1 and 64 or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then
    return false;
  end if;
  update public.user_state set tz = p_tz where user_id = me and tz is distinct from p_tz;
  if not found then
    return exists (select 1 from public.user_state where user_id = me and tz = p_tz);
  end if;
  return true;
end $function$;

-- ------------------------------------------------------------------ what 295 added
drop function if exists public.posts_naming(uuid, boolean);
drop function if exists public.feed_post_scores(uuid[], integer);
drop function if exists private.posts_naming_ids(uuid, boolean);
drop function if exists private.feed_counts(uuid[]);
drop function if exists private.my_chats();
drop function if exists private.my_blocked_chats();
drop function if exists private.my_blocks();
drop function if exists private.my_group_ids();
drop function if exists private.my_group_people();
drop function if exists private.my_hits();
drop function if exists private.my_asked_hits();
drop function if exists private.my_story_ids();
drop function if exists private.suspended_people();
drop function if exists private.words_held(text);
drop function if exists private.hit_shown(uuid, uuid);
drop function if exists private.join_shown(uuid, uuid);
drop index if exists public.profiles_suspended_idx;
drop index if exists public.hit_requests_author_idx;
drop index if exists public.hit_requests_conversation_idx;
drop index if exists public.hit_joins_user_idx;
drop index if exists public.stories_author_idx;
drop index if exists public.post_likes_user_idx;
drop index if exists public.answers_parent_idx;
drop index if exists public.posts_tagged_idx;
drop index if exists public.profiles_spot_idx;
drop index if exists public.profiles_town_idx;

do $$
declare
  rules constant text[][] := array[
    ['conversations', 'members see their conversations', 'aa9023cfdb5fae039e9b91b39410d1cb'],
    ['conversation_members', 'members see who is in it', '450b5a40e3490b47d5597a6cc6d4f22c'],
    ['messages', 'members read messages', '450b5a40e3490b47d5597a6cc6d4f22c'],
    ['messages', 'blocked chats are hidden', '67fb645a85274f7fe8769399d6c8ab8a'],
    ['posts', 'read live posts', '23e6aa0956431b7419021f0bcf54472d'],
    ['posts', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['post_likes', 'likes are public', 'be358d0303ee32086e2204476fb80d86'],
    ['comments', 'comments are public', '523f217f42b2a4cf93a088f75a147302'],
    ['comments', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['comments', 'hidden words stay between two', 'f9d75cb5bef8020226c3e18c9f02d57e'],
    ['questions', 'threads are public', 'db410e6d175873ebb86fea775aba8937'],
    ['questions', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['answers', 'answers are public', '59ec67754d2146b8d2948cf58164292a'],
    ['answers', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['answers', 'hidden words stay between two', '63de6de4fee2a06d07a669dc10239375'],
    ['polls', 'polls are public', 'e34e59a86c2f37af3589a1152cdcd3bb'],
    ['player_streaks', 'streaks show where stats do', 'b81f594f24a6ba2032d7cc50bca3e161'],
    ['tips', 'blocked people are hidden', '417a9b45d64f7bbc7a9bfd023365f9ec'],
    ['tips', 'suspended accounts are hidden', '58286b856f214b16b8d5770fd62c28d1'],
    ['hit_requests', 'hits are visible', 'cd530b0db154ac36296b053af8d62c30'],
    ['hit_requests', 'hits wait for their invite', 'c5297e74ad8edd4697ec90646c1a2ce3'],
    ['hit_requests', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['hit_joins', 'joins are visible', 'dc5f245e8db331faa3b9c006eb3ccef5'],
    ['hit_joins', 'suspended accounts are hidden', '58286b856f214b16b8d5770fd62c28d1'],
    ['hit_invites', 'hit invites: yours or your hit''s', '155a7304cb35c4b51698ff4c163a6d13'],
    ['stories', 'read live stories', '7bf2cfa58fbd2ddca228e722d85242b0'],
    ['stories', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['story_comments', 'hit comments are public', '70497619fe28c5dde6e2ca1985e444a1'],
    ['story_comments', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['story_comments', 'hidden words stay between two', '77ba19b3dec9f4250da732d1dda6b570'],
    ['story_likes', 'hit likes are public', '9f325252a06a96567dbc6809ff8f9a58'],
    ['story_views', 'story viewers for the author', '454854b4ea0f65c453f927d4abe2d8dd'],
    ['coach_questions', 'coach questions are public', 'e1c4455aff71c0030c6c4997d76d3cc8'],
    ['coach_questions', 'blocked people are hidden', '9dffa0358641816a4dea4325b936f48f'],
    ['coach_questions', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['coach_replies', 'coach replies are public', 'f057036a3493861aec3aa971e89b24b2'],
    ['coach_replies', 'blocked people are hidden', '51d3275ad94b1da8a076ecd097dc2355'],
    ['coach_replies', 'suspended accounts are hidden', 'bbfc91e896ee226dc8a3215a86d551a6'],
    ['coach_replies', 'hidden words stay between two', '446452eed4fef1a93cca0415cc14dfda'],
    ['coach_reviews', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0'],
    ['coaches', 'listed coaches are public', 'f6be45647f15b6e527f2275d9c99ae6a']
  ];
  funcs constant text[][] := array[
    ['public.share_open(uuid)', '4bc92079d8a767be6559126c69bfc5bf'],
    ['public.share_open_to_me(uuid)', '7e717040129154292c4cfadc0b2de054'],
    ['public.hit_is_open(uuid)', 'd9b4e3986f5abfea89745359810cdf0d'],
    ['public.hit_reaches(uuid, uuid)', '86747802d48c4cbacf024d3f8c7c6b7e'],
    ['public.hit_reaches_you(uuid)', '555948807ea95439897a555541cbd82b'],
    ['public.shows_at_court(uuid, uuid)', '3578cfa09e4fa559ddcacf73f576ba12'],
    ['private.guest_answer_ok(public.answers)', '4e29db77268afdfca6264e0ad3cc67df'],
    ['private.guest_comment_ok(public.comments)', '46bc8d593cd8d1d5ebb853a18548ad09'],
    ['public.feed_post_scores()', '669e30fa8012e22522169cd50c51853d'],
    ['public.players_in_town()', '5de5a05444ab84d78bf818b39e908787'],
    ['public.court_rings(double precision, double precision, double precision, double precision)', '4b03c1a2a3705497cd7813762539dc19'],
    ['public.set_my_time_zone(text)', '5e7552227c16460dfaf47b1750fe3e3f']
  ];
  i int;
begin
  for i in 1 .. array_length(rules, 1) loop
    if not exists (select 1 from pg_policy p where p.polrelid = to_regclass('public.' || rules[i][1]) and p.polname = rules[i][2]
                    and md5(regexp_replace(pg_get_expr(p.polqual, p.polrelid), '[\s()]', '', 'g')) = rules[i][3]) then
      raise exception 'The undo of 295 stopped, and nothing was changed: the rule "%" on % does not read as it did before.', rules[i][2], rules[i][1];
    end if;
  end loop;
  for i in 1 .. array_length(funcs, 1) loop
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(funcs[i][1]) and md5(regexp_replace(p.prosrc, '\s', '', 'g')) = funcs[i][2]) then
      raise exception 'The undo of 295 stopped, and nothing was changed: % does not read as it did before.', funcs[i][1];
    end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
