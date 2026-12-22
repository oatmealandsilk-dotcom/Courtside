-- Undo 256: carousels lose their videos (their still pictures stay as photos).
drop trigger if exists refuse_suspended_edit on public.posts;
create trigger refuse_suspended_edit before update on public.posts for each row
  execute function public.refuse_suspended_edit('author_id', 'body', 'image_url', 'image_urls', 'video_url', 'thumbnail_url', 'first_frame_url', 'media_label', 'tags', 'location');
alter table public.posts drop constraint if exists posts_slide_videos_shape;
alter table public.posts drop column if exists slide_videos;
drop function if exists public.post_slide_videos_ok(text[], text[]);
notify pgrst, 'reload schema';
