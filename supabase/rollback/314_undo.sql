-- Undoes 314 (one photo for two doubles partners). Run it before 312_undo. The photos stay in their owners' banks; phones go
-- back to keeping a pair photo on the phone that picked it. Safe to run more than once.
begin;
drop policy if exists "pairs open their photo" on storage.objects;
-- 312's own version back.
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
drop function if exists public.pair_file_shown_to_me(text);
drop function if exists public.set_pair_photo(uuid, uuid, real, real);
drop function if exists public.pair_photo(uuid, uuid);
drop function if exists public.pair_photo_shown_to_me(uuid, uuid, uuid);
drop function if exists public.confirmed_partners(uuid, uuid);
drop table if exists public.pair_photos;
commit;
