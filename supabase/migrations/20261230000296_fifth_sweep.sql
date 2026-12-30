-- CourtSide · migration 296: Find groups in plain letters, an empty group, in and out of a hit, a renamed group, an email
-- address that is no @mention, a name in a new thread, and more small mends (Dec 30).
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/296_undo.sql. Needs the steps up to 280. It does not matter which later ones are in, nor
-- whether they run before or after this. If 18, 41, 54, 56, 67, 68, 108, 117, 124, 145, 149, 151, 164, 169, 182, 191, 215 or 250,
-- which last made the functions named below, is ever run again after this, run this again too (145 undoes number 6, 151 number
-- 7, 124 numbers 7 and 13; 18, 56, 67 and 117 number 18).
--
-- In plain words:
--   1. Find groups no longer minds accents or the kind of apostrophe: "equipe sao" finds "Équipe São", and Zoë's typed on a
--      computer finds Zoë’s typed on an iPhone, and O'ahu finds Oʻahu. The letters ł ø đ ð þ ß æ œ are found the way people
--      type them without. It is the same rule every search box in the app has (src/features/search/words.ts). Which groups are
--      listed stays as it was.
--   2. A group everyone has left lets the first person in straight away and makes them its admin, also when it is "ask
--      first". Before, they were told the admin would answer, and there was none. If something other people shared to it is
--      still there (a post, or a hit that can still be joined), it asks as before (its maker gets straight in from step 285
--      on, as before). Its weeks in a row start from nothing for whoever comes next.
--   3. Admin: taking down a comment under an Instant now also settles the reports about it, and putting it back opens them again.
--   4. A visitor with no account sees the photo or video on a Community thread, in the list and on its page, as they already
--      do on the replies.
--   5. A visitor sees the videos in a post of several slides play. Before, they saw only each one's picture.
--   6. A report about a group names the person who started it only while they are in it. After that, whoever has run it longest.
--   7. In for a hit, out, in and out again: the poster was left with "is in", and with a row for every tap. Now there is one
--      row for each person and hit in Notifications, and it says what was tapped last. The phone rings for each change, up to
--      five times in a quarter of an hour for one person and hit; "can't make it" always rings after an "is in".
--   8. Someone who follows a court but was not told of a new hit there as a follower (that switch is off, or their one alert a
--      day has gone out) hears of it as anybody near does, with "New open hits" on. Nobody hears twice.
--   9. Following somebody again within 90 days (before: 7) is not told to them again, so an Undo after a slip goes unnoticed.
--  10. A question to coaches that was marked answered is open again once its last answer is deleted or taken down.
--  11. A hitting group's new name or photo gets its line in the group's chat ("Amy changed the group photo"), as in every
--      other chat, so it shows at once for whoever has that chat open. Only when somebody who is in the chat changed it.
--  12. New, for the app: check_in_near, "Up to hit" on the map from a phone that knows only roughly where it is. It does what
--      check_in_on_map does and answers the same, and keeps the rough area alone: no exact spot, no court.
--  13. Two people voting at the same moment on one thread, reply, tip or poll are both counted. And when the last one leaves a
--      group while somebody comes in, that somebody runs it: before, it could end up with nobody running it.
--  14. A thread whose reply was marked as the answer is no longer "answered" once that reply is taken down, as when it is
--      deleted. Put back, it is a reply again, and the asker marks it if they like.
--  15. A session changed to a kind nobody is tagged in (Drills, Fitness) lets go of its tags, as when they are taken off by hand.
--      Before, the people in it were asked again, and their yes could not be saved.
--  16. Leaving a hit through its chat tells the person who posted it, just as "Can't make it" does, and once.
--  17. The public page of a shared post lays its picture or clip out the way its author cut it, as the app does.
--  18. An email address is no @mention: "Lessons: info@carytennis.com" told the player @carytennis, who has nothing to do with
--      it. An @ right after a letter from a to z, a digit, a dash or a _ starts no name now, in captions, comments, threads and
--      thread replies, and in a chat somebody has muted (a message that names them still comes through). After a full stop it
--      does ("Nice one.@sam"). It is the rule the app lights names up by (src/lib/mentions.ts).
--  19. A player named with @ in the details of a new thread is told ("mentioned you in a thread"), as in a reply, a comment or a
--      post's words. Before, they never were. A name added in an edit is told too; one that was in it already is not told again,
--      so changing an old thread tells nobody who was named in it all along. Not somebody blocked with the writer, and a teen
--      only by people they follow, as everywhere. Running this tells nobody anything.
--
-- What changes, by name: discover_groups, join_feed_group, moderation_apply, guest_thread, guest_threads, guest_post_json,
-- stamp_report, join_hit, leave_hit, tell_map_about_hit, notify_follow, vote_question, vote_answer, vote_tip, recount_poll,
-- leave_feed_group, answer_feed_group_invite, leave_group, share_preview, share_tile, file_mentions, file_mentions_except,
-- notify_comment and push_for_message, each by the few words below. New for the app: check_in_near, for people signed in. New for
-- the server alone: private.plain_words, tell_in_or_out and kept_part, and the triggers reopen_coach_question, reopen_coach_question_down,
-- say_new_group_face, end_session_tags, clear_accepted_answer_down and notify_thread_names. Who may call the others stays as it is.
-- No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.discover_groups(text, integer)') is null or to_regprocedure('public.join_feed_group(uuid)') is null
     or to_regprocedure('public.moderation_apply(text, uuid, boolean, text, text)') is null
     or to_regprocedure('public.guest_thread(uuid)') is null or to_regprocedure('public.guest_threads(text, timestamptz, integer)') is null
     or to_regprocedure('private.guest_post_json(public.posts)') is null or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.stamp_report()') is null or to_regprocedure('public.join_hit(uuid)') is null or to_regprocedure('public.leave_hit(uuid)') is null
     or to_regprocedure('public.tell_map_about_hit()') is null or to_regprocedure('public.notify_follow()') is null
     or to_regprocedure('public.file_notification(uuid, uuid, text, text, text, text, boolean, interval)') is null
     or to_regprocedure('public.post_group_event(uuid, uuid, text, uuid[], text, boolean)') is null or to_regprocedure('public.clean_chat_title(text)') is null
     or to_regprocedure('public.vote_question(uuid, integer)') is null or to_regprocedure('public.vote_answer(uuid, integer)') is null or to_regprocedure('public.vote_tip(uuid, integer)') is null
     or to_regprocedure('public.recount_poll()') is null or to_regprocedure('public.leave_feed_group(uuid)') is null or to_regprocedure('public.answer_feed_group_invite(uuid, boolean)') is null
     or to_regprocedure('public.leave_group(uuid)') is null or to_regprocedure('public.share_preview(text, text)') is null or to_regprocedure('public.share_tile(public.posts)') is null
     or to_regprocedure('public.check_in_on_map(double precision, double precision, text, timestamptz)') is null or to_regprocedure('public.clear_accepted_answer()') is null
     or to_regprocedure('public.file_mentions(text, uuid, text, text, uuid)') is null or to_regprocedure('public.file_mentions_except(text, uuid, text, text, uuid[])') is null
     or to_regprocedure('public.notify_comment()') is null or to_regprocedure('public.push_for_message()') is null
     or to_regclass('public.blocks') is null or to_regclass('public.hit_groups') is null or to_regclass('public.practice_group_weeks') is null or to_regclass('private.push_sends') is null
     or (select count(*) from information_schema.columns
         where table_schema = 'public' and (table_name, column_name) in (('questions', 'media_url'), ('questions', 'media_kind'), ('questions', 'media_thumb'), ('questions', 'removed_at'), ('posts', 'slide_videos'), ('feed_group_members', 'role'),
           ('hit_requests', 'cancelled'), ('coach_questions', 'resolved'), ('coach_replies', 'removed_at'), ('conversations', 'feed_group_id'), ('feed_groups', 'photo_url'),
           ('exact_spots', 'lat'), ('exact_spots', 'lng'), ('exact_spots', 'court_id'), ('answers', 'removed_at'), ('session_tags', 'status'), ('posts', 'crop'), ('posts', 'orientation'))) <> 18 then
    raise exception 'Migration 296 stopped before changing anything: something it needs is missing. Run the steps up to 280 first.';
  end if;
end $$;

-- Words in plain letters, for finding: lower case, no accents, one kind of apostrophe and quote, single spaces. The same as
-- plain() in src/features/search/words.ts: a letter added there belongs here too. Words in plain English letters skip the slow part.
create or replace function private.plain_words(t text)
returns text
language sql
immutable
parallel safe
as $f$
  select btrim(regexp_replace(case when octet_length(t) = char_length(t) then lower(replace(t, '`', '''')) else
    replace(replace(replace(replace(translate(lower(regexp_replace(
      normalize(translate(t, U&'\2018\2019\02BB\02BC\0060\00B4\201C\201D', repeat('''', 6) || '""'), NFKD),
      '[\u0300-\u036f]', '', 'g')), 'łøđðıς', 'loddiσ'), 'þ', 'th'), 'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe') end, '\s+', ' ', 'g'))
$f$;

-- Someone in for a hit, or out of it, told to its poster (join_hit and leave_hit): one row for each person and hit, always the
-- last word. A new row rings the phone (push_for_notification); a changed one does not. It is changed only when the phone was
-- told the same less than a quarter of an hour ago, or for an "in" after four rings in that time. "Can't make it" is never held
-- back while the phone says they are in.
create or replace function private.tell_in_or_out(host uuid, who uuid, what text, hit uuid, words text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $f$
declare
  about constant text := hit::text || ':' || who::text;
  told private.push_sends; -- kind: the phone's last word; n: how many since sent_at
  flat text := btrim(regexp_replace(coalesce(words, ''), '\s+', ' ', 'g'));
  was uuid;
begin
  select * into told from private.push_sends s
    where s.user_id = host and s.kind in ('hit-join', 'hit-left') and s.ref = about and s.sent_at > now() - interval '15 minutes'
    order by s.sent_at desc limit 1 for update;
  select n.id into was from public.notifications n
    where n.user_id = host and n.actor_id = who and n.kind in ('hit-join', 'hit-left') and n.target_id = hit::text
    order by n.created_at desc, n.id limit 1;
  delete from public.notifications n
    where n.user_id = host and n.actor_id = who and n.kind in ('hit-join', 'hit-left') and n.target_id = hit::text and n.id <> was;
  if was is not null and (told.kind = what or (what = 'hit-join' and told.n >= 4)) then
    -- Without its words where the row had none (file_notification decides who gets them).
    update public.notifications set kind = what, read = false, created_at = now(),
        preview = case when preview is not null then case when char_length(flat) > 80 then left(flat, 79) || chr(8230) else flat end end
      where id = was;
    return;
  end if;
  delete from public.notifications where id = was;
  perform public.file_notification(host, who, what, hit::text, 'hit-request', words, false);
  if exists (select 1 from public.notifications n where n.user_id = host and n.actor_id = who and n.kind = what and n.target_id = hit::text) then
    delete from private.push_sends s where s.user_id = host and s.kind in ('hit-join', 'hit-left') and s.ref = about;
    insert into private.push_sends (user_id, kind, ref, sent_at, n) values (host, what, about, coalesce(told.sent_at, now()), coalesce(told.n, 0) + 1);
  end if;
exception when others then
  -- A note never stops anybody coming in or going out.
  raise warning 'in or out of hit %: %', hit, sqlerrm;
end $f$;

-- A question to coaches marked answered, whose last answer is deleted or taken down, is open again. It tells nobody.
create or replace function private.reopen_coach_question() returns trigger
language plpgsql
security definer
set search_path to 'public'
as $f$
begin
  update public.coach_questions q set resolved = false
    where q.id = old.question_id and q.resolved
      and not exists (select 1 from public.coach_replies r where r.question_id = q.id and r.removed_at is null);
  return null;
end $f$;
drop trigger if exists reopen_coach_question on public.coach_replies;
create trigger reopen_coach_question after delete on public.coach_replies for each row execute function private.reopen_coach_question();
drop trigger if exists reopen_coach_question_down on public.coach_replies;
create trigger reopen_coach_question_down after update of removed_at on public.coach_replies
  for each row when (old.removed_at is null and new.removed_at is not null) execute function private.reopen_coach_question();

-- A hitting group's new name or photo, said in its chat the way every other chat says it (rename_group, set_group_photo), so
-- a phone with that chat open hears of it. The chat's own name is changed by rename_group_chat_too, as before.
create or replace function private.say_new_group_face() returns trigger
language plpgsql
security definer
set search_path to 'public'
as $f$
declare
  me uuid := auth.uid();
  conv uuid;
  title text := public.clean_chat_title(new.name);
begin
  select c.id into conv from public.conversations c join public.conversation_members m on m.conversation_id = c.id and m.user_id = me
    where c.feed_group_id = new.id;
  if conv is null then return null; end if;
  if title is distinct from public.clean_chat_title(old.name) then perform public.post_group_event(conv, me, 'renamed', '{}', title); end if;
  if new.photo_url is distinct from old.photo_url then perform public.post_group_event(conv, me, 'photo', '{}', null, new.photo_url is not null); end if;
  return null;
exception when others then
  -- The line is skipped rather than refusing the change (over the 30 messages a minute, say).
  return null;
end $f$;
drop trigger if exists say_new_group_face on public.feed_groups;
create trigger say_new_group_face after update of name, photo_url on public.feed_groups
  for each row when (new.name is distinct from old.name or new.photo_url is distinct from old.photo_url) execute function private.say_new_group_face();

-- Up to hit on the map from a phone that knows only roughly where it is: check_in_on_map, and then the rough area alone is kept,
-- as that one keeps it for a teen. The two happen in one go.
create or replace function public.check_in_near(p_lat double precision, p_lng double precision, p_city text default null, p_until timestamptz default null)
returns timestamptz
language plpgsql
security definer
set search_path to 'public'
as $f$
declare
  ends timestamptz := public.check_in_on_map(p_lat, p_lng, p_city, p_until);
begin
  update public.exact_spots set lat = null, lng = null, court_id = null where user_id = auth.uid();
  return ends;
end $f$;
revoke all on function public.check_in_near(double precision, double precision, text, timestamptz) from public, anon;
grant execute on function public.check_in_near(double precision, double precision, text, timestamptz) to authenticated, service_role;

-- A reply marked as the answer that is taken down: its thread is not answered any more, as when the reply is deleted (87).
drop trigger if exists clear_accepted_answer_down on public.answers;
create trigger clear_accepted_answer_down after update of removed_at on public.answers
  for each row when (old.removed_at is null and new.removed_at is not null) execute function public.clear_accepted_answer();

-- A session changed to a kind nobody is tagged in: its tags end, as when its owner takes them off (untag_session). By its name it
-- goes before session_tags_on_session_edit, which would ask everybody again. It tells nobody.
create or replace function private.end_session_tags() returns trigger
language plpgsql
security definer
set search_path to 'public'
as $f$
begin
  delete from public.session_tags where session_id = new.id and status in ('pending', 'accepted');
  return null;
end $f$;
drop trigger if exists end_session_tags on public.practice_sessions;
create trigger end_session_tags after update of kind on public.practice_sessions
  for each row when (new.kind is distinct from old.kind and new.kind not in ('match', 'practice')) execute function private.end_session_tags();

-- A player named with @ in a thread's details is told, as in a post's words (notify_post_tags); the question itself has no names in
-- the app. After an edit, only names that were not in it before (whoever was in it all along was told then, or it is older than
-- this), and nobody who heard of this thread from its writer already. A thread is closed to whoever is blocked with its writer, so
-- they are left out. Who else may be told is decided where it is for every mention, in file_notification.
create or replace function private.notify_thread_names() returns trigger
language plpgsql
security definer
set search_path to 'public'
as $f$
declare
  skip uuid[] := array(select case when b.blocker_id = new.author_id then b.blocked_id else b.blocker_id end
    from public.blocks b where new.author_id in (b.blocker_id, b.blocked_id));
begin
  if new.removed_at is not null then return null; end if;
  if tg_op = 'UPDATE' then
    if new.body is not distinct from old.body then return null; end if;
    skip := skip || array(
      select p.id from public.profiles p where p.handle in (
        select lower(r.parts[1]) from regexp_matches(old.body, '(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as r(parts))
      union
      select n.user_id from public.notifications n
        where n.actor_id = new.author_id and n.kind = 'tag' and n.target_kind = 'question' and n.target_id = new.id::text);
  end if;
  perform public.file_mentions_except(new.body, new.author_id, new.id::text, 'question', skip);
  return null;
exception when others then
  -- A note never stops anybody asking.
  raise warning 'names in thread %: %', new.id, sqlerrm;
  return null;
end $f$;
drop trigger if exists notify_thread_names on public.questions;
create trigger notify_thread_names after insert or update of body on public.questions for each row execute function private.notify_thread_names();

-- How a picture or clip was cut, for the public page: the numbers the app lays it out from, and nothing else that may be there.
create or replace function private.kept_part(crop jsonb)
returns jsonb
language sql
immutable
parallel safe
as $f$
  select jsonb_object_agg(k, crop -> k) from unnest(array['scale', 'x', 'y', 'aspect', 'frame']) k where jsonb_typeof(crop -> k) = 'number'
$f$;

revoke all on function private.plain_words(text), private.tell_in_or_out(uuid, uuid, text, uuid, text), private.reopen_coach_question(), private.say_new_group_face(),
  private.end_session_tags(), private.kept_part(jsonb), private.notify_thread_names() from public, anon, authenticated, service_role;

-- Each row: the function, the words in it now, the words it has after. 296_undo.sql has the same list, the other way round.
do $$
declare
  edits constant text[][] := array[
    ['public.discover_groups(text, integer)', $a$  term text := nullif(btrim(left(coalesce(q, ''), 40)), '');$a$, $a$  term text := nullif(private.plain_words(left(coalesce(q, ''), 40)), ''); -- (296) in plain letters, as the names below$a$],
    ['public.discover_groups(text, integer)', $a$      and (pattern is null or g.name ilike pattern or coalesce(g.description, '') ilike pattern)$a$, $a$      and (pattern is null or private.plain_words(g.name) like pattern or private.plain_words(coalesce(g.description, '')) like pattern)$a$],
    ['public.join_feed_group(uuid)', $a$  if public.feed_group_count(me) >= public.feed_group_cap() then raise exception 'group_limit'; end if;$a$, $a$  if public.feed_group_count(me) >= public.feed_group_cap() then raise exception 'group_limit'; end if;
  -- (296) The group is held still from here on: whoever comes in or leaves at this very moment waits, and then finds how it stands.
  perform 1 from public.feed_groups where id = g for no key update;
  -- Nobody in it, so nobody to ask: the first one in gets straight in, whoever they are, and is its admin.
  -- While something somebody else shared to it is still there (a hit: while it can still be joined), it goes on as before.
  if not exists (select 1 from public.feed_group_members where group_id = g) and not public.is_suspended(me) then
    -- The weeks in a row were the old people's. They go here, before it is decided how the next one gets in, so every way in starts from nothing.
    delete from public.practice_group_weeks where group_id = g;
    if not exists (select 1 from public.posts where group_id = g and author_id <> me)
       and not exists (select 1 from public.hit_groups x join public.hit_requests h on h.id = x.hit_id where x.group_id = g and h.author_id <> me
                         and not h.cancelled and h.starts_at >= now() - interval '1 hour') then
      insert into public.feed_group_members (group_id, user_id, role) values (g, me, 'admin');
      delete from public.feed_group_requests where group_id = g and user_id = me;
      delete from public.feed_group_removals where group_id = g and user_id = me;
      return 'joined';
    end if;
  end if;$a$],
    ['public.moderation_apply(text, uuid, boolean, text, text)', $a$      where target = p_kind || ':' || p_id::text and status = 'open';$a$, $a$      -- (296) A comment under an Instant is reported as comment:<id>.
      where (target = p_kind || ':' || p_id::text or (p_kind = 'hit-comment' and target = 'comment:' || p_id::text)) and status = 'open';$a$],
    ['public.moderation_apply(text, uuid, boolean, text, text)', $a$      where target = p_kind || ':' || p_id::text and status = 'removed';$a$, $a$      -- (296) A comment under an Instant is reported as comment:<id>.
      where (target = p_kind || ':' || p_id::text or (p_kind = 'hit-comment' and target = 'comment:' || p_id::text)) and status = 'removed';$a$],
    ['public.guest_thread(uuid)', $a$        'edited_at', q.edited_at, 'created_at', q.created_at,$a$, $a$        'edited_at', q.edited_at, 'created_at', q.created_at,
        -- (296) Its own photo or video, as each answer's below.
        'media_url', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_url end,
        'media_kind', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_kind end,
        'media_thumb', case when q.media_thumb like 'https://%' then q.media_thumb end,$a$],
    ['public.guest_threads(text, timestamptz, integer)', $a$                 from public.polls pl where pl.question_id = q.id)))
      order by q.created_at desc, q.id desc) from page q)$a$, $a$                 from public.polls pl where pl.question_id = q.id),
        -- (296) Its own photo or video, as guest_thread sends it.
        'media_url', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_url end,
        'media_kind', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_kind end,
        'media_thumb', case when q.media_thumb like 'https://%' then q.media_thumb end))
      order by q.created_at desc, q.id desc) from page q)$a$],
    ['public.guest_threads(text, timestamptz, integer)', $a$                 from public.polls pl where pl.question_id = q.id))))
      from pin q)$a$, $a$                 from public.polls pl where pl.question_id = q.id),
        'media_url', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_url end,
        'media_kind', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_kind end,
        'media_thumb', case when q.media_thumb like 'https://%' then q.media_thumb end)))
      from pin q)$a$],
    ['private.guest_post_json(public.posts)', $a$                          and not exists (select 1 from unnest(p.image_urls) u where u not like 'https://%') then to_jsonb(p.image_urls) end,$a$, $a$                          and not exists (select 1 from unnest(p.image_urls) u where u not like 'https://%') then to_jsonb(p.image_urls) end,
      -- (296) The clip each slide plays ('' where it is a photo), in image_urls' order: only beside that list.
      'slide_videos', case when p.image_url like 'https://%' and cardinality(p.image_urls) between 2 and 10
                          and not exists (select 1 from unnest(p.image_urls) u where u not like 'https://%')
                          and cardinality(p.slide_videos) = cardinality(p.image_urls)
                          and exists (select 1 from unnest(p.slide_videos) s where s like 'https://%')
                          then (select jsonb_agg(case when s.v like 'https://%' then s.v else '' end order by s.i) from unnest(p.slide_videos) with ordinality s(v, i)) end,$a$],
    ['public.stamp_report()', $a$      (select g.created_by from public.feed_groups g where g.id = tid),$a$, $a$      -- (296) Whoever started it, while they are in it.
      (select g.created_by from public.feed_groups g where g.id = tid
         and exists (select 1 from public.feed_group_members m where m.group_id = tid and m.user_id = g.created_by)),$a$],
    ['public.join_hit(uuid)', $a$  perform public.file_notification(h.author_id, me, 'hit-join', hit::text, 'hit-request', coalesce(h.place->>'name', 'your hit'), false);$a$, $a$  -- (296) One row for each person and hit: the last word, in or out.
  perform private.tell_in_or_out(h.author_id, me, 'hit-join', hit, coalesce(h.place->>'name', 'your hit'));$a$],
    ['public.leave_hit(uuid)', $a$    -- Once in a quarter of an hour for the same words: in and out again and again is one note, not a stream.
    perform public.file_notification(h.author_id, me, 'hit-left', hit::text, 'hit-request', words, true, interval '15 minutes');$a$, $a$    -- (296) One row for each person and hit: the last word, in or out.
    perform private.tell_in_or_out(h.author_id, me, 'hit-left', hit, words);$a$],
    ['public.tell_map_about_hit()', $a$  sent boolean := false;$a$, $a$  sent boolean := false;
  told uuid[] := '{}'; -- (296) who heard of it as the court they follow$a$],
    ['public.tell_map_about_hit()', $a$|| '&hit=' || new.id) then sent := true; end if;$a$, $a$|| '&hit=' || new.id) then sent := true; told := told || r.user_id; end if;$a$],
    ['public.tell_map_about_hit()', $a$            and (c.id is null or not exists (select 1 from public.court_follows f where f.user_id = s.user_id and f.court_id = c.id))$a$, $a$            -- (296) Not twice. Someone who follows the court and did not hear above hears here, like anybody else.
            and s.user_id <> all (told)$a$],
    ['public.notify_follow()', $a$  else
    perform public.file_notification(new.following_id, new.follower_id, 'follow', new.follower_id::text, 'post', public.invite_words(), true, interval '7 days');$a$, $a$  -- (296) Following again within 90 days is not told again, whatever words the first time had: an Undo after a slip stays between them and the app.
  elsif not exists (select 1 from public.notifications where user_id = new.following_id and actor_id = new.follower_id and kind = 'follow' and created_at > now() - interval '90 days') then
    perform public.file_notification(new.following_id, new.follower_id, 'follow', new.follower_id::text, 'post', public.invite_words(), false);$a$],
    ['public.vote_question(uuid, integer)', $a$  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.questions where id = q;$a$, $a$  -- (296) Held still first, so two votes at the same moment both count.
  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.questions where id = q for no key update;$a$],
    ['public.vote_answer(uuid, integer)', $a$  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.answers where id = a;$a$, $a$  -- (296) Held still first, so two votes at the same moment both count.
  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.answers where id = a for no key update;$a$],
    ['public.vote_tip(uuid, integer)', $a$  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.tips where id = t;$a$, $a$  -- (296) Held still first, so two votes at the same moment both count.
  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.tips where id = t for no key update;$a$],
    ['public.recount_poll()', $a$  update public.polls set counts = array[$a$, $a$  -- (296) Held still first, so two votes at the same moment are both counted.
  perform 1 from public.polls where question_id = q for no key update;
  update public.polls set counts = array[$a$],
    ['public.leave_feed_group(uuid)', $a$  delete from public.feed_group_requests where group_id = g and user_id = me;$a$, $a$  -- (296) The group is held still first, as by whoever comes in: the last one out and the next one in never miss each other.
  perform 1 from public.feed_groups where id = g for no key update;
  delete from public.feed_group_requests where group_id = g and user_id = me;$a$],
    ['public.answer_feed_group_invite(uuid, boolean)', $a$  insert into public.feed_group_members (group_id, user_id) values (g, me) on conflict do nothing;$a$, $a$  -- (296) The group is held still first, as in join_feed_group. The last one in it may have left just now: then you run it.
  perform 1 from public.feed_groups where id = g for no key update;
  insert into public.feed_group_members (group_id, user_id, role)
    values (g, me, case when exists (select 1 from public.feed_group_members where group_id = g) then 'member' else 'admin' end) on conflict do nothing;$a$],
    ['public.leave_group(uuid)', $a$  delete from public.hit_joins j using public.hit_requests h
    where h.conversation_id = conv and j.hit_id = h.id and j.user_id = me;$a$, $a$  -- (296) A hit's chat: the spot goes back as "Can't make it" gives it back, and the poster hears of it the same way.
  perform public.leave_hit(h.id) from public.hit_requests h
    where h.conversation_id = conv and exists (select 1 from public.hit_joins j where j.hit_id = h.id and j.user_id = me);$a$],
    ['public.leave_hit(uuid)', $a$  delete from public.hit_joins where hit_id = hit and user_id = me;$a$, $a$  delete from public.hit_joins where hit_id = hit and user_id = me;
  if not found then return; end if; -- (296) Leaving the chat, just above, gave the spot back and told the poster.$a$],
    ['public.share_preview(text, text)', $a$'thumbnailUrl', p.thumbnail_url, 'orientation', p.orientation,$a$, $a$'thumbnailUrl', p.thumbnail_url, 'orientation', p.orientation,
        'crop', private.kept_part(p.crop), -- (296)$a$],
    ['public.share_tile(public.posts)', $a$    'imageUrl', p.image_url, 'thumbnailUrl', p.thumbnail_url))$a$, $a$    'imageUrl', p.image_url, 'thumbnailUrl', p.thumbnail_url,
    'orientation', p.orientation, 'crop', private.kept_part(p.crop))) -- (296)$a$],
    ['public.file_mentions(text, uuid, text, text, uuid)', $a$'@([A-Za-z0-9_]{2,24})', 'g') as r(parts)$a$, $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as r(parts) -- (296) not in the middle of an email address$a$],
    ['public.file_mentions_except(text, uuid, text, text, uuid[])', $a$'@([A-Za-z0-9_]{2,24})', 'g') as r(parts)$a$, $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as r(parts) -- (296) not in the middle of an email address$a$],
    ['public.notify_comment()', $a$'@([A-Za-z0-9_]{2,24})', 'g') as r(parts)$a$, $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as r(parts) -- (296) not in the middle of an email address$a$],
    ['public.push_for_message()', $a$'@([A-Za-z0-9_]{2,24})', 'g') as x(parts));$a$, $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as x(parts)); -- (296) not in the middle of an email address$a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 296 stopped, and nothing was changed: % reads differently from when this was written (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

commit;

-- Afterwards, a read-only check: expect equipe sao 'zoe's, then 24, 6, 0, true, false.
-- select private.plain_words('Équipe  São ʻZoë’s'),
--        (select count(*) from unnest(array['public.discover_groups(text, integer)', 'public.join_feed_group(uuid)', 'public.moderation_apply(text, uuid, boolean, text, text)',
--           'public.guest_thread(uuid)', 'public.guest_threads(text, timestamptz, integer)', 'private.guest_post_json(public.posts)', 'public.stamp_report()',
--           'public.join_hit(uuid)', 'public.leave_hit(uuid)', 'public.tell_map_about_hit()', 'public.notify_follow()', 'public.vote_question(uuid, integer)',
--           'public.vote_answer(uuid, integer)', 'public.vote_tip(uuid, integer)', 'public.recount_poll()', 'public.leave_feed_group(uuid)',
--           'public.answer_feed_group_invite(uuid, boolean)', 'public.leave_group(uuid)', 'public.share_preview(text, text)', 'public.share_tile(public.posts)',
--           'public.file_mentions(text, uuid, text, text, uuid)', 'public.file_mentions_except(text, uuid, text, text, uuid[])', 'public.notify_comment()', 'public.push_for_message()']) f
--           where position('(296)' in pg_get_functiondef(f::regprocedure)) > 0),
--        (select count(*) from pg_trigger where tgname in ('reopen_coach_question', 'reopen_coach_question_down', 'say_new_group_face', 'end_session_tags', 'clear_accepted_answer_down', 'notify_thread_names')),
--        (select count(*) from pg_proc p, unnest(array['anon', 'authenticated']) r where p.pronamespace = 'private'::regnamespace
--           and p.proname in ('plain_words', 'tell_in_or_out', 'reopen_coach_question', 'say_new_group_face', 'end_session_tags', 'kept_part', 'notify_thread_names') and has_function_privilege(r, p.oid, 'execute')),
--        has_function_privilege('authenticated', 'public.check_in_near(double precision, double precision, text, timestamptz)', 'execute'),
--        has_function_privilege('anon', 'public.check_in_near(double precision, double precision, text, timestamptz)', 'execute');
