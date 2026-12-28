-- CourtSide · migration 274: a voice note keeps its bars (Dec 28, owner: "if it's louder it's like bigger", like iMessage).
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. Safe to run more than once.
-- Undo: supabase/rollback/274_undo.sql. Needs 44.
--
-- In plain words: a voice note's message also keeps how loud it was along the way, as up to 64 letters and digits, so
-- everyone in the chat sees taller bars where it is louder. It holds no words and no sound. Who can read it does not
-- change: it is part of the message. Older apps don't send it and don't read it.
begin;

alter table public.messages add column if not exists audio_levels text;
alter table public.messages drop constraint if exists messages_audio_levels_check;
-- Every message there is today has none, so this has nothing to refuse.
alter table public.messages add constraint messages_audio_levels_check
  check (audio_levels is null or (audio_url is not null and audio_levels ~ '^[0-9a-z]{1,64}$'));

-- Fixed once sent, like the recording itself (guard_message_columns, last in migration 61, is left as it is).
create or replace function public.keep_voice_levels()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.audio_levels := old.audio_levels;
  return new;
end $$;
revoke all on function public.keep_voice_levels() from public, anon, authenticated;
drop trigger if exists keep_voice_levels on public.messages;
create trigger keep_voice_levels before update on public.messages
  for each row when (new.audio_levels is distinct from old.audio_levels) execute function public.keep_voice_levels();

commit;

-- So the app's connection sees the new column at once.
notify pgrst, 'reload schema';

-- Afterwards, read-only check: expect one row, audio_levels:
-- select column_name from information_schema.columns where table_schema = 'public' and table_name = 'messages' and column_name = 'audio_levels';
