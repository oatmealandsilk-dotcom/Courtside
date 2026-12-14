-- CourtSide · migration 215, post_first_frame (Dec 14): a clip keeps its own
-- first frame beside the cover its author picked.
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece. It can go in
-- before or after the app that uses it: the app works the same without the
-- column, only a clip then starts on its cover, as today. Safe to run more
-- than once. Undo: supabase/rollback/215_undo.sql.
--
-- Robert (owner), Dec 14: "Videos on post should not display thumbnail they
-- should display first frame and immediately play".
--
-- In plain words, what changes:
--
--   1. The posts table gets one more optional column, first_frame_url: a still
--      of where the clip starts. It is filled only when the cover is something
--      else (a moment further in, or a picture of the author's own). Empty
--      means the cover already is that first frame. Nothing already posted
--      changes.
--   2. thumbnail_url does NOT change and is still the cover, everywhere a post
--      is only a picture (grids, search, messages, links, the admin lists).
--      Phones on older builds read only that.
--   3. The same size limit as the cover's address: 2,000 characters
--      (migration 101).
--   4. A suspended account cannot change it either (migration 115's check on
--      posts now watches it too, as it does the cover).
--   5. Guests on the website get it with the post, only as a public https
--      address, as they get the cover (migration 164's guest_post_json, word
--      for word, with that one line added).
--
-- Who can read or write the column: exactly who can read or write the post,
-- under the posts table's existing rules. No new permission is given. A post
-- taken down stays frozen whole (migration 108 keeps every column but three).

begin;
-- Never hold the app up waiting for a busy table: stop and try again instead.
set local lock_timeout = '5s';

do $$
begin
  if md5((select prosrc from pg_proc where oid = to_regprocedure('private.guest_post_json(public.posts)'))) not in ('fa9067513ff4d3a8ea2395fe1e58ef14', 'dfc3d78a4aae4989162ed4e5a7488366') then
    raise exception 'Migration 215 stopped before changing anything: guest_post_json is not as migration 164 left it. Ask Claude to look.';
  end if;
end $$;

alter table public.posts add column if not exists first_frame_url text;

alter table public.posts drop constraint if exists posts_first_frame_url_size;
alter table public.posts add constraint posts_first_frame_url_size check (char_length(first_frame_url) <= 2000);

-- Frozen while suspended, with first_frame_url added after the cover; the rest as migration 159 left it.
drop trigger if exists refuse_suspended_edit on public.posts;
create trigger refuse_suspended_edit before update on public.posts for each row
  execute function public.refuse_suspended_edit('author_id', 'body', 'image_url', 'image_urls', 'video_url', 'thumbnail_url', 'first_frame_url', 'media_label', 'tags', 'location');

CREATE OR REPLACE FUNCTION private.guest_post_json(p posts)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- guest_164
  with newest as (
    select c.* from public.comments c
    where c.post_id = p.id and private.guest_comment_ok(c)
    order by c.created_at desc, c.id desc
    limit 20
  ),
  -- A reply shows only with the comment it sits under (found in review, Oct 17): one
  -- whose top comment is older than the newest 20 is left out, not shown under nothing.
  kept as (
    select n.* from newest n
    where n.parent_id is null or n.parent_id in (select x.id from newest x where x.parent_id is null)
  )
  select jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'author_id', p.author_id, 'kind', p.kind, 'body', left(private.guest_words(p.body), 2000), 'created_at', p.created_at,
      'media_label', left(private.guest_words(p.media_label), 80),
      'image_url', case when p.image_url like 'https://%' then p.image_url end,
      'image_urls', case when p.image_url like 'https://%' and cardinality(p.image_urls) between 2 and 10
                          and not exists (select 1 from unnest(p.image_urls) u where u not like 'https://%') then to_jsonb(p.image_urls) end,
      'video_url', case when p.video_url like 'https://%' then p.video_url end,
      'thumbnail_url', case when p.thumbnail_url like 'https://%' then p.thumbnail_url end,
      -- Where its picture starts, when the cover is another moment of the clip (215).
      'first_frame_url', case when p.first_frame_url like 'https://%' then p.first_frame_url end,
      'orientation', case when p.orientation in ('portrait', 'landscape') then p.orientation end,
      'trim_start', p.trim_start, 'trim_end', p.trim_end, 'muted', p.muted, 'crop', p.crop,
      'speed', p.speed, 'volume', p.volume,
      'tags', to_jsonb((coalesce(p.tags, '{}'::text[]))[1:10]),
      'views', p.views, 'edited_at', p.edited_at, 'is_first', p.is_first,
      -- No place at all: not the court tagged, not its map spot, not a typed place.
      -- A match's score and surface, never the opponent's name.
      'match', case when jsonb_typeof(p.match) = 'object' then jsonb_build_object(
        'opponentName', '',
        'sets', coalesce((select jsonb_agg(s.v) from jsonb_array_elements(case when jsonb_typeof(p.match->'sets') = 'array' then p.match->'sets' else '[]'::jsonb end) with ordinality s(v, i)
                          where jsonb_typeof(s.v) = 'string' and char_length(s.v #>> '{}') <= 12 and s.i <= 5), '[]'::jsonb),
        'won', coalesce(case when jsonb_typeof(p.match->'won') = 'boolean' then p.match->'won' end, 'false'::jsonb),
        'surface', case when p.match->>'surface' in ('hard', 'clay', 'grass', 'indoor') then p.match->>'surface' else 'hard' end) end,
      -- Only the session's shape and score: never a tracker's numbers or who else played.
      'session', case when jsonb_typeof(p.session) = 'object' then jsonb_strip_nulls(jsonb_build_object(
        'minutes', case when jsonb_typeof(p.session->'minutes') = 'number' then p.session->'minutes' else '0'::jsonb end,
        'focus', coalesce(left(private.guest_words(p.session->>'focus'), 60), ''),
        'drills', coalesce((select jsonb_agg(left(private.guest_words(d.v #>> '{}'), 40)) from jsonb_array_elements(case when jsonb_typeof(p.session->'drills') = 'array' then p.session->'drills' else '[]'::jsonb end) with ordinality d(v, i)
                            where jsonb_typeof(d.v) = 'string' and d.i <= 10), '[]'::jsonb),
        'intensity', case when p.session->>'intensity' in ('1', '2', '3', '4', '5') then p.session->'intensity' end,
        'kind', case when p.session->>'kind' in ('practice', 'match', 'drills', 'fitness') then p.session->>'kind' end,
        'won', case when jsonb_typeof(p.session->'won') = 'boolean' then p.session->'won' end,
        'sets', case when jsonb_typeof(p.session->'sets') = 'array' and jsonb_array_length(p.session->'sets') <= 5 then p.session->'sets' end,
        'tiebreaks', case when jsonb_typeof(p.session->'tiebreaks') = 'array' and jsonb_array_length(p.session->'tiebreaks') <= 5 then p.session->'tiebreaks' end)) end,
      'like_count', (select count(*) from public.post_likes l where l.post_id = p.id),
      'comments', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id', k.id, 'post_id', k.post_id, 'author_id', k.author_id, 'body', left(private.guest_words(k.body), 2000), 'created_at', k.created_at,
          'image_url', case when k.image_url like 'https://%' then k.image_url end,
          'parent_id', k.parent_id,
          -- Which comment it answers, only when that one shows too.
          'reply_to_id', case when k.reply_to_id in (select x.id from kept x) then k.reply_to_id end,
          'like_count', (select count(*) from public.comment_likes cl where cl.comment_id = k.id)))
        order by k.created_at, k.id) from kept k), '[]'::jsonb)))
$function$;

commit;

-- PostgREST learns about the new column straight away (no restart needed).
notify pgrst, 'reload schema';

-- Checks, to run afterwards (each should say what is in brackets):
--
-- (a) The column is there (one row, text):
--   select data_type from information_schema.columns
--   where table_schema = 'public' and table_name = 'posts' and column_name = 'first_frame_url';
--
-- (b) Its limit is there (one row, convalidated = true):
--   select conname, convalidated from pg_constraint where conname = 'posts_first_frame_url_size';
--
-- (c) The suspended check watches it (one row that mentions first_frame_url):
--   select encode(tgargs, 'escape') from pg_trigger
--   where tgrelid = 'public.posts'::regclass and tgname = 'refuse_suspended_edit';
--
-- (d) Guests get it (one row, true):
--   select prosrc like '%first_frame_url%' from pg_proc where oid = 'private.guest_post_json(public.posts)'::regprocedure;
