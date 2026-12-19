-- CourtSide · undo of migration 20261219000250: a high UTR that no admin has
-- approved is taken off its player's profile again, as migration 241 had it
-- (no number shown to anyone else until approved), and the Verified mark goes.
-- The checks themselves (links, the admin's list, approvals) are not touched:
-- every waiting UTR stays waiting, exactly as it was.
--
-- Puts rating_proof_gate back to 241's, share_preview to 193's and
-- guest_people to 164's, word for word, and removes rating_mark and
-- rating_shown_unverified. The app keeps working: with no markers it shows
-- what it showed before 250.
--
-- KEPT on purpose: private.rating_backup_250, the copy 250 made before it
-- changed anything. To remove it as well, run the line at the very bottom.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 1. 241's rule
create or replace function public.rating_proof_gate()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p jsonb := new.profile;
  knows boolean;
  sent_link text;
  sys text;
  num numeric;
  chk public.rating_checks%rowtype;
  has_chk boolean := false;
  same_claim boolean;
  keep_link text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return new; end if;
  knows := coalesce(p ->> 'ratingCheckLive', '') = 'true';
  sent_link := public.rating_proof_link(case when jsonb_typeof(p -> 'ratingProofLink') = 'string' then p ->> 'ratingProofLink' end);
  p := p - 'ratingCheckLive' - 'ratingProofLink' - 'ratingClaim' - 'ratingApproved' - 'ratingCheck';

  if tg_op = 'UPDATE' then
    select * into chk from public.rating_checks where user_id = new.id;
    has_chk := found;
    -- An app from before this, with a check open: the rating and scale stay as
    -- they were shown (it would save its empty profile's 3.0 over the check).
    if not knows and has_chk and chk.status <> 'approved' then
      new.profile := (p - 'rating' - 'skillSystem') || jsonb_strip_nulls(jsonb_build_object(
        'rating', old.profile -> 'rating',
        'skillSystem', old.profile -> 'skillSystem',
        'ratingCheck', old.profile -> 'ratingCheck'));
      return new;
    end if;
  end if;

  sys := case p ->> 'skillSystem' when 'UTR' then 'UTR' when 'ITF' then 'ITF' else 'NTRP' end;
  -- Only a scale's own name is kept: anything else ("utr", "UTR 16.5", a word)
  -- is read as NTRP above, so it is saved as NTRP, and no words of anyone's
  -- choosing ever stand beside a number (the Tennis profile card shows the
  -- scale's name as it is saved).
  if p ? 'skillSystem' and (jsonb_typeof(p -> 'skillSystem') is distinct from 'string' or p ->> 'skillSystem' <> sys) then
    p := p || jsonb_build_object('skillSystem', sys);
  end if;
  if p ? 'rating' then
    if jsonb_typeof(p -> 'rating') = 'number' then num := (p ->> 'rating')::numeric; end if;
    -- Not a rating on its scale (a word, 99): nobody is shown a number for it.
    if num is null or num < 0 or num > public.rating_scale_top(sys) then
      new.profile := (p - 'rating') || '{"ratingCheck": true}'::jsonb;
      return new;
    end if;
  end if;

  -- A new profile row: no check can point at it yet (123 does the same). A
  -- number above the line is simply not shown.
  if tg_op <> 'UPDATE' then
    if public.rating_needs_proof(sys, num) then p := (p - 'rating') || '{"ratingCheck": true}'::jsonb; end if;
    new.profile := p;
    return new;
  end if;

  if public.rating_needs_proof(sys, num) then
    -- The number an admin approved: shown, and any newer claim let go.
    if has_chk and chk.approved_system = sys and chk.approved_rating = num then
      if chk.status <> 'approved' or chk.system <> sys or chk.rating <> num then
        update public.rating_checks
          set status = 'approved', system = sys, rating = num, note = null, updated_at = now()
          where user_id = new.id;
      end if;
      new.profile := p;
      return new;
    end if;
    -- A claim to check. The same claim with no new link changes nothing (a
    -- declined one stays declined until a new link or a new number comes).
    same_claim := has_chk and chk.status <> 'approved' and chk.system = sys and chk.rating = num;
    if not same_claim or (sent_link is not null and sent_link is distinct from chk.link) then
      -- The link on file goes on with a new number (it is their profile page,
      -- which shows the new one), unless an admin turned it down.
      keep_link := coalesce(sent_link, case when has_chk and chk.status <> 'declined' then chk.link end);
      insert into public.rating_checks (user_id, system, rating, link, status, submitted_at, note, updated_at)
        values (new.id, sys, num, keep_link,
                case when keep_link is null then 'needs_link' else 'pending' end,
                case when keep_link is null then null else now() end, null, now())
        on conflict (user_id) do update set
          system = excluded.system, rating = excluded.rating, link = excluded.link,
          status = excluded.status, submitted_at = excluded.submitted_at, note = null, updated_at = now();
    end if;
    -- Shown meanwhile: the approved number if there is one, else none.
    if has_chk and chk.approved_rating is not null then
      new.profile := p || jsonb_build_object('skillSystem', chk.approved_system, 'rating', chk.approved_rating);
    else
      new.profile := (p - 'rating') || '{"ratingCheck": true}'::jsonb;
    end if;
    return new;
  end if;

  -- At or below the line (or no number at all).
  if has_chk and chk.status <> 'approved' then
    if num is null then
      -- No number sent: the check stays open, and so does what is shown.
      if chk.approved_rating is not null then
        new.profile := p || jsonb_build_object('skillSystem', chk.approved_system, 'rating', chk.approved_rating);
      else
        new.profile := p || '{"ratingCheck": true}'::jsonb;
      end if;
      return new;
    end if;
    -- A number that needs no check: the open one is let go; an approved one stays on file.
    if chk.approved_rating is not null then
      update public.rating_checks
        set status = 'approved', system = chk.approved_system, rating = chk.approved_rating, note = null, updated_at = now()
        where user_id = new.id;
    else
      delete from public.rating_checks where user_id = new.id;
    end if;
  end if;
  new.profile := p;
  return new;
end $$;
revoke all on function public.rating_proof_gate() from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. 193's share_preview, 164's guest_people
CREATE OR REPLACE FUNCTION public.share_preview(p_kind text, p_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  is_uuid boolean := coalesce(p_id, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  locked jsonb := jsonb_build_object('kind', p_kind, 'open', false);
  p public.posts;
  h public.hit_requests;
  q public.questions;
  pr public.profiles;
  joined int;
begin
  if p_kind = 'post' then
    if not is_uuid then return locked; end if;
    select * into p from public.posts where id = p_id::uuid;
    if p.id is null or p.archived or p.removed_at is not null or public.share_in_group(p) or not public.share_open_to_me(p.author_id) then return locked; end if;
    -- A session that logged itself (193): only to the people its player lets see it.
    if p.auto_logged and not public.auto_post_shown(p.id) then return locked; end if;
    return jsonb_build_object('kind', 'post', 'open', true,
      'author', public.share_person(p.author_id),
      'post', jsonb_strip_nulls(jsonb_build_object(
        'id', p.id, 'kind', p.kind, 'body', left(p.body, 500), 'createdAt', p.created_at,
        'imageUrl', p.image_url, 'videoUrl', p.video_url, 'thumbnailUrl', p.thumbnail_url, 'orientation', p.orientation,
        'likes', (select count(*) from public.post_likes l where l.post_id = p.id),
        'comments', (select count(*) from public.comments c where c.post_id = p.id and c.removed_at is null
          and not exists (select 1 from public.comment_word_holds wh where wh.kind = 'comment' and wh.item_id in (c.id, c.parent_id))),
        'courtName', p.court_name, 'courtId', p.court_id, 'location', nullif(btrim(coalesce(p.location, '')), ''),
        -- Only the session's shape, never its numbers from a tracker or who else played.
        'session', case when jsonb_typeof(p.session) = 'object' then jsonb_strip_nulls(jsonb_build_object(
          'minutes', case when jsonb_typeof(p.session->'minutes') = 'number' then p.session->'minutes' end,
          'focus', left(p.session->>'focus', 40),
          'kind', case when p.session->>'kind' in ('practice', 'match', 'drills', 'fitness') then p.session->>'kind' end)) end)));
  end if;

  if p_kind = 'profile' then
    if not is_uuid then return locked; end if;
    select * into pr from public.profiles where id = p_id::uuid;
    if pr.id is null or not public.share_open_to_me(pr.id) then return locked; end if;
    return jsonb_build_object('kind', 'profile', 'open', true,
      'author', public.share_person(pr.id),
      'profile', jsonb_strip_nulls(jsonb_build_object(
        'bio', left(pr.bio, 200),
        'followers', pr.followers_count,
        'posts', (select count(*) from public.posts x where x.author_id = pr.id and not x.archived and x.removed_at is null and not public.share_in_group(x) and not x.auto_logged),
        'skillSystem', case when pr.profile->>'skillSystem' in ('NTRP', 'UTR', 'ITF') then pr.profile->>'skillSystem' end,
        'rating', case when jsonb_typeof(pr.profile->'rating') = 'number' then pr.profile->'rating' end,
        'openHits', (select count(*) from public.hit_requests y where y.author_id = pr.id and not y.cancelled and y.starts_at > now() and public.hit_is_open(y.id)),
        'recent', coalesce((select jsonb_agg(public.share_tile(x) order by x.created_at desc) from (
          select * from public.posts x where x.author_id = pr.id and not x.archived and x.removed_at is null
            and (x.image_url is not null or x.thumbnail_url is not null) and not public.share_in_group(x) and not x.auto_logged
          order by x.created_at desc limit 6) x), '[]'::jsonb))));
  end if;

  if p_kind = 'hit-request' then
    if not is_uuid then return locked; end if;
    select * into h from public.hit_requests where id = p_id::uuid;
    if h.id is null or not public.share_open_to_me(h.author_id) then return locked; end if;
    if not public.hit_is_open(h.id) and not public.hit_reaches(auth.uid(), h.id) then return locked; end if;
    select count(*) into joined from public.hit_joins j where j.hit_id = h.id;
    return jsonb_build_object('kind', 'hit-request', 'open', true,
      'gone', h.cancelled or h.starts_at < now() - interval '1 hour',
      'author', public.share_person(h.author_id),
      'hit', jsonb_strip_nulls(jsonb_build_object(
        'id', h.id, 'startsAt', h.starts_at, 'format', h.format, 'spots', h.spots,
        'spotsLeft', greatest(h.spots - joined, 0), 'levelMin', h.level_min, 'levelMax', h.level_max,
        'note', left(h.note, 280),
        'place', jsonb_strip_nulls(jsonb_build_object(
          'id', case when (h.place->>'id') ~ '^(node|way|relation)[0-9]{1,15}$' then h.place->>'id' end,
          'name', left(h.place->>'name', 120),
          -- About a street away, the way a court is found; never to the metre.
          'lat', case when jsonb_typeof(h.place->'lat') = 'number' then round((h.place->>'lat')::numeric, 3) end,
          'lng', case when jsonb_typeof(h.place->'lng') = 'number' then round((h.place->>'lng')::numeric, 3) end)))));
  end if;

  if p_kind = 'question' then
    if not is_uuid then return locked; end if;
    select * into q from public.questions where id = p_id::uuid;
    if q.id is null or q.removed_at is not null or not public.share_open_to_me(q.author_id) then return locked; end if;
    return jsonb_build_object('kind', 'question', 'open', true,
      'author', public.share_person(q.author_id),
      'question', jsonb_build_object(
        'id', q.id, 'title', left(q.title, 200), 'body', left(q.body, 400), 'createdAt', q.created_at,
        'answers', (select count(*) from public.answers a where a.question_id = q.id and a.removed_at is null
          and not exists (select 1 from public.comment_word_holds wh where wh.kind = 'answer' and wh.item_id in (a.id, a.parent_answer_id)))));
  end if;

  if p_kind = 'court' then
    -- A court is a public place: its page always opens. What it counts and
    -- shows is only from people a stranger may see.
    if coalesce(p_id, '') !~ '^(node|way|relation)[0-9]{1,15}$' then return locked; end if;
    return jsonb_build_object('kind', 'court', 'open', true,
      'court', jsonb_strip_nulls(jsonb_build_object(
        'name', (select x.court_name from public.posts x where x.court_id = p_id and x.court_name is not null and not x.archived and x.removed_at is null and not public.share_in_group(x) and public.share_open_to_me(x.author_id) order by x.created_at desc limit 1),
        'openHits', (select count(*) from public.hit_requests y where y.place->>'id' = p_id and not y.cancelled and y.starts_at > now() and public.share_open_to_me(y.author_id) and public.hit_is_open(y.id)),
        'posts', (select count(*) from public.posts x where x.court_id = p_id and not x.archived and x.removed_at is null and not public.share_in_group(x) and public.share_open_to_me(x.author_id)),
        'players', (select count(distinct x.author_id) from public.posts x where x.court_id = p_id and not x.archived and x.removed_at is null and not public.share_in_group(x) and public.share_open_to_me(x.author_id)),
        'recent', coalesce((select jsonb_agg(public.share_tile(x) order by x.created_at desc) from (
          select * from public.posts x where x.court_id = p_id and not x.archived and x.removed_at is null
            and (x.image_url is not null or x.thumbnail_url is not null) and not public.share_in_group(x) and public.share_open_to_me(x.author_id)
          order by x.created_at desc limit 6) x), '[]'::jsonb))));
  end if;

  if p_kind = 'referrer' then
    -- The handle on a link (?ref=): only named back when it is someone a
    -- stranger may see, so a made-up link cannot claim to come from anyone.
    select * into pr from public.profiles where handle = lower(btrim(coalesce(p_id, '')));
    if pr.id is null or not public.share_open_to_me(pr.id) then return locked; end if;
    return jsonb_build_object('kind', 'referrer', 'open', true, 'author', public.share_person(pr.id));
  end if;

  return locked;
end $function$;

CREATE OR REPLACE FUNCTION private.guest_people(ids uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- guest_164
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', p.id,
           'name', coalesce(nullif(left(split_part(btrim(p.name), ' ', 1), 30), ''), p.handle),
           'handle', p.handle,
           'avatar_url', case when p.avatar_url like 'https://%' then left(p.avatar_url, 600) end,
           -- The level on their posts (as share_preview's profile card shows it): scale and number only.
           'skill_system', case when p.profile->>'skillSystem' in ('NTRP', 'UTR', 'ITF') then p.profile->>'skillSystem' end,
           'rating', case when jsonb_typeof(p.profile->'rating') = 'number' then p.profile->'rating' end))
         order by p.id), '[]'::jsonb)
  from public.profiles p
  where p.id = any (coalesce(ids, '{}'::uuid[])) and public.share_open(p.id)
$function$;

-- ------------------------------------------------------------------ 3. off the profiles again
-- Each UTR shown Not verified is saved again as the app saves it (its number,
-- the flag that it knows the rule): 241's rule finds the same claim on file,
-- changes no check, and shows the approved number if there is one, else none.
-- (One with no check yet is filed as waiting for a link, as 241 does.)
update public.profiles
   set profile = (profile - 'ratingUnverified' - 'ratingVerified') || '{"ratingCheckLive": true}'::jsonb
 where jsonb_typeof(profile) = 'object' and profile ? 'ratingUnverified';
-- The Verified mark goes; the approved number stays shown.
update public.profiles
   set profile = profile - 'ratingVerified'
 where jsonb_typeof(profile) = 'object' and profile ? 'ratingVerified';

drop function if exists public.rating_mark(text, numeric, text, numeric);
drop function if exists public.rating_shown_unverified(text, numeric);

-- ------------------------------------------------------------------ 4. checks
do $$
declare
  shown int;
begin
  if exists (select 1 from public.profiles where profile ? 'ratingUnverified' or profile ? 'ratingVerified') then
    raise exception 'Undo of 250 stopped: a profile still carries a Verified or Not verified marker. Nothing was changed.';
  end if;
  if md5((select prosrc from pg_proc where oid = 'public.rating_proof_gate()'::regprocedure)) <> 'a9db2725c4d7461418f7f24774d36a65'
     or md5((select prosrc from pg_proc where oid = 'public.share_preview(text, text)'::regprocedure)) <> 'de1106c76c98906fe7804b53613f13c4'
     or md5((select prosrc from pg_proc where oid = 'private.guest_people(uuid[])'::regprocedure)) <> '3859d60edb1fbb3f110a8f204232c290' then
    raise exception 'Undo of 250 stopped: a function did not go back to what it was before 250. Nothing was changed.';
  end if;
  -- As 241 checks: no profile shows a number above the line that is not the approved one.
  select count(*) into shown
    from public.profiles p
    left join public.rating_checks rc on rc.user_id = p.id
   where case when jsonb_typeof(p.profile -> 'rating') = 'number' then
           public.rating_needs_proof(case p.profile ->> 'skillSystem' when 'UTR' then 'UTR' when 'ITF' then 'ITF' else 'NTRP' end,
                                     (p.profile ->> 'rating')::numeric)
           and not coalesce(rc.approved_rating = (p.profile ->> 'rating')::numeric
                            and rc.approved_system = case p.profile ->> 'skillSystem' when 'UTR' then 'UTR' when 'ITF' then 'ITF' else 'NTRP' end, false)
         else false end;
  if shown > 0 then
    raise exception 'Undo of 250 stopped: % profiles still show a rating above the line. Nothing was changed.', shown;
  end if;
end $$;

commit;

-- Only once the copy is no longer wanted (not part of the undo):
-- drop table if exists private.rating_backup_250;
