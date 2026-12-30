-- CourtSide · migration 285: small fixes from the bug sweep of Dec 29.
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/285_undo.sql. Needs 220, 260, 268, 272, 276, 277, 280 and 281: run those first. If one of
-- the steps that made the functions named below is ever run again after this, run this again too.
--
-- In plain words:
--   1. Alerts, notes and chat lines about a hit say its time on the court's own clock (Nashville, Phoenix, Boise and Lubbock
--      were an hour out). A place outside the US, or one typed with no spot on the map, uses the poster's own time zone.
--   2. A full hit is no longer offered to others, in "a hit like yours" or the "we miss you" alert.
--   3. A hit still ahead whose poster deletes their account: the players in it get an alert that it's off, and so does its
--      chat. Neither says who or why. (Not told when a poster is suspended: that may be lifted again.)
--   4. A poster who left their own hit's chat is back in it when the next player joins, so the two can reach each other.
--   5. "Most active courts" keeps a month's last days, and no longer counts a repeating hit nobody joined.
--   6. Practice groups go by the player's own day: a promise counts this week only on their Monday, "until tonight" lasts
--      until midnight, and "you're the last one left" is not sent when that week has no day left.
--   7. The first person into an empty group is its admin. An "ask to join" group with nobody left lets the person who made
--      it straight back in; anyone else still asks, and so does someone an admin took out.
--   8. A session a tracker finds is only taken as "already logged" by one logged for that same day.
--   9. Saying yes again to a session a friend put right updates your own copy of it, except what you changed yourself.
--  10. The phone alert for a shared post says what it is: a clip, a session, a photo or a post.
--  11. "Light it up" lights the court from when the session was logged, not hours later in Australia and Asia.
--  12. A 13th birthday that has begun where the player is, but not yet on the server's clock, answers "could not save, try
--      again" instead of "under 13", so the account is not removed. Nobody gets in earlier than before.
--  13. Monday's "Best streak yet." counts days as the app does: a session that posted itself late at night is no extra day.
--
-- What changes, by name. New, for the server alone: private.hit_zone, hit_when, own_day, practice_day, same_session_day,
-- shared_post_words, keep_tags_as_they_were, the table private.session_tag_was; public.tell_hit_gone and first_in_is_admin
-- (triggers on hit_requests and feed_group_members). Changed where they stand, each by the few words listed in section 2,
-- and this stops before changing anything if one no longer reads as expected: tell_map_about_hit, tell_hit_matches_open,
-- send_hit_invite_nudges, tell_hit_called_off, leave_hit, invite_to_hit, edit_hit, send_catch_up_alerts, join_hit,
-- refresh_active_courts, set_practice_days, settle_practice_group, my_practice_group, tell_practice_group, join_feed_group,
-- note_detected_activity, auto_log_activity, log_unsure_tennis, session_tags_on_session_edit, session_score_changed,
-- tag_session, respond_session_tag, push_for_message, court_played_today, set_birth_date, weekly_recap_numbers.
-- Who may call each of them stays as it is. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.hit_point(jsonb)') is null or to_regprocedure('private.safe_tz(text)') is null
     or to_regprocedure('public.edit_hit(uuid, jsonb)') is null or to_regprocedure('public.hit_saved_spots(uuid)') is null
     or to_regprocedure('public.tell_practice_group()') is null or to_regprocedure('public.activity_day(uuid, timestamptz, integer)') is null
     or not exists (select 1 from pg_attribute where attrelid = 'public.hit_requests'::regclass and attname = 'auto_posted' and not attisdropped) then
    raise exception 'Migration 285 stopped before changing anything: something it needs is missing. Run the steps up to 281 first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the new pieces
-- The clock a hit's time is said on. In the US the spot itself says it: the lines between the zones as they run, to within
-- about ten miles (checked against 21,000 towns). Anywhere else, or with no spot, the time zone of `who`, kept from their
-- phone (130). With neither, the rough guess hit_when (266) makes.
create or replace function private.hit_zone(place jsonb, who uuid) returns text
language plpgsql stable set search_path = public as $$
declare
  lat double precision := (public.hit_point(place)).p_lat;
  lng double precision := (public.hit_point(place)).p_lng;
begin
  if lat < 23 and lng < -154 then return 'Pacific/Honolulu'; end if;
  if lat > 51 and lng < -129 then return 'America/Anchorage'; end if;
  -- The other states, by their borders with Mexico and Canada.
  if lng between -125 and -66.9
     and lat >= (case when lng < -114.8 then 32.53 when lng < -106.5 then 31.33 when lng < -104.9 then 30.6 when lng < -97 then 25.84 else 24.4 end)
     and lat < (case when lng < -123.25 then 48.3 when lng < -95.2 then 49 else 49.4 end) then
    return case
      -- East of this line: Eastern. From Lake Superior down to the Gulf.
      when lng >= case when lat >= 46.2 then -90 when lat >= 45.5 then -87.3 when lat >= 41.76 then -87 when lat >= 40.75 then -86.61
                       when lat >= 38.2 then -87.53 when lat >= 37.75 then -86.35 when lat >= 37.3 then -86 when lat >= 35.55 then -84.9
                       when lat >= 35.1 then -85.36 when lat >= 34.4 then -85.6 when lat >= 33.3 then -85.35 else -85.1 end then 'America/New_York'
      -- Then Central, down to the Rio Grande.
      when lng >= case when lat >= 47.3 then -104.05 when lat >= 37 then -101.5 when lat >= 32 then -103.05 else -104.95 end then 'America/Chicago'
      -- Arizona, whose clocks never change.
      when lat < 37 and lng < -109.05 and lng >= case when lat >= 36.1 then -114.05 when lat >= 33 then -114.58 else -114.82 end then 'America/Phoenix'
      when lng >= case when lat >= 47 then -115.95 when lat >= 45.5 then -114.6 when lat >= 42 then -117.1 else -114.06 end then 'America/Denver'
      else 'America/Los_Angeles' end;
  end if;
  return coalesce((select private.safe_tz(us.tz) from public.user_state us where us.user_id = who),
    case when lng is null or lng >= -87.5 then 'America/New_York' when lng >= -101.5 then 'America/Chicago'
         when lng >= -114.5 then 'America/Denver' else 'America/Los_Angeles' end);
end $$;

-- hit_when (266) on that clock: the same words, "tomorrow at 6:00 PM", "Saturday anytime".
create or replace function private.hit_when(starts timestamptz, place jsonb, who uuid) returns text
language plpgsql stable set search_path = public as $$
declare
  tz text := private.hit_zone(place, who);
  anytime boolean := extract(second from starts)::int = 59;
  -- An Anytime hit is saved on its day's last second, on the poster's clock: twelve hours before is that day on any clock near.
  d date := ((starts - case when anytime then interval '12 hours' else interval '0' end) at time zone tz)::date;
  today date := (now() at time zone tz)::date;
begin
  return case when d = today then 'today' when d = today + 1 then 'tomorrow' when d > today + 6 then to_char(d, 'FMDay, Mon FMDD') else to_char(d, 'FMDay') end
    || case when anytime then ' anytime' else ' at ' || to_char(starts at time zone tz, 'FMHH12:MI AM') end;
end $$;

-- What day it is for someone, by their own time zone. `otherwise` when that is not known.
create or replace function private.own_day(who uuid, otherwise date) returns date
language sql stable set search_path = public as $$
  select coalesce((select (now() at time zone private.safe_tz(us.tz))::date from public.user_state us where us.user_id = who), otherwise)
$$;

-- A practice group's day: the earliest of its people's, so a week is over once it is for all of them. Someone whose time
-- zone is not known counts as twelve hours behind UTC, which is no later than anyone's.
create or replace function private.practice_day(g uuid) returns date
language sql stable set search_path = public as $$
  select coalesce(min(private.own_day(m.user_id, x.late)), max(x.late))
    from (select ((now() - interval '12 hours') at time zone 'utc')::date as late) x
    left join public.practice_group_members m on m.group_id = g
$$;

-- Whether a session logged by hand is for the day a tracker saw tennis on (t0 to t1): that day, the next for one that ran
-- past midnight, or the day it was logged if that was within three hours of the end. True when the day there is not known.
create or replace function private.same_session_day(who uuid, logged_day date, logged_at timestamptz, t0 timestamptz, t1 timestamptz, off integer)
returns boolean language plpgsql stable set search_path = public as $$
begin
  if off is null and not exists (select 1 from public.user_state us where us.user_id = who and private.safe_tz(us.tz) is not null) then return true; end if;
  return logged_day between public.activity_day(who, t0, off) and public.activity_day(who, t1, off)
    or (logged_at <= t1 + interval '3 hours' and logged_day = public.activity_day(who, logged_at, off));
end $$;

-- "Sent a clip", as the inbox names a shared post (postWord). One not everybody can open is only "a post", as it is there.
create or replace function private.shared_post_words(shared text) returns text
language sql stable set search_path = public as $$
  select coalesce((
    select case when p.video_url is not null or p.kind = 'clip' then 'Sent a clip'
                when jsonb_typeof(p.session) = 'object' or p.kind = 'session' then 'Sent a session'
                when p.image_url is not null or cardinality(p.image_urls) > 0 then 'Sent a photo' end
      from public.posts p join public.profiles a on a.id = p.author_id
     where p.id::text = lower(shared) and p.removed_at is null and not p.archived and p.group_id is null and not a.is_private and not p.auto_logged), 'Sent a post')
$$;

-- What a session said when a tagged player last said yes to it, kept from the moment it is changed until they answer again.
create table if not exists private.session_tag_was (
  tag_id uuid primary key references public.session_tags (id) on delete cascade,
  role text not null,
  day date not null,
  minutes integer not null,
  kind text not null,
  won boolean,
  sets jsonb
);
alter table private.session_tag_was enable row level security;
revoke all on private.session_tag_was from public, anon, authenticated;

create or replace function private.keep_tags_as_they_were(s public.practice_sessions) returns void
language sql volatile set search_path = public as $$
  insert into private.session_tag_was (tag_id, role, day, minutes, kind, won, sets)
    select t.id, t.role, s.day, s.minutes, s.kind, s.won, s.sets from public.session_tags t where t.session_id = s.id and t.status = 'accepted'
    on conflict (tag_id) do nothing
$$;

-- A hit still ahead that goes altogether (its poster deleted their account): said to the players in it, on their phones and
-- in its chat. The chat's line is written by one of them, as the poster's own lines go with the account.
create or replace function public.tell_hit_gone() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  writer uuid;
  before_flag text := coalesce(current_setting('courtside.group_event', true), '');
begin
  if old.cancelled or old.starts_at < now() - interval '1 hour' then return old; end if;
  for r in
    select j.user_id, m.user_id is not null as in_chat from public.hit_joins j
      join public.profiles p on p.id = j.user_id
      left join public.conversation_members m on m.conversation_id = old.conversation_id and m.user_id = j.user_id
     where j.hit_id = old.id and j.user_id <> old.author_id
     order by m.joined_at nulls last, j.user_id
  loop
    if r.in_chat then writer := coalesce(writer, r.user_id); end if;
    begin
      -- chr(8217) and chr(183) are the curly apostrophe and the middle dot, written so they survive any copy and paste.
      perform public.send_push(r.user_id, 'CourtSide',
        'A hit you' || chr(8217) || 're in is off: ' || private.hit_when(old.starts_at, old.place, r.user_id) || ' ' || chr(183) || ' ' || coalesce(old.place->>'name', 'a court'),
        case when r.in_chat then '/messages/' || old.conversation_id else '/notifications' end);
    exception when others then
      raise warning 'tell_hit_gone: no alert: %', sqlerrm;
    end;
  end loop;
  if writer is not null then
    begin
      perform set_config('courtside.group_event', 'on', true);
      insert into public.messages (conversation_id, sender_id, body, kind) values (old.conversation_id, writer, 'This hit is off', 'system');
    exception when others then
      raise warning 'tell_hit_gone: no line in the chat: %', sqlerrm;
    end;
    perform set_config('courtside.group_event', before_flag, true);
  end if;
  return old;
exception when others then
  -- Telling people never stops an account being deleted.
  raise warning 'tell_hit_gone: %', sqlerrm;
  return old;
end $$;
drop trigger if exists tell_hit_gone on public.hit_requests;
create trigger tell_hit_gone before delete on public.hit_requests for each row execute function public.tell_hit_gone();

-- The first person into a group with nobody in it runs it.
create or replace function public.first_in_is_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.feed_group_members m where m.group_id = new.group_id) then new.role := 'admin'; end if;
  return new;
end $$;
drop trigger if exists first_in_is_admin on public.feed_group_members;
create trigger first_in_is_admin before insert on public.feed_group_members for each row execute function public.first_in_is_admin();

revoke all on function private.hit_zone(jsonb, uuid), private.hit_when(timestamptz, jsonb, uuid), private.own_day(uuid, date), private.practice_day(uuid),
  private.same_session_day(uuid, date, timestamptz, timestamptz, timestamptz, integer), private.shared_post_words(text),
  private.keep_tags_as_they_were(public.practice_sessions), public.tell_hit_gone(), public.first_in_is_admin() from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. what uses them
-- Each row: the function, the words in it now, the words it has after. 285_undo.sql has the same list, the other way round.
do $$
declare
  edits constant text[][] := array[
    -- (1) the court's own clock
    ['public.tell_map_about_hit()', $a$public.hit_when(new.starts_at, new.place)$a$, $a$private.hit_when(new.starts_at, new.place, new.author_id)$a$],
    ['public.tell_hit_matches_open()', $a$public.hit_when(new.starts_at, new.place)$a$, $a$private.hit_when(new.starts_at, new.place, new.author_id)$a$],
    ['public.tell_hit_matches_open()', $a$public.hit_when(r.starts_at, r.place)$a$, $a$private.hit_when(r.starts_at, r.place, r.author_id)$a$],
    ['public.send_hit_invite_nudges(timestamptz, boolean)', $a$public.hit_when(r.starts_at, r.place)$a$, $a$private.hit_when(r.starts_at, r.place, r.author_id)$a$],
    ['public.tell_hit_called_off()', $a$public.hit_when(new.starts_at, new.place)$a$, $a$private.hit_when(new.starts_at, new.place, new.author_id)$a$],
    ['public.leave_hit(uuid)', $a$public.hit_when(h.starts_at, h.place)$a$, $a$private.hit_when(h.starts_at, h.place, h.author_id)$a$],
    ['public.invite_to_hit(uuid, uuid[])', $a$public.hit_when(h.starts_at, h.place)$a$, $a$private.hit_when(h.starts_at, h.place, h.author_id)$a$],
    ['public.edit_hit(uuid, jsonb)', $a$public.hit_when(n.starts_at, n.place)$a$, $a$private.hit_when(n.starts_at, n.place, n.author_id)$a$],
    -- (2) not the full ones, as peek_hits
    ['public.tell_hit_matches_open()', $a$and public.hit_is_open(h.id) and not h.group_only$a$,
     $a$and public.hit_is_open(h.id) and h.spots - h.joined_count - public.hit_saved_spots(h.id) > 0 and not h.group_only$a$],
    ['public.send_catch_up_alerts(timestamptz, boolean)', $a$and public.hit_is_open(h.id)
$a$, $a$and public.hit_is_open(h.id) and h.spots - h.joined_count - public.hit_saved_spots(h.id) > 0
$a$],
    -- (4) the poster back in their hit's chat, by the same rules as being added to one
    ['public.join_hit(uuid)', $a$insert into public.conversation_members (conversation_id, user_id) values (conv, me) on conflict do nothing;
  end if;$a$, $a$insert into public.conversation_members (conversation_id, user_id) values (conv, me) on conflict do nothing;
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
  end if;$a$],
    -- (5) the last week of a month, and no visits from a repeating hit nobody joined
    ['public.refresh_active_courts()', $a$array[current_date - 3, current_date, current_date + 1]$a$, $a$array[current_date - 9, current_date, current_date + 1]$a$],
    ['public.refresh_active_courts()', $a$last month for
  --    its first 3 days, this one$a$, $a$last month for
  --    its first 9 days, so the Monday after its last week, this one$a$],
    ['public.refresh_active_courts()', $a$where h.author_id = v.user_id and not h.cancelled and h.audience = 'everyone'$a$,
     $a$where h.author_id = v.user_id and not h.cancelled and h.audience = 'everyone' and not (h.auto_posted and h.joined_count = 0)$a$],
    ['public.refresh_active_courts()', $a$where not h.cancelled and h.audience = 'everyone' and nullif(h.place->>'id', '') is not null$a$,
     $a$where not h.cancelled and h.audience = 'everyone' and not (h.auto_posted and h.joined_count = 0) and nullif(h.place->>'id', '') is not null$a$],
    -- (6) the player's own day
    ['public.set_practice_days(uuid, date, integer)', $a$fresh boolean := (now() at time zone 'utc')::date <= monday + 1;$a$,
     $a$fresh boolean := private.own_day(auth.uid(), (now() at time zone 'utc')::date - 1) <= monday;$a$],
    ['public.settle_practice_group(uuid)', $a$today date := (now() at time zone 'utc')::date;$a$, $a$today date := private.practice_day(g);$a$],
    ['public.my_practice_group(date)', $a$today date := (now() at time zone 'utc')::date;$a$, $a$today date;$a$],
    ['public.my_practice_group(date)', $a$if g is null then return null; end if;$a$, $a$if g is null then return null; end if;
  today := private.practice_day(g);$a$],
    ['public.tell_practice_group()', $a$if togo <= wk + 7 - greatest(new.day, today - 1)$a$, $a$if togo <= wk + 7 - greatest(new.day, private.own_day(target, today - 1))$a$],
    -- (7) its maker back into an empty group
    ['public.join_feed_group(uuid)', $a$if grp.ask_to_join or exists$a$,
     $a$if (grp.ask_to_join and (grp.created_by is distinct from me or exists (select 1 from public.feed_group_members where group_id = g))) or exists$a$],
    -- (8) only the same day
    ['public.note_detected_activity(uuid, boolean, boolean)', $a$and s.created_at between v_a.started_at and v_a.ended_at + interval '12 hours'$a$,
     $a$and s.created_at between v_a.started_at and v_a.ended_at + interval '12 hours'
               and private.same_session_day(v_a.user_id, s.day, s.created_at, v_a.started_at, v_a.ended_at, v_a.tz_offset_min)$a$],
    ['public.auto_log_activity(uuid, uuid)', $a$and s.created_at between least(v_a.started_at, v_by.started_at) and greatest(v_a.ended_at, v_by.ended_at) + interval '12 hours'$a$,
     $a$and s.created_at between least(v_a.started_at, v_by.started_at) and greatest(v_a.ended_at, v_by.ended_at) + interval '12 hours'
               and private.same_session_day(v_a.user_id, s.day, s.created_at, least(v_a.started_at, v_by.started_at), greatest(v_a.ended_at, v_by.ended_at), coalesce(v_a.tz_offset_min, v_by.tz_offset_min))$a$],
    ['public.log_unsure_tennis()', $a$and s.created_at between r.started_at and r.ended_at + interval '12 hours'$a$,
     $a$and s.created_at between r.started_at and r.ended_at + interval '12 hours'
                 and private.same_session_day(v_me, s.day, s.created_at, r.started_at, r.ended_at, r.tz_offset_min)$a$],
    -- (9) the copy follows a second yes
    ['public.session_tags_on_session_edit()', $a$begin
  if new.kind is distinct$a$, $a$begin
  perform private.keep_tags_as_they_were(old);
  if new.kind is distinct$a$],
    ['public.session_score_changed()', $a$if new.kind = 'match' then
$a$, $a$if new.kind = 'match' then
    perform private.keep_tags_as_they_were(old);
$a$],
    ['public.tag_session(uuid, uuid, text)', $a$if v_t.role <> v_role then
$a$, $a$if v_t.role <> v_role then
      perform private.keep_tags_as_they_were(v_s);
$a$],
    ['public.respond_session_tag(uuid, boolean, boolean)', $a$  v_name text;
begin$a$, $a$  v_name text;
  v_was private.session_tag_was;
  v_same boolean;
  v_side boolean;
  v_wside boolean;
begin$a$],
    ['public.respond_session_tag(uuid, boolean, boolean)', $a$
  update public.session_tags
     set status = 'accepted'$a$, $a$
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
     set status = 'accepted'$a$],
    -- (10) what was shared
    ['public.push_for_message()', $a$when 'post' then 'Sent a clip'$a$, $a$when 'post' then private.shared_post_words(new.shared_id)$a$],
    -- (11) never later than it was logged
    ['public.court_played_today(text[], timestamptz)', $a$else ps.day::timestamptz + interval '12 hours' end$a$, $a$else least(ps.created_at, ps.day::timestamptz + interval '12 hours') end$a$],
    -- (12) thirteen somewhere already
    ['public.set_birth_date(date)', $a$if years < 13 then
    raise exception 'under_13';$a$, $a$if years < 13 then
    -- (285) Their birthday, where the day has begun already: asked again in a few hours, not turned away for good.
    if extract(year from age(private.own_day(me, (now() at time zone 'Etc/GMT-14')::date), stored)) >= 13 then raise exception 'not_yet'; end if;
    raise exception 'under_13';$a$],
    -- (13) a session that posted itself adds no day of its own
    ['public.weekly_recap_numbers(uuid, date, text)', $a$from public.posts p where p.author_id = u and p.removed_at is null
         and p.created_at >= (week_start - 401)$a$, $a$from public.posts p where p.author_id = u and p.removed_at is null and not p.auto_logged
         and p.created_at >= (week_start - 401)$a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 285 stopped, and nothing was changed: % reads differently from when this was written (%).', edits[i][1], left(edits[i][2], 60);
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only checks: expect "today at ..." or "tomorrow at ..." at Nashville's time, then true:
-- select private.hit_when(now() + interval '3 hours', '{"lat": 36.16, "lng": -86.78}', null);
-- select count(*) = 7 from pg_proc p where p.pronamespace = 'public'::regnamespace and position('private.hit_when(' in p.prosrc) > 0 and p.proname <> 'tell_hit_gone';
