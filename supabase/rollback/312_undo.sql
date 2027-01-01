-- Undoes 312 (the photo bank): nobody can add, open or mark a bank photo, and the list of them goes. The files themselves
-- stay on their shelf, which nobody can open any more: empty and delete the "photo-bank" bucket under Supabase → Storage.
-- Photos in posts are not touched. Safe to run more than once.
begin;
drop policy if exists "owners open their bank" on storage.objects;
drop policy if exists "owners fill their bank" on storage.objects;
drop policy if exists "owners empty their bank" on storage.objects;
drop function if exists public.match_photo(uuid);
drop function if exists public.set_match_photo(uuid, real, real);
drop function if exists public.bank_file_shown_to_me(text);
drop function if exists public.match_photo_shown_to_me(uuid);
drop function if exists public.photo_bank_has_room();
drop function if exists public.admin_hide_bank_photo(uuid, boolean);
drop function if exists public.photo_bank_of(uuid);
drop function if exists public.photo_bank_shown_to_me(uuid);
drop function if exists public.bank_friends(uuid, uuid);
drop function if exists public.bank_age(uuid);
drop function if exists public.set_photo_bank_open(boolean);
drop function if exists public.my_photo_bank_open();
drop table if exists public.photo_bank;
drop table if exists public.photo_bank_open;
drop function if exists public.guard_photo_bank();
commit;
