-- CourtSide · undo for migration 309 (hits that log themselves). The sessions it saved stay in people's logs, as ordinary
-- ones; what was said about each hit and its clock are lost. The app that uses it copes: it asks "How was the hit?" as before.
begin;
do $$
begin
  if to_regprocedure('public.admin_affiliate_points(date)') is not null then
    raise exception 'Undo 278 first (supabase/rollback/278_undo.sql): the affiliate points page reads what this takes away.';
  end if;
end $$;
do $$
declare
  edits constant text[][] := array[
    ['public.invite_first_action(uuid, uuid)', ' and not auto_logged and not hit_auto', ' and not auto_logged'],
    ['public.invite_second_day(uuid, timestamptz)', ' and not auto_logged and not hit_auto', ' and not auto_logged'],
    ['public.first_day_stats()', ' and not s.auto_logged and not s.hit_auto', ' and not s.auto_logged'],
    ['public.respond_session_tag(uuid, boolean, boolean)', '
    if v_m.id is null and v_s.hit_id is not null then
      select * into v_m from public.practice_sessions where user_id = me and hit_id = v_s.hit_id;
    end if;', '']
  ];
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    continue when to_regprocedure(edits[i][1]) is null;
    execute replace(pg_get_functiondef(edits[i][1]::regprocedure), edits[i][2], edits[i][3]);
  end loop;
end $$;
drop trigger if exists hit_session_gone on public.practice_sessions;
drop trigger if exists tell_practice_group on public.practice_sessions;
create trigger tell_practice_group after insert on public.practice_sessions
  for each row execute function public.tell_practice_group();
drop trigger if exists guard_hit_session on public.practice_sessions;
create or replace function public.guard_session_court()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.court_id is distinct from old.court_id and new.court_id is not null then new.court_id := old.court_id; end if;
  elsif new.court_id is not null then
    new.created_at := now();
  end if;
  return new;
end $$;
revoke all on function public.guard_session_court() from public, anon, authenticated;
drop function if exists public.hit_played(uuid, int, date, uuid[], boolean), public.hit_not_played(uuid), public.start_hit_clock(uuid, int),
  public.set_hit_clock(uuid, int), public.drop_hit_clock(uuid), public.my_hit_plays();
drop function if exists private.log_hit_for(public.hit_requests, uuid, boolean, int, date, timestamptz, timestamptz, text), private.first_name(uuid),
  private.hit_play_row(public.hit_requests, uuid), private.hit_mate(uuid, uuid), private.hit_mate_back(uuid, uuid), private.hit_finished(uuid), private.in_hit(uuid, uuid), private.hit_from(timestamptz), private.hit_until(timestamptz),
  private.guard_hit_session(), private.hit_session_gone();
drop table if exists public.hit_clocks, public.hit_plays;
alter table public.practice_sessions drop column if exists hit_auto, drop column if exists hit_id;
commit;
notify pgrst, 'reload schema';
