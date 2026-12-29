-- CourtSide · migration 287: small fixes to chats, groups, alerts, hit counts and the admin pages (Dec 29).
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/287_undo.sql. Needs the steps up to 283. It does not matter whether 285 is in, but if 285
-- runs after this, run this again (for number 6). If a step that made one of the functions named below is ever run again after
-- this, run this again too.
--
-- In plain words:
--   1. Typing shows in chats.
--   2. Someone who left their group's own chat, and is still in the group, can be added back to it by a person in that chat,
--      as the phone apps before 283 say when you leave it. By the rules for joining that chat (283), and only for someone
--      known to be an adult: anyone else still joins with their own tap. Adding people who aren't in the group stays
--      refused, with the same word ('linked_group').
--   3. Starting a group can carry an id the app picked (p_wanted). Asked again with the same id, because the first answer
--      never arrived, it answers with the group already made. Without an id everything is as before.
--   4. The like alert that waits an hour counts only likes still there, on something still up, from people not blocked. With
--      none left, nothing is sent.
--   5. Three alerts say what happened as the Notifications page does: "mentioned you in a thread", "shared your thread",
--      "liked your comment". Every version of the app opens the same page from them as before.
--   6. A hit's time in an alert reads "1:00pm", as in the app.
--   7. Whoever invited a new player hears once that they joined, not again as someone new in their town.
--   8. A new coach's headline, taken from their application, ends at a sentence or a word.
--   9. A coach application is answered once. Approving one closes the same person's other open ones, with no second alert.
--  10. Declining a rating can name the scale, number and link the admin was shown, and then only that one is declined, as
--      approving does. Without them it is as before.
--  11. Links: a sign-up is kept by its day, so the first day of "7 days" and "30 days" now counts whole.
--  12. A shared profile's and court's count of open hits leaves out full ones and ones for a group only.
--  13. A shared hit with its last spot saved for someone says so (spotsSaved), and is not just full.
--  14. An invite link from before a change of username still says who sent it, as its credit already did (claim_referral).
--  15. "Your players": a suspended player is not shown as counted, as in the earnings.
--
-- What changes, by name: typing_topic_ok, add_group_members, create_feed_group, push_for_notification, send_like_bundles,
-- hit_when (both), post_repeat_hits, notify_joined_nearby, notify_coach_application, approve_coach, reject_coach,
-- admin_link_stats, share_preview and my_invitees; and start_feed_group and decline_rating, which get more choices at their
-- end (the calls without them still work). New, for the server alone: private.like_stands, liked_a_comment and short_line.
-- Who may call each of them stays as it is. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.typing_topic_ok(text, boolean)') is null
     or to_regprocedure('public.put_in_group_chat(uuid, uuid, boolean, boolean, boolean)') is null
     or to_regprocedure('public.create_feed_group(text, text, boolean)') is null
     or to_regprocedure('public.lock_feed_groups_of(uuid)') is null
     or to_regprocedure('public.feed_group_emoji_ok(text)') is null
     or to_regprocedure('private.send_like_bundles(timestamptz, boolean)') is null
     or to_regprocedure('public.admin_link_stats(integer)') is null
     or to_regprocedure('public.approve_rating(uuid, text, numeric)') is null
     or to_regprocedure('public.hit_saved_spots(uuid)') is null
     or to_regclass('public.handle_history') is null then
    raise exception 'Migration 287 stopped before changing anything: something it needs is missing. Run the steps up to 283 first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. typing
create or replace function public.typing_topic_ok(topic text, sending boolean)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  about uuid;
begin
  if me is null or topic is null then return false; end if;
  if topic ~* '^typing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    about := substr(topic, 8)::uuid;
    return exists (select 1 from public.conversation_members m where m.conversation_id = about and m.user_id = me);
  end if;
  if topic ~* '^inbox-typing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    about := substr(topic, 14)::uuid;
    if about = me then return true; end if;
    if not sending then return false; end if;
    return not public.is_blocked_between(me, about) and exists (
      select 1 from public.conversation_members a
      join public.conversation_members b on b.conversation_id = a.conversation_id
      where a.user_id = me and b.user_id = about);
  end if;
  return false;
end $$;
revoke all on function public.typing_topic_ok(text, boolean) from public, anon;
grant execute on function public.typing_topic_ok(text, boolean) to authenticated;

-- ------------------------------------------------------------------ the new pieces, for numbers 4, 5 and 8
-- Whether what a like was about is still up, and the like still there: on the thing itself, or on the recipient's comment
-- under it. Anything it can't tell counts as there, so no alert is lost to a doubt.
create or replace function private.like_stands(recipient uuid, actor uuid, p_kind text, p_id text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if public.is_blocked_between(recipient, actor) then return false; end if;
  if p_kind = 'post' then
    return exists (select 1 from public.posts p where p.id = p_id::uuid and not p.archived and p.removed_at is null
      and ((p.author_id = recipient and exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = actor))
        or exists (select 1 from public.comments c join public.comment_likes l on l.comment_id = c.id and l.user_id = actor
                   where c.post_id = p.id and c.author_id = recipient and c.removed_at is null)));
  elsif p_kind = 'hit' then
    return exists (select 1 from public.stories s where s.id = p_id::uuid and not s.archived and s.removed_at is null
      and ((s.author_id = recipient and exists (select 1 from public.story_likes l where l.story_id = s.id and l.user_id = actor))
        or exists (select 1 from public.story_comments c join public.story_comment_likes l on l.comment_id = c.id and l.user_id = actor
                   where c.story_id = s.id and c.author_id = recipient and c.removed_at is null)));
  end if;
  return true;
exception when others then return true;
end $$;
revoke all on function private.like_stands(uuid, uuid, text, text) from public, anon, authenticated;

-- Whether a like was for the recipient's comment and not for the thing it is under. `words` is what the alert would quote
-- (file_notification: on one line, 80 letters at most).
create or replace function private.liked_a_comment(recipient uuid, actor uuid, p_kind text, p_id text, words text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  its_author uuid;
  its_words text;
begin
  if p_kind = 'post' then
    select p.author_id, nullif(btrim(regexp_replace(coalesce(p.body, ''), '\s+', ' ', 'g')), '') into its_author, its_words from public.posts p where p.id = p_id::uuid;
    if its_author is null then return false; end if;
    if its_author <> recipient or not exists (select 1 from public.post_likes l where l.post_id = p_id::uuid and l.user_id = actor) then return true; end if;
    -- They like both: the words say which this is.
    if char_length(its_words) > 80 then its_words := left(its_words, 79) || chr(8230); end if;
    return nullif(btrim(words), '') is not null and words is distinct from its_words;
  elsif p_kind = 'hit' then
    select s.author_id into its_author from public.stories s where s.id = p_id::uuid;
    if its_author is null then return false; end if;
    return its_author <> recipient or not exists (select 1 from public.story_likes l where l.story_id = p_id::uuid and l.user_id = actor);
  end if;
  return false;
exception when others then return false;
end $$;
revoke all on function private.liked_a_comment(uuid, uuid, text, text, text) from public, anon, authenticated;

-- The first `most` letters of a line, ended at its last whole sentence there if that keeps a good part, else at a word.
create or replace function private.short_line(words text, most integer) returns text
language sql immutable set search_path = public as $$
  select case when char_length(words) <= most then words
    else coalesce(
      (select x.kept from (select substring(left(words, most + 1) from '^(.*[.!?])\s') as kept) x where char_length(x.kept) >= most / 3),
      -- One more letter is looked at, so a word that ends right at the limit stays.
      nullif(rtrim(substring(left(words, most + 1) from '^(.*\S)\s'), ' ,;:-'), ''),
      left(words, most)) end
$$;
revoke all on function private.short_line(text, integer) from public, anon, authenticated;

-- ------------------------------------------------------------------ 2 to 15. a few words in the functions there are
-- Each row: the function, the words in it now, the words it has after. 287_undo.sql has the same list, the other way round.
do $$
declare
  edits constant text[][] := array[
    ['public.add_group_members(uuid, uuid[])', $a$  my_name text;
  n uuid;
begin$a$, $a$  my_name text;
  n uuid;
  linked uuid;
begin$a$],
    ['public.add_group_members(uuid, uuid[])', $a$  -- Hold the group still while it is counted,$a$, $a$  -- (287) A group's own chat: its group is held first, the order joining it takes them in.
  select c.feed_group_id into linked from public.conversations c where c.id = conv;
  if linked is not null then perform 1 from public.feed_groups where id = linked for no key update; end if;
  -- Hold the group still while it is counted,$a$],
    ['public.add_group_members(uuid, uuid[])', $a$  insert into public.conversation_members (conversation_id, user_id, role, added_by)
    select conv, x, 'member', me from unnest(newcomers) x
    on conflict do nothing;$a$, $a$  if linked is null then
    insert into public.conversation_members (conversation_id, user_id, role, added_by)
      select conv, x, 'member', me from unnest(newcomers) x
      on conflict do nothing;
  else
    -- (287) Back in their group's own chat, by the rules for joining it (283). Only for someone in the group who is known to
    -- be an adult: a teen joins it by their own tap. The answer rests on ages, so it goes through the day's limit (124).
    if exists (select 1 from unnest(newcomers) x
               where not exists (select 1 from public.feed_group_members m where m.group_id = linked and m.user_id = x)) then
      raise exception 'linked_group';
    end if;
    if not (newcomers <@ public.age_rule_budget(newcomers)) then raise exception 'age_rule_limit'; end if;
    if exists (select 1 from unnest(newcomers) x where not public.known_adult(x)) then raise exception 'linked_group'; end if;
    foreach n in array newcomers loop
      perform public.put_in_group_chat(linked, n, false, false, true);
    end loop;
  end if;$a$],
    ['public.create_feed_group(text, text, boolean)', $a$  insert into public.feed_groups (name, description, ask_to_join, created_by)
    values (v_name, $a$, $a$  -- (287) The id start_feed_group was asked for, if any.
  insert into public.feed_groups (id, name, description, ask_to_join, created_by)
    values (coalesce(nullif(current_setting('courtside.group_wanted', true), '')::uuid, gen_random_uuid()), v_name, $a$],
    ['private.send_like_bundles(timestamptz, boolean)', $a$n.created_at > r.sent_at and n.created_at <= p_now
       order by$a$, $a$n.created_at > r.sent_at and n.created_at <= p_now
         and private.like_stands(n.user_id, n.actor_id, r.t_kind, r.t_id) -- (287)
       order by$a$],
    ['private.send_like_bundles(timestamptz, boolean)', $a$n.created_at > r.sent_at and n.created_at <= p_now;$a$, $a$n.created_at > r.sent_at and n.created_at <= p_now
         and private.like_stands(n.user_id, n.actor_id, r.t_kind, r.t_id);$a$],
    ['private.send_like_bundles(timestamptz, boolean)', $a$          || ' liked your ' || case r.t_kind when 'hit' then 'instant' when 'question' then 'thread' else 'post' end
          || coalesce(': ' || nullif(btrim(v_latest.preview), ''), '');$a$, $a$          || case when private.liked_a_comment(r.user_id, v_latest.actor_id, r.t_kind, r.t_id, v_latest.preview) then ' liked your comment' -- (287) as for several
          else ' liked your ' || case r.t_kind when 'hit' then 'instant' when 'question' then 'thread' else 'post' end
          || coalesce(': ' || nullif(btrim(v_latest.preview), ''), '') end;$a$],
    ['public.push_for_notification()', $a$           and n.created_at > v_prev and n.created_at <= now();$a$, $a$           and n.created_at > v_prev and n.created_at <= now()
           and private.like_stands(n.user_id, n.actor_id, new.target_kind, new.target_id); -- (287)$a$],
    ['public.push_for_notification()', $a$    else '/notifications' end;
  -- (201) Likes:$a$, $a$    else '/notifications' end;
  -- (287) Mentioned in a thread: at the reply it is in, when it is in one. In the address, so every version goes there.
  if new.kind = 'tag' and new.target_kind = 'question' then
    link := link || coalesce((select '?at=' || a.id from public.answers a join public.profiles p on p.id = new.user_id
      where a.question_id = case when new.target_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then new.target_id::uuid end
        and a.author_id = new.actor_id and position('@' || p.handle in lower(a.body)) > 0
      order by a.created_at desc limit 1), '');
  end if;
  -- (201) Likes:$a$],
    ['public.push_for_notification()', $a$    when 'like' then 'liked your ' || case new.target_kind when 'hit' then 'instant' when 'question' then 'thread' else 'post' end$a$, $a$    -- (287) A comment without its words, as when several like it: that is what every version of the app reads.
    when 'like' then 'liked your ' || case when private.liked_a_comment(new.user_id, new.actor_id, new.target_kind, new.target_id, new.preview) then 'comment'
      when new.target_kind = 'hit' then 'instant' when new.target_kind = 'question' then 'thread' else 'post' end$a$],
    ['public.push_for_notification()', $a$    when 'share' then 'shared your post'$a$, $a$    when 'share' then 'shared your ' || case new.target_kind when 'question' then 'thread' else 'post' end$a$],
    ['public.push_for_notification()', $a$    when 'tag' then 'tagged you in a post'$a$, $a$    when 'tag' then case new.target_kind when 'question' then 'mentioned you in a thread' else 'tagged you in a post' end$a$],
    ['public.push_for_notification()', $a$case when new.kind = 'joined' then '' else coalesce(': '$a$, $a$case when new.kind = 'joined' or what = 'liked your comment' then '' else coalesce(': '$a$],
    ['public.hit_when(timestamptz, jsonb)', $a$to_char(starts at time zone tz, 'FMHH12:MI AM')$a$, $a$to_char(starts at time zone tz, 'FMHH12:MIam')$a$],
    ['private.hit_when(timestamptz, jsonb, uuid)', $a$to_char(starts at time zone tz, 'FMHH12:MI AM')$a$, $a$to_char(starts at time zone tz, 'FMHH12:MIam')$a$],
    ['public.post_repeat_hits(timestamptz)', $a$to_char(next_local, 'FMHH12:MI AM')$a$, $a$to_char(next_local, 'FMHH12:MIam')$a$],
    ['public.notify_joined_nearby()', $a$  where p.id <> new.id
$a$, $a$  where p.id <> new.id
    -- (287) Whoever invited them has been told already.
    and p.id is distinct from new.referred_by
$a$],
    ['public.notify_coach_application()', $a$  words := case new.status$a$, $a$  -- (287) Closed because another of theirs was approved: that one's alert says it.
  if current_setting('courtside.application_closed', true) = 'on' then new.reviewed_at := now(); return new; end if;
  words := case new.status$a$],
    ['public.approve_coach(uuid, text)', $a$from public.coach_applications where id = p_application;
  if a.id is null then raise exception 'no such application'; end if;$a$, $a$from public.coach_applications where id = p_application for update;
  if a.id is null then raise exception 'no such application'; end if;
  if a.status not in ('submitted', 'in-review') then raise exception 'That application was already answered.'; end if; -- (287)$a$],
    ['public.approve_coach(uuid, text)', $a$  -- is_coach is guarded;$a$, $a$  -- (287) Their other open ones are answered with it.
  perform set_config('courtside.application_closed', 'on', true);
  update public.coach_applications set status = 'approved' where user_id = a.user_id and id <> a.id and status in ('submitted', 'in-review');
  perform set_config('courtside.application_closed', '', true);
  -- is_coach is guarded;$a$],
    ['public.approve_coach(uuid, text)', $a$left(coalesce(nullif(btrim(split_part(a.about, E'\n', 1)), ''), 'Tennis coach'), 140)$a$, $a$private.short_line(coalesce(nullif(btrim(split_part(a.about, E'\n', 1)), ''), 'Tennis coach'), 140)$a$],
    ['public.reject_coach(uuid, text)', $a$where id = p_application;$a$, $a$where id = p_application and status in ('submitted', 'in-review');
  if not found then raise exception 'That application was already answered.'; end if; -- (287)$a$],
    ['public.admin_link_stats(integer)', $a$(where e.kind = 'signup' and e.created_at >= since)$a$, $a$(where e.kind = 'signup' and e.created_at >= date_trunc('day', since))$a$],
    ['public.share_preview(text, text)', $a$y.starts_at > now() and public.hit_is_open(y.id))$a$, $a$y.starts_at > now() and public.hit_is_open(y.id) and not y.group_only and y.spots - y.joined_count - public.hit_saved_spots(y.id) > 0)$a$],
    ['public.share_preview(text, text)', $a$public.share_open_to_me(y.author_id) and public.hit_is_open(y.id))$a$, $a$public.share_open_to_me(y.author_id) and public.hit_is_open(y.id) and not y.group_only and y.spots - y.joined_count - public.hit_saved_spots(y.id) > 0)$a$],
    ['public.share_preview(text, text)', $a$        'spotsLeft', greatest(h.spots - joined - public.hit_saved_spots(h.id), 0),$a$, $a$        'spotsLeft', greatest(h.spots - joined - public.hit_saved_spots(h.id), 0),
        -- (287) None left, and this many of them only saved for someone.
        'spotsSaved', case when h.spots - joined - public.hit_saved_spots(h.id) <= 0 then nullif(public.hit_saved_spots(h.id), 0) end,$a$],
    ['public.share_preview(text, text)', $a$    select * into pr from public.profiles where handle = lower(btrim(coalesce(p_id, '')));$a$, $a$    select * into pr from public.profiles where handle = lower(btrim(coalesce(p_id, '')));
    -- (287) A username they have changed since: whoever had it last, as claim_referral finds them.
    if pr.id is null then
      select x.* into pr from public.handle_history was join public.profiles x on x.id = was.user_id
       where was.handle = lower(btrim(coalesce(p_id, ''))) order by was.released_at desc limit 1;
    end if;$a$],
    ['public.my_invitees()', $a$           q.qualified_at
$a$, $a$           -- (287) Suspended: not counted, as in invite_counts.
           case when p.suspended_at is null then q.qualified_at end as qualified_at
$a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    -- The private hit_when is 285's: without 285 there is none.
    continue when edits[i][1] like 'private.hit_when(%' and to_regprocedure(edits[i][1]) is null;
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 287 stopped, and nothing was changed: % reads differently from when this was written (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

-- 73's start_feed_group with one more choice at its end. The one without it goes, or a call would fit both.
drop function if exists public.start_feed_group(text, text, boolean, boolean, text, text);
create or replace function public.start_feed_group(p_name text, p_description text default null, p_ask boolean default false,
  p_discoverable boolean default true, p_color text default null, p_emoji text default null, p_wanted uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_color text := nullif(btrim(coalesce(p_color, '')), '');
  v_emoji text := nullif(btrim(coalesce(p_emoji, '')), '');
  v_wanted uuid := p_wanted;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not public.feed_group_color_ok(v_color) or not public.feed_group_emoji_ok(v_emoji) then
    raise exception 'bad_look';
  end if;
  if v_wanted is not null then
    -- One start at a time for each person (the lock create_feed_group takes), so asked twice at once it is still one group.
    perform public.lock_feed_groups_of(auth.uid());
    if exists (select 1 from public.feed_groups g join public.feed_group_members m on m.group_id = g.id and m.user_id = auth.uid()
               where g.id = v_wanted and g.created_by = auth.uid()) then
      return v_wanted;
    end if;
    -- Taken by any other group: a new id, which is what the answer says.
    if exists (select 1 from public.feed_groups g where g.id = v_wanted) then v_wanted := null; end if;
  end if;
  perform set_config('courtside.group_wanted', coalesce(v_wanted::text, ''), true);
  v_id := public.create_feed_group(p_name, p_description, p_ask);
  perform set_config('courtside.group_wanted', '', true);
  update public.feed_groups
    set discoverable = coalesce(p_discoverable, true), look_color = v_color, look_emoji = v_emoji
    where id = v_id;
  return v_id;
end $$;
revoke all on function public.start_feed_group(text, text, boolean, boolean, text, text, uuid) from public, anon, authenticated;
grant execute on function public.start_feed_group(text, text, boolean, boolean, text, text, uuid) to authenticated, service_role;

-- ------------------------------------------------------------------ 10. declining a rating, only the one shown
-- 241's decline_rating with three more choices at its end. The one without them goes, or a call would fit both.
drop function if exists public.decline_rating(uuid, text);
create or replace function public.decline_rating(p_user uuid, p_note text default null, p_system text default null, p_rating numeric default null, p_link text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.rating_checks
    set status = 'declined', link = null, note = nullif(left(btrim(coalesce(p_note, '')), 300), ''),
        reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where user_id = p_user and status = 'pending'
      and (p_system is null or system = p_system) and (p_rating is null or rating = p_rating) and (p_link is null or link is not distinct from p_link);
  return found;
end $$;
revoke all on function public.decline_rating(uuid, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.decline_rating(uuid, text, text, numeric, text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';

-- Afterwards, a read-only check: expect true, false, 1, 1, and a time written like 1:00pm.
-- select has_function_privilege('authenticated', 'public.start_feed_group(text, text, boolean, boolean, text, text, uuid)', 'execute'),
--        has_function_privilege('anon', 'public.start_feed_group(text, text, boolean, boolean, text, text, uuid)', 'execute'),
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'start_feed_group'),
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'decline_rating'),
--        public.hit_when(now() + interval '1 day', '{}');
