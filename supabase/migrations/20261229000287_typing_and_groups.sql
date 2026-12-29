-- CourtSide · migration 287: three small fixes to chats and groups (Dec 29).
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/287_undo.sql. Needs 73, 96, 149 and 283. It does not matter whether 285 is in. If 73,
-- 96, 149 or a step that made one of the functions named below is ever run again after this, run this again too.
--
-- In plain words:
--   1. Typing shows in chats.
--   2. Someone who left their group's own chat, and is still in the group, can be added back to it by a person in that chat,
--      as the phone apps before 283 say when you leave it. By the rules for joining that chat (283), and only for someone
--      known to be an adult: anyone else still joins with their own tap. Adding people who aren't in the group stays
--      refused, with the same word ('linked_group').
--   3. Starting a group can carry an id the app picked (p_wanted). Asked again with the same id, because the first answer
--      never arrived, it answers with the group already made. Without an id everything is as before.
--
-- What changes, by name: typing_topic_ok, add_group_members, create_feed_group, and start_feed_group, which gets one more
-- choice at its end (the call without it still works). Who may call each of them stays as it is. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.typing_topic_ok(text, boolean)') is null
     or to_regprocedure('public.put_in_group_chat(uuid, uuid, boolean, boolean, boolean)') is null
     or to_regprocedure('public.create_feed_group(text, text, boolean)') is null
     or to_regprocedure('public.lock_feed_groups_of(uuid)') is null
     or to_regprocedure('public.feed_group_emoji_ok(text)') is null then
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

-- ------------------------------------------------------------------ 2 and 3. a few words in two functions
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
    values (coalesce(nullif(current_setting('courtside.group_wanted', true), '')::uuid, gen_random_uuid()), v_name, $a$]
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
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

commit;

notify pgrst, 'reload schema';

-- Afterwards, a read-only check: expect true, false, 1.
-- select has_function_privilege('authenticated', 'public.start_feed_group(text, text, boolean, boolean, text, text, uuid)', 'execute'),
--        has_function_privilege('anon', 'public.start_feed_group(text, text, boolean, boolean, text, text, uuid)', 'execute'),
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'start_feed_group');
