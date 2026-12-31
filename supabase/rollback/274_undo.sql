-- Undo 274: voice notes no longer keep their bars. The recordings stay and still play; their bars show as even dots
-- on phones (the website measures short ones itself). The bars already kept are lost.
begin;
drop trigger if exists keep_voice_levels on public.messages;
drop function if exists public.keep_voice_levels();
alter table public.messages drop constraint if exists messages_audio_levels_check;
alter table public.messages drop column if exists audio_levels;
commit;
notify pgrst, 'reload schema';
