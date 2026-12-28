-- Undo 277: no hit repeats any more. Every hit already up stays up, as a one-time hit.
begin;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'courtside-repeat-hits';
  end if;
end $$;
drop function if exists public.post_repeat_hits(timestamptz);
drop function if exists public.repeat_hit(uuid, integer, text);
drop function if exists public.stop_repeating(uuid);
drop trigger if exists guard_hit_repeat on public.hit_requests;
drop function if exists public.guard_hit_repeat();
alter table public.hit_requests drop column if exists repeat_id;
alter table public.hit_requests drop column if exists repeat_weeks;
drop table if exists public.hit_repeats;
commit;
notify pgrst, 'reload schema';
