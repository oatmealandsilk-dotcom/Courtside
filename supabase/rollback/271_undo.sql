-- Undoes migration 271: set_hit_note and hit_notes are 270's again (a town note has no town check). Notes stay as they are.
begin;
drop function if exists public.keep_hit_note();

create or replace function public.set_hit_note(words text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  note text := nullif(left(btrim(regexp_replace(coalesce(words, ''), '\s+', ' ', 'g')), 40), '');
  ring timestamptz;
  own_ring timestamptz;
  pin timestamptz;
  ends timestamptz;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if note is null then
    update public.user_state set hit_note = null, hit_note_until = null, hit_note_town = false where user_id = me;
    return null;
  end if;
  if exists (select 1 from public.profiles where id = me and suspended_at is not null) then raise exception 'suspended'; end if;
  select open_to_hit_until into ring from public.profiles where id = me;
  select open_to_hit_until into own_ring from public.user_state where user_id = me;
  select until into pin from public.last_seen where user_id = me;
  ends := greatest(ring, own_ring, pin);
  if ends is null or ends <= now() then raise exception 'not_up'; end if;
  insert into public.user_state (user_id, hit_note, hit_note_until, hit_note_town)
    values (me, btrim(note), ends, coalesce(ring > now(), false))
    on conflict (user_id) do update set hit_note = excluded.hit_note, hit_note_until = excluded.hit_note_until, 
      -- The same words saved again (you are up for longer now) keep who may read them: a note for friends never widens.
      hit_note_town = case when user_state.hit_note = excluded.hit_note and user_state.hit_note_until > now()
        then user_state.hit_note_town else excluded.hit_note_town end;
  return btrim(note);
end $$;
revoke all on function public.set_hit_note(text) from public, anon, authenticated;
grant execute on function public.set_hit_note(text) to authenticated;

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
              and public.known_adult(auth.uid()) and public.known_adult(us.user_id)))))
$$;
revoke all on function public.hit_notes(uuid[]) from public, anon, authenticated;
grant execute on function public.hit_notes(uuid[]) to authenticated;

drop function if exists public.hit_note_same_town(uuid, uuid);

notify pgrst, 'reload schema';
commit;
