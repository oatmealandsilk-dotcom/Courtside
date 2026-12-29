-- Undo 285: practices are gone, with every answer and attendance list in them. Groups that were switched to "Ask to
-- join" by it stay that way (their admin can open them again).
begin;
do $$ begin perform cron.unschedule('courtside-ask-practices'); exception when others then null; end $$;
drop trigger if exists practice_group_asks on public.feed_groups;
drop trigger if exists practice_member_changed on public.feed_group_members;
drop function if exists public.practice_group_asks();
drop function if exists public.practice_member_changed();
drop function if exists public.ask_practices(timestamptz);
drop function if exists public.set_practice(uuid, uuid, int[], int, int, text, date, date, jsonb, int, int, int, text);
drop function if exists public.my_practices();
drop function if exists public.answer_practice(uuid, date, boolean, text);
drop function if exists public.mark_practice(uuid, date, uuid, boolean);
drop function if exists public.remind_practice(uuid, date);
drop function if exists public.save_practice(uuid, date, uuid[]);
drop function if exists public.call_off_practice(uuid, date);
drop function if exists public.stop_practice(uuid);
drop function if exists public.practice_of_mine(uuid);
drop function if exists public.practice_alert(public.team_practices, uuid, text);
drop function if exists public.practice_when(public.team_practices, date);
drop function if exists public.practice_team(public.team_practices);
drop function if exists public.practice_start(public.team_practices, date);
drop table if exists public.team_practice_answers;
drop table if exists public.team_practice_days;
drop table if exists public.team_practices;
commit;
notify pgrst, 'reload schema';
