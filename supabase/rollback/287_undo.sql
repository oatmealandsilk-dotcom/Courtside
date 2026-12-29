-- Undo 287: the functions it changed read exactly as before, and starting a group takes no id again (an app that sends one is
-- told there is no such function, and asks without it). No row is touched: whoever was added back to a chat stays in it.
-- All-or-nothing, and safe to run more than once. It does not matter whether 285 is in.
begin;
set local lock_timeout = '5s';
do $$
declare
  edits constant text[][] := array[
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
commit;
notify pgrst, 'reload schema';
