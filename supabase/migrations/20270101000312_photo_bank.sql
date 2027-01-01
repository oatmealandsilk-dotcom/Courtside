-- 312: a photo bank for every player (Jan 1, 2027, owner: "There should be a way to add photos to your bank").
-- NOT APPLIED when written. Until it runs the app offers only the photos in your own posts, and keeps nothing else.
--
-- In plain words (who sees a bank: owner, Dec 31, 2026: "it's everyone on default but they can turn it off very easily"):
--   * A PRIVATE shelf, "photo-bank". Each photo is kept at "<its owner>/<name>.jpg" and opens only through a link the server
--     hands out for an hour, to someone allowed to see it. JPEGs only, as the phone always draws a photo afresh before it
--     goes up, which leaves behind where it was taken.
--   * One switch for the whole bank. ON: every signed-in player who can see the owner's posts sees it on their profile (a
--     private account's: its followers), never anyone blocked either way, and never a suspended account's. The bank of
--     someone not known to be an adult is shown, when they switch it on, only to others of their age group and to friends
--     who follow each other with them. OFF: only its owner.
--   * It starts ON for a known adult and OFF for anyone else. What it is when the first photo goes in is kept from then on,
--     with the owner's age group at the time. Once that changes (a birthday added, or 18 reached), a bank that is on is
--     shown only to friends who follow each other with its owner, until they turn it on again: a birthday never opens one.
--   * One photo can be marked as the owner's match photo: their half of the head to head picture. Whether the
--     switch is on or off, that one can be opened by someone they have a confirmed match with a score against (head_to_head), and not by
--     an adult and a teen who don't follow each other.
--   * Admins see what others could be shown, and can hide one photo from everyone but its owner (admin_hide_bank_photo).
--     Hidden, or the bank switched off: no new link is given; one already given lasts until it runs out (an hour for those the app asks for).
--   * At most 300 photos each, 100 new ones a day (each is two files: the photo, and a small copy for the grid), and none
--     while an account is suspended.
--   * Nobody can change a row by hand: marking goes through set_match_photo, the switch through set_photo_bank_open.
-- Deleting an account takes the rows with it; the files go in the delete-account function (deploy that with this).
-- Changes nothing that exists. Safe to run more than once. Undo: supabase/rollback/312_undo.sql.

begin;

do $$
begin
  if to_regprocedure('public.head_to_head(uuid)') is null or to_regprocedure('public.same_age_band(uuid,uuid)') is null
     or to_regprocedure('public.i_am_suspended()') is null or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null
     or to_regprocedure('public.known_adult(uuid)') is null or to_regprocedure('public.can_view(uuid)') is null
     or to_regclass('public.user_state') is null then
    raise exception 'Migration 312 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the photos
create table if not exists public.photo_bank (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path       text not null unique,
  w          integer not null check (w between 1 and 20000),
  h          integer not null check (h between 1 and 20000),
  -- The point of the photo to keep in sight when it is cut to a tall half: 0 to 1 from its top left.
  focus_x    real not null default 0.5 check (focus_x between 0 and 1),
  focus_y    real not null default 0.35 check (focus_y between 0 and 1),
  is_match   boolean not null default false,
  -- Taken out of everyone else's sight by an admin.
  hidden_at  timestamptz,
  created_at timestamptz not null default now(),
  -- Only ever a file in the owner's own folder.
  constraint photo_bank_own_folder check (path ~ ('^' || user_id::text || '/[A-Za-z0-9_-]{1,80}\.jpg$'))
);
create index if not exists photo_bank_owner_idx on public.photo_bank (user_id, created_at desc);
create unique index if not exists photo_bank_one_match_idx on public.photo_bank (user_id) where is_match;

alter table public.photo_bank enable row level security;
revoke all on public.photo_bank from public, anon, authenticated;
grant select, delete on public.photo_bank to authenticated;
grant insert (path, w, h) on public.photo_bank to authenticated;

drop policy if exists "owners see their bank" on public.photo_bank;
create policy "owners see their bank" on public.photo_bank for select to authenticated using (user_id = auth.uid());
drop policy if exists "owners add to their bank" on public.photo_bank;
create policy "owners add to their bank" on public.photo_bank for insert to authenticated
  with check (user_id = auth.uid() and not is_match and not public.i_am_suspended());
drop policy if exists "owners take from their bank" on public.photo_bank;
create policy "owners take from their bank" on public.photo_bank for delete to authenticated using (user_id = auth.uid());

-- The switch. No row: not chosen, and no photo added yet.
create table if not exists public.photo_bank_open (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  open    boolean not null,
  -- The owner's age group when this was last set; none without a birthday.
  as_age  text
);
alter table public.photo_bank_open enable row level security;
revoke all on public.photo_bank_open from public, anon, authenticated;

-- Someone's age group, or none.
create or replace function public.bank_age(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select s.age_group from public.user_state s where s.user_id = p_user;
$$;
revoke all on function public.bank_age(uuid) from public, anon, authenticated;

-- 300 at most, counted row by row, so one big insert can't pass it either.
create or replace function public.guard_photo_bank()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- One at a time for one person, so two at once can't both take the last place.
  perform pg_advisory_xact_lock(hashtextextended('photo_bank:' || new.user_id::text, 0));
  if (select count(*) from public.photo_bank where user_id = new.user_id) >= 300 then
    raise exception 'photo bank is full';
  end if;
  -- The switch stays as it was when the first photo went in.
  insert into public.photo_bank_open (user_id, open, as_age) values (new.user_id, public.known_adult(new.user_id), public.bank_age(new.user_id)) on conflict (user_id) do nothing;
  return new;
end $$;
revoke all on function public.guard_photo_bank() from public, anon, authenticated;
drop trigger if exists guard_photo_bank on public.photo_bank;
create trigger guard_photo_bank before insert on public.photo_bank for each row execute function public.guard_photo_bank();

-- ------------------------------------------------------------------ 2. who else may see what
-- Your own switch, as it is now. friends_only: your age group has changed since it was set (see the top).
create or replace function public.my_photo_bank_open()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('open', o.open, 'friends_only', o.as_age is distinct from public.bank_age(o.user_id))
     from public.photo_bank_open o where o.user_id = auth.uid()),
    jsonb_build_object('open', public.known_adult(auth.uid()), 'friends_only', false));
$$;
revoke all on function public.my_photo_bank_open() from public, anon;
grant execute on function public.my_photo_bank_open() to authenticated;

create or replace function public.set_photo_bank_open(p_open boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into public.photo_bank_open (user_id, open, as_age) values (auth.uid(), coalesce(p_open, false), public.bank_age(auth.uid()))
  on conflict (user_id) do update set open = excluded.open, as_age = excluded.as_age;
end $$;
revoke all on function public.set_photo_bank_open(boolean) from public, anon;
grant execute on function public.set_photo_bank_open(boolean) to authenticated;

-- Whether two people follow each other.
create or replace function public.bank_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.follows f where f.follower_id = a and f.following_id = b)
     and exists (select 1 from public.follows f where f.follower_id = b and f.following_id = a);
$$;
revoke all on function public.bank_friends(uuid, uuid) from public, anon, authenticated;

-- Whether the person asking may see this player's whole bank.
create or replace function public.photo_bank_shown_to_me(p_owner uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null or p_owner is null or me = p_owner then return false; end if;
  if not exists (select 1 from public.photo_bank_open o where o.user_id = p_owner and o.open) then return false; end if;
  if public.is_admin() then return true; end if;
  if exists (select 1 from public.profiles p where p.id in (me, p_owner) and p.suspended_at is not null) then return false; end if;
  if public.is_blocked_between(me, p_owner) or public.can_view(p_owner) is not true then return false; end if;
  if public.bank_friends(me, p_owner) then return true; end if;
  if exists (select 1 from public.photo_bank_open o where o.user_id = p_owner and o.as_age is distinct from public.bank_age(p_owner)) then return false; end if;
  return coalesce(public.known_adult(p_owner), false) or coalesce(public.same_age_band(me, p_owner), false);
end $$;
revoke all on function public.photo_bank_shown_to_me(uuid) from public, anon, authenticated;

-- Whether they may see this player's match photo, the rest of the bank being theirs to see or not.
create or replace function public.match_photo_shown_to_me(p_owner uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  record jsonb;
begin
  if me is null or p_owner is null or me = p_owner then return false; end if;
  if public.is_admin() then return true; end if;
  if exists (select 1 from public.profiles p where p.id in (me, p_owner) and p.suspended_at is not null) then return false; end if;
  if public.is_blocked_between(me, p_owner) then return false; end if;
  if public.same_age_band(me, p_owner) is not true and not public.bank_friends(me, p_owner) then return false; end if;
  record := public.head_to_head(p_owner);
  return coalesce((record->>'wins')::int, 0) + coalesce((record->>'losses')::int, 0) > 0;
end $$;
revoke all on function public.match_photo_shown_to_me(uuid) from public, anon, authenticated;

-- The same for a file, by its address: a photo or its small copy in a bank you may see, else the one photo its owner marked.
create or replace function public.bank_file_shown_to_me(object_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.photo_bank b
                 where b.path in (object_name, regexp_replace(object_name, '-s\.jpg$', '.jpg'))
                   and (b.hidden_at is null or public.is_admin())
                   and (public.photo_bank_shown_to_me(b.user_id)
                        or (b.is_match and b.path = object_name and public.match_photo_shown_to_me(b.user_id))));
$$;
revoke all on function public.bank_file_shown_to_me(text) from public, anon;
grant execute on function public.bank_file_shown_to_me(text) to authenticated;

-- Another player's bank, newest first: nothing when it isn't yours to see (never why).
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
      and (b.is_match or public.photo_bank_shown_to_me(p_user))
    order by b.created_at desc limit 300;
end $$;
revoke all on function public.photo_bank_of(uuid) from public, anon;
grant execute on function public.photo_bank_of(uuid) to authenticated;

-- Another player's match photo, or nothing.
create or replace function public.match_photo(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('path', b.path, 'w', b.w, 'h', b.h, 'focus_x', b.focus_x, 'focus_y', b.focus_y)
  from public.photo_bank b
  where b.user_id = p_user and b.is_match and b.hidden_at is null
    and (public.photo_bank_shown_to_me(p_user) or public.match_photo_shown_to_me(p_user));
$$;
revoke all on function public.match_photo(uuid) from public, anon;
grant execute on function public.match_photo(uuid) to authenticated;

-- Marks one of your own photos as your match photo, in place of the last one. Null: none of them.
create or replace function public.set_match_photo(p_id uuid, p_x real default 0.5, p_y real default 0.35)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if p_id is not null then
    if public.i_am_suspended() then raise exception 'suspended'; end if;
    if not exists (select 1 from public.photo_bank where id = p_id and user_id = me) then raise exception 'photo not found'; end if;
  end if;
  update public.photo_bank set is_match = false where user_id = me and is_match and id is distinct from p_id;
  if p_id is not null then
    update public.photo_bank
       set is_match = true, focus_x = least(1, greatest(0, coalesce(p_x, 0.5))), focus_y = least(1, greatest(0, coalesce(p_y, 0.35)))
     where id = p_id and user_id = me;
  end if;
end $$;
revoke all on function public.set_match_photo(uuid, real, real) from public, anon;
grant execute on function public.set_match_photo(uuid, real, real) to authenticated;

-- An admin takes one photo out of everyone else's sight, after a report, or puts it back. It stays in its owner's bank.
create or replace function public.admin_hide_bank_photo(p_id uuid, p_hide boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.photo_bank set hidden_at = case when coalesce(p_hide, true) then coalesce(hidden_at, now()) end where id = p_id;
  if not found then raise exception 'photo not found'; end if;
end $$;
revoke all on function public.admin_hide_bank_photo(uuid, boolean) from public, anon;
grant execute on function public.admin_hide_bank_photo(uuid, boolean) to authenticated;

-- ------------------------------------------------------------------ 3. the private shelf
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photo-bank', 'photo-bank', false, 10485760, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Whether you still have room: 300 photos in all, 100 of them from the last day, two files each.
create or replace function public.photo_bank_has_room()
returns boolean language sql stable security definer set search_path = public, storage as $$
  select auth.uid() is not null and count(*) < 600 and count(*) filter (where o.created_at > now() - interval '1 day') < 200
  from storage.objects o where o.bucket_id = 'photo-bank' and o.name like auth.uid()::text || '/%';
$$;
revoke all on function public.photo_bank_has_room() from public, anon;
grant execute on function public.photo_bank_has_room() to authenticated;

drop policy if exists "owners open their bank" on storage.objects;
create policy "owners open their bank" on storage.objects for select to authenticated
  using (bucket_id = 'photo-bank' and (split_part(name, '/', 1) = auth.uid()::text or public.bank_file_shown_to_me(name)));
drop policy if exists "owners fill their bank" on storage.objects;
create policy "owners fill their bank" on storage.objects for insert to authenticated
  with check (bucket_id = 'photo-bank' and name ~ ('^' || auth.uid()::text || '/[A-Za-z0-9_-]{1,80}\.jpg$')
              and not public.i_am_suspended() and public.photo_bank_has_room());
drop policy if exists "owners empty their bank" on storage.objects;
create policy "owners empty their bank" on storage.objects for delete to authenticated
  using (bucket_id = 'photo-bank' and split_part(name, '/', 1) = auth.uid()::text);

commit;
