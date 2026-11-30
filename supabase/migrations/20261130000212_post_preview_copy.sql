-- CourtSide · migration 212, post_preview_copy (Nov 30): a clip's small copy, for feed cards that play by themselves.
--
-- NOT APPLIED — the lead applies it. Run it in the Supabase SQL editor as one piece, BEFORE the app that sends small
-- copies goes out (a push to main or an update to phones). Safe to run more than once. Until it runs, the new app
-- still posts clips: the small copy's address is dropped and the post goes up exactly as before (its cards play the
-- clip itself).
--
-- William (owner), Nov 30, answering "should we make small preview copies of clips for autoplay?":
-- "for low-key just 47 do whatever Instagram kind would do".
--
-- In plain words, what changes:
--
--   1. The posts table gets one more optional column, preview_url: the address of the clip's small copy (540p, about a
--      quarter of the bytes), sent next to the clip as "<name>-pv.mp4" (src/lib/previewCopy.ts). It is empty (null) on
--      every post that has none, so nothing already posted changes. Feed cards play it; the full-screen reel and the
--      post's page always play video_url, as now.
--   2. A rule on the new column: when it is set, it can only be the clip's own small copy, that is video_url with
--      "-pv.mp4" in place of its extension (the same rule the app and scripts/backfill-previews.mjs use), and at most
--      2000 characters (video_url's own limit, migration 101). So it can never point at some other video.
--   3. Nothing else: no new permission for anyone. Who can read the column is who can read the post, under the posts
--      table's existing rules; the author can set it on their own post as they can video_url (only ever to that one
--      address, or empty). Clips posted before this get theirs from scripts/backfill-previews.mjs (run from the Mac
--      after this migration).
--
-- To undo: alter table public.posts drop constraint if exists posts_preview_url_shape;
--          alter table public.posts drop column if exists preview_url;
-- (The app then simply plays every clip's main file again.)

alter table public.posts add column if not exists preview_url text;

alter table public.posts drop constraint if exists posts_preview_url_shape;
alter table public.posts add constraint posts_preview_url_shape check (
  preview_url is null or (
    video_url is not null
    and char_length(preview_url) <= 2000
    and preview_url = regexp_replace(video_url, '\.[A-Za-z0-9]+$', '') || '-pv.mp4'
  )
) not valid;
-- Nothing has the column filled yet, so the rule can be checked against every row at once (on a second run, it
-- re-checks the same rows).
alter table public.posts validate constraint posts_preview_url_shape;

comment on column public.posts.preview_url is
  'The clip''s small copy (540p) for feed cards that play by themselves: video_url with -pv.mp4 in place of its extension, or null (cards play video_url). Migration 212.';
