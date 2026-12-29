-- Takes migration 290 (the first day) back out. Paste the whole file into Supabase, SQL Editor, Run. Safe to run twice.
--
-- The matching, the admins' first-day number and the "first post" mark and the day on a kept photo go back to how they were. Two things stay on purpose:
-- answers already given stay on their accounts, and the check keeps allowing them (narrowing it would make those players'
-- profiles impossible to save).

begin;
set local lock_timeout = '5s';

do $$
declare
  was constant text := 'and abs(extract(epoch from (h.starts_at - new.starts_at))) <= 2 * 3600';
  now_is constant text := 'and (abs(extract(epoch from (h.starts_at - new.starts_at))) <= 2 * 3600 or private.anytime_that_day(h.starts_at, new.starts_at))';
  def text := pg_get_functiondef('public.tell_hit_matches_open()'::regprocedure);
begin
  if position('anytime_that_day' in def) > 0 then
    if (length(def) - length(replace(def, now_is, ''))) / length(now_is) <> 1 then
      raise exception 'Undo 290 stopped, and nothing was changed: tell_hit_matches_open reads differently from when this was written.';
    end if;
    execute replace(def, now_is, was);
  end if;
end $$;
do $$
declare
  was constant text := 'new.created_at := now();';
  now_is constant text := $w$-- 290: a photo kept for yourself from the start keeps the day it was taken; everything else is now.
  if tg_table_name = 'posts' then
    if new.archived is not true or new.auto_logged or new.group_id is not null or new.created_at is null
       or new.created_at > now() or new.created_at < now() - interval '3 years'
       or not exists (select 1 from public.profiles p where p.id = new.author_id and new.created_at < p.created_at + interval '20 hours') then new.created_at := now(); end if;
  else new.created_at := now(); end if;$w$;
  def text := pg_get_functiondef('public.stamp_new_row()'::regprocedure);
begin
  if position('-- 290:' in def) > 0 then
    if position(now_is in def) = 0 then
      raise exception 'Undo 290 stopped, and nothing was changed: stamp_new_row reads differently from when this was written.';
    end if;
    execute replace(def, now_is, was);
  end if;
end $$;
drop function if exists private.anytime_that_day(timestamptz, timestamptz);

CREATE OR REPLACE FUNCTION public.first_day_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with people as (
    select p.id, p.created_at, p.first_move from public.profiles p
    where p.created_at >= now() - interval '120 days'
  ), marked as (
    select pe.*,
      (exists (select 1 from public.posts x where x.author_id = pe.id and not x.auto_logged and x.created_at < pe.created_at + interval '1 day')
        or exists (select 1 from public.questions q where q.author_id = pe.id and q.created_at < pe.created_at + interval '1 day')
        or exists (select 1 from public.answers a where a.author_id = pe.id and a.created_at < pe.created_at + interval '1 day')) as moved,
      (exists (select 1 from public.feed_signals f where f.user_id = pe.id
                 and (f.last_seen_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days'
                      or f.first_seen_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days'))
        or exists (select 1 from public.posts x where x.author_id = pe.id and not x.auto_logged and x.created_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days')
        or exists (select 1 from public.answers a where a.author_id = pe.id and a.created_at between pe.created_at + interval '7 days' and pe.created_at + interval '14 days')) as back
    from people pe
  )
  select jsonb_build_object(
    'new30', count(*) filter (where created_at >= now() - interval '30 days'),
    'moved30', count(*) filter (where created_at >= now() - interval '30 days' and moved),
    'cohort', count(*) filter (where created_at <= now() - interval '14 days'),
    'movers', count(*) filter (where created_at <= now() - interval '14 days' and moved),
    'moversBack', count(*) filter (where created_at <= now() - interval '14 days' and moved and back),
    'othersBack', count(*) filter (where created_at <= now() - interval '14 days' and not moved and back),
    'picked', jsonb_build_object(
      'post', count(*) filter (where first_move = 'post'),
      'instant', count(*) filter (where first_move = 'instant'),
      'answer', count(*) filter (where first_move = 'answer'),
      'ask', count(*) filter (where first_move = 'ask'),
      'later', count(*) filter (where first_move = 'later'),
      'invite', count(*) filter (where first_move = 'invite'),
      'follow', count(*) filter (where first_move = 'follow'),
      'find', count(*) filter (where first_move = 'find'))
  ) into out from marked;
  return out;
end $function$
;

CREATE OR REPLACE FUNCTION public.mark_first_post()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- 193: a session that logged itself is never a first post, and never stops the player's own first one being it.
  new.is_first := not new.auto_logged and not exists (select 1 from public.posts p where p.author_id = new.author_id and not p.auto_logged);
  return new;
end $function$
;

commit;

notify pgrst, 'reload schema';
