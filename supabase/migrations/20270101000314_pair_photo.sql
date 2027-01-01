-- 314: one photo for two doubles partners on the head to head (Jan 1, 2027, Robert: "you and your friend can choose to
-- upload a group photo instead of a single one if it's a doubles").
-- NOT APPLIED when written. Needs 312, and runs after it. Until it runs, a pair photo is kept on the phone that picked it.
--
-- In plain words:
--   * Two players have at most one photo of the two of them. Either can pick it, from their own bank, and the newest pick
--     stands. Either can take it off; the photo itself stays in its owner's bank.
--   * Who sees it: whoever picked it. Their partner, once the two have a match together that both confirmed (a doubles match
--     where one tagged the other as partner and they said yes), so a stranger can't put a photo in front of anyone. Other
--     players, once that is so, only when they could be shown BOTH players' match photos (match_photo_shown_to_me: a
--     confirmed match against them, nobody blocked or suspended, never an adult and a teen who don't follow each other).
--   * A photo an admin has hidden shows to nobody but its owner. Admins find pair photos among the owner's others, even
--     in a bank that is off (photo_bank_of is replaced for that and nothing else: if 312's was changed since, copy it here).
--   * At most 200 a person. Deleting the photo, or either account, takes the row with it.
-- If 312 is ever run again, run this again after it. Nobody reads or writes the table by hand. Safe to run more than once. Undo: supabase/rollback/314_undo.sql.

begin;

do $$
begin
  if to_regclass('public.photo_bank') is null or to_regprocedure('public.match_photo_shown_to_me(uuid)') is null
     or to_regprocedure('public.photo_bank_shown_to_me(uuid)') is null or to_regprocedure('public.bank_friends(uuid,uuid)') is null
     or to_regclass('public.session_tags') is null then
    raise exception 'Migration 314 stopped before changing anything: run 312 first.';
  end if;
end $$;

create table if not exists public.pair_photos (
  -- The two players, the lower id first, so a pair is one row whoever asks.
  a          uuid not null references public.profiles (id) on delete cascade,
  b          uuid not null references public.profiles (id) on delete cascade,
  picked_by  uuid not null references public.profiles (id) on delete cascade,
  photo_id   uuid not null references public.photo_bank (id) on delete cascade,
  focus_x    real not null default 0.5 check (focus_x between 0 and 1),
  focus_y    real not null default 0.35 check (focus_y between 0 and 1),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b),
  check (picked_by in (a, b))
);
create index if not exists pair_photos_photo_idx on public.pair_photos (photo_id);
create index if not exists pair_photos_by_idx on public.pair_photos (picked_by);
create index if not exists pair_photos_b_idx on public.pair_photos (b);
alter table public.pair_photos enable row level security;
revoke all on public.pair_photos from public, anon, authenticated;

-- Whether two players have been doubles partners in a match both confirmed.
create or replace function public.confirmed_partners(p_one uuid, p_two uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.session_tags t join public.practice_sessions s on s.id = t.session_id and s.user_id = t.tagger_id
    where ((t.tagger_id = p_one and t.tagged_id = p_two) or (t.tagger_id = p_two and t.tagged_id = p_one))
      and t.role = 'partner' and t.status = 'accepted' and not t.tagger_dropped and s.kind = 'match');
$$;
revoke all on function public.confirmed_partners(uuid, uuid) from public, anon, authenticated;

-- Whether the person asking may see this pair's photo.
create or replace function public.pair_photo_shown_to_me(p_one uuid, p_two uuid, p_by uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return false; end if;
  if me = p_by or public.is_admin() then return true; end if;
  if not public.confirmed_partners(p_one, p_two) then return false; end if;
  if exists (select 1 from public.profiles p where p.id in (me, p_one, p_two) and p.suspended_at is not null) then return false; end if;
  -- Partners who have blocked each other since: it is nobody's any more but its owner's.
  if public.is_blocked_between(p_one, p_two) then return false; end if;
  if me in (p_one, p_two) then
    return coalesce(public.same_age_band(p_one, p_two), false) or public.bank_friends(p_one, p_two);
  end if;
  return public.match_photo_shown_to_me(p_one) and public.match_photo_shown_to_me(p_two);
end $$;
revoke all on function public.pair_photo_shown_to_me(uuid, uuid, uuid) from public, anon, authenticated;

-- Two players' photo together, or nothing (never why).
create or replace function public.pair_photo(p_one uuid, p_two uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', b.id, 'path', b.path, 'w', b.w, 'h', b.h, 'focus_x', pp.focus_x, 'focus_y', pp.focus_y, 'by', pp.picked_by)
  from public.pair_photos pp join public.photo_bank b on b.id = pp.photo_id
  where pp.a = least(p_one, p_two) and pp.b = greatest(p_one, p_two)
    and (b.hidden_at is null or b.user_id = auth.uid())
    and public.pair_photo_shown_to_me(pp.a, pp.b, pp.picked_by);
$$;
revoke all on function public.pair_photo(uuid, uuid) from public, anon;
grant execute on function public.pair_photo(uuid, uuid) to authenticated;

-- Picks one of your own photos for you and a partner, in place of the last. Null takes it off, whoever picked it.
create or replace function public.set_pair_photo(p_partner uuid, p_id uuid, p_x real default 0.5, p_y real default 0.35)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if p_partner is null or p_partner = me then raise exception 'pick a partner'; end if;
  if p_id is null then
    delete from public.pair_photos where a = least(me, p_partner) and b = greatest(me, p_partner);
    return;
  end if;
  if public.i_am_suspended() then raise exception 'suspended'; end if;
  if public.is_blocked_between(me, p_partner) or not exists (select 1 from public.profiles where id = p_partner) then raise exception 'not available'; end if;
  if not exists (select 1 from public.photo_bank where id = p_id and user_id = me) then raise exception 'photo not found'; end if;
  -- One at a time for one person, so the limit holds.
  perform pg_advisory_xact_lock(hashtextextended('pair_photos:' || me::text, 0));
  if (select count(*) from public.pair_photos where picked_by = me and not (a = least(me, p_partner) and b = greatest(me, p_partner))) >= 200 then
    raise exception 'too many pair photos';
  end if;
  insert into public.pair_photos (a, b, picked_by, photo_id, focus_x, focus_y)
  values (least(me, p_partner), greatest(me, p_partner), me, p_id, least(1, greatest(0, coalesce(p_x, 0.5))), least(1, greatest(0, coalesce(p_y, 0.35))))
  on conflict (a, b) do update set picked_by = excluded.picked_by, photo_id = excluded.photo_id, focus_x = excluded.focus_x, focus_y = excluded.focus_y, created_at = now();
end $$;
revoke all on function public.set_pair_photo(uuid, uuid, real, real) from public, anon;
grant execute on function public.set_pair_photo(uuid, uuid, real, real) to authenticated;

-- The file itself, by its address (the photo, not its small copy).
create or replace function public.pair_file_shown_to_me(object_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.photo_bank b join public.pair_photos pp on pp.photo_id = b.id
                 where b.path = object_name and b.hidden_at is null and public.pair_photo_shown_to_me(pp.a, pp.b, pp.picked_by));
$$;
revoke all on function public.pair_file_shown_to_me(text) from public, anon;
grant execute on function public.pair_file_shown_to_me(text) to authenticated;
drop policy if exists "pairs open their photo" on storage.objects;
create policy "pairs open their photo" on storage.objects for select to authenticated
  using (bucket_id = 'photo-bank' and public.pair_file_shown_to_me(name));

-- 312's, with one more kind of photo an admin can find.
create or replace function public.photo_bank_of(p_user uuid)
returns table (id uuid, path text, w integer, h integer, focus_x real, focus_y real, hidden boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  -- (An admin finds the match photo of a bank that is off here too, as others can still be shown it.)
  if public.photo_bank_shown_to_me(p_user) is not true and public.is_admin() is not true then return; end if;
  return query
    select b.id, b.path, b.w, b.h, b.focus_x, b.focus_y, b.hidden_at is not null
    from public.photo_bank b
    where b.user_id = p_user and (b.hidden_at is null or public.is_admin())
      and (b.is_match or exists (select 1 from public.pair_photos pp where pp.photo_id = b.id) or public.photo_bank_shown_to_me(p_user))
    order by b.created_at desc limit 300;
end $$;
revoke all on function public.photo_bank_of(uuid) from public, anon;
grant execute on function public.photo_bank_of(uuid) to authenticated;

commit;
