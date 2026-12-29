-- Undo 287: the functions it changed read exactly as before, and starting a group takes no id again, nor declining a rating
-- what the admin was shown (an app that sends them is told there is no such function, and asks without them). No row is touched: whoever was added back to a chat stays in it.
-- All-or-nothing, and safe to run more than once. It does not matter whether 285 is in.
begin;
set local lock_timeout = '5s';
do $$
declare
  edits constant text[][] := array[
    ['public.my_invitees()', $a$           -- (287) Suspended: not counted, as in invite_counts.
           case when p.suspended_at is null then q.qualified_at end as qualified_at
$a$, $a$           q.qualified_at
$a$],
    ['public.share_preview(text, text)', $a$    select * into pr from public.profiles where handle = lower(btrim(coalesce(p_id, '')));
    -- (287) A username they have changed since: whoever had it last, as claim_referral finds them.
    if pr.id is null then
      select x.* into pr from public.handle_history was join public.profiles x on x.id = was.user_id
       where was.handle = lower(btrim(coalesce(p_id, ''))) order by was.released_at desc limit 1;
    end if;$a$, $a$    select * into pr from public.profiles where handle = lower(btrim(coalesce(p_id, '')));$a$],
    ['public.share_preview(text, text)', $a$        'spotsLeft', greatest(h.spots - joined - public.hit_saved_spots(h.id), 0),
        -- (287) None left, and this many of them only saved for someone.
        'spotsSaved', case when h.spots - joined - public.hit_saved_spots(h.id) <= 0 then nullif(public.hit_saved_spots(h.id), 0) end,$a$, $a$        'spotsLeft', greatest(h.spots - joined - public.hit_saved_spots(h.id), 0),$a$],
    ['public.share_preview(text, text)', $a$public.share_open_to_me(y.author_id) and public.hit_is_open(y.id) and not y.group_only and y.spots - y.joined_count - public.hit_saved_spots(y.id) > 0)$a$, $a$public.share_open_to_me(y.author_id) and public.hit_is_open(y.id))$a$],
    ['public.share_preview(text, text)', $a$y.starts_at > now() and public.hit_is_open(y.id) and not y.group_only and y.spots - y.joined_count - public.hit_saved_spots(y.id) > 0)$a$, $a$y.starts_at > now() and public.hit_is_open(y.id))$a$],
    ['public.admin_link_stats(integer)', $a$(where e.kind = 'signup' and e.created_at >= date_trunc('day', since))$a$, $a$(where e.kind = 'signup' and e.created_at >= since)$a$],
    ['public.reject_coach(uuid, text)', $a$where id = p_application and status in ('submitted', 'in-review');
  if not found then raise exception 'That application was already answered.'; end if; -- (287)$a$, $a$where id = p_application;$a$],
    ['public.approve_coach(uuid, text)', $a$private.short_line(coalesce(nullif(btrim(split_part(a.about, E'\n', 1)), ''), 'Tennis coach'), 140)$a$, $a$left(coalesce(nullif(btrim(split_part(a.about, E'\n', 1)), ''), 'Tennis coach'), 140)$a$],
    ['public.approve_coach(uuid, text)', $a$  -- (287) Their other open ones are answered with it.
  perform set_config('courtside.application_closed', 'on', true);
  update public.coach_applications set status = 'approved' where user_id = a.user_id and id <> a.id and status in ('submitted', 'in-review');
  perform set_config('courtside.application_closed', '', true);
  -- is_coach is guarded;$a$, $a$  -- is_coach is guarded;$a$],
    ['public.approve_coach(uuid, text)', $a$from public.coach_applications where id = p_application for update;
  if a.id is null then raise exception 'no such application'; end if;
  if a.status not in ('submitted', 'in-review') then raise exception 'That application was already answered.'; end if; -- (287)$a$, $a$from public.coach_applications where id = p_application;
  if a.id is null then raise exception 'no such application'; end if;$a$],
    ['public.notify_coach_application()', $a$  -- (287) Closed because another of theirs was approved: that one's alert says it.
  if current_setting('courtside.application_closed', true) = 'on' then new.reviewed_at := now(); return new; end if;
  words := case new.status$a$, $a$  words := case new.status$a$],
    ['public.notify_joined_nearby()', $a$  where p.id <> new.id
    -- (287) Whoever invited them has been told already.
    and p.id is distinct from new.referred_by
$a$, $a$  where p.id <> new.id
$a$],
    ['public.post_repeat_hits(timestamptz)', $a$to_char(next_local, 'FMHH12:MIam')$a$, $a$to_char(next_local, 'FMHH12:MI AM')$a$],
    ['private.hit_when(timestamptz, jsonb, uuid)', $a$to_char(starts at time zone tz, 'FMHH12:MIam')$a$, $a$to_char(starts at time zone tz, 'FMHH12:MI AM')$a$],
    ['public.hit_when(timestamptz, jsonb)', $a$to_char(starts at time zone tz, 'FMHH12:MIam')$a$, $a$to_char(starts at time zone tz, 'FMHH12:MI AM')$a$],
    ['public.push_for_notification()', $a$case when new.kind = 'joined' or what = 'liked your comment' then '' else coalesce(': '$a$, $a$case when new.kind = 'joined' then '' else coalesce(': '$a$],
    ['public.push_for_notification()', $a$    when 'tag' then case new.target_kind when 'question' then 'mentioned you in a thread' else 'tagged you in a post' end$a$, $a$    when 'tag' then 'tagged you in a post'$a$],
    ['public.push_for_notification()', $a$    when 'share' then 'shared your ' || case new.target_kind when 'question' then 'thread' else 'post' end$a$, $a$    when 'share' then 'shared your post'$a$],
    ['public.push_for_notification()', $a$    -- (287) A comment without its words, as when several like it: that is what every version of the app reads.
    when 'like' then 'liked your ' || case when private.liked_a_comment(new.user_id, new.actor_id, new.target_kind, new.target_id, new.preview) then 'comment'
      when new.target_kind = 'hit' then 'instant' when new.target_kind = 'question' then 'thread' else 'post' end$a$, $a$    when 'like' then 'liked your ' || case new.target_kind when 'hit' then 'instant' when 'question' then 'thread' else 'post' end$a$],
    ['public.push_for_notification()', $a$    else '/notifications' end;
  -- (287) Mentioned in a thread: at the reply it is in, when it is in one. In the address, so every version goes there.
  if new.kind = 'tag' and new.target_kind = 'question' then
    link := link || coalesce((select '?at=' || a.id from public.answers a join public.profiles p on p.id = new.user_id
      where a.question_id = case when new.target_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then new.target_id::uuid end
        and a.author_id = new.actor_id and position('@' || p.handle in lower(a.body)) > 0
      order by a.created_at desc limit 1), '');
  end if;
  -- (201) Likes:$a$, $a$    else '/notifications' end;
  -- (201) Likes:$a$],
    ['public.push_for_notification()', $a$           and n.created_at > v_prev and n.created_at <= now()
           and private.like_stands(n.user_id, n.actor_id, new.target_kind, new.target_id); -- (287)$a$, $a$           and n.created_at > v_prev and n.created_at <= now();$a$],
    ['private.send_like_bundles(timestamptz, boolean)', $a$          || case when private.liked_a_comment(r.user_id, v_latest.actor_id, r.t_kind, r.t_id, v_latest.preview) then ' liked your comment' -- (287) as for several
          else ' liked your ' || case r.t_kind when 'hit' then 'instant' when 'question' then 'thread' else 'post' end
          || coalesce(': ' || nullif(btrim(v_latest.preview), ''), '') end;$a$, $a$          || ' liked your ' || case r.t_kind when 'hit' then 'instant' when 'question' then 'thread' else 'post' end
          || coalesce(': ' || nullif(btrim(v_latest.preview), ''), '');$a$],
    ['private.send_like_bundles(timestamptz, boolean)', $a$n.created_at > r.sent_at and n.created_at <= p_now
         and private.like_stands(n.user_id, n.actor_id, r.t_kind, r.t_id);$a$, $a$n.created_at > r.sent_at and n.created_at <= p_now;$a$],
    ['private.send_like_bundles(timestamptz, boolean)', $a$n.created_at > r.sent_at and n.created_at <= p_now
         and private.like_stands(n.user_id, n.actor_id, r.t_kind, r.t_id) -- (287)
       order by$a$, $a$n.created_at > r.sent_at and n.created_at <= p_now
       order by$a$],
    ['public.create_feed_group(text, text, boolean)', $a$  -- (287) The id start_feed_group was asked for, if any.
  insert into public.feed_groups (id, name, description, ask_to_join, created_by)
    values (coalesce(nullif(current_setting('courtside.group_wanted', true), '')::uuid, gen_random_uuid()), v_name, $a$, $a$  insert into public.feed_groups (name, description, ask_to_join, created_by)
    values (v_name, $a$],
    ['public.add_group_members(uuid, uuid[])', $a$  if linked is null then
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
  end if;$a$, $a$  insert into public.conversation_members (conversation_id, user_id, role, added_by)
    select conv, x, 'member', me from unnest(newcomers) x
    on conflict do nothing;$a$],
    ['public.add_group_members(uuid, uuid[])', $a$  -- (287) A group's own chat: its group is held first, the order joining it takes them in.
  select c.feed_group_id into linked from public.conversations c where c.id = conv;
  if linked is not null then perform 1 from public.feed_groups where id = linked for no key update; end if;
  -- Hold the group still while it is counted,$a$, $a$  -- Hold the group still while it is counted,$a$],
    ['public.add_group_members(uuid, uuid[])', $a$  my_name text;
  n uuid;
  linked uuid;
begin$a$, $a$  my_name text;
  n uuid;
begin$a$]
  ];
  def text;
  i int;
begin
  -- Already undone: nothing to do.
  if to_regprocedure('public.start_feed_group(text, text, boolean, boolean, text, text, uuid)') is null then return; end if;
  for i in 1 .. array_length(edits, 1) loop
    -- 285's: gone with 285, or back to its own words if 285 was run again after 287.
    continue when edits[i][1] like 'private.hit_when(%' and (to_regprocedure(edits[i][1]) is null or position(edits[i][2] in pg_get_functiondef(edits[i][1]::regprocedure)) = 0);
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Undo of 287 stopped, and nothing was changed: % reads differently from what 287 left (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

-- 96's typing_topic_ok, as it was.
create or replace function public.typing_topic_ok(topic text, sending boolean)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  id uuid;
begin
  if me is null or topic is null then return false; end if;
  if topic ~* '^typing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    id := substr(topic, 8)::uuid;
    return exists (select 1 from public.conversation_members where conversation_id = id and user_id = me);
  end if;
  if topic ~* '^inbox-typing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    id := substr(topic, 14)::uuid;
    if id = me then return true; end if;
    if not sending then return false; end if;
    return not public.is_blocked_between(me, id) and exists (
      select 1 from public.conversation_members a
      join public.conversation_members b on b.conversation_id = a.conversation_id
      where a.user_id = me and b.user_id = id);
  end if;
  return false;
end $$;

-- 73's start_feed_group, as it was.
drop function if exists public.start_feed_group(text, text, boolean, boolean, text, text, uuid);
create or replace function public.start_feed_group(p_name text, p_description text default null, p_ask boolean default false,
  p_discoverable boolean default true, p_color text default null, p_emoji text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_color text := nullif(btrim(coalesce(p_color, '')), '');
  v_emoji text := nullif(btrim(coalesce(p_emoji, '')), '');
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not public.feed_group_color_ok(v_color) or not public.feed_group_emoji_ok(v_emoji) then
    raise exception 'bad_look';
  end if;
  v_id := public.create_feed_group(p_name, p_description, p_ask);
  update public.feed_groups
    set discoverable = coalesce(p_discoverable, true), look_color = v_color, look_emoji = v_emoji
    where id = v_id;
  return v_id;
end $$;
revoke all on function public.start_feed_group(text, text, boolean, boolean, text, text) from public, anon, authenticated;
grant execute on function public.start_feed_group(text, text, boolean, boolean, text, text) to authenticated, service_role;

-- 241's decline_rating, as it was.
drop function if exists public.decline_rating(uuid, text, text, numeric, text);
create or replace function public.decline_rating(p_user uuid, p_note text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.rating_checks
    set status = 'declined', link = null, note = nullif(left(btrim(coalesce(p_note, '')), 300), ''),
        reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where user_id = p_user and status = 'pending';
  return found;
end $$;
revoke all on function public.decline_rating(uuid, text) from public, anon, authenticated;
grant execute on function public.decline_rating(uuid, text) to authenticated, service_role;

drop function if exists private.like_stands(uuid, uuid, text, text);
drop function if exists private.liked_a_comment(uuid, uuid, text, text, text);
drop function if exists private.short_line(text, integer);
commit;
notify pgrst, 'reload schema';
