-- CourtSide · migration 295: the app's most asked questions, answered faster (Dec 30).
--
-- LIVE since Jan 1, 2027, 1:47 AM Eastern, on the owner's OK. To run it again: in the Supabase SQL editor, as one piece, and
-- supabase/rollback/316_undo.sql first (316 builds on this; run it again after). All-or-nothing, and safe to run more than
-- once. Undo: supabase/rollback/295_undo.sql. Needs the steps up to 283. The order does not matter: 285, 287 and 289 to 294
-- can run before it or after it, none of them changes what this changes, and nothing here has to be run again after them.
-- If a step that made one of the rules or functions named below is ever run again after this, run this again too.
--
-- Nobody sees anything more, or anything less, than before. It checks that itself on the real rows, before and after, for up
-- to 18 people of every kind and for someone signed out, and stops with nothing changed if one answer differs. With 3,000
-- players it takes about 15 seconds, and for the last two of them the app waits for it: run it at a quiet hour.
--
-- In plain words:
--   1. The rules about who sees what asked the same things again for every row they looked at: is this chat one of mine, did
--      one of us block the other, is this account suspended, am I an admin. Now each is worked out once for a question, as a
--      list (your chats, the people blocked either way), and the rows are held against the list. Each rule says what it said.
--      Where a list cannot tell, the same function as before is asked.
--   2. Eight small functions the lists ask about each person or hit ("may this be shown") keep their plan from one call to the
--      next instead of making it again each time. They say the same.
--   3. How posts do in feeds (feed_post_scores) reads only the newest 1000 posts, which is all the API ever handed on. Phones
--      that ask it the old way get the answer they got. New: it can be told which posts are meant.
--   4. Players in your town and the rings around courts look at the town or the map first, and at the people after.
--   5. Your phone's time zone, said at every open, is answered at once when it is the one already kept.
--   6. New: posts_naming(who), the posts a player is tagged on or played in, which a profile asks for. The rules on posts
--      apply to its answer as to any other.
--   7. Ten indexes (the lists a database keeps to find rows without reading them all).
--
-- What changes, by name. Rules, all of them "who may read" and none of them about writing: on conversations,
-- conversation_members, messages, posts, post_likes, comments, questions, answers, polls, player_streaks, tips, hit_requests,
-- hit_joins, hit_invites, stories, story_comments, story_likes, story_views, coach_questions, coach_replies, coach_reviews and
-- coaches. Functions: share_open, share_open_to_me, hit_is_open, hit_reaches, hit_reaches_you, shows_at_court,
-- private.guest_answer_ok, private.guest_comment_ok, feed_post_scores (and a second one that takes ids), players_in_town,
-- court_rings and set_my_time_zone. New: posts_naming, and private.my_chats, my_blocks, my_blocked_chats, my_hits,
-- my_asked_hits, my_group_people, my_group_ids, my_story_ids, suspended_people, words_held, hit_shown, join_shown,
-- feed_counts and posts_naming_ids, which the API does not offer. Who may call each function that was there stays as it is.
-- No saved row is touched.

begin isolation level repeatable read; -- (one view of the data from start to end: what people do meanwhile is no difference made here)
set local lock_timeout = '5s';
set local search_path = public, extensions; -- (so that the rules below are spelled out the same way wherever this is run)

-- ------------------------------------------------------------------ first: is everything as it was when this was written
do $$
declare
  -- Each rule as it read then, and as this step leaves it (a fingerprint of its words, spaces and brackets aside).
  rules constant text[][] := array[
    ['conversations', 'members see their conversations', 'aa9023cfdb5fae039e9b91b39410d1cb', '780c62baedf57d31ef49bcf50e3ebb60'],
    ['conversation_members', 'members see who is in it', '450b5a40e3490b47d5597a6cc6d4f22c', 'b62500955a8e55ae63c9bf56fd710a10'],
    ['messages', 'members read messages', '450b5a40e3490b47d5597a6cc6d4f22c', 'b62500955a8e55ae63c9bf56fd710a10'],
    ['messages', 'blocked chats are hidden', '67fb645a85274f7fe8769399d6c8ab8a', '8bd4907b211dba2d23cad2b17415ec8a'],
    ['posts', 'read live posts', '23e6aa0956431b7419021f0bcf54472d', 'e2644539bd34bae8fb3989c000ca34b5'],
    ['posts', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['post_likes', 'likes are public', 'be358d0303ee32086e2204476fb80d86', '67e6c245dfb672dd9f1c795f28b5e83f'],
    ['comments', 'comments are public', '523f217f42b2a4cf93a088f75a147302', '97f9818f326b8ec7d3085a1d78b40c95'],
    ['comments', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['comments', 'hidden words stay between two', 'f9d75cb5bef8020226c3e18c9f02d57e', '047f4691098058f5a8eef48ec82cb87d'],
    ['questions', 'threads are public', 'db410e6d175873ebb86fea775aba8937', 'ac8c5e5be60fb9d92974109d18060d68'],
    ['questions', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['answers', 'answers are public', '59ec67754d2146b8d2948cf58164292a', 'a1ba48e019c50bceb88ee39c9ff278fa'],
    ['answers', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['answers', 'hidden words stay between two', '63de6de4fee2a06d07a669dc10239375', '25d428f3490fbe27be32fe0780fff097'],
    ['polls', 'polls are public', 'e34e59a86c2f37af3589a1152cdcd3bb', 'e1a82a671052d48429b3820b971b5459'],
    ['player_streaks', 'streaks show where stats do', 'b81f594f24a6ba2032d7cc50bca3e161', 'a79d113cecb1052326820219835a375d'],
    ['tips', 'blocked people are hidden', '417a9b45d64f7bbc7a9bfd023365f9ec', '03fe4016aa2ffb7cf3543aac2177153c'],
    ['tips', 'suspended accounts are hidden', '58286b856f214b16b8d5770fd62c28d1', '2000d27208cb5ffb375f52f14f1c5fd8'],
    ['hit_requests', 'hits are visible', 'cd530b0db154ac36296b053af8d62c30', '750b69059f7027b50a9f047666256c5c'],
    ['hit_requests', 'hits wait for their invite', 'c5297e74ad8edd4697ec90646c1a2ce3', '2eb638c8462eeba2a881ec375d6f4623'],
    ['hit_requests', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['hit_joins', 'joins are visible', 'dc5f245e8db331faa3b9c006eb3ccef5', '1a5be03d443dc05e72e0005ee6a8e5a9'],
    ['hit_joins', 'suspended accounts are hidden', '58286b856f214b16b8d5770fd62c28d1', '2000d27208cb5ffb375f52f14f1c5fd8'],
    ['hit_invites', 'hit invites: yours or your hit''s', '155a7304cb35c4b51698ff4c163a6d13', 'c223b5644dd6f2b797655428bb0a2327'],
    ['stories', 'read live stories', '7bf2cfa58fbd2ddca228e722d85242b0', '6647f9fd10c2e4779f0ec849e6457662'],
    ['stories', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['story_comments', 'hit comments are public', '70497619fe28c5dde6e2ca1985e444a1', '67a97ada16fd6d0ddf4ee5fc066bd516'],
    ['story_comments', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['story_comments', 'hidden words stay between two', '77ba19b3dec9f4250da732d1dda6b570', 'e3be3f2fc3fec17241b41a0e976c0b10'],
    ['story_likes', 'hit likes are public', '9f325252a06a96567dbc6809ff8f9a58', '41d4ac66b838908dfac0b5463317a32a'],
    ['story_views', 'story viewers for the author', '454854b4ea0f65c453f927d4abe2d8dd', '77bf1f9a2c02a14872455a629565ec2a'],
    ['coach_questions', 'coach questions are public', 'e1c4455aff71c0030c6c4997d76d3cc8', '7c5e35f6e79fe505982ad37c631b59d4'],
    ['coach_questions', 'blocked people are hidden', '9dffa0358641816a4dea4325b936f48f', '211f9d5e107b553d5844a9cd35cd0049'],
    ['coach_questions', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['coach_replies', 'coach replies are public', 'f057036a3493861aec3aa971e89b24b2', 'f39dfe80c4cb11b483640f728e6941c5'],
    ['coach_replies', 'blocked people are hidden', '51d3275ad94b1da8a076ecd097dc2355', '72c138449adf2a8f18eb592e74435e80'],
    ['coach_replies', 'suspended accounts are hidden', 'bbfc91e896ee226dc8a3215a86d551a6', '9ec8380be22e699e2d2ae33086928236'],
    ['coach_replies', 'hidden words stay between two', '446452eed4fef1a93cca0415cc14dfda', '78806e3e37c00e9ee15aadee4d9ed002'],
    ['coach_reviews', 'suspended accounts are hidden', '1189623827e0242829d7408b67bebac0', 'cd435e23ccb029525ca1ceb0fe1ffefb'],
    ['coaches', 'listed coaches are public', 'f6be45647f15b6e527f2275d9c99ae6a', '2ff9e06ac1338498fcccd61b25f330ae']
  ];
  -- And each function: what it says inside.
  funcs constant text[][] := array[
    ['public.share_open(uuid)', '4bc92079d8a767be6559126c69bfc5bf', 'bef3d1400c8bdf0d97b08e17179c3121'],
    ['public.share_open_to_me(uuid)', '7e717040129154292c4cfadc0b2de054', 'db10174f1a023292023cd8953ecbda07'],
    ['public.hit_is_open(uuid)', 'd9b4e3986f5abfea89745359810cdf0d', '1ac5a5ec1ae3cd2931c1af66130fbc76'],
    ['public.hit_reaches(uuid, uuid)', '86747802d48c4cbacf024d3f8c7c6b7e', '3400626736b18a068e77760010f59056'],
    ['public.hit_reaches_you(uuid)', '555948807ea95439897a555541cbd82b', '5321c9ce5313300fcd36917799dc9f8b'],
    ['public.shows_at_court(uuid, uuid)', '3578cfa09e4fa559ddcacf73f576ba12', '543316796f5fffc52559d8bb5f461d95'],
    ['private.guest_answer_ok(public.answers)', '4e29db77268afdfca6264e0ad3cc67df', 'eb039b051da7b32a0c70a580df354d1f'],
    ['private.guest_comment_ok(public.comments)', '46bc8d593cd8d1d5ebb853a18548ad09', 'e90c5fdd8602c193f381ded8ef46a319'],
    ['public.feed_post_scores()', '669e30fa8012e22522169cd50c51853d', 'c9a4efd4150757278af6f0fc82a62b2c'],
    ['public.players_in_town()', '5de5a05444ab84d78bf818b39e908787', 'b15b9245ba55e7a5af20d1f4e1f40f6a'],
    ['public.court_rings(double precision, double precision, double precision, double precision)', '4b03c1a2a3705497cd7813762539dc19', '01024a16c3ca82fe5d0de7b3ac9a1760'],
    ['public.set_my_time_zone(text)', '5e7552227c16460dfaf47b1750fe3e3f', '22e686aa50617077b8a169acef69c334']
  ];
  reads text;
  i int;
begin
  if to_regclass('public.feed_signals') is null or to_regclass('public.feed_group_members') is null
     or to_regclass('public.comment_word_holds') is null or to_regclass('public.hit_invites') is null
     or to_regprocedure('private.safe_tz(text)') is null
     or to_regprocedure('private.words_hidden_here(text, uuid, uuid)') is null
     or to_regprocedure('private.hit_shown_to_you(uuid)') is null
     or to_regprocedure('private.join_shown_to_you(uuid, uuid)') is null
     or to_regprocedure('public.auto_post_shown(uuid)') is null
     or to_regprocedure('public.share_a_feed_group(uuid, uuid)') is null
     or to_regprocedure('public.known_adult(uuid)') is null
     or to_regprocedure('public.follow_each_other(uuid, uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null then
    raise exception 'Migration 295 stopped before changing anything: something it needs is missing. Run the steps up to 283 first.';
  end if;
  -- The new rules look a person's "private" up in profiles as the one who asks: they must be allowed to read that much.
  if not (has_column_privilege('authenticated', 'public.profiles', 'id', 'select') and has_column_privilege('authenticated', 'public.profiles', 'is_private', 'select')
          and has_column_privilege('anon', 'public.profiles', 'id', 'select') and has_column_privilege('anon', 'public.profiles', 'is_private', 'select')) then
    raise exception 'Migration 295 stopped before changing anything: profiles.is_private cannot be read by the app here, and the new rules need that.';
  end if;
  for i in 1 .. array_length(rules, 1) loop
    select md5(regexp_replace(pg_get_expr(p.polqual, p.polrelid), '[\s()]', '', 'g')) into reads
      from pg_policy p where p.polrelid = to_regclass('public.' || rules[i][1]) and p.polname = rules[i][2] and p.polcmd = 'r';
    if reads is null or reads not in (rules[i][3], rules[i][4]) then
      raise exception 'Migration 295 stopped before changing anything: the rule "%" on % is missing or reads differently from when this was written.', rules[i][2], rules[i][1];
    end if;
  end loop;
  for i in 1 .. array_length(funcs, 1) loop
    select md5(regexp_replace(p.prosrc, '\s', '', 'g')) into reads from pg_proc p where p.oid = to_regprocedure(funcs[i][1]);
    if reads is null or reads not in (funcs[i][2], funcs[i][3]) then
      raise exception 'Migration 295 stopped before changing anything: % is missing or reads differently from when this was written.', funcs[i][1];
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------------ what people see now, to hold the end against
-- What 18 people of different kinds and someone signed out read in every table below (the newest rows, some older ones, and
-- the removed ones), and what the functions tell them. Asked once here and once at the end.
create or replace function pg_temp.seen_295() returns table(who text, what text, saw text) language plpgsql as $f$
declare
  me_was constant text := current_user;
  everyone uuid[];
  person uuid;
  people uuid[];
  hits uuid[];
  ids uuid[];
  t text[];
  tables constant text[][] := array[
    -- table, the column looked up, what tells one row from another, and which rows are looked at for certain ($1 is those people)
    ['conversations', 'id', 'x.id', 'x.id in (select m.conversation_id from public.conversation_members m where m.user_id = any ($1))'],
    ['conversation_members', 'conversation_id', 'x.id', 'x.user_id = any ($1)'],
    ['messages', 'id', 'x.id', 'x.conversation_id in (select m.conversation_id from public.conversation_members m where m.user_id = any ($1))'],
    ['posts', 'id', 'x.id', 'x.removed_at is not null or x.archived or x.group_id is not null or x.auto_logged or x.author_id = any ($1) or x.tagged_user_ids && $1'],
    ['post_likes', 'post_id', 'x.post_id || '' '' || x.user_id', ''],
    ['comments', 'id', 'x.id', 'x.removed_at is not null or x.id in (select h.item_id from public.comment_word_holds h) or x.parent_id in (select h.item_id from public.comment_word_holds h)'],
    ['questions', 'id', 'x.id', 'x.removed_at is not null'],
    ['answers', 'id', 'x.id', 'x.removed_at is not null or x.id in (select h.item_id from public.comment_word_holds h) or x.parent_answer_id in (select h.item_id from public.comment_word_holds h)'],
    ['polls', 'question_id', 'x.question_id', ''],
    ['player_streaks', 'user_id', 'x.user_id', ''],
    ['tips', 'id', 'x.id', ''],
    ['hit_requests', 'id', 'x.id', 'x.audience <> ''everyone'' or x.author_id = any ($1)'],
    ['hit_joins', 'hit_id', 'x.id', ''],
    ['hit_invites', 'hit_id', 'x.hit_id || '' '' || x.user_id', ''],
    ['stories', 'id', 'x.id', 'x.removed_at is not null or x.archived'],
    ['story_comments', 'id', 'x.id', 'x.removed_at is not null or x.id in (select h.item_id from public.comment_word_holds h) or x.parent_id in (select h.item_id from public.comment_word_holds h)'],
    ['story_likes', 'story_id', 'x.story_id || '' '' || x.user_id', ''],
    ['story_views', 'story_id', 'x.story_id || '' '' || x.user_id', ''],
    ['coach_questions', 'id', 'x.id', 'x.removed_at is not null'],
    ['coach_replies', 'id', 'x.id', 'x.removed_at is not null or x.id in (select h.item_id from public.comment_word_holds h)'],
    ['coach_reviews', 'id', 'x.id', ''],
    ['coaches', 'id', 'x.id', '']
  ];
begin
  -- Someone of every kind there is, and null for a person not signed in.
  select array_agg(k.id) || null::uuid into everyone from (
    (select m.user_id as id from public.conversation_members m group by m.user_id order by count(*) desc, m.user_id limit 1)
    union (select m.user_id from public.conversation_members m join public.conversations c on c.id = m.conversation_id and c.is_group order by m.user_id limit 1)
    union (select b.blocker_id from public.blocks b order by b.blocker_id limit 2)
    union (select b.blocked_id from public.blocks b order by b.blocked_id limit 2)
    union (select p.id from public.profiles p where p.is_admin order by p.id limit 1)
    union (select p.id from public.profiles p where p.suspended_at is not null order by p.id limit 1)
    union (select p.id from public.profiles p where p.is_private order by p.id limit 1)
    union (select f.follower_id from public.follows f join public.profiles p on p.id = f.following_id and p.is_private order by f.follower_id limit 1)
    union (select g.user_id from public.feed_group_members g order by g.user_id limit 1)
    union (select s.user_id from public.user_state s where s.age_group is distinct from 'adult' order by s.user_id limit 1)
    union (select h.owner_id from public.comment_word_holds h order by h.owner_id limit 1)
    union (select h.writer_id from public.comment_word_holds h order by h.writer_id limit 1)
    union (select i.user_id from public.hit_invites i order by i.user_id limit 1)
    union (select h.author_id from public.hit_requests h where h.audience <> 'everyone' order by h.author_id limit 1)
    union (select s.author_id from public.stories s order by s.author_id limit 1)
    union (select p.id from public.profiles p order by p.created_at desc, p.id limit 1)) k;
  foreach t slice 1 in array tables loop
    what := t[1];
    execute format('select array_agg(distinct y.k) from ((select x.%1$I as k from public.%2$I x order by x.ctid desc limit 200) union all (select x.%1$I from public.%2$I x order by md5(x.%1$I::text) limit 100)%3$s) y',
      t[2], t[1], case when t[4] <> '' then format(' union all (select x.%I from public.%I x where %s order by md5(x.%1$I::text) limit 200)', t[2], t[1], t[4]) else '' end) into ids using everyone;
    foreach person in array everyone loop
      who := coalesce(person::text, 'someone signed out');
      perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', person, 'role', case when person is null then 'anon' else 'authenticated' end))::text, true);
      perform set_config('request.jwt.claim.sub', coalesce(person::text, ''), true);
      begin
        perform set_config('role', case when person is null then 'anon' else 'authenticated' end, true);
        execute format('select count(*) || '' '' || md5(coalesce(string_agg((%1$s)::text, '','' order by (%1$s)::text), '''')) from public.%2$I x where x.%3$I = any ($1)', t[3], t[1], t[2]) into saw using ids;
      exception when insufficient_privilege then saw := 'refused';
      end;
      perform set_config('role', me_was, true);
      return next;
    end loop;
  end loop;
  select array_agg(x.id) into people from (select p.id from public.profiles p order by md5(p.id::text) limit 300) x;
  select array_agg(x.id) into hits from (select h.id from public.hit_requests h order by h.starts_at desc, h.id limit 300) x;
  foreach person in array everyone loop
    who := coalesce(person::text, 'someone signed out');
    perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', person, 'role', case when person is null then 'anon' else 'authenticated' end))::text, true);
    perform set_config('request.jwt.claim.sub', coalesce(person::text, ''), true);
    what := 'share_open_to_me';
    select count(*) || ' ' || md5(coalesce(string_agg(u::text, ',' order by u), '')) into saw from unnest(people) u where public.share_open_to_me(u);
    return next;
    what := 'shows_at_court';
    select count(*) || ' ' || md5(coalesce(string_agg(u::text, ',' order by u), '')) into saw from unnest(people) u where public.shows_at_court(person, u);
    return next;
    what := 'hit_reaches';
    select count(*) || ' ' || md5(coalesce(string_agg(h::text, ',' order by h), '')) into saw from unnest(hits) h where public.hit_reaches(person, h);
    return next;
    what := 'hit_reaches_you';
    select count(*) || ' ' || md5(coalesce(string_agg(h::text, ',' order by h), '')) into saw from unnest(hits) h where public.hit_reaches_you(h);
    return next;
    what := 'players_in_town';
    select count(*) || ' ' || md5(coalesce(string_agg(q.user_id::text, ',' order by q.n), '')) into saw from (select p.user_id, row_number() over () as n from public.players_in_town() p) q;
    return next;
    what := 'court_rings';
    -- (It stops at 300. Of courts whose last post is of the very same moment, which one is the 300th was never settled: that moment is left out.)
    select count(*) || ' ' || md5(coalesce(string_agg(concat_ws(' ', r.court_id, r.last_at, r.posts, r.hits), ',' order by r.court_id), '')) into saw
      from (select c.*, count(*) over () as n, min(c.last_at) over () as oldest from public.court_rings(-90, -180, 90, 180) c) r where r.n < 300 or r.last_at > r.oldest;
    return next;
  end loop;
  who := 'someone signed out';
  what := 'share_open';
  select count(*) || ' ' || md5(coalesce(string_agg(u::text, ',' order by u), '')) into saw from unnest(people) u where public.share_open(u);
  return next;
  what := 'hit_is_open';
  select count(*) || ' ' || md5(coalesce(string_agg(h::text, ',' order by h), '')) into saw from unnest(hits) h where public.hit_is_open(h);
  return next;
  what := 'guest_answer_ok';
  select count(*) || ' ' || md5(coalesce(string_agg(a.id::text, ',' order by a.id), '')) into saw from (select * from public.answers order by md5(id::text) limit 300) a where private.guest_answer_ok(a);
  return next;
  what := 'guest_comment_ok';
  select count(*) || ' ' || md5(coalesce(string_agg(c.id::text, ',' order by c.id), '')) into saw from (select * from public.comments order by md5(id::text) limit 300) c where private.guest_comment_ok(c);
  return next;
  -- (Word by word: a thread's list of answers comes in no fixed order.)
  what := 'guest_threads';
  select md5(string_agg(w, ' ' order by w)) into saw from regexp_split_to_table(public.guest_threads(null, null, 30)::text, '[][{}, ]+') w;
  return next;
  what := 'guest_feed';
  select md5(public.guest_feed(null, 30)::text) into saw;
  return next;
  -- How posts do in feeds, for whoever has looked at the most (seconds watched left out: a sum of fractions ends a hair apart when added in another order).
  select f.user_id into person from public.feed_signals f group by f.user_id order by count(*) desc, f.user_id limit 1;
  if person is not null then
    perform set_config('request.jwt.claims', jsonb_build_object('sub', person, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', person::text, true);
    who := person::text;
    what := 'feed_post_scores';
    select count(*) || ' ' || md5(coalesce(string_agg(concat_ws(' ', s.post_id, s.viewers, s.looks, s.skips, s.profile_taps, s.seen_by_me, s.my_last_seen), ',' order by s.n), '')) into saw
      from (select f.*, row_number() over () as n from public.feed_post_scores() f limit 1000) s;
    return next;
  end if;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $f$;
drop table if exists pg_temp.before_295;
create temp table before_295 on commit drop as select * from pg_temp.seen_295();

-- ------------------------------------------------------------------ 1a. lists about whoever is asking, worked out once for a question
-- Each says what the function named after it says about one row at a time, for all of them together. A signed-out visitor
-- gets empty lists, as that function says no to them.
create or replace function private.my_chats() -- is_member
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(m.conversation_id) from public.conversation_members m where m.user_id = auth.uid()), '{}'::uuid[]);
end $$;

create or replace function private.my_blocks() -- blocked_with: whoever you blocked, and whoever blocked you
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(x.who) from (
    select b.blocked_id as who from public.blocks b where b.blocker_id = auth.uid()
    union all
    select b.blocker_id from public.blocks b where b.blocked_id = auth.uid()) x), '{}'::uuid[]);
end $$;

create or replace function private.my_blocked_chats() -- chat_is_blocked: every chat, not a group's, with one of those in it
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(distinct m.conversation_id)
    from unnest(private.my_blocks()) b(who)
    join public.conversation_members m on m.user_id = b.who
    join public.conversations c on c.id = m.conversation_id
    where not coalesce(c.is_group, false)), '{}'::uuid[]);
end $$;

create or replace function private.my_group_ids() -- in_feed_group
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(m.group_id) from public.feed_group_members m where m.user_id = auth.uid()), '{}'::uuid[]);
end $$;

create or replace function private.my_group_people() -- share_a_feed_group, with you
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(distinct y.user_id) from public.feed_group_members x
    join public.feed_group_members y on y.group_id = x.group_id where x.user_id = auth.uid()), '{}'::uuid[]);
end $$;

create or replace function private.my_hits() -- the hits you posted
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(h.id) from public.hit_requests h where h.author_id = auth.uid()), '{}'::uuid[]);
end $$;

create or replace function private.my_asked_hits() -- the hits you were invited to, or are in
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(x.hit_id) from (
    select i.hit_id from public.hit_invites i where i.user_id = auth.uid()
    union
    select j.hit_id from public.hit_joins j where j.user_id = auth.uid()) x), '{}'::uuid[]);
end $$;

create or replace function private.my_story_ids() -- author_of_hit(…) = you
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(s.id) from public.stories s where s.author_id = auth.uid()), '{}'::uuid[]);
end $$;

create or replace function private.suspended_people() -- is_suspended
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(p.id) from public.profiles p where p.suspended_at is not null), '{}'::uuid[]);
end $$;

-- words_hidden_here: what is held back from you for a word someone hides. Null when it is more than 300: a list that long is
-- slower than asking row by row, and the rule then does that, with the same function as before.
create or replace function private.words_held(p_kind text)
returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  held uuid[];
begin
  select array_agg(x.item_id) into held from (
    select h.item_id from public.comment_word_holds h
    where h.kind = p_kind and (me is null or (me <> h.owner_id and me <> h.writer_id))
    limit 301) x;
  if held is null or public.is_admin() then return '{}'::uuid[]; end if;
  return case when cardinality(held) <= 300 then held end;
end $$;

-- The two that decide about a hit and about who is in it, asked only when the first half does not already say yes. (Who is an
-- adult is nobody's business but the server's, so it is asked in here.)
create or replace function private.hit_shown(author uuid, hit uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return public.known_adult(author) or private.hit_shown_to_you(hit);
end $$;

create or replace function private.join_shown(who uuid, hit uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return public.known_adult(who) or private.join_shown_to_you(hit, who);
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['my_chats()', 'my_blocks()', 'my_blocked_chats()', 'my_group_ids()', 'my_group_people()', 'my_hits()', 'my_asked_hits()',
                           'my_story_ids()', 'suspended_people()', 'words_held(text)', 'hit_shown(uuid, uuid)', 'join_shown(uuid, uuid)'] loop
    -- A rule may use only what the person asking may call, signed out too. The API does not offer this schema, so nobody can call them by name.
    execute format('revoke all on function private.%s from public', f);
    execute format('grant execute on function private.%s to anon, authenticated, service_role', f);
  end loop;
end $$;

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
        raise exception 'Migration 295 stopped, and nothing was changed: the app was too busy to let go of its tables. Run it again at a quieter moment.';
      end if;
      perform pg_sleep(0.1);
    end;
  end loop;
end $$;

-- ------------------------------------------------------------------ 7. indexes, the ones the lists and rules above need first
create index if not exists profiles_suspended_idx on public.profiles (id) where suspended_at is not null;
create index if not exists hit_requests_author_idx on public.hit_requests (author_id, starts_at desc);
create index if not exists hit_requests_conversation_idx on public.hit_requests (conversation_id) where conversation_id is not null;
create index if not exists hit_joins_user_idx on public.hit_joins (user_id, created_at desc);
create index if not exists stories_author_idx on public.stories (author_id, created_at desc);
create index if not exists post_likes_user_idx on public.post_likes (user_id, created_at desc);
create index if not exists answers_parent_idx on public.answers (parent_answer_id) where parent_answer_id is not null;
create index if not exists posts_tagged_idx on public.posts using gin (tagged_user_ids);
create index if not exists profiles_spot_idx on public.profiles (city_lat, city_lng) where city_lat is not null and city_lng is not null;
create index if not exists profiles_town_idx on public.profiles ((lower(btrim(split_part(coalesce(location, ''), ',', 1)))));

-- ------------------------------------------------------------------ 1b. the rules
-- "(select …)" is what makes the database work a thing out once for the question instead of once for every row.

-- Chats.
alter policy "members see their conversations" on public.conversations using (id = any ((select private.my_chats())::uuid[]));
alter policy "members see who is in it" on public.conversation_members using (conversation_id = any ((select private.my_chats())::uuid[]));
alter policy "members read messages" on public.messages using (conversation_id = any ((select private.my_chats())::uuid[]));
alter policy "blocked chats are hidden" on public.messages using (conversation_id <> all ((select private.my_blocked_chats())::uuid[]));

-- A suspended account, on everything it wrote: hidden from everyone but itself and admins.
do $$
declare
  t text[];
begin
  foreach t slice 1 in array array[['posts', 'author_id'], ['comments', 'author_id'], ['questions', 'author_id'], ['answers', 'author_id'], ['tips', 'user_id'],
                                   ['hit_requests', 'author_id'], ['hit_joins', 'user_id'], ['stories', 'author_id'], ['story_comments', 'author_id'],
                                   ['coach_questions', 'author_id'], ['coach_replies', 'coach_user_id'], ['coach_reviews', 'author_id']] loop
    execute format('alter policy "suspended accounts are hidden" on public.%I using (%I <> all ((select private.suspended_people())::uuid[]) or (select auth.uid()) = %2$I or (select public.is_admin()))', t[1], t[2]);
  end loop;
  foreach t slice 1 in array array[['tips', 'user_id'], ['coach_questions', 'author_id'], ['coach_replies', 'coach_user_id']] loop
    execute format('alter policy "blocked people are hidden" on public.%I using (%I <> all ((select private.my_blocks())::uuid[]))', t[1], t[2]);
  end loop;
end $$;

-- What is held back for a hidden word: with something under it that is held, and what is held itself.
do $$
declare
  t text[];
begin
  foreach t slice 1 in array array[['comments', 'comment', 'parent_id'], ['answers', 'answer', 'parent_answer_id'], ['story_comments', 'hit-comment', 'parent_id'], ['coach_replies', 'coach-reply', null]] loop
    execute format('alter policy "hidden words stay between two" on public.%I using (
      case when (select private.words_held(%2$L)) is null then not private.words_hidden_here(%2$L, id, %3$s)
           else id <> all ((select private.words_held(%2$L))::uuid[]) %4$s end)',
      t[1], t[2], coalesce(quote_ident(t[3]), 'null'),
      case when t[3] is not null then format('and (%I is null or %1$I <> all ((select private.words_held(%L))::uuid[]))', t[3], t[2]) else '' end);
  end loop;
end $$;

-- Posts. A player who is not private shows to everyone: only for the others is it asked whether you follow them (can_view).
alter policy "read live posts" on public.posts using (
  ((not archived) or (select auth.uid()) = author_id)
  and case when group_id is null then (
        coalesce((select not a.is_private from public.profiles a where a.id = posts.author_id), false)
        or public.can_view(author_id)
        or (select auth.uid()) = any (tagged_user_ids)
        or (session -> 'with') @> jsonb_build_array(jsonb_build_object('id', (select auth.uid()))))
      else ((select auth.uid()) = author_id or group_id = any ((select private.my_group_ids())::uuid[]) or (select public.is_admin())) end
  and author_id <> all ((select private.my_blocks())::uuid[])
  and (removed_at is null or (select auth.uid()) = author_id or (select public.is_admin())));
-- (Looked up one post at a time, never by reading every post there is: "exists" let the database choose, and it chose wrong.)
alter policy "likes are public" on public.post_likes using (coalesce((select true from public.posts p where p.id = post_likes.post_id), false));

-- Comments under posts.
alter policy "comments are public" on public.comments using (
  author_id <> all ((select private.my_blocks())::uuid[])
  and (parent_id is null or (select private.my_blocks()) = '{}'::uuid[] or not public.blocked_with(public.author_of_comment(parent_id)))
  and coalesce((select true from public.posts p where p.id = comments.post_id), false)
  and (removed_at is null or (select auth.uid()) = author_id or (select public.is_admin()))
  and (parent_id is null or not public.comment_hidden(parent_id)));

-- Community: threads, their answers and polls.
alter policy "threads are public" on public.questions using (
  author_id <> all ((select private.my_blocks())::uuid[]) and (removed_at is null or (select auth.uid()) = author_id or (select public.is_admin())));
alter policy "answers are public" on public.answers using (
  author_id <> all ((select private.my_blocks())::uuid[])
  and (removed_at is null or (select auth.uid()) = author_id or (select public.is_admin()))
  and (coalesce((select q.removed_at is null from public.questions q where q.id = answers.question_id), false) or not public.question_hidden(question_id)));
alter policy "polls are public" on public.polls using (
  coalesce((select q.removed_at is null from public.questions q where q.id = polls.question_id), false) or not public.question_hidden(question_id));

-- Streaks.
alter policy "streaks show where stats do" on public.player_streaks using (
  user_id <> all ((select private.my_blocks())::uuid[])
  and (coalesce((select not a.is_private from public.profiles a where a.id = player_streaks.user_id), false) or public.can_view(user_id)));

-- Hits, who is in them and who was invited. A hit that is not for everyone is asked about (hit_reaches_you) only when it could
-- be for you at all: opened up since, its host's groups let in and you are in one, or you were invited or are in it.
alter policy "hits are visible" on public.hit_requests using (
  (select auth.uid()) is not null and author_id <> all ((select private.my_blocks())::uuid[])
  and (author_id = (select auth.uid()) or private.hit_shown(author_id, id)));
alter policy "hits wait for their invite" on public.hit_requests using (
  audience = 'everyone' or author_id = (select auth.uid())
  or (((audience = 'invite_first' and opens_at <= now())
       or (include_groups and author_id = any ((select private.my_group_people())::uuid[]))
       or id = any ((select private.my_asked_hits())::uuid[]))
      and public.hit_reaches_you(id)));
alter policy "joins are visible" on public.hit_joins using (
  coalesce((select true from public.hit_requests h where h.id = hit_joins.hit_id), false)
  and (user_id = (select auth.uid())
       or ((select auth.uid()) is not null and user_id <> all ((select private.my_blocks())::uuid[]) and private.join_shown(user_id, hit_id))));
alter policy "hit invites: yours or your hit's" on public.hit_invites using (
  user_id = (select auth.uid()) or hit_id = any ((select private.my_hits())::uuid[]));

-- Instants (stories), what is written under them, who liked and who saw them.
alter policy "read live stories" on public.stories using (
  (((not archived) and expires_at > now()) or (select auth.uid()) = author_id)
  and author_id <> all ((select private.my_blocks())::uuid[])
  and (removed_at is null or (select auth.uid()) = author_id or (select public.is_admin()))
  and (coalesce((select not a.is_private from public.profiles a where a.id = stories.author_id), false) or public.can_view(author_id)));
alter policy "hit comments are public" on public.story_comments using (
  author_id <> all ((select private.my_blocks())::uuid[])
  and (parent_id is null or (select private.my_blocks()) = '{}'::uuid[] or not public.blocked_with(public.author_of_hit_comment(parent_id)))
  and coalesce((select true from public.stories s where s.id = story_comments.story_id), false)
  and (removed_at is null or (select auth.uid()) = author_id or (select public.is_admin()))
  and (parent_id is null or not public.hit_comment_hidden(parent_id)));
alter policy "hit likes are public" on public.story_likes using (coalesce((select true from public.stories s where s.id = story_likes.story_id), false));
alter policy "story viewers for the author" on public.story_views using (
  user_id = (select auth.uid()) or story_id = any ((select private.my_story_ids())::uuid[]));

-- Coaches, and the questions put to them.
alter policy "coach questions are public" on public.coach_questions using (removed_at is null or (select auth.uid()) = author_id or (select public.is_admin()));
alter policy "coach replies are public" on public.coach_replies using (
  (removed_at is null or (select auth.uid()) = coach_user_id or (select public.is_admin()))
  and (coalesce((select q.removed_at is null from public.coach_questions q where q.id = coach_replies.question_id), false) or not public.coach_question_hidden(question_id)));
alter policy "listed coaches are public" on public.coaches using (
  (listed and user_id <> all ((select private.suspended_people())::uuid[])) or user_id = (select auth.uid()) or (select public.is_admin()));

-- ------------------------------------------------------------------ 2. the small ones, that keep their plan
-- Word for word what they asked before (068, 076, 109 and 164). Written this way the database plans each lookup once for a
-- whole question; written as before it planned them again for every person and every hit.
create or replace function public.share_open(u uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if u is null or not exists (select 1 from public.profiles p where p.id = u and not p.is_private and p.suspended_at is null) then
    return false;
  end if;
  return public.known_adult(u);
end $$;

create or replace function public.share_open_to_me(u uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return public.share_open(u) and (auth.uid() is null or not public.is_blocked_between(auth.uid(), u));
end $$;

create or replace function public.hit_is_open(hit uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.hit_requests h
    where h.id = hit and (
      h.audience = 'everyone'
      or (h.audience = 'invite_first' and h.opens_at is not null and now() >= h.opens_at
          and (select count(*) from public.hit_joins j where j.hit_id = h.id) < h.spots)));
end $$;

create or replace function public.hit_reaches(viewer uuid, hit uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  host uuid;
  groups_too boolean;
begin
  if viewer is null then return false; end if;
  select h.author_id, h.include_groups into host, groups_too from public.hit_requests h where h.id = hit;
  if not found then return false; end if;
  if host = viewer or public.hit_is_open(hit) then return true; end if;
  if exists (select 1 from public.hit_invites i where i.hit_id = hit and i.user_id = viewer)
     or exists (select 1 from public.hit_joins j where j.hit_id = hit and j.user_id = viewer) then
    return true;
  end if;
  return groups_too and public.share_a_feed_group(host, viewer);
end $$;

create or replace function public.hit_reaches_you(hit uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return public.hit_reaches(auth.uid(), hit);
end $$;

create or replace function public.shows_at_court(viewer uuid, author uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  hidden boolean;
begin
  if viewer is null or author is null then return false; end if;
  if viewer = author then return true; end if;
  if public.is_blocked_between(viewer, author) then return false; end if;
  select p.is_private into hidden from public.profiles p where p.id = author;
  if not found or (hidden and not exists (select 1 from public.follows f where f.follower_id = viewer and f.following_id = author)) then
    return false;
  end if;
  return public.known_adult(author) or public.follow_each_other(viewer, author);
end $$;

create or replace function private.guest_answer_ok(a public.answers) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  -- guest_164
  if a.id is null or a.removed_at is not null or not public.share_open(a.author_id) then return false; end if;
  return not exists (select 1 from public.comment_word_holds w where w.kind = 'answer' and w.item_id in (a.id, a.parent_answer_id));
end $$;

create or replace function private.guest_comment_ok(c public.comments) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  who uuid;
begin
  -- guest_164
  if c.id is null or c.removed_at is not null or not public.share_open(c.author_id) then return false; end if;
  if exists (select 1 from public.comment_word_holds w where w.kind = 'comment' and w.item_id in (c.id, c.parent_id)) then return false; end if;
  if c.parent_id is not null then
    select x.author_id into who from public.comments x where x.id = c.parent_id and x.removed_at is null;
    if not found or not public.share_open(who) then return false; end if;
  end if;
  if c.reply_to_id is not null then
    select y.author_id into who from public.comments y where y.id = c.reply_to_id and y.removed_at is null;
    if not found or not public.share_open(who) then return false; end if;
  end if;
  return true;
end $$;

-- ------------------------------------------------------------------ 3. how posts do in feeds
-- What is known about these posts. Which posts count and what is counted are 193's; a post nobody has looked at has no line.
-- (jit off: compiling the question took three times as long as asking it.)
create or replace function private.feed_counts(p_ids uuid[])
returns table(post_id text, viewers integer, looks integer, watch_seconds real, skips integer, profile_taps integer, seen_by_me boolean, my_last_seen timestamptz)
language sql stable security definer set search_path = public set jit = off as $$
  with picked as materialized (
    select p.id::text as id, p.author_id, p.created_at, (select auth.uid()) as viewer
    from public.posts p
    where (select auth.uid()) is not null and p.id = any (p_ids)
      and p.removed_at is null and not p.archived and p.group_id is null
      -- 193: a session that logged itself, only to the people who see it.
      and (not p.auto_logged or public.auto_post_shown(p.id))
  )
  select k.id, s.viewers, s.looks, s.watch_seconds, s.skips, s.profile_taps, s.seen_by_me, s.my_last_seen
  from picked k cross join lateral (
    select count(*) as asked,
           (count(*) filter (where f.times_seen > 0 and f.user_id <> k.author_id))::int as viewers,
           coalesce(sum(f.times_seen) filter (where f.user_id <> k.author_id), 0)::int as looks,
           coalesce(sum(f.watch_seconds) filter (where f.user_id <> k.author_id), 0)::real as watch_seconds,
           coalesce(sum(f.skips) filter (where f.user_id <> k.author_id), 0)::int as skips,
           coalesce(sum(f.profile_taps) filter (where f.user_id <> k.author_id), 0)::int as profile_taps,
           coalesce(bool_or(f.user_id = k.viewer and f.times_seen > 0), false) as seen_by_me,
           max(f.last_seen_at) filter (where f.user_id = k.viewer and f.times_seen > 0) as my_last_seen
    from public.feed_signals f where f.target_id = k.id and f.target_kind = 'post') s
  where s.asked > 0
  -- Newest posts first: the API hands back at most 1000 rows, so once more posts than that are asked about, the ones it
  -- leaves out are the oldest, never a random handful of new ones you have already seen.
  order by k.created_at desc, k.id
  limit 1000
$$;
revoke all on function private.feed_counts(uuid[]) from public, anon;
grant execute on function private.feed_counts(uuid[]) to authenticated, service_role;

-- As it has always been asked: the newest 1000 that anyone has looked at.
create or replace function public.feed_post_scores()
returns table(post_id text, viewers integer, looks integer, watch_seconds real, skips integer, profile_taps integer, seen_by_me boolean, my_last_seen timestamptz)
language sql stable security definer set search_path = public set jit = off as $$
  select * from private.feed_counts(array(
    select p.id from public.posts p
    where (select auth.uid()) is not null and p.removed_at is null and not p.archived and p.group_id is null
      and (not p.auto_logged or public.auto_post_shown(p.id))
      and exists (select 1 from public.feed_signals f where f.target_id = p.id::text and f.target_kind = 'post')
    order by p.created_at desc, p.id::text
    limit 1000))
$$;

-- The new way: the posts the phone holds (p_ids), and so many of the newest it could be handed next (p_newest), read as
-- whoever asks, by the rules on posts.
create or replace function public.feed_post_scores(p_ids uuid[], p_newest integer default 300)
returns table(post_id text, viewers integer, looks integer, watch_seconds real, skips integer, profile_taps integer, seen_by_me boolean, my_last_seen timestamptz)
language sql stable security invoker set search_path = public set jit = off as $$
  select * from private.feed_counts(array(
    select p.id from public.posts p where p.id = any (p_ids[1:1000])
    union
    (select p.id from public.posts p
     where p.removed_at is null and not p.archived and p.group_id is null
     order by p.created_at desc, p.id
     limit least(greatest(coalesce(p_newest, 300), 0), 1000))))
$$;
revoke all on function public.feed_post_scores(uuid[], integer) from public, anon;
grant execute on function public.feed_post_scores(uuid[], integer) to authenticated, service_role;

-- ------------------------------------------------------------------ 4. players in your town, and the rings around courts
create or replace function public.players_in_town() returns table(user_id uuid)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  my_lat double precision;
  my_lng double precision;
  my_town text;
  my_adult boolean;
  not_them uuid[];
begin
  select p.city_lat, p.city_lng, lower(btrim(split_part(coalesce(p.location, ''), ',', 1)))
    into my_lat, my_lng, my_town
    from public.profiles p where p.id = me;
  if not found then return; end if;
  my_adult := public.known_adult(me);
  not_them := private.my_blocks() || me;
  return query
  -- In your town: by the towns' centres when both were picked from the search, else by the town's name.
  with near as materialized (
    select p.id, p.created_at from public.profiles p
    where my_lat is not null and my_lng is not null
      -- (48.28 km is 0.4342 of a degree north to south: nobody further than that is worth measuring.)
      and p.city_lat between my_lat - 0.45 and my_lat + 0.45 and p.city_lng is not null
      and public.km_between(my_lat, my_lng, p.city_lat, p.city_lng) <= 48.28
      and p.suspended_at is null
    union all
    select p.id, p.created_at from public.profiles p
    where my_town <> '' and lower(btrim(split_part(coalesce(p.location, ''), ',', 1))) = my_town
      and (my_lat is null or my_lng is null or p.city_lat is null or p.city_lng is null)
      and p.suspended_at is null
  )
  select n.id from near n
  where n.id <> all (not_them)
    -- Friends who follow each other with you, any age; a stranger only a known adult, and only to a known adult.
    and ((my_adult and public.known_adult(n.id)) or public.follow_each_other(me, n.id))
  order by coalesce((select max(o.day) from public.app_opens o where o.user_id = n.id), n.created_at::date) desc,
           n.created_at desc, n.id
  limit 60;
end $$;

create or replace function public.court_rings(min_lat double precision, min_lng double precision, max_lat double precision, max_lng double precision)
returns table(court_id text, name text, lat double precision, lng double precision, posts integer, hits integer, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  -- The week's posts and hits at the courts on the map first, then whose of them you may see: once for each player.
  with act as materialized (
    select c.id as cid, 1 as is_post, p.created_at as at, p.author_id as who, null::uuid as asked_hit
      from public.posts p join public.courts c on c.id = p.court_id
     where p.court_id is not null and p.created_at > now() - interval '7 days' and not p.archived and p.removed_at is null
       and c.lat between least(min_lat, max_lat) and greatest(min_lat, max_lat)
       and c.lng between least(min_lng, max_lng) and greatest(min_lng, max_lng)
    union all
    select c.id, 0, h.created_at, h.author_id, case when h.audience <> 'everyone' then h.id end
      from public.hit_requests h join public.courts c on c.id = h.place->>'id'
     where h.place ? 'id' and h.created_at > now() - interval '7 days' and not h.cancelled
       and c.lat between least(min_lat, max_lat) and greatest(min_lat, max_lat)
       and c.lng between least(min_lng, max_lng) and greatest(min_lng, max_lng)
  ), shown as materialized (
    select w.who from (select distinct a.who from act a offset 0) w where public.shows_at_court(auth.uid(), w.who)
  ), per as (
    select a.cid, sum(a.is_post)::int as posts, (count(*) - sum(a.is_post))::int as hits, max(a.at) as last_at
      from act a
     where a.who in (select s.who from shown s) and (a.asked_hit is null or public.hit_reaches(auth.uid(), a.asked_hit))
     group by a.cid
  )
  select c.id, c.name, c.lat, c.lng, per.posts, per.hits, per.last_at
  from per join public.courts c on c.id = per.cid
  order by per.last_at desc
  limit 300
$$;

-- ------------------------------------------------------------------ 5. your phone's time zone
create or replace function public.set_my_time_zone(p_tz text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  -- Said at every open, and nearly always the one already kept. Looking it up in the list of every zone there is reads some
  -- 1200 files, so that is only done for one that is new.
  if p_tz like '%/%' and exists (select 1 from public.user_state where user_id = me and tz = p_tz) and private.safe_tz(p_tz) is not null then
    return true;
  end if;
  if p_tz is null or char_length(p_tz) not between 1 and 64 or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then
    return false;
  end if;
  update public.user_state set tz = p_tz where user_id = me and tz is distinct from p_tz;
  if not found then
    return exists (select 1 from public.user_state where user_id = me and tz = p_tz);
  end if;
  return true;
end $$;

-- ------------------------------------------------------------------ 6. the posts a player is on
-- A profile asks for the posts its player is tagged on, and the ones whose session they played. Asked of the table itself,
-- the rules have to be held against every post there is before the database may look at who is on it. Here the server finds
-- them by index, and hands them over as the person asking: the rules on posts decide about each one, as ever.
create or replace function private.posts_naming_ids(who uuid, with_sessions boolean) returns uuid[]
language plpgsql stable security definer set search_path = public as $$
begin
  if who is null then return '{}'::uuid[]; end if;
  return coalesce((select array_agg(x.id) from (
    select p.id from public.posts p where p.tagged_user_ids @> array[who]
    union
    select p.id from public.posts p where with_sessions and (p.session -> 'with') @> jsonb_build_array(jsonb_build_object('id', who))) x), '{}'::uuid[]);
end $$;
revoke all on function private.posts_naming_ids(uuid, boolean) from public, anon;
grant execute on function private.posts_naming_ids(uuid, boolean) to authenticated, service_role;

create or replace function public.posts_naming(who uuid, with_sessions boolean default true) returns setof public.posts
language sql stable security invoker rows 30 set search_path = public as $$
  select p.* from public.posts p
  where p.id = any ((select private.posts_naming_ids(who, with_sessions))::uuid[])
  order by p.created_at desc
$$;
revoke all on function public.posts_naming(uuid, boolean) from public, anon;
grant execute on function public.posts_naming(uuid, boolean) to authenticated, service_role;

-- ------------------------------------------------------------------ last: everyone sees what they saw
do $$
declare
  odd record;
begin
  select coalesce(b.who, a.who) as who, coalesce(b.what, a.what) as what, b.saw as was, a.saw as is_now into odd
    from pg_temp.before_295 b full join (select * from pg_temp.seen_295()) a on a.who = b.who and a.what = b.what
   where a.saw is distinct from b.saw limit 1;
  if found then
    raise exception 'Migration 295 stopped, and nothing was changed: % would answer someone differently (% was %, would be %).', odd.what, odd.who, odd.was, odd.is_now;
  end if;
  if has_function_privilege('anon', 'public.feed_post_scores(uuid[], integer)', 'execute') or has_function_privilege('anon', 'public.posts_naming(uuid, boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.feed_post_scores(uuid[], integer)', 'execute') or not has_function_privilege('authenticated', 'public.posts_naming(uuid, boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.feed_post_scores()', 'execute') then
    raise exception 'Migration 295 stopped, and nothing was changed: the wrong people could call the new functions.';
  end if;
end $$;
drop function pg_temp.seen_295();

commit;

notify pgrst, 'reload schema';

-- Afterwards, a read-only check: expect 22 and true.
-- select (select count(distinct polrelid) from pg_policy where pg_get_expr(polqual, polrelid) ~ 'private\.(my_|suspended_people|words_held)' or polname in ('likes are public', 'polls are public', 'hit likes are public')),
--        to_regprocedure('public.feed_post_scores(uuid[], integer)') is not null;
