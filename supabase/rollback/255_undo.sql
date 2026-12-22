-- Undo 255: threads lose their photo or video columns (and any photos or videos already on threads).
alter table public.questions drop column if exists media_thumb;
alter table public.questions drop column if exists media_kind;
alter table public.questions drop column if exists media_url;
