-- CourtSide · migration 270: a short note while you're up to hit.
--
-- NOT APPLIED — needs the owner's OK. Run it in the Supabase SQL editor as one piece: if the check below fails, nothing
-- changes. Safe to run more than once. Undo: supabase/rollback/270_undo.sql.
--
-- Why (Dec 27, owner: "Maybe on the free to hit thing like Instagram we can add a short note"): 40 characters shown by
-- your face in the Up to hit row ("After 6, anyone 3.5?"), gone when you are no longer up.
--
-- What it does:
--   * user_state gets the note, until when it lasts and whether players in your town may read it. Your own settings row:
--     nobody else can read it directly.
--   * set_hit_note(words): saves yours, only while you are up to hit (your ring, or the button on the map). It lasts until
--     that ends. Empty takes it off. Words that break the rules are refused, as in a bio ('blocked_words').
--   * hit_notes(ids): the notes you may read, at most 200 people per ask. You always get your own. Anyone else's only while
--     they are still up, never across a block or for or to a suspended account, and only when
--       (a) they follow each other with you and the map may show them to you (map_pair_ok, with its teen rules), or
--       (b) you are both known adults, their ring is on their profile, and it was on when they wrote the note: a note written
--           for friends alone never reaches the town because a ring went on later.
--   * Signed out: neither can be called.
--
-- The app works before and after: until this runs, nobody is offered a note.
begin;

do $$
begin
  if to_regprocedure('public.map_pair_ok(uuid, uuid, text)') is null
     or to_regprocedure('public.follow_each_other(uuid, uuid)') is null
     or to_regprocedure('public.known_adult(uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null
     or to_regprocedure('public.words_block()') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'open_to_hit_until')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'last_seen' and column_name = 'until') then
    raise exception 'Migration 270 stopped before changing anything: it needs 78, 105, 117 and 189 first.';
  end if;
end $$;

alter table public.user_state add column if not exists hit_note text;
alter table public.user_state add column if not exists hit_note_until timestamptz;
alter table public.user_state add column if not exists hit_note_town boolean not null default false;
alter table public.user_state drop constraint if exists user_state_hit_note_check;
alter table public.user_state add constraint user_state_hit_note_check check (hit_note is null or char_length(hit_note) between 1 and 40);

-- Checked on the row itself, so no other way of writing it gets round the words.
drop trigger if exists words_block_hit_note on public.user_state;
create trigger words_block_hit_note before insert or update of hit_note on public.user_state
  for each row execute function public.words_block('hit_note');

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

notify pgrst, 'reload schema';

commit;
