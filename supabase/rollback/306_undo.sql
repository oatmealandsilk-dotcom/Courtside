-- Undo 306: which days were picked is forgotten; the number of days, and every streak, stay as they are. An app that asks
-- for plans then does as it did before they were there. Safe to run more than once.
begin;
set local lock_timeout = '5s';
drop function if exists public.set_practice_plan(uuid, date, int[]);
drop function if exists public.practice_plans(uuid, date);
drop function if exists public.practice_plan_for(uuid, uuid, date);
alter table if exists public.practice_group_days drop column if exists plan;
commit;
