-- CourtSide · migration 283: one group, one chat (Dec 28, owner: "Since it's a group it should have a chat", and
-- "Teens can be in", "Because it's their choice").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece: if the check fails, nothing
-- changes. Safe to run more than once. Undo: supabase/rollback/283_undo.sql. Needs 273.
--
-- In plain words: 273 gave a group one chat that each person joined by tapping. Now
--   * Joining a group puts you in its chat. You can mute it or leave it; leaving only the chat keeps you in the group,
--     and nothing puts you back but your own tap.
--   * People already in a group are put in its chat once, now, except anyone who has left that chat.
--   * Someone not known to be an adult (a teen, or no birthday given) is NEVER put in by this. They choose it: they tap
--     Join chat on the group's page, which says there that everyone in the group, and anyone who joins later, can
--     message them in it. The app sends that tap as `teen_ok`, and only then can they share it with people they don't
--     follow. Without it (an older app, whose page doesn't say so) the old rule stands: only with people they follow.
--     One-to-one chats, and adding a teen to any other group chat, are unchanged.
--   * Two people who are blocked are still never put in the chat together, and it still holds 16.
-- Whoever can't be put in is left out quietly: joining the group itself never fails because of its chat.
--
-- The app calls join_feed_group_chat(g, teen_ok). Older apps still call open_feed_group_chat(g), which is the same
-- with no yes. Errors as in 273.
begin;

do $$
begin
  if to_regprocedure('public.open_feed_group_chat(uuid)') is null
     or to_regprocedure('public.say_in_group_chat(uuid, uuid, boolean)') is null
     or to_regprocedure('public.age_rule_budget(uuid[])') is null then
    raise exception 'Migration 283 stopped before changing anything: migration 273 has to run first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. who said yes
-- A row says its person is not known to be an adult, so nobody can read this table: no policies and no grants.
create table if not exists public.group_chat_yes (
  group_id uuid not null references public.feed_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  said_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table public.group_chat_yes enable row level security;
revoke all on public.group_chat_yes from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. into the chat (starting it if there is none)
-- `by_tap`: the person asked for it themselves. False: put in by joining the group (or by section 5).
create or replace function public.put_in_group_chat(g uuid, who uuid, by_tap boolean, teen_ok boolean, quiet boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  grp public.feed_groups;
  conv uuid;
  in_chat uuid[];
  unsaid uuid[];
  asking uuid[];
  my_role text;
  adult boolean := public.known_adult(who);
begin
  -- Held still, so two people starting it at once make one chat, and two last-second joins cannot both take the last place.
  select * into grp from public.feed_groups where id = g for no key update;
  if not found then raise exception 'not_member'; end if;
  -- Their place in the group held too, so being taken out of it at this very moment waits, and then takes them out of the chat.
  select m.role into my_role from public.feed_group_members m where m.group_id = g and m.user_id = who for share;
  if my_role is null then raise exception 'not_member'; end if;
  select c.id into conv from public.conversations c where c.feed_group_id = g;
  if conv is not null and exists (select 1 from public.conversation_members where conversation_id = conv and user_id = who) then
    return conv;
  end if;
  if public.is_suspended(who) then raise exception 'suspended'; end if;
  if not adult and not by_tap then raise exception 'teen_closed'; end if;

  if conv is not null then
    select coalesce(array_agg(user_id), '{}') into in_chat from public.conversation_members where conversation_id = conv;
    if exists (select 1 from unnest(in_chat) x where public.is_blocked_between(who, x)) then raise exception 'blocked'; end if;
    -- A player not known to be an adult shares it with people they don't follow only by their own yes.
    if not adult and not teen_ok and exists (
      select 1 from unnest(in_chat) x
      where not exists (select 1 from public.follows f where f.follower_id = who and f.following_id = x)
    ) then
      raise exception 'teen_closed';
    end if;
    -- The same for those already in it: who doesn't follow the newcomer, and has not said yes to everyone in the group.
    select coalesce(array_agg(x), '{}') into unsaid from unnest(in_chat) x
      where not exists (select 1 from public.follows f where f.follower_id = x and f.following_id = who)
        and not exists (select 1 from public.group_chat_yes y where y.group_id = g and y.user_id = x);
    -- Asked by tapping, the answer rests on other people's ages, so it goes through the day's limit (124).
    if by_tap then
      asking := unsaid;
      if cardinality(asking) > 0 and not (asking <@ public.age_rule_budget(asking)) then raise exception 'age_rule_limit'; end if;
    end if;
    -- The same word as a block: neither is said.
    if exists (select 1 from unnest(unsaid) x where not public.known_adult(x)) then raise exception 'blocked'; end if;
    if cardinality(in_chat) >= public.group_cap() then raise exception 'group_full'; end if;
  end if;

  -- Their yes, or none: one from an earlier time in the chat never stands in for this one.
  if not adult and teen_ok then
    insert into public.group_chat_yes (group_id, user_id) values (g, who) on conflict (group_id, user_id) do update set said_at = now();
  else
    delete from public.group_chat_yes where group_id = g and user_id = who;
  end if;

  if conv is null then
    insert into public.conversations (title, is_group, created_by, feed_group_id)
      values (public.clean_chat_title(grp.name), true, who, g) returning id into conv;
    perform set_config('courtside.group_chat', 'on', true);
    insert into public.conversation_members (conversation_id, user_id, role) values (conv, who, 'admin');
    perform set_config('courtside.group_chat', 'off', true);
    perform public.say_in_group_chat(conv, who, true);
    return conv;
  end if;
  perform set_config('courtside.group_chat', 'on', true);
  insert into public.conversation_members (conversation_id, user_id, role)
    values (conv, who, case when my_role = 'admin' then 'admin' else 'member' end) on conflict do nothing;
  perform set_config('courtside.group_chat', 'off', true);
  if not quiet then perform public.say_in_group_chat(conv, who, false); end if;
  return conv;
end $$;
revoke all on function public.put_in_group_chat(uuid, uuid, boolean, boolean, boolean) from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. what the app calls
create or replace function public.join_feed_group_chat(g uuid, teen_ok boolean)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return public.put_in_group_chat(g, auth.uid(), true, coalesce(teen_ok, false), false);
end $$;
revoke all on function public.join_feed_group_chat(uuid, boolean) from public, anon;
grant execute on function public.join_feed_group_chat(uuid, boolean) to authenticated;

create or replace function public.open_feed_group_chat(g uuid)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return public.put_in_group_chat(g, auth.uid(), true, false, false);
end $$;
revoke all on function public.open_feed_group_chat(uuid) from public, anon;
grant execute on function public.open_feed_group_chat(uuid) to authenticated;

-- ------------------------------------------------------------------ 4. joining the group joins its chat
create or replace function public.join_group_chat_too()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.put_in_group_chat(new.group_id, new.user_id, false, false, false);
  exception when others then
    -- Not put in (their age, a block, a full chat): they are still in the group.
    perform set_config('courtside.group_chat', 'off', true);
  end;
  return new;
end $$;
revoke all on function public.join_group_chat_too() from public, anon, authenticated;

-- ------------------------------------------------------------------ 5. people already in a group, once
-- Only the first time this runs (section 4's trigger is not there yet): a second run would put back whoever has left since.
do $$
declare
  m record;
begin
  if exists (select 1 from pg_trigger where tgname = 'join_group_chat_too') then return; end if;
  for m in
    select fm.group_id, fm.user_id from public.feed_group_members fm
    where not exists (
      -- They left this chat before: their choice stands.
      select 1 from public.conversations c join public.messages x on x.conversation_id = c.id
      where c.feed_group_id = fm.group_id and x.kind = 'system' and x.sender_id = fm.user_id and x.event ->> 'type' = 'left')
    order by fm.group_id, (fm.role = 'admin') desc, fm.joined_at
  loop
    begin
      perform public.put_in_group_chat(m.group_id, m.user_id, false, false, true);
    exception when others then
      perform set_config('courtside.group_chat', 'off', true);
    end;
  end loop;
end $$;

drop trigger if exists join_group_chat_too on public.feed_group_members;
create trigger join_group_chat_too after insert on public.feed_group_members
  for each row execute function public.join_group_chat_too();

commit;

-- Afterwards, read-only checks:
-- (a) expect true, false, false:
-- select has_function_privilege('authenticated', 'public.join_feed_group_chat(uuid, boolean)', 'execute'), has_function_privilege('anon', 'public.join_feed_group_chat(uuid, boolean)', 'execute'), has_function_privilege('authenticated', 'public.put_in_group_chat(uuid, uuid, boolean, boolean, boolean)', 'execute');
-- (b) expect one row:
-- select tgname from pg_trigger where tgname = 'join_group_chat_too';
-- (c) expect false:
-- select has_table_privilege('authenticated', 'public.group_chat_yes', 'select');
-- (d) how many people are in each group, and in its chat (numbers only):
-- select (select count(*) from public.feed_group_members m where m.group_id = c.feed_group_id) as in_group, (select count(*) from public.conversation_members x where x.conversation_id = c.id) as in_chat from public.conversations c where c.feed_group_id is not null;
