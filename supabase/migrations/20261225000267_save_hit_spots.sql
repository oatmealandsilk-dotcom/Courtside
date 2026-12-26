-- 267: "Save a spot" (Dec 25, owner: "You can also reserve a spot for a bit instead of making it private if u inv someone,
-- instead just give them a spot and open it to public to see").
--
-- In plain words: a hit can be out for everyone and still keep a spot for each player its poster invites, for a while.
-- The invited can say "I'm in" at any time; anyone else can take only the spots not being saved. The saving ends after
-- three hours, or an hour before the hit starts if that is sooner (but never less than a quarter of an hour), or when the
-- poster taps "Let anyone take it now". A saved spot whose player says "Can't make it" is anyone's.
--
-- What changes, by name:
--   hit_requests: + saved_until, saved_for (how many invited players are not in yet). The server's alone, as joined_count.
--   save_hit_spots(hit, people), free_hit_spots(hit): new, what the app calls. Once per hit, so a spot is never held on and on.
--   hit_saved_spots(hit): new, how many free spots are being saved now.
--   guard_hit_join: refuses someone not invited when the only free spots are saved.
--   invite_to_hit: also works on a hit that is saving spots, and its alert then says "saved you a spot".
--   peek_hits, share_preview: spots left without the saved ones.
-- The last three are changed where they stand (one expression each), and this stops before changing anything if any of
-- them no longer reads as expected.
-- Undo: supabase/rollback/267_undo.sql. Safe to run more than once.

begin;

do $$
begin
  if to_regprocedure('public.invite_to_hit(uuid, uuid[])') is null or to_regprocedure('public.guard_hit_join()') is null
     or to_regprocedure('public.peek_hits(double precision, double precision, integer)') is null
     or to_regprocedure('public.share_preview(text, text)') is null or to_regclass('public.hit_invites') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'hit_requests' and column_name = 'joined_count') then
    raise exception 'Migration 267 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. what is saved
alter table public.hit_requests add column if not exists saved_until timestamptz;
alter table public.hit_requests add column if not exists saved_for integer not null default 0;

create or replace function public.guard_hit_saving() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.saved_until := null; new.saved_for := 0; return new; end if;
  if auth.uid() is not null and coalesce(current_setting('courtside.hit_system', true), '') <> 'on' then
    new.saved_until := old.saved_until; new.saved_for := old.saved_for;
  end if;
  return new;
end $$;
drop trigger if exists guard_hit_saving on public.hit_requests;
create trigger guard_hit_saving before insert or update on public.hit_requests
  for each row execute function public.guard_hit_saving();

create or replace function public.hit_saved_spots(hit uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when h.saved_until > now() then least(h.saved_for, greatest(h.spots - h.joined_count, 0)) else 0 end
      from public.hit_requests h where h.id = hit), 0)
$$;
revoke all on function public.hit_saved_spots(uuid) from public, anon, authenticated;

-- How many invited players are not in yet, kept as people are invited, join and leave. Someone who joined and then
-- left had their go: their invite goes, and the spot with it.
create or replace function public.count_hit_saved() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  which uuid := coalesce(new.hit_id, old.hit_id);
  before_flag text := coalesce(current_setting('courtside.hit_system', true), '');
begin
  perform 1 from public.hit_requests where id = which and saved_until is not null for update;
  if not found then return null; end if;
  if tg_table_name = 'hit_joins' and tg_op = 'DELETE' then
    delete from public.hit_invites where hit_id = old.hit_id and user_id = old.user_id;
  end if;
  perform set_config('courtside.hit_system', 'on', true);
  update public.hit_requests set saved_for = (
      select count(*)::int from public.hit_invites i where i.hit_id = which
        and not exists (select 1 from public.hit_joins j where j.hit_id = which and j.user_id = i.user_id))
   where id = which;
  perform set_config('courtside.hit_system', before_flag, true);
  return null;
end $$;
revoke all on function public.count_hit_saved() from public, anon, authenticated;
drop trigger if exists count_hit_saved on public.hit_joins;
create trigger count_hit_saved after insert or delete on public.hit_joins for each row execute function public.count_hit_saved();
drop trigger if exists count_hit_saved on public.hit_invites;
create trigger count_hit_saved after insert or delete on public.hit_invites for each row execute function public.count_hit_saved();

-- ------------------------------------------------------------- 2. joining
-- As migration 76, and: a spot saved for someone else is not yours to take. join_hit holds the hit's row, so two people
-- never take the same one.
create or replace function public.guard_hit_join() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  h public.hit_requests;
begin
  if not public.hit_reaches(new.user_id, new.hit_id) then raise exception 'not_invited'; end if;
  select * into h from public.hit_requests where id = new.hit_id;
  if h.saved_until > now()
     and not exists (select 1 from public.hit_invites i where i.hit_id = new.hit_id and i.user_id = new.user_id)
     and h.spots - h.joined_count - public.hit_saved_spots(h.id) <= 0 then
    raise exception 'That hit’s free spot is saved for someone right now.';
  end if;
  return new;
end $$;
revoke all on function public.guard_hit_join() from public, anon, authenticated;

-- ------------------------------------------------------------- 3. the three changed where they stand
do $$
declare
  edits constant text[][] := array[
    ['public.invite_to_hit(uuid, uuid[])', 'if h.audience = ''everyone'' then return added; end if;',
       'if h.audience = ''everyone'' and (h.saved_until is null or h.saved_until <= now()) then return added; end if;'],
    ['public.invite_to_hit(uuid, uuid[])', ''' invited you to hit''',
       'case when h.saved_until > now() then '' saved you a spot'' else '' invited you to hit'' end'],
    ['public.peek_hits(double precision, double precision, integer)', 'greatest(h.spots - h.joined_count, 0) as spots_left',
       'greatest(h.spots - h.joined_count - public.hit_saved_spots(h.id), 0) as spots_left'],
    ['public.peek_hits(double precision, double precision, integer)', 'and h.spots - h.joined_count > 0',
       'and h.spots - h.joined_count - public.hit_saved_spots(h.id) > 0'],
    ['public.share_preview(text, text)', 'greatest(h.spots - joined, 0)',
       'greatest(h.spots - joined - public.hit_saved_spots(h.id), 0)']
  ];
  i int;
  def text;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 267 stopped before changing anything: % changed since it was written.', edits[i][1];
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

-- ------------------------------------------------------------- 4. what the app calls
create or replace function public.save_hit_spots(hit uuid, people uuid[]) returns uuid[]
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  h public.hit_requests;
  took uuid[];
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into h from public.hit_requests where id = hit for update;
  if not found or h.author_id <> me then raise exception 'not_yours'; end if;
  if h.audience <> 'everyone' then raise exception 'not_for_everyone'; end if;
  if h.cancelled or h.starts_at <= now() then raise exception 'That hit is no longer on.'; end if;
  if h.saved_until is not null then raise exception 'already_saved'; end if;
  perform set_config('courtside.hit_system', 'on', true);
  update public.hit_requests
     set saved_until = least(now() + interval '3 hours', greatest(h.starts_at - interval '1 hour', now() + interval '15 minutes'))
   where id = hit;
  perform set_config('courtside.hit_system', 'off', true);
  took := public.invite_to_hit(hit, people);
  -- Nobody could be invited: nothing is saved.
  if cardinality(took) = 0 then
    perform set_config('courtside.hit_system', 'on', true);
    update public.hit_requests set saved_until = null, saved_for = 0 where id = hit;
    perform set_config('courtside.hit_system', 'off', true);
  end if;
  return took;
end $$;
revoke all on function public.save_hit_spots(uuid, uuid[]) from public, anon;
grant execute on function public.save_hit_spots(uuid, uuid[]) to authenticated;

create or replace function public.free_hit_spots(hit uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  perform 1 from public.hit_requests where id = hit and author_id = me for update;
  if not found then raise exception 'not_yours'; end if;
  perform set_config('courtside.hit_system', 'on', true);
  update public.hit_requests set saved_until = now() where id = hit and saved_until > now();
  perform set_config('courtside.hit_system', 'off', true);
end $$;
revoke all on function public.free_hit_spots(uuid) from public, anon;
grant execute on function public.free_hit_spots(uuid) to authenticated;

commit;
