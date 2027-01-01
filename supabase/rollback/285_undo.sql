-- Undo 285: every function it changed reads exactly as it did before, and what it added goes, with what was kept of the
-- sessions waiting for a second yes. Nothing else is lost: people it made a group's admin, posters it put back in a chat and
-- lines it wrote stay. Undo this before 280, 277 or anything older than them. All-or-nothing, and safe to run more than once.
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regprocedure('public.set_practice_plan(uuid, date, int[])') is not null then
    raise exception 'Undo 306 first: picking practice days needs what 285 added.';
  end if;
end $$;
drop trigger if exists tell_hit_gone on public.hit_requests;
drop trigger if exists first_in_is_admin on public.feed_group_members;
-- Each row: the function, the words 285 put in, the words that were there.
do $$
declare
  edits constant text[][] := array[
    ['public.weekly_recap_numbers(uuid, date, text)', $a$from public.posts p where p.author_id = u and p.removed_at is null and not p.auto_logged
         and p.created_at >= (week_start - 401)$a$, $a$from public.posts p where p.author_id = u and p.removed_at is null
         and p.created_at >= (week_start - 401)$a$],
    ['public.set_birth_date(date)', $a$if years < 13 then
    -- (285) Their birthday, where the day has begun already: asked again in a few hours, not turned away for good.
    if extract(year from age(private.own_day(me, (now() at time zone 'Etc/GMT-14')::date), stored)) >= 13 then raise exception 'not_yet'; end if;
    raise exception 'under_13';$a$, $a$if years < 13 then
    raise exception 'under_13';$a$],
    ['public.court_played_today(text[], timestamptz)', $a$else least(ps.created_at, ps.day::timestamptz + interval '12 hours') end$a$, $a$else ps.day::timestamptz + interval '12 hours' end$a$],
    ['public.push_for_message()', $a$when 'post' then private.shared_post_words(new.shared_id)$a$, $a$when 'post' then 'Sent a clip'$a$],
    ['public.respond_session_tag(uuid, boolean, boolean)', $a$
  -- (285) It was put right since they first said yes: their copy follows wherever it still says what they said yes to then.
  -- A day, a length or a result they changed themselves stays theirs.
  select * into v_was from private.session_tag_was where tag_id = t;
  if found and v_m.id is not null and v_m.from_session_id = v_t.session_id then
    v_side := v_s.kind = 'match' and v_t.role = 'partner';
    v_wside := v_was.kind = 'match' and v_was.role = 'partner';
    v_same := v_m.kind = v_was.kind
      and v_m.won is not distinct from case when v_was.kind = 'match' then case when v_was.role = 'partner' then v_was.won else not v_was.won end end
      and v_m.sets is not distinct from case when v_was.kind = 'match' and v_was.sets is not null then case when v_was.role = 'partner' then v_was.sets else public.flip_sets(v_was.sets) end end;
    update public.practice_sessions set
        day = case when v_m.day = v_was.day then v_s.day else v_m.day end,
        minutes = case when v_m.minutes = v_was.minutes then v_s.minutes else v_m.minutes end,
        kind = case when v_same then v_s.kind else v_m.kind end,
        won = case when not v_same then v_m.won when v_s.kind = 'match' then case when v_t.role = 'partner' then v_s.won else not v_s.won end end,
        sets = case when not v_same then v_m.sets when v_s.kind = 'match' and v_s.sets is not null then case when v_t.role = 'partner' then v_s.sets else public.flip_sets(v_s.sets) end end,
        set_tiebreaks = case when not v_same then v_m.set_tiebreaks when v_s.kind = 'match' and v_s.sets is not null then v_s.set_tiebreaks end,
        -- "vs Ann" for the other side, "With Ann" for a doubles partner, as the first copy says it: moved over when that changed.
        opponent = case when not v_same then v_m.opponent
                        when v_wside and not v_side and v_m.opponent is null and v_m.note ~ '^With [^ ]+$' then substr(v_m.note, 6)
                        when v_side and not v_wside and v_m.note is null then null else v_m.opponent end,
        note = case when not v_same then v_m.note
                    when v_wside and not v_side and v_m.opponent is null and v_m.note ~ '^With [^ ]+$' then null
                    when v_side and not v_wside and v_m.note is null and v_m.opponent is not null then 'With ' || v_m.opponent else v_m.note end
      where id = v_m.id and user_id = me returning * into v_m;
  end if;
  delete from private.session_tag_was where tag_id = t;

  update public.session_tags
     set status = 'accepted'$a$, $a$
  update public.session_tags
     set status = 'accepted'$a$],
    ['public.respond_session_tag(uuid, boolean, boolean)', $a$  v_name text;
  v_was private.session_tag_was;
  v_same boolean;
  v_side boolean;
  v_wside boolean;
begin$a$, $a$  v_name text;
begin$a$],
    ['public.tag_session(uuid, uuid, text)', $a$if v_t.role <> v_role then
      perform private.keep_tags_as_they_were(v_s);
$a$, $a$if v_t.role <> v_role then
$a$],
    ['public.session_score_changed()', $a$if new.kind = 'match' then
    perform private.keep_tags_as_they_were(old);
$a$, $a$if new.kind = 'match' then
$a$],
    ['public.session_tags_on_session_edit()', $a$begin
  perform private.keep_tags_as_they_were(old);
  if new.kind is distinct$a$, $a$begin
  if new.kind is distinct$a$],
    ['public.log_unsure_tennis()', $a$and s.created_at between r.started_at and r.ended_at + interval '12 hours'
                 and private.same_session_day(v_me, s.day, s.created_at, r.started_at, r.ended_at, r.tz_offset_min)$a$, $a$and s.created_at between r.started_at and r.ended_at + interval '12 hours'$a$],
    ['public.auto_log_activity(uuid, uuid)', $a$and s.created_at between least(v_a.started_at, v_by.started_at) and greatest(v_a.ended_at, v_by.ended_at) + interval '12 hours'
               and private.same_session_day(v_a.user_id, s.day, s.created_at, least(v_a.started_at, v_by.started_at), greatest(v_a.ended_at, v_by.ended_at), coalesce(v_a.tz_offset_min, v_by.tz_offset_min))$a$, $a$and s.created_at between least(v_a.started_at, v_by.started_at) and greatest(v_a.ended_at, v_by.ended_at) + interval '12 hours'$a$],
    ['public.note_detected_activity(uuid, boolean, boolean)', $a$and s.created_at between v_a.started_at and v_a.ended_at + interval '12 hours'
               and private.same_session_day(v_a.user_id, s.day, s.created_at, v_a.started_at, v_a.ended_at, v_a.tz_offset_min)$a$, $a$and s.created_at between v_a.started_at and v_a.ended_at + interval '12 hours'$a$],
    ['public.join_feed_group(uuid)', $a$if (grp.ask_to_join and (grp.created_by is distinct from me or exists (select 1 from public.feed_group_members where group_id = g))) or exists$a$, $a$if grp.ask_to_join or exists$a$],
    ['public.tell_practice_group()', $a$if togo <= wk + 7 - greatest(new.day, private.own_day(target, today - 1))$a$, $a$if togo <= wk + 7 - greatest(new.day, today - 1)$a$],
    ['public.my_practice_group(date)', $a$if g is null then return null; end if;
  today := private.practice_day(g);$a$, $a$if g is null then return null; end if;$a$],
    ['public.my_practice_group(date)', $a$today date;$a$, $a$today date := (now() at time zone 'utc')::date;$a$],
    ['public.settle_practice_group(uuid)', $a$today date := private.practice_day(g);$a$, $a$today date := (now() at time zone 'utc')::date;$a$],
    ['public.set_practice_days(uuid, date, integer)', $a$fresh boolean := private.own_day(auth.uid(), (now() at time zone 'utc')::date - 1) <= monday;$a$, $a$fresh boolean := (now() at time zone 'utc')::date <= monday + 1;$a$],
    ['public.refresh_active_courts()', $a$where not h.cancelled and h.audience = 'everyone' and not (h.auto_posted and h.joined_count = 0) and nullif(h.place->>'id', '') is not null$a$, $a$where not h.cancelled and h.audience = 'everyone' and nullif(h.place->>'id', '') is not null$a$],
    ['public.refresh_active_courts()', $a$where h.author_id = v.user_id and not h.cancelled and h.audience = 'everyone' and not (h.auto_posted and h.joined_count = 0)$a$, $a$where h.author_id = v.user_id and not h.cancelled and h.audience = 'everyone'$a$],
    ['public.refresh_active_courts()', $a$last month for
  --    its first 9 days, so the Monday after its last week, this one$a$, $a$last month for
  --    its first 3 days, this one$a$],
    ['public.refresh_active_courts()', $a$array[current_date - 9, current_date, current_date + 1]$a$, $a$array[current_date - 3, current_date, current_date + 1]$a$],
    ['public.join_hit(uuid)', $a$insert into public.conversation_members (conversation_id, user_id) values (conv, me) on conflict do nothing;
    -- (285) The poster left the chat: back in it, so they and whoever has just joined can reach each other. Not when they
    -- were taken out, when it is full, or when a block or the teen rule keeps them and someone in it apart.
    begin
      if not (h.author_id = any (in_chat))
         and not exists (select 1 from public.conversation_removals r where r.conversation_id = conv and r.user_id = h.author_id)
         and (select count(*) from public.conversation_members m where m.conversation_id = conv) < public.group_cap()
         and not exists (select 1 from unnest(in_chat) x where not public.known_adult(x)
                           and not exists (select 1 from public.follows f where f.follower_id = x and f.following_id = h.author_id))
         and public.group_fits(me, in_chat, array[h.author_id]) is null then
        insert into public.conversation_members (conversation_id, user_id, role) values (conv, h.author_id, 'admin') on conflict do nothing;
      end if;
    exception when others then
      raise warning 'join_hit: poster not put back: %', sqlerrm;
    end;
  end if;$a$, $a$insert into public.conversation_members (conversation_id, user_id) values (conv, me) on conflict do nothing;
  end if;$a$],
    ['public.send_catch_up_alerts(timestamptz, boolean)', $a$and public.hit_is_open(h.id) and h.spots - h.joined_count - public.hit_saved_spots(h.id) > 0
$a$, $a$and public.hit_is_open(h.id)
$a$],
    ['public.tell_hit_matches_open()', $a$and public.hit_is_open(h.id) and h.spots - h.joined_count - public.hit_saved_spots(h.id) > 0 and not h.group_only$a$, $a$and public.hit_is_open(h.id) and not h.group_only$a$],
    ['public.edit_hit(uuid, jsonb)', $a$private.hit_when(n.starts_at, n.place, n.author_id)$a$, $a$public.hit_when(n.starts_at, n.place)$a$],
    ['public.invite_to_hit(uuid, uuid[])', $a$private.hit_when(h.starts_at, h.place, h.author_id)$a$, $a$public.hit_when(h.starts_at, h.place)$a$],
    ['public.leave_hit(uuid)', $a$private.hit_when(h.starts_at, h.place, h.author_id)$a$, $a$public.hit_when(h.starts_at, h.place)$a$],
    ['public.tell_hit_called_off()', $a$private.hit_when(new.starts_at, new.place, new.author_id)$a$, $a$public.hit_when(new.starts_at, new.place)$a$],
    ['public.send_hit_invite_nudges(timestamptz, boolean)', $a$private.hit_when(r.starts_at, r.place, r.author_id)$a$, $a$public.hit_when(r.starts_at, r.place)$a$],
    ['public.tell_hit_matches_open()', $a$private.hit_when(r.starts_at, r.place, r.author_id)$a$, $a$public.hit_when(r.starts_at, r.place)$a$],
    ['public.tell_hit_matches_open()', $a$private.hit_when(new.starts_at, new.place, new.author_id)$a$, $a$public.hit_when(new.starts_at, new.place)$a$],
    ['public.tell_map_about_hit()', $a$private.hit_when(new.starts_at, new.place, new.author_id)$a$, $a$public.hit_when(new.starts_at, new.place)$a$]
  ];
  def text;
  i int;
begin
  -- Already undone: nothing to do.
  if to_regprocedure('private.hit_when(timestamptz, jsonb, uuid)') is null then return; end if;
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Undo of 285 stopped, and nothing was changed: % reads differently from what 285 left (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;
drop function if exists public.tell_hit_gone();
drop function if exists public.first_in_is_admin();
drop function if exists private.keep_tags_as_they_were(public.practice_sessions);
drop function if exists private.shared_post_words(text);
drop function if exists private.same_session_day(uuid, date, timestamptz, timestamptz, timestamptz, integer);
drop function if exists private.practice_day(uuid);
drop function if exists private.own_day(uuid, date);
drop function if exists private.hit_when(timestamptz, jsonb, uuid);
drop function if exists private.hit_zone(jsonb, uuid);
drop table if exists private.session_tag_was;
commit;
notify pgrst, 'reload schema';
