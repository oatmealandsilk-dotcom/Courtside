-- Step 317. RAN LIVE Jan 1, 2027, check right. Don't run it again. Undo: supabase/rollback/317_undo.sql
-- Pictures, clips and voice memos must be files kept in CourtSide's own storage.
--
-- Only what a signed-in person adds or changes is checked. Rows already there stay as they are, an edit that leaves an
-- address alone is never refused, and the server's own jobs (no signed-in person) are not checked.
-- Also let through: the Google profile picture (avatars only) and GIFs from KLIPY (comments and Discussions, PR 119).
-- Run the whole file at once. The last line should answer: 10 | t | t

begin;

create or replace function public.is_courtside_media(url text)
returns boolean
language sql
immutable
set search_path to ''
as $$
  select url is null or url = '' or (
    pg_catalog.char_length(url) <= 2000
    and url ~ '^https://(auth\.courtsidebase\.com|cgitvbnvchmofqkhtlml\.supabase\.co)/storage/v1/object/public/media/[A-Za-z0-9][A-Za-z0-9._+/-]*([?#][A-Za-z0-9._=&+-]*)?$'
    and pg_catalog.strpos(url, '..') = 0
  )
$$;

-- Arguments: the columns to look at. A column may be one address or a list of them.
create or replace function public.only_our_media()
returns trigger
language plpgsql
set search_path to ''
as $$
declare
  col text;
  now_row jsonb;
  was_row jsonb := '{}'::jsonb;
  one text;
begin
  -- A paid question to a coach is saved by the server for the person asking, so that table is checked whoever saves.
  if auth.uid() is null and tg_table_name <> 'coaching_requests' then return new; end if;
  now_row := pg_catalog.to_jsonb(new);
  if tg_op = 'UPDATE' then was_row := pg_catalog.to_jsonb(old); end if;
  foreach col in array tg_argv loop
    if (now_row -> col) is not distinct from (was_row -> col) then continue; end if;
    for one in
      select e.v
      from pg_catalog.jsonb_array_elements_text(
        case pg_catalog.jsonb_typeof(now_row -> col)
          when 'array' then now_row -> col
          when 'string' then pg_catalog.jsonb_build_array(now_row -> col)
          else '[]'::jsonb end) as e(v)
    loop
      if public.is_courtside_media(one) then continue; end if;
      -- Already on this row (a picture kept while another is changed).
      if pg_catalog.jsonb_typeof(was_row -> col) = 'array' and (was_row -> col) ? one then continue; end if;
      if tg_table_name = 'profiles' and one ~ '^https://lh[3-6]\.googleusercontent\.com/[A-Za-z0-9._=/-]+$' then continue; end if;
      if tg_table_name in ('comments', 'questions', 'answers') and pg_catalog.char_length(one) <= 600 and one ~ '^https://static\d{0,2}\.klipy\.com/[A-Za-z0-9._~%/?=&+-]+(#\d{1,4}x\d{1,4})?$' then continue; end if;
      raise exception 'Only photos, videos and sound added in CourtSide can be used here.' using errcode = '22023';
    end loop;
  end loop;
  return new;
end
$$;
revoke execute on function public.only_our_media() from public, anon, authenticated;
revoke execute on function public.is_courtside_media(text) from public, anon;
grant execute on function public.is_courtside_media(text) to authenticated, service_role;

drop trigger if exists only_our_media on public.posts;
create trigger only_our_media before insert or update of image_url, video_url, thumbnail_url, first_frame_url, image_urls, slide_videos on public.posts
  for each row execute function public.only_our_media('image_url', 'video_url', 'thumbnail_url', 'first_frame_url', 'image_urls', 'slide_videos');
drop trigger if exists only_our_media on public.stories;
create trigger only_our_media before insert or update of image_url, video_url, thumbnail_url on public.stories
  for each row execute function public.only_our_media('image_url', 'video_url', 'thumbnail_url');
drop trigger if exists only_our_media on public.comments;
create trigger only_our_media before insert or update of image_url on public.comments
  for each row execute function public.only_our_media('image_url');
drop trigger if exists only_our_media on public.messages;
create trigger only_our_media before insert or update of audio_url on public.messages
  for each row execute function public.only_our_media('audio_url');
drop trigger if exists only_our_media on public.profiles;
create trigger only_our_media before insert or update of avatar_url on public.profiles
  for each row execute function public.only_our_media('avatar_url');
drop trigger if exists only_our_media on public.questions;
create trigger only_our_media before insert or update of media_url, media_thumb on public.questions
  for each row execute function public.only_our_media('media_url', 'media_thumb');
drop trigger if exists only_our_media on public.answers;
create trigger only_our_media before insert or update of media_url, media_thumb on public.answers
  for each row execute function public.only_our_media('media_url', 'media_thumb');
drop trigger if exists only_our_media on public.court_notes;
create trigger only_our_media before insert or update of photo_url on public.court_notes
  for each row execute function public.only_our_media('photo_url');
drop trigger if exists only_our_media on public.coach_questions;
create trigger only_our_media before insert or update of video_url on public.coach_questions
  for each row execute function public.only_our_media('video_url');
drop trigger if exists only_our_media on public.coaching_requests;
create trigger only_our_media before insert or update of video_url on public.coaching_requests
  for each row execute function public.only_our_media('video_url');

commit;

select (select count(*) from pg_trigger where tgname = 'only_our_media' and tgenabled = 'O') as triggers,
       not public.is_courtside_media('https://example.com/a.jpg') as foreign_refused,
       public.is_courtside_media('https://auth.courtsidebase.com/storage/v1/object/public/media/00000000-0000-4000-8000-000000000001/a-1.jpg') as ours_kept;
