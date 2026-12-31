-- CourtSide · migration 271: a note while you're up to hit reaches only who the screen says.
--
-- APPLIED live Dec 27, 2026, on the owner's OK. Run it in the Supabase SQL editor as one piece: if the check below fails,
-- nothing changes. Safe to run more than once. Undo: supabase/rollback/271_undo.sql.
--
-- What it changes in 270:
--   * hit_notes(ids): a town note is read only by adults in that town, by the same rule as players_in_town (190). Friends
--     who follow each other read it as before.
--   * set_hit_note(words): a note counts as a town note only when your profile names a town, as the sheet says. The same
--     words saved again within a day of ending never reach more people than they did.
--   * keep_hit_note(), new: you are up for longer now, so your note is too. It takes no words: one that ended or was taken
--     off stays gone. Returns the note that is still up, or null. Signed out: cannot be called.
--
-- Apps from before this keep working. The new app, on a database without this, lets the note end when it was first going to.
begin;

do $$
begin
  if to_regprocedure('public.hit_notes(uuid[])') is null
     or to_regprocedure('public.set_hit_note(text)') is null
     or to_regprocedure('public.players_in_town()') is null
     or to_regprocedure('public.km_between(double precision, double precision, double precision, double precision)') is null then
    raise exception 'Migration 271 stopped before changing anything: migrations 190 and 270 have to run first.';
  end if;
end $$;

-- As players_in_town (190) decides it: the towns' centres within 30 miles, else the same town name. For the server only.
create or replace function public.hit_note_same_town(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when x.city_lat is not null and x.city_lng is not null and y.city_lat is not null and y.city_lng is not null
        then public.km_between(x.city_lat, x.city_lng, y.city_lat, y.city_lng) <= 48.28
      else btrim(split_part(coalesce(x.location, ''), ',', 1)) <> ''
        and lower(btrim(split_part(coalesce(x.location, ''), ',', 1))) = lower(btrim(split_part(coalesce(y.location, ''), ',', 1)))
    end
    from public.profiles x cross join public.profiles y where x.id = a and y.id = b), false)
$$;
revoke all on function public.hit_note_same_town(uuid, uuid) from public, anon, authenticated;

create or replace function public.set_hit_note(words text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  note text := nullif(left(btrim(regexp_replace(coalesce(words, ''), '\s+', ' ', 'g')), 40), '');
  ring timestamptz;
  own_ring timestamptz;
  pin timestamptz;
  ends timestamptz;
  town text;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if note is null then
    update public.user_state set hit_note = null, hit_note_until = null, hit_note_town = false where user_id = me;
    return null;
  end if;
  if exists (select 1 from public.profiles where id = me and suspended_at is not null) then raise exception 'suspended'; end if;
  select open_to_hit_until, btrim(split_part(coalesce(location, ''), ',', 1)) into ring, town from public.profiles where id = me;
  select open_to_hit_until into own_ring from public.user_state where user_id = me;
  select until into pin from public.last_seen where user_id = me;
  ends := greatest(ring, own_ring, pin);
  if ends is null or ends <= now() then raise exception 'not_up'; end if;
  insert into public.user_state (user_id, hit_note, hit_note_until, hit_note_town)
    values (me, btrim(note), ends, coalesce(ring > now() and town <> '', false))
    on conflict (user_id) do update set hit_note = excluded.hit_note, hit_note_until = excluded.hit_note_until,
      -- The same words again: still up, who may read them stays; ended within the last day (an app from before 271 sends
      -- what it still holds), never more people than before.
      hit_note_town = case
        when user_state.hit_note = excluded.hit_note and user_state.hit_note_until > now() then user_state.hit_note_town
        when user_state.hit_note = excluded.hit_note and user_state.hit_note_until > now() - interval '1 day' then user_state.hit_note_town and excluded.hit_note_town
        else excluded.hit_note_town end;
  return btrim(note);
end $$;
revoke all on function public.set_hit_note(text) from public, anon, authenticated;
grant execute on function public.set_hit_note(text) to authenticated;

create or replace function public.keep_hit_note() returns text
language sql volatile security definer set search_path = public as $$
  update public.user_state us
  set hit_note_until = up.ends
  from (
    select p.id, greatest(p.open_to_hit_until, s.open_to_hit_until, l.until) as ends
    from public.profiles p
    left join public.user_state s on s.user_id = p.id
    left join public.last_seen l on l.user_id = p.id
    where p.id = auth.uid() and p.suspended_at is null
  ) up
  where us.user_id = up.id and us.hit_note is not null and us.hit_note_until > now() and up.ends > now()
  returning us.hit_note
$$;
revoke all on function public.keep_hit_note() from public, anon, authenticated;
grant execute on function public.keep_hit_note() to authenticated;

create or replace function public.hit_notes(ids uuid[]) returns table (user_id uuid, note text)
language sql stable security definer set search_path = public as $$
  select us.user_id, us.hit_note
  from public.user_state us
  join public.profiles p on p.id = us.user_id
  left join public.last_seen s on s.user_id = us.user_id
  where auth.uid() is not null
    and us.user_id = any ((ids)[1:200])
    and us.hit_note is not null
    and us.hit_note_until > now()
    and greatest(p.open_to_hit_until, us.open_to_hit_until, s.until) > now()
    and (us.user_id = auth.uid()
      or (not public.is_blocked_between(auth.uid(), us.user_id)
        and not exists (select 1 from public.profiles x where x.id in (auth.uid(), us.user_id) and x.suspended_at is not null)
        and ((public.follow_each_other(auth.uid(), us.user_id)
              and s.visibility <> 'none' and s.until > now()
              and public.map_pair_ok(auth.uid(), us.user_id, s.visibility))
          or (us.hit_note_town and p.open_to_hit_until > now()
              and public.known_adult(auth.uid()) and public.known_adult(us.user_id)
              and public.hit_note_same_town(auth.uid(), us.user_id)))))
$$;
revoke all on function public.hit_notes(uuid[]) from public, anon, authenticated;
grant execute on function public.hit_notes(uuid[]) to authenticated;

notify pgrst, 'reload schema';

commit;
