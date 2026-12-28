-- Undo 274: no more group recaps, and the ones filed go. Days, streaks and groups stay.
begin;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'courtside-group-recaps';
  end if;
end $$;
drop function if exists public.send_group_recaps(timestamptz);
delete from public.notifications where kind = 'group-recap';
delete from public.practice_group_alerts where kind = 'recap';
alter table public.practice_group_alerts drop constraint if exists practice_group_alerts_kind_check;
alter table public.practice_group_alerts add constraint practice_group_alerts_kind_check check (kind in ('last', 'passed'));
commit;
