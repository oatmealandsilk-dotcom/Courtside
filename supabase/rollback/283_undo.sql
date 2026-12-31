-- Undo 283: joining a group no longer puts you in its chat; each person taps to join, as after 273.
-- Know before running it: whoever is in a group's chat stays in it, including a teen who chose to join with people they
-- don't follow. Their yes is forgotten, so from then on nobody they don't follow can join that chat.
begin;
drop trigger if exists join_group_chat_too on public.feed_group_members;
drop function if exists public.join_group_chat_too();
drop function if exists public.join_feed_group_chat(uuid, boolean);
-- 273's own version back.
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
drop function if exists public.put_in_group_chat(uuid, uuid, boolean, boolean, boolean);
drop table if exists public.group_chat_yes;
commit;
