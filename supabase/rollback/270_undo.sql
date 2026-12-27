-- Undoes migration 270 (notes while up to hit). Every note is gone; the app stops offering them by itself.
drop function if exists public.hit_notes(uuid[]);
drop function if exists public.set_hit_note(text);
drop trigger if exists words_block_hit_note on public.user_state;
alter table public.user_state drop constraint if exists user_state_hit_note_check;
alter table public.user_state drop column if exists hit_note, drop column if exists hit_note_until, drop column if exists hit_note_town;
notify pgrst, 'reload schema';
