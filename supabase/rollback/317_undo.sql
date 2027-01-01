-- Takes step 317 back out. No data is touched.
begin;
drop trigger if exists only_our_media on public.posts;
drop trigger if exists only_our_media on public.stories;
drop trigger if exists only_our_media on public.comments;
drop trigger if exists only_our_media on public.messages;
drop trigger if exists only_our_media on public.profiles;
drop trigger if exists only_our_media on public.questions;
drop trigger if exists only_our_media on public.answers;
drop trigger if exists only_our_media on public.court_notes;
drop trigger if exists only_our_media on public.coach_questions;
drop trigger if exists only_our_media on public.coaching_requests;
drop function if exists public.only_our_media();
drop function if exists public.is_courtside_media(text);
commit;
select count(*) as left_over from pg_trigger where tgname = 'only_our_media';
