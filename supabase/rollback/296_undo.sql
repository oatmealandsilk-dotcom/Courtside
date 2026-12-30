-- Undo 296: the twenty-four functions it changed read exactly as before, and what it added goes. No row is touched: whoever got into
-- an empty group meanwhile stays in it, a question or thread that was opened again stays open, tags that ended stay ended, and the
-- lines in the chats stay. An app that asks for check_in_near then does as it did before that was there.
-- All-or-nothing, and safe to run more than once. It does not matter which later steps are in.
begin;
set local lock_timeout = '5s';
do $$
declare
  edits constant text[][] := array[
    ['public.push_for_message()', $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as x(parts)); -- (296) not in the middle of an email address$a$, $a$'@([A-Za-z0-9_]{2,24})', 'g') as x(parts));$a$],
    ['public.notify_comment()', $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as r(parts) -- (296) not in the middle of an email address$a$, $a$'@([A-Za-z0-9_]{2,24})', 'g') as r(parts)$a$],
    ['public.file_mentions_except(text, uuid, text, text, uuid[])', $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as r(parts) -- (296) not in the middle of an email address$a$, $a$'@([A-Za-z0-9_]{2,24})', 'g') as r(parts)$a$],
    ['public.file_mentions(text, uuid, text, text, uuid)', $a$'(?:^|[^A-Za-z0-9_-])@([A-Za-z0-9_]{2,24})', 'g') as r(parts) -- (296) not in the middle of an email address$a$, $a$'@([A-Za-z0-9_]{2,24})', 'g') as r(parts)$a$],
    ['public.share_tile(public.posts)', $a$    'imageUrl', p.image_url, 'thumbnailUrl', p.thumbnail_url,
    'orientation', p.orientation, 'crop', private.kept_part(p.crop))) -- (296)$a$, $a$    'imageUrl', p.image_url, 'thumbnailUrl', p.thumbnail_url))$a$],
    ['public.share_preview(text, text)', $a$'thumbnailUrl', p.thumbnail_url, 'orientation', p.orientation,
        'crop', private.kept_part(p.crop), -- (296)$a$, $a$'thumbnailUrl', p.thumbnail_url, 'orientation', p.orientation,$a$],
    ['public.leave_hit(uuid)', $a$  delete from public.hit_joins where hit_id = hit and user_id = me;
  if not found then return; end if; -- (296) Leaving the chat, just above, gave the spot back and told the poster.$a$, $a$  delete from public.hit_joins where hit_id = hit and user_id = me;$a$],
    ['public.leave_group(uuid)', $a$  -- (296) A hit's chat: the spot goes back as "Can't make it" gives it back, and the poster hears of it the same way.
  perform public.leave_hit(h.id) from public.hit_requests h
    where h.conversation_id = conv and exists (select 1 from public.hit_joins j where j.hit_id = h.id and j.user_id = me);$a$, $a$  delete from public.hit_joins j using public.hit_requests h
    where h.conversation_id = conv and j.hit_id = h.id and j.user_id = me;$a$],
    ['public.answer_feed_group_invite(uuid, boolean)', $a$  -- (296) The group is held still first, as in join_feed_group. The last one in it may have left just now: then you run it.
  perform 1 from public.feed_groups where id = g for no key update;
  insert into public.feed_group_members (group_id, user_id, role)
    values (g, me, case when exists (select 1 from public.feed_group_members where group_id = g) then 'member' else 'admin' end) on conflict do nothing;$a$, $a$  insert into public.feed_group_members (group_id, user_id) values (g, me) on conflict do nothing;$a$],
    ['public.leave_feed_group(uuid)', $a$  -- (296) The group is held still first, as by whoever comes in: the last one out and the next one in never miss each other.
  perform 1 from public.feed_groups where id = g for no key update;
  delete from public.feed_group_requests where group_id = g and user_id = me;$a$, $a$  delete from public.feed_group_requests where group_id = g and user_id = me;$a$],
    ['public.recount_poll()', $a$  -- (296) Held still first, so two votes at the same moment are both counted.
  perform 1 from public.polls where question_id = q for no key update;
  update public.polls set counts = array[$a$, $a$  update public.polls set counts = array[$a$],
    ['public.vote_tip(uuid, integer)', $a$  -- (296) Held still first, so two votes at the same moment both count.
  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.tips where id = t for no key update;$a$, $a$  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.tips where id = t;$a$],
    ['public.vote_answer(uuid, integer)', $a$  -- (296) Held still first, so two votes at the same moment both count.
  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.answers where id = a for no key update;$a$, $a$  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.answers where id = a;$a$],
    ['public.vote_question(uuid, integer)', $a$  -- (296) Held still first, so two votes at the same moment both count.
  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.questions where id = q for no key update;$a$, $a$  select public.apply_vote(votes, voted_by, auth.uid(), dir) into r from public.questions where id = q;$a$],
    ['public.notify_follow()', $a$  -- (296) Following again within 90 days is not told again, whatever words the first time had: an Undo after a slip stays between them and the app.
  elsif not exists (select 1 from public.notifications where user_id = new.following_id and actor_id = new.follower_id and kind = 'follow' and created_at > now() - interval '90 days') then
    perform public.file_notification(new.following_id, new.follower_id, 'follow', new.follower_id::text, 'post', public.invite_words(), false);$a$, $a$  else
    perform public.file_notification(new.following_id, new.follower_id, 'follow', new.follower_id::text, 'post', public.invite_words(), true, interval '7 days');$a$],
    ['public.tell_map_about_hit()', $a$            -- (296) Not twice. Someone who follows the court and did not hear above hears here, like anybody else.
            and s.user_id <> all (told)$a$, $a$            and (c.id is null or not exists (select 1 from public.court_follows f where f.user_id = s.user_id and f.court_id = c.id))$a$],
    ['public.tell_map_about_hit()', $a$|| '&hit=' || new.id) then sent := true; told := told || r.user_id; end if;$a$, $a$|| '&hit=' || new.id) then sent := true; end if;$a$],
    ['public.tell_map_about_hit()', $a$  sent boolean := false;
  told uuid[] := '{}'; -- (296) who heard of it as the court they follow$a$, $a$  sent boolean := false;$a$],
    ['public.leave_hit(uuid)', $a$    -- (296) One row for each person and hit: the last word, in or out.
    perform private.tell_in_or_out(h.author_id, me, 'hit-left', hit, words);$a$, $a$    -- Once in a quarter of an hour for the same words: in and out again and again is one note, not a stream.
    perform public.file_notification(h.author_id, me, 'hit-left', hit::text, 'hit-request', words, true, interval '15 minutes');$a$],
    ['public.join_hit(uuid)', $a$  -- (296) One row for each person and hit: the last word, in or out.
  perform private.tell_in_or_out(h.author_id, me, 'hit-join', hit, coalesce(h.place->>'name', 'your hit'));$a$, $a$  perform public.file_notification(h.author_id, me, 'hit-join', hit::text, 'hit-request', coalesce(h.place->>'name', 'your hit'), false);$a$],
    ['public.stamp_report()', $a$      -- (296) Whoever started it, while they are in it.
      (select g.created_by from public.feed_groups g where g.id = tid
         and exists (select 1 from public.feed_group_members m where m.group_id = tid and m.user_id = g.created_by)),$a$, $a$      (select g.created_by from public.feed_groups g where g.id = tid),$a$],
    ['private.guest_post_json(public.posts)', $a$                          and not exists (select 1 from unnest(p.image_urls) u where u not like 'https://%') then to_jsonb(p.image_urls) end,
      -- (296) The clip each slide plays ('' where it is a photo), in image_urls' order: only beside that list.
      'slide_videos', case when p.image_url like 'https://%' and cardinality(p.image_urls) between 2 and 10
                          and not exists (select 1 from unnest(p.image_urls) u where u not like 'https://%')
                          and cardinality(p.slide_videos) = cardinality(p.image_urls)
                          and exists (select 1 from unnest(p.slide_videos) s where s like 'https://%')
                          then (select jsonb_agg(case when s.v like 'https://%' then s.v else '' end order by s.i) from unnest(p.slide_videos) with ordinality s(v, i)) end,$a$, $a$                          and not exists (select 1 from unnest(p.image_urls) u where u not like 'https://%') then to_jsonb(p.image_urls) end,$a$],
    ['public.guest_threads(text, timestamptz, integer)', $a$                 from public.polls pl where pl.question_id = q.id),
        'media_url', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_url end,
        'media_kind', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_kind end,
        'media_thumb', case when q.media_thumb like 'https://%' then q.media_thumb end)))
      from pin q)$a$, $a$                 from public.polls pl where pl.question_id = q.id))))
      from pin q)$a$],
    ['public.guest_threads(text, timestamptz, integer)', $a$                 from public.polls pl where pl.question_id = q.id),
        -- (296) Its own photo or video, as guest_thread sends it.
        'media_url', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_url end,
        'media_kind', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_kind end,
        'media_thumb', case when q.media_thumb like 'https://%' then q.media_thumb end))
      order by q.created_at desc, q.id desc) from page q)$a$, $a$                 from public.polls pl where pl.question_id = q.id)))
      order by q.created_at desc, q.id desc) from page q)$a$],
    ['public.guest_thread(uuid)', $a$        'edited_at', q.edited_at, 'created_at', q.created_at,
        -- (296) Its own photo or video, as each answer's below.
        'media_url', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_url end,
        'media_kind', case when q.media_url like 'https://%' and q.media_kind in ('photo', 'video') then q.media_kind end,
        'media_thumb', case when q.media_thumb like 'https://%' then q.media_thumb end,$a$, $a$        'edited_at', q.edited_at, 'created_at', q.created_at,$a$],
    ['public.moderation_apply(text, uuid, boolean, text, text)', $a$      -- (296) A comment under an Instant is reported as comment:<id>.
      where (target = p_kind || ':' || p_id::text or (p_kind = 'hit-comment' and target = 'comment:' || p_id::text)) and status = 'removed';$a$, $a$      where target = p_kind || ':' || p_id::text and status = 'removed';$a$],
    ['public.moderation_apply(text, uuid, boolean, text, text)', $a$      -- (296) A comment under an Instant is reported as comment:<id>.
      where (target = p_kind || ':' || p_id::text or (p_kind = 'hit-comment' and target = 'comment:' || p_id::text)) and status = 'open';$a$, $a$      where target = p_kind || ':' || p_id::text and status = 'open';$a$],
    ['public.join_feed_group(uuid)', $a$  if public.feed_group_count(me) >= public.feed_group_cap() then raise exception 'group_limit'; end if;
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
  end if;$a$, $a$  if public.feed_group_count(me) >= public.feed_group_cap() then raise exception 'group_limit'; end if;$a$],
    ['public.discover_groups(text, integer)', $a$      and (pattern is null or private.plain_words(g.name) like pattern or private.plain_words(coalesce(g.description, '')) like pattern)$a$, $a$      and (pattern is null or g.name ilike pattern or coalesce(g.description, '') ilike pattern)$a$],
    ['public.discover_groups(text, integer)', $a$  term text := nullif(private.plain_words(left(coalesce(q, ''), 40)), ''); -- (296) in plain letters, as the names below$a$, $a$  term text := nullif(btrim(left(coalesce(q, ''), 40)), '');$a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    -- Already as before: nothing to put back.
    continue when position(edits[i][2] in def) = 0 and position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'The undo of 296 stopped, and nothing was changed: % reads differently from when this was written (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
  -- A line of 296 reworded since would have been passed over above, so nothing of it may be left.
  for i in 1 .. array_length(edits, 1) loop
    if position('(296)' in pg_get_functiondef(edits[i][1]::regprocedure)) > 0 then
      raise exception 'The undo of 296 stopped, and nothing was changed: % reads differently from when this was written.', edits[i][1];
    end if;
  end loop;
end $$;
drop trigger if exists reopen_coach_question on public.coach_replies;
drop trigger if exists reopen_coach_question_down on public.coach_replies;
drop trigger if exists say_new_group_face on public.feed_groups;
drop trigger if exists end_session_tags on public.practice_sessions;
drop trigger if exists clear_accepted_answer_down on public.answers;
drop trigger if exists notify_thread_names on public.questions;
drop function if exists private.plain_words(text);
drop function if exists private.tell_in_or_out(uuid, uuid, text, uuid, text);
drop function if exists private.reopen_coach_question();
drop function if exists private.say_new_group_face();
drop function if exists private.end_session_tags();
drop function if exists private.kept_part(jsonb);
drop function if exists private.notify_thread_names();
drop function if exists public.check_in_near(double precision, double precision, text, timestamptz);
commit;
