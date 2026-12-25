-- Undo 268: practice groups go, with everyone's numbers and every group's streak. The groups themselves stay.
drop trigger if exists practice_group_left on public.feed_group_members;
drop function if exists public.set_practice_days(uuid, date, int);
drop function if exists public.my_practice_group(date);
drop function if exists public.practice_group_left();
drop function if exists public.settle_practice_group(uuid);
drop function if exists public.practice_week_made(uuid, date);
drop function if exists public.practice_days_goal(uuid, uuid, date);
drop function if exists public.practice_days_done(uuid, date);
drop function if exists public.check_practice_monday(date);
drop table if exists public.practice_group_weeks;
drop table if exists public.practice_group_days;
drop table if exists public.practice_group_members;
