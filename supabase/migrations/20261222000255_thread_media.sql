-- 255: a photo or video with a Community thread itself, as its replies have had since migration 40
-- (Dec 22, owner: "I think u should be able to add video to discussion thread" / "Or picture").
-- The file lives in the media bucket like every other upload; the thread keeps its web address,
-- what it is, and a cover for a clip. Only new, empty columns: older app versions never read them.
-- Undo: supabase/rollback/255_undo.sql.
alter table public.questions add column if not exists media_url text check (media_url is null or (media_url like 'https://%' and char_length(media_url) <= 600));
alter table public.questions add column if not exists media_kind text check (media_kind is null or media_kind in ('photo', 'video'));
alter table public.questions add column if not exists media_thumb text check (media_thumb is null or (media_thumb like 'https://%' and char_length(media_thumb) <= 600));
