-- Undoes migration 270 (notes while up to hit). Every note is gone; the app stops offering them by itself.
-- If migration 271 (hit notes put right) is in, undo it first.
begin;
do $$
begin
  if to_regprocedure('public.keep_hit_note()') is not null then
    raise exception 'Undo of 270 stopped before changing anything: migration 271 (hit notes put right) uses it. Run supabase/rollback/271_undo.sql first.';
  end if;
end $$;
drop function if exists public.hit_notes(uuid[]);
drop function if exists public.set_hit_note(text);
drop trigger if exists words_block_hit_note on public.user_state;
alter table public.user_state drop constraint if exists user_state_hit_note_check;
alter table public.user_state drop column if exists hit_note, drop column if exists hit_note_until, drop column if exists hit_note_town;
commit;
notify pgrst, 'reload schema';
