-- CourtSide · migration 276: change a hit you posted (Dec 28, owner: "Should be able to edit a hit").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/276_undo.sql. Needs 151 (alerts), 187 and 188 (places), 266 (hit_when), 267 (saved spots).
--
-- In plain words: the player who posted a hit can change its time, court, game, level, players needed and note until it
-- starts. When the time, the court or the game changes, everyone in the hit gets a note and a phone alert ("Sam changed
-- the hit: now Saturday at 6:00 PM · Alder Park"), and the hit's chat gets a line saying the same. The note opens the hit,
-- where "Can't make it" is.
--
-- What changes, by name:
--   edit_hit(hit, changes): new, what the app calls. Only the poster, only before the start, never fewer spots than players
--     in, and only the parts sent are changed. Who the hit is for is not changed here; an invite-first hit moved to within
--     three hours of its start opens to everyone then, as one posted that late does.
--   push_for_notification: words the phone alert for the new kind of note, 'hit-changed'. Changed where it stands (two
--     expressions), and this stops before changing anything if it no longer reads as expected.

begin;

do $$
begin
  if to_regprocedure('public.file_notification(uuid, uuid, text, text, text, text, boolean, interval)') is null
     or to_regprocedure('public.hit_when(timestamptz, jsonb)') is null or to_regprocedure('public.set_hit_court(uuid, jsonb)') is null
     or to_regprocedure('public.guard_hit_place()') is null or to_regprocedure('public.push_for_notification()') is null
     or to_regprocedure('public.is_suspended(uuid)') is null or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.clean_chat_title(text)') is null or to_regprocedure('public.words_in_name(text)') is null
     or (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'hit_requests'
           and column_name in ('joined_count', 'opens_at', 'saved_until')) <> 3 then
    raise exception 'Migration 276 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. the phone alert's words
do $$
declare
  edits constant text[][] := array[
    ['if new.kind in (''hit-called-off'', ''hit-left'') then', 'if new.kind in (''hit-called-off'', ''hit-left'', ''hit-changed'') then'],
    ['case when new.kind = ''hit-called-off'' then '' called off the hit'' else',
     'case when new.kind = ''hit-called-off'' then '' called off the hit'' when new.kind = ''hit-changed'' then '' changed the hit'' || case when nullif(btrim(new.preview), '''') is null then '''' else '':'' end else']
  ];
  def text := pg_get_functiondef('public.push_for_notification()'::regprocedure);
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    continue when position(edits[i][2] in def) > 0;
    if (length(def) - length(replace(def, edits[i][1], ''))) / length(edits[i][1]) <> 1 then
      raise exception 'Migration 276 stopped before changing anything: push_for_notification changed since it was written.';
    end if;
    def := replace(def, edits[i][1], edits[i][2]);
  end loop;
  execute def;
end $$;

-- ------------------------------------------------------------- 2. what the app calls
create or replace function public.edit_hit(hit uuid, changes jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  h public.hit_requests;
  n public.hit_requests;
  court jsonb;
  nm text;
  la double precision;
  lg double precision;
  words text;
  dated text;
  who uuid;
  first_name text;
  old_title text;
  before_flag text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  if changes is null or jsonb_typeof(changes) <> 'object' then raise exception 'bad_changes'; end if;
  -- The hit's chat is held before the hit, the order leaving a hit takes them in (151). Joining takes them the other way:
  -- at the very same instant Postgres refuses one of the two, nothing is half done, and trying again works.
  perform 1 from public.conversations c
    where c.id = (select r.conversation_id from public.hit_requests r where r.id = hit and r.author_id = me) for no key update;
  select * into h from public.hit_requests where id = hit for update;
  if not found or h.author_id <> me then raise exception 'not_yours'; end if;
  if h.cancelled then raise exception 'That hit is no longer on.'; end if;
  if h.starts_at <= now() then raise exception 'That hit has already started.'; end if;
  n := h;

  if changes ? 'starts_at' then
    n.starts_at := date_trunc('second', (changes->>'starts_at')::timestamptz);
    if n.starts_at is null or n.starts_at <= now() then raise exception 'That hit needs a time that is still ahead.'; end if;
    if n.starts_at >= now() + interval '30 days' then raise exception 'That hit is too far ahead.'; end if;
  end if;
  if changes ? 'format' then n.format := changes->>'format'; end if;
  if changes ? 'spots' then
    n.spots := (changes->>'spots')::smallint;
    if n.spots < h.joined_count then raise exception 'That hit already has more players in than that.'; end if;
  end if;
  if changes ? 'level_min' then n.level_min := (changes->>'level_min')::numeric; end if;
  if changes ? 'level_max' then n.level_max := (changes->>'level_max')::numeric; end if;
  if changes ? 'note' then n.note := nullif(btrim(changes->>'note'), ''); end if;
  -- A court, built from scratch as set_hit_court does (188): its name, its spot, and the map's id only with a spot.
  if changes ? 'place' then
    court := changes->'place';
    if jsonb_typeof(court) <> 'object' then raise exception 'bad_court'; end if;
    nm := btrim(left(btrim(regexp_replace(coalesce(court->>'name', ''), '\s+', ' ', 'g')), 120));
    if nm = '' then raise exception 'bad_court'; end if;
    if jsonb_typeof(court->'lat') = 'number' and jsonb_typeof(court->'lng') = 'number' then
      la := (court->>'lat')::double precision;
      lg := (court->>'lng')::double precision;
      if la not between -90 and 90 or lg not between -180 and 180 then raise exception 'bad_court'; end if;
    end if;
    n.place := jsonb_build_object('name', nm)
      || case when la is not null then jsonb_build_object('lat', la, 'lng', lg) else '{}'::jsonb end
      || case when la is not null and (court->>'id') ~ '^(node|way|relation)[0-9]{1,15}$' then jsonb_build_object('id', court->>'id') else '{}'::jsonb end;
    -- The name goes into the players' note and the chat, so it is checked as a chat's own name is.
    if n.place is distinct from h.place and public.words_in_name(nm) then raise exception 'blocked_words'; end if;
  end if;

  -- What the players in it have to know about: when, where, or what they are playing.
  if n.starts_at is distinct from h.starts_at or n.place is distinct from h.place or n.format is distinct from h.format then
    -- Ten times in a day is enough to be told about one hit.
    if exists (select 1 from public.notifications x where x.actor_id = me and x.kind = 'hit-changed' and x.target_id = hit::text
                 and x.created_at > now() - interval '1 day' group by x.user_id having count(*) >= 10) then
      raise exception 'That hit has changed too many times today.';
    end if;
    begin
      words := public.hit_when(n.starts_at, n.place);
      -- hit_when says only the weekday: a week or more off, the date too, so it is never taken for this week's.
      if n.starts_at > now() + interval '6 days' then
        select to_char(d, 'FMDay, Mon FMDD') into dated
          from generate_series(n.starts_at at time zone 'UTC' - interval '1 day', n.starts_at at time zone 'UTC' + interval '1 day', interval '1 day') d
         where to_char(d, 'FMDay') = split_part(words, ' ', 1);
        if dated is not null then words := dated || substr(words, length(split_part(words, ' ', 1)) + 1); end if;
      end if;
      -- chr(183) is the middle dot, written so it survives any copy and paste.
      words := words || ' ' || chr(183) || ' ' || coalesce(n.place->>'name', 'a court');
    exception when others then
      words := coalesce(n.place->>'name', 'a court');
    end;
    if n.format is distinct from h.format then
      words := case n.format when 'singles' then 'singles, ' when 'doubles' then 'doubles, ' else 'just hitting, ' end || words;
    end if;
    words := 'now ' || words;
  end if;

  -- When an invite-first hit opens, and how long spots are saved, are the server's own, and never outlast a nearer start.
  if n.starts_at is distinct from h.starts_at then
    if h.opens_at > now() then n.opens_at := least(h.created_at + interval '1 hour', n.starts_at - interval '3 hours'); end if;
    if h.saved_until > now() then
      n.saved_until := least(h.saved_until, greatest(n.starts_at - interval '1 hour', now() + interval '15 minutes'));
    end if;
  end if;

  before_flag := coalesce(current_setting('courtside.hit_system', true), '');
  perform set_config('courtside.hit_system', 'on', true);
  update public.hit_requests set starts_at = n.starts_at, place = n.place, format = n.format, spots = n.spots,
      level_min = n.level_min, level_max = n.level_max, note = n.note, opens_at = n.opens_at, saved_until = n.saved_until
    where id = hit;
  perform set_config('courtside.hit_system', before_flag, true);
  if words is null then return; end if;

  -- Everyone in it hears (never someone blocked either way). A note that cannot be written never undoes the change.
  for who in select j.user_id from public.hit_joins j where j.hit_id = hit and j.user_id <> me loop
    begin
      if not public.is_blocked_between(who, me) then
        perform public.file_notification(who, me, 'hit-changed', hit::text, 'hit-request', words, false);
      end if;
    exception when others then
      raise warning 'edit_hit: no note: %', sqlerrm;
    end;
  end loop;
  if h.conversation_id is null then return; end if;
  -- The chat, still called by the old court, is called by the new one (as set_hit_court).
  if n.place is distinct from h.place then
    begin
      select c.title into old_title from public.conversations c where c.id = h.conversation_id and c.is_group;
      if found and public.clean_chat_title(old_title) is not distinct from
           public.clean_chat_title('Hit ' || chr(183) || ' ' || coalesce(h.place->>'name', 'Court')) then
        update public.conversations set title = public.clean_chat_title('Hit ' || chr(183) || ' ' || nm) where id = h.conversation_id;
      end if;
    exception when others then
      raise warning 'edit_hit: chat kept its name: %', sqlerrm;
    end;
  end if;
  begin
    first_name := coalesce((select coalesce(nullif(split_part(btrim(p.name), ' ', 1), ''), p.handle) from public.profiles p where p.id = me), 'Someone');
    perform set_config('courtside.group_event', 'on', true);
    insert into public.messages (conversation_id, sender_id, body, kind, event)
      values (h.conversation_id, me, left(first_name || ' changed the hit: ' || words, 4000), 'system',
              jsonb_build_object('type', 'hit-changed', 'hit', hit::text, 'title', words));
    perform set_config('courtside.group_event', 'off', true);
  exception when others then
    perform set_config('courtside.group_event', 'off', true);
    raise warning 'edit_hit: no line in the chat: %', sqlerrm;
  end;
end $$;
revoke all on function public.edit_hit(uuid, jsonb) from public, anon;
grant execute on function public.edit_hit(uuid, jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only check: expect true, false, true:
-- select has_function_privilege('authenticated', 'public.edit_hit(uuid, jsonb)', 'execute') as players_can,
--        has_function_privilege('anon', 'public.edit_hit(uuid, jsonb)', 'execute') as anon_can,
--        position('hit-changed' in prosrc) > 0 as alert_words from pg_proc where oid = 'public.push_for_notification()'::regprocedure;
