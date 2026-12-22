-- 256: videos in a carousel (Dec 22, owner: "For posts u can select multiple videos too in a carousel it can be
-- photos and videos" / "And you should be able to reorder them too").
--
-- In plain words:
--   1. posts gets one more optional column, slide_videos: for a carousel, one entry per slide in image_urls'
--      order, the video's web address where that slide is a video and '' where it is a photo. Empty (null) on
--      every other post, so nothing already posted changes.
--   2. image_urls is unchanged: a video slide's entry there is the video's still picture. Phones on older builds
--      read only image_urls, so they show a mixed carousel as its pictures.
--   3. A rule: null, or as many entries as image_urls, each '' or an https address of at most 2000 characters.
--   4. A suspended account cannot change it (the frozen-while-suspended check now watches it too).
-- Undo: supabase/rollback/256_undo.sql.

alter table public.posts add column if not exists slide_videos text[];

create or replace function public.post_slide_videos_ok(videos text[], photos text[])
returns boolean language sql immutable set search_path = public as $$
  select videos is null or (
    photos is not null
    and cardinality(videos) = cardinality(photos)
    and array_position(videos, null) is null
    and not exists (select 1 from unnest(videos) v where v <> '' and (v not like 'https://%' or char_length(v) > 2000))
  )
$$;

alter table public.posts drop constraint if exists posts_slide_videos_shape;
alter table public.posts add constraint posts_slide_videos_shape check (public.post_slide_videos_ok(slide_videos, image_urls)) not valid;
alter table public.posts validate constraint posts_slide_videos_shape;

-- Frozen while suspended, with slide_videos added; the rest as migration 215 left it.
drop trigger if exists refuse_suspended_edit on public.posts;
create trigger refuse_suspended_edit before update on public.posts for each row
  execute function public.refuse_suspended_edit('author_id', 'body', 'image_url', 'image_urls', 'slide_videos', 'video_url', 'thumbnail_url', 'first_frame_url', 'media_label', 'tags', 'location');

notify pgrst, 'reload schema';
