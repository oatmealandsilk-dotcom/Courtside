-- Undo 273: groups no longer have a chat of their own. Chats already started stay, as ordinary group chats with the people in them.
-- Know before running it: those chats then work like any other. Anyone in one can add people from outside the group, who can
-- read all of it, and leaving the group no longer takes you out of its chat. Running 273 again does not tie the old chats
-- back to their groups: each group would start a new one.
begin;
drop trigger if exists rename_group_chat_too on public.feed_groups;
drop trigger if exists leave_group_chat_too on public.feed_group_members;
drop trigger if exists guard_group_chat_face on public.conversations;
drop trigger if exists guard_group_chat_removals on public.conversation_removals;
drop trigger if exists guard_group_chat_members on public.conversation_members;
drop function if exists public.rename_group_chat_too();
drop function if exists public.leave_group_chat_too();
drop function if exists public.guard_group_chat_face();
drop function if exists public.guard_group_chat_removals();
drop function if exists public.guard_group_chat_members();
drop function if exists public.open_feed_group_chat(uuid);
drop function if exists public.say_in_group_chat(uuid, uuid, boolean);
drop index if exists public.conversations_feed_group_idx;
alter table public.conversations drop column if exists feed_group_id;
commit;
