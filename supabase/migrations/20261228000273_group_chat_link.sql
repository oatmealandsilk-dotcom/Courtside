-- CourtSide · migration 273: a group's own chat (Dec 28, owner picked "Groups first" for Messages).
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece: if the check fails, nothing
-- changes. Safe to run more than once. Undo: supabase/rollback/273_undo.sql. Needs 54, 67, 109, 124 and 149.
--
-- In plain words: a group (the kind with a feed) can have one chat of its own.
--   * Nobody is put in it. Each person joins by tapping Join chat themselves; the first to tap starts it.
--   * Only people in the group can join. Leaving the group, or being taken out of it, takes you out of the chat.
--     Leaving only the chat is fine: you stay in the group and can join the chat again.
--   * 149 said being in a group together opens no chat. That still holds for teens and for blocks: two people who are
--     blocked, or a player not known to be an adult and someone they don't follow, are never put in the chat together.
--     Whoever comes second is refused. A teen is told it is about who they follow; anyone else hears a plain no that
--     says nothing about a block or anyone's age.
--   * Its name is the group's. Renaming it, its photo and taking people out are done on the group, not in the chat.
--   * 16 people at most, as in any chat.
-- Errors the app can rely on, word for word: 'not_member', 'suspended', 'teen_closed', 'blocked', 'group_full',
-- 'age_rule_limit', and
-- 'linked_group' (an older app trying to add, rename or remove in the chat itself).
--
-- The app calls open_feed_group_chat(g). Older apps see the chat as any other group chat.
begin;

do $$
begin
  if to_regclass('public.feed_group_members') is null
     or to_regclass('public.conversation_removals') is null
     or to_regprocedure('public.group_cap()') is null
     or to_regprocedure('public.known_adult(uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.ensure_group_admin(uuid)') is null
     or to_regprocedure('public.post_group_event(uuid, uuid, text, uuid[], text, boolean)') is null then
    raise exception 'Migration 273 stopped before changing anything: migrations 54, 67 and 109 have to run first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. which group a chat belongs to
-- Empty for every chat there is today. Only its members can read a chat's row (migration 6), so nobody else learns of it.
alter table public.conversations add column if not exists feed_group_id uuid references public.feed_groups (id) on delete set null;
create unique index if not exists conversations_feed_group_idx on public.conversations (feed_group_id) where feed_group_id is not null;

-- ------------------------------------------------------------------ 2. join (or start) the group's chat
-- "Dev joined the chat" (`started`: "Dev started the chat"). An older app shows these words; a newer one reads the type.
-- Skipped rather than refusing the join, when it cannot be written (the 30-messages-a-minute limit, say).
create or replace function public.say_in_group_chat(conv uuid, who uuid, started boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  who_name text := coalesce((select coalesce(nullif(split_part(btrim(p.name), ' ', 1), ''), p.handle) from public.profiles p where p.id = who), 'Someone');
begin
  begin
    perform set_config('courtside.group_event', 'on', true);
    insert into public.messages (conversation_id, sender_id, body, kind, event)
      values (conv, who, who_name || case when started then ' started the chat' else ' joined the chat' end, 'system',
              jsonb_build_object('type', 'joined-chat', 'on', started));
  exception when others then null;
  end;
  perform set_config('courtside.group_event', 'off', true);
end $$;
revoke all on function public.say_in_group_chat(uuid, uuid, boolean) from public, anon, authenticated;

create or replace function public.open_feed_group_chat(g uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  grp public.feed_groups;
  conv uuid;
  in_chat uuid[];
  asking uuid[];
  my_role text;
begin
  if me is null then raise exception 'not signed in'; end if;
  -- Held still, so two people starting it at once make one chat, and two last-second joins cannot both take the last place.
  select * into grp from public.feed_groups where id = g for no key update;
  if not found then raise exception 'not_member'; end if;
  -- Your place in the group held too, so being taken out of it at this very moment waits, and then takes you out of the chat.
  select m.role into my_role from public.feed_group_members m where m.group_id = g and m.user_id = me for share;
  if my_role is null then raise exception 'not_member'; end if;
  select c.id into conv from public.conversations c where c.feed_group_id = g;
  if conv is not null and exists (select 1 from public.conversation_members where conversation_id = conv and user_id = me) then
    return conv;
  end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;

  if conv is null then
    insert into public.conversations (title, is_group, created_by, feed_group_id)
      values (public.clean_chat_title(grp.name), true, me, g) returning id into conv;
    perform set_config('courtside.group_chat', 'on', true);
    insert into public.conversation_members (conversation_id, user_id, role) values (conv, me, 'admin');
    perform set_config('courtside.group_chat', 'off', true);
    perform public.say_in_group_chat(conv, me, true);
    return conv;
  end if;

  select coalesce(array_agg(user_id), '{}') into in_chat from public.conversation_members where conversation_id = conv;
  if exists (select 1 from unnest(in_chat) x where public.is_blocked_between(me, x)) then raise exception 'blocked'; end if;
  -- Teens, as in any chat: a player not known to be an adult only shares one with people they follow. Checked both ways
  -- round, since here nobody adds anybody.
  if not public.known_adult(me) and exists (
    select 1 from unnest(in_chat) x
    where not exists (select 1 from public.follows f where f.follower_id = me and f.following_id = x)
  ) then
    raise exception 'teen_closed';
  end if;
  -- An answer that rests on other people's ages goes through the day's limit, the same way as adding to a group (124).
  select coalesce(array_agg(x), '{}') into asking from unnest(in_chat) x
    where not exists (select 1 from public.follows f where f.follower_id = x and f.following_id = me);
  if cardinality(asking) > 0 and not (asking <@ public.age_rule_budget(asking)) then raise exception 'age_rule_limit'; end if;
  if exists (
    select 1 from unnest(in_chat) x
    where not public.known_adult(x)
      and not exists (select 1 from public.follows f where f.follower_id = x and f.following_id = me)
  ) then
    -- The same word as a block: neither is said.
    raise exception 'blocked';
  end if;
  if cardinality(in_chat) >= public.group_cap() then raise exception 'group_full'; end if;

  perform set_config('courtside.group_chat', 'on', true);
  insert into public.conversation_members (conversation_id, user_id, role)
    values (conv, me, case when my_role = 'admin' then 'admin' else 'member' end) on conflict do nothing;
  perform set_config('courtside.group_chat', 'off', true);
  perform public.say_in_group_chat(conv, me, false);
  return conv;
end $$;
revoke all on function public.open_feed_group_chat(uuid) from public, anon;
grant execute on function public.open_feed_group_chat(uuid) to authenticated;

-- ------------------------------------------------------------------ 3. no other way in, and nothing changed behind the group's back
-- Whatever adds people to chats (add_group_members, add_to_group, a hit) cannot add to a group's chat: only the function above.
create or replace function public.guard_group_chat_members()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('courtside.group_chat', true), '') <> 'on'
     and exists (select 1 from public.conversations c where c.id = new.conversation_id and c.feed_group_id is not null) then
    raise exception 'linked_group';
  end if;
  return new;
end $$;
revoke all on function public.guard_group_chat_members() from public, anon, authenticated;
drop trigger if exists guard_group_chat_members on public.conversation_members;
create trigger guard_group_chat_members before insert on public.conversation_members
  for each row execute function public.guard_group_chat_members();

-- Taking someone out is done on the group (remove_group_member writes a removal, and this turns it down).
create or replace function public.guard_group_chat_removals()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.conversations c where c.id = new.conversation_id and c.feed_group_id is not null) then
    raise exception 'linked_group';
  end if;
  return new;
end $$;
revoke all on function public.guard_group_chat_removals() from public, anon, authenticated;
drop trigger if exists guard_group_chat_removals on public.conversation_removals;
create trigger guard_group_chat_removals before insert on public.conversation_removals
  for each row execute function public.guard_group_chat_removals();

-- Its name and picture are the group's.
create or replace function public.guard_group_chat_face()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.feed_group_id is not null and new.feed_group_id is not null
     and (new.title is distinct from old.title or new.photo_url is distinct from old.photo_url)
     and coalesce(current_setting('courtside.group_chat', true), '') <> 'on' then
    raise exception 'linked_group';
  end if;
  return new;
end $$;
revoke all on function public.guard_group_chat_face() from public, anon, authenticated;
drop trigger if exists guard_group_chat_face on public.conversations;
create trigger guard_group_chat_face before update of title, photo_url on public.conversations
  for each row execute function public.guard_group_chat_face();

-- ------------------------------------------------------------------ 4. the chat follows the group
-- Out of the group, however that happens: out of its chat. The last one out takes the chat with them.
create or replace function public.leave_group_chat_too()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  conv uuid;
  by_who uuid := auth.uid();
begin
  select c.id into conv from public.conversations c where c.feed_group_id = old.group_id for update;
  if conv is null then return old; end if;
  if exists (select 1 from public.conversation_members where conversation_id = conv and user_id = old.user_id) then
    -- Not for an account being deleted: it has no name left to say.
    if exists (select 1 from public.profiles where id = old.user_id) then
      begin
        -- Taken out by an admin who is in the chat reads that way; anything else as leaving.
        if by_who <> old.user_id and exists (select 1 from public.conversation_members where conversation_id = conv and user_id = by_who) then
          perform public.post_group_event(conv, by_who, 'removed', array[old.user_id]);
        else
          perform public.post_group_event(conv, old.user_id, 'left');
        end if;
      exception when others then null;
      end;
    end if;
    delete from public.conversation_members where conversation_id = conv and user_id = old.user_id;
    delete from public.conversation_prefs where conversation_id = conv and user_id = old.user_id;
  end if;
  if not exists (select 1 from public.conversation_members where conversation_id = conv) then
    delete from public.conversations where id = conv;
  end if;
  return old;
end $$;
revoke all on function public.leave_group_chat_too() from public, anon, authenticated;
drop trigger if exists leave_group_chat_too on public.feed_group_members;
create trigger leave_group_chat_too after delete on public.feed_group_members
  for each row execute function public.leave_group_chat_too();

create or replace function public.rename_group_chat_too()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform set_config('courtside.group_chat', 'on', true);
  update public.conversations set title = public.clean_chat_title(new.name) where feed_group_id = new.id;
  perform set_config('courtside.group_chat', 'off', true);
  return new;
end $$;
revoke all on function public.rename_group_chat_too() from public, anon, authenticated;
drop trigger if exists rename_group_chat_too on public.feed_groups;
create trigger rename_group_chat_too after update of name on public.feed_groups
  for each row when (new.name is distinct from old.name) execute function public.rename_group_chat_too();

commit;

-- Afterwards, read-only checks:
-- (a) expect one row, with feed_group_id:
-- select column_name from information_schema.columns where table_schema = 'public' and table_name = 'conversations' and column_name = 'feed_group_id';
-- (b) expect true, false:
-- select has_function_privilege('authenticated', 'public.open_feed_group_chat(uuid)', 'execute'), has_function_privilege('anon', 'public.open_feed_group_chat(uuid)', 'execute');
-- (c) expect 5 rows:
-- select tgname from pg_trigger where tgname in ('guard_group_chat_members', 'guard_group_chat_removals', 'guard_group_chat_face', 'leave_group_chat_too', 'rename_group_chat_too');
