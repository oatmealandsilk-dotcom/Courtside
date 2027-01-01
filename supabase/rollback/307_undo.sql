-- Undo 307: "When are you free?" is gone, and the times people saved with it. Rings that are on stay on till their time.
-- The app hides the page by itself on a database without it.
begin;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'courtside-free-times';
  end if;
end $$;
drop trigger if exists tell_who_is_free on public.hit_requests;
drop trigger if exists tell_who_is_free_on_open on public.hit_requests;
drop function if exists public.tell_who_is_free();
drop function if exists public.set_free_times(integer[], boolean, text, integer);
drop function if exists public.my_free_times();
drop function if exists public.light_free_times(timestamptz);
drop function if exists private.set_ring_quietly(uuid, timestamptz);
drop function if exists private.ring_until(uuid);
drop function if exists private.free_now(public.free_times, timestamptz);
drop function if exists private.free_part(integer);
drop table if exists public.free_times;
commit;
notify pgrst, 'reload schema';
