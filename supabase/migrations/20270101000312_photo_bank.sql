-- 312: a photo bank for every player (Jan 1, 2027, owner: "There should be a way to add photos to your bank").
-- NOT APPLIED when written. Until it runs the app offers only the photos in your own posts, and keeps nothing else.
--
-- In plain words:
--   * A PRIVATE shelf, "photo-bank". Each photo is kept at "<its owner>/<name>.jpg" and only its owner can open it, through
--     a link the server hands out for an hour. JPEGs only, as the phone always draws a photo afresh before it goes up,
--     which leaves behind where it was taken.
--   * One of them can be marked as the owner's match photo: their half of the head to head picture. That one photo, and no
--     other, can also be opened by someone they have a confirmed match with a score against (head_to_head, so never anyone
--     blocked either way), and not by an adult and a teen who don't follow each other. Admins can open it too, and
--     unmark it (admin_unmark_match_photo), as it is shown to others. Unmarked, no new link to it is given to anyone else;
--     a link already given lasts until it runs out, or until the photo is deleted.
--   * At most 300 photos each, 100 new ones a day (each is two files: the photo, and a small copy for the grid, which only
--     its owner can open), and none while an account is suspended.
--   * Nobody can change a row by hand: marking goes through set_match_photo.
-- Deleting an account takes the rows with it; the files go in the delete-account function (deploy that with this).
-- Changes nothing that exists. Safe to run more than once. Undo: supabase/rollback/312_undo.sql.

begin;

do $$
begin
  if to_regprocedure('public.head_to_head(uuid)') is null or to_regprocedure('public.same_age_band(uuid,uuid)') is null
     or to_regprocedure('public.i_am_suspended()') is null or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null then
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

-- 300 at most, counted row by row, so one big insert can't pass it either.
create or replace function public.guard_photo_bank()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- One at a time for one person, so two at once can't both take the last place.
  perform pg_advisory_xact_lock(hashtextextended('photo_bank:' || new.user_id::text, 0));
  if (select count(*) from public.photo_bank where user_id = new.user_id) >= 300 then
    raise exception 'photo bank is full';
  end if;
  return new;
end $$;
revoke all on function public.guard_photo_bank() from public, anon, authenticated;
drop trigger if exists guard_photo_bank on public.photo_bank;
create trigger guard_photo_bank before insert on public.photo_bank for each row execute function public.guard_photo_bank();

-- ------------------------------------------------------------------ 2. who else may see a match photo
-- Whether the person asking may see this player's match photo.
create or replace function public.match_photo_shown_to_me(p_owner uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  record jsonb;
begin
  if me is null or p_owner is null or me = p_owner then return false; end if;
  if exists (select 1 from public.profiles p where p.id in (me, p_owner) and p.suspended_at is not null) then return false; end if;
  if public.is_blocked_between(me, p_owner) then return false; end if;
  if not public.same_age_band(me, p_owner)
     and not (exists (select 1 from public.follows f where f.follower_id = me and f.following_id = p_owner)
          and exists (select 1 from public.follows f where f.follower_id = p_owner and f.following_id = me)) then
    return false;
  end if;
  record := public.head_to_head(p_owner);
  return coalesce((record->>'wins')::int, 0) + coalesce((record->>'losses')::int, 0) > 0;
end $$;
revoke all on function public.match_photo_shown_to_me(uuid) from public, anon, authenticated;

-- The same for a file, by its address: only the one photo its owner marked.
create or replace function public.bank_file_shown_to_me(object_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.photo_bank b
                 where b.path = object_name and b.is_match
                   and (public.is_admin() or public.match_photo_shown_to_me(b.user_id)));
$$;
revoke all on function public.bank_file_shown_to_me(text) from public, anon;
grant execute on function public.bank_file_shown_to_me(text) to authenticated;

-- Another player's match photo, or nothing.
create or replace function public.match_photo(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('path', b.path, 'w', b.w, 'h', b.h, 'focus_x', b.focus_x, 'focus_y', b.focus_y)
  from public.photo_bank b
  where b.user_id = p_user and b.is_match and (public.is_admin() or public.match_photo_shown_to_me(p_user));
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

-- An admin takes a match photo out of sight, after a report. It stays in its owner's bank.
create or replace function public.admin_unmark_match_photo(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.photo_bank set is_match = false where user_id = p_user and is_match;
end $$;
revoke all on function public.admin_unmark_match_photo(uuid) from public, anon;
grant execute on function public.admin_unmark_match_photo(uuid) to authenticated;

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
