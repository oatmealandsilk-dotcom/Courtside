-- Undo 277: no hit repeats any more. Every hit already up stays up, as a one-time hit.
-- If migration 285 (the Dec 29 sweep) is in, undo it first.
begin;
do $$
begin
  if to_regprocedure('private.hit_when(timestamptz, jsonb, uuid)') is not null then
    raise exception 'Undo of 277 stopped before changing anything: migration 285 (the Dec 29 sweep) uses it. Run supabase/rollback/285_undo.sql first.';
  end if;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'courtside-repeat-hits';
  end if;
end $$;
drop function if exists public.post_repeat_hits(timestamptz);
drop function if exists public.repeat_hit(uuid, integer, text);
drop function if exists public.stop_repeating(uuid);
drop function if exists public.stop_repeat(uuid);
drop function if exists public.my_repeats();
do $$
declare f text;
begin
  execute replace(pg_get_functiondef('public.hit_when(timestamptz, jsonb)'::regprocedure), 'when d > today + 6 then to_char(d, ''FMDay, Mon FMDD'') ', '');
  execute replace(pg_get_functiondef('public.invite_to_hit(uuid, uuid[])'::regprocedure), 'continue when coalesce(current_setting(''courtside.quiet_invites'', true), '''') = ''on''; ', '');
  execute replace(pg_get_functiondef('public.send_hit_invite_nudges(timestamptz, boolean)'::regprocedure), 'and not (h.auto_posted and h.repeat_days is not distinct from 1) ', '');
  foreach f in array array['public.invite_second_day(uuid, timestamptz)'] loop
    execute replace(pg_get_functiondef(f::regprocedure), ' and not auto_posted', '');
  end loop;
end $$;
drop trigger if exists tell_hit_matches on public.hit_requests;
create trigger tell_hit_matches after insert on public.hit_requests
  for each row when (new.audience = 'everyone') execute function public.tell_hit_matches_open();
drop trigger if exists tell_map_about_hit on public.hit_requests;
create trigger tell_map_about_hit after insert on public.hit_requests
  for each row when (new.audience = 'everyone') execute function public.tell_map_about_hit();
-- 281's (hit names), if it is still in: it reads repeat_id, and without that column no hit could be scheduled.
drop trigger if exists name_next_hit on public.hit_requests;
drop function if exists public.name_next_hit();
drop trigger if exists guard_hit_repeat on public.hit_requests;
drop function if exists public.guard_hit_repeat();
alter table public.hit_requests drop column if exists repeat_id;
alter table public.hit_requests drop column if exists repeat_days;
alter table public.hit_requests drop column if exists auto_posted;
drop table if exists public.hit_repeats;
commit;
notify pgrst, 'reload schema';
