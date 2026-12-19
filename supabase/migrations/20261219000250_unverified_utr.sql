-- CourtSide · migration 20261219000250: a high UTR is shown, marked "Not
-- verified", until an admin approves it (Dec 19, owner: "Also high utr can be
-- displayed but it won't be verified", then "Also give back everyone UTR.
-- Every current can keep theirs").
--
-- Every UTR that 241 held back goes back on its player's profile as they
-- entered it. Before anything changes, each player with a rating check has
-- their profile and their check copied to private.rating_backup_250 (kept;
-- the undo does not remove it).
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing: if a check below fails it stops, and nothing at all changes.
-- Safe to run more than once. Undo: supabase/rollback/250_undo.sql.
--
-- Ship order: the app first (branch feat/unverified-utr, by an over-the-air
-- update and the website), then this file. Either order is safe: an app from
-- before this keeps showing no number for an unapproved high UTR (the marker
-- "ratingCheck" stays on the profile, and the share page and the guest website
-- get the number under a new name they do not know); this app, before this
-- file, shows exactly what it shows today.
--
-- In plain words, what changes (UTR only):
--
--   1. A UTR above 10.0 that no admin has approved yet is shown on the player's
--      profile, as they gave it, with a marker, "ratingUnverified", so the app
--      writes "Not verified" beside it. Its check is filed and asked for
--      exactly as before (migration 241): the player is still asked for their
--      UTR or USTA link, and it still waits in Settings → Admin → Ratings.
--   2. Once an admin approves it, the profile carries "ratingVerified", so the
--      app shows a small check and "Verified".
--   3. Everyone waiting now (27 UTR players on Dec 19: 25 still to send a link,
--      2 with an admin) has their UTR put back on their profile, as they
--      entered it, marked. No check is deleted: an admin can still approve
--      each one later (then it shows Verified).
--   4. The share page (share_preview) and the guest website (guest_people)
--      send the same: an unapproved high UTR as "unverifiedRating", and
--      "ratingVerified" for an approved one.
--
-- What does not change: NTRP above 4.5 (and ITF) still shows no number until
-- approved; ratings at or below the line; the proof request, the link check,
-- approve_rating, decline_rating and the admin list (all as 241 made them).
-- A turned-down UTR stays shown as Not verified, and the player is still told
-- to send a different link or change the number.
--
-- Needs migration 241 (live). Stops before changing anything if the rule,
-- share_preview or guest_people has changed since Dec 19.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
declare
  -- md5 of each replaced function's body as it is live on Dec 19 (241's rule, 193's share_preview, 164's guest_people).
  want constant jsonb := '{
    "public.rating_proof_gate": "a9db2725c4d7461418f7f24774d36a65",
    "public.share_preview": "de1106c76c98906fe7804b53613f13c4",
    "private.guest_people": "3859d60edb1fbb3f110a8f204232c290"}';
  r record;
  seen int := 0;
begin
  if to_regclass('public.rating_checks') is null
     or to_regprocedure('public.rating_needs_proof(text, numeric)') is null
     or to_regprocedure('public.approve_rating(uuid, text, numeric)') is null
     or not exists (select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
                    where t.tgrelid = 'public.profiles'::regclass and t.tgname = 'rating_proof_gate' and p.proname = 'rating_proof_gate') then
    raise exception 'Migration 250 stopped before changing anything: migration 241 (rating proof) has to be live first.';
  end if;
  for r in select n.nspname || '.' || p.proname as fn, md5(p.prosrc) as m, p.prosrc as src
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'public' and p.proname in ('rating_proof_gate', 'share_preview'))
               or (n.nspname = 'private' and p.proname = 'guest_people') loop
    seen := seen + 1;
    if r.m <> want->>r.fn and position('unverified_utr_250' in r.src) = 0 then
      raise exception 'Migration 250 stopped before changing anything: % has changed since Dec 19 (md5 %). Bring this file up to date with that change first.', r.fn, r.m;
    end if;
  end loop;
  if seen <> 3 then
    raise exception 'Migration 250 stopped before changing anything: rating_proof_gate, share_preview or guest_people is missing (or there are two).';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. which are shown unchecked
-- A rating above the line that is shown before an admin approves it, marked
-- Not verified: a UTR (owner, Dec 19). Any other scale above the line stays
-- off the profile until approved (241). To let NTRP through as well, add it
-- here (and in the app's ratingProof.ts, SHOWN_UNVERIFIED).
create or replace function public.rating_shown_unverified(p_system text, p_rating numeric)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(p_system = 'UTR', false) and public.rating_needs_proof(p_system, p_rating)
$$;

-- The marker a shown number carries: a UTR above the line is "ratingVerified"
-- when it is the number an admin approved, else "ratingUnverified" (with 241's
-- "ratingCheck", so an app from before this still shows no number for it).
-- Nothing for any other number.
create or replace function public.rating_mark(p_system text, p_rating numeric, p_approved_system text, p_approved_rating numeric)
returns jsonb language sql immutable set search_path = public as $$
  select case
    when not public.rating_shown_unverified(p_system, p_rating) then '{}'::jsonb
    when p_approved_system = p_system and p_approved_rating = p_rating then '{"ratingVerified": true}'::jsonb
    else '{"ratingCheck": true, "ratingUnverified": true}'::jsonb
  end
$$;

revoke all on function public.rating_shown_unverified(text, numeric) from public, anon, authenticated;
revoke all on function public.rating_mark(text, numeric, text, numeric) from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. the rule
-- 241's rule, word for word, except where it says 250: a UTR above the line
-- is shown with its marker instead of being taken off, and the two new
-- markers are the rule's alone (whatever a save says of them is dropped).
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
  was_num numeric;
begin
  -- unverified_utr_250
  if p is null or jsonb_typeof(p) <> 'object' then return new; end if;
  knows := coalesce(p ->> 'ratingCheckLive', '') = 'true';
  sent_link := public.rating_proof_link(case when jsonb_typeof(p -> 'ratingProofLink') = 'string' then p ->> 'ratingProofLink' end);
  p := p - 'ratingCheckLive' - 'ratingProofLink' - 'ratingClaim' - 'ratingApproved' - 'ratingCheck' - 'ratingUnverified' - 'ratingVerified';

  if tg_op = 'UPDATE' then
    select * into chk from public.rating_checks where user_id = new.id;
    has_chk := found;
    -- An app from before this, with a check open: the rating and scale stay as
    -- they were shown (it would save its empty profile's 3.0 over the check),
    -- with their marker (250).
    if not knows and has_chk and chk.status <> 'approved' then
      was_num := case when jsonb_typeof(old.profile -> 'rating') = 'number' then (old.profile ->> 'rating')::numeric end;
      new.profile := (p - 'rating' - 'skillSystem') || jsonb_strip_nulls(jsonb_build_object(
        'rating', old.profile -> 'rating',
        'skillSystem', old.profile -> 'skillSystem',
        'ratingCheck', old.profile -> 'ratingCheck'))
        || public.rating_mark(old.profile ->> 'skillSystem', was_num, chk.approved_system, chk.approved_rating);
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
  -- number above the line is simply not shown; a UTR is shown, marked Not
  -- verified (250), and its check is filed with the next save.
  if tg_op <> 'UPDATE' then
    if public.rating_needs_proof(sys, num) and not public.rating_shown_unverified(sys, num) then
      p := (p - 'rating') || '{"ratingCheck": true}'::jsonb;
    end if;
    new.profile := p || public.rating_mark(sys, num, null, null);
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
      -- A UTR wears its Verified mark (250).
      new.profile := p || public.rating_mark(sys, num, chk.approved_system, chk.approved_rating);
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
    -- Shown meanwhile: a UTR as it was given, marked Not verified (250);
    -- otherwise the approved number if there is one, else none.
    if public.rating_shown_unverified(sys, num) then
      new.profile := p || public.rating_mark(sys, num, chk.approved_system, chk.approved_rating);
    elsif has_chk and chk.approved_rating is not null then
      new.profile := p || jsonb_build_object('skillSystem', chk.approved_system, 'rating', chk.approved_rating)
                       || public.rating_mark(chk.approved_system, chk.approved_rating, chk.approved_system, chk.approved_rating);
    else
      new.profile := (p - 'rating') || '{"ratingCheck": true}'::jsonb;
    end if;
    return new;
  end if;

  -- At or below the line (or no number at all).
  if has_chk and chk.status <> 'approved' then
    if num is null then
      -- No number sent: the check stays open, and so does what is shown (a
      -- UTR claim itself, marked Not verified, since 250).
      if public.rating_shown_unverified(chk.system, chk.rating) then
        new.profile := p || jsonb_build_object('skillSystem', chk.system, 'rating', chk.rating)
                         || public.rating_mark(chk.system, chk.rating, chk.approved_system, chk.approved_rating);
      elsif chk.approved_rating is not null then
        new.profile := p || jsonb_build_object('skillSystem', chk.approved_system, 'rating', chk.approved_rating)
                         || public.rating_mark(chk.approved_system, chk.approved_rating, chk.approved_system, chk.approved_rating);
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

-- ------------------------------------------------------------------ 3. the share page and the guest website
-- 193's share_preview and 164's guest_people, word for word, except the
-- rating lines marked 250.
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
  -- unverified_utr_250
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
        -- A UTR above the line that no admin has approved yet (250): its number goes as unverifiedRating, so a page
        -- from before 250 still shows none; an approved one says ratingVerified.
        'rating', case when jsonb_typeof(pr.profile->'rating') = 'number' and not (pr.profile ? 'ratingUnverified') then pr.profile->'rating' end,
        'unverifiedRating', case when jsonb_typeof(pr.profile->'rating') = 'number' and pr.profile ? 'ratingUnverified' then pr.profile->'rating' end,
        'ratingVerified', case when pr.profile->'ratingVerified' = 'true'::jsonb then true end,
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
  -- unverified_utr_250
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', p.id,
           'name', coalesce(nullif(left(split_part(btrim(p.name), ' ', 1), 30), ''), p.handle),
           'handle', p.handle,
           'avatar_url', case when p.avatar_url like 'https://%' then left(p.avatar_url, 600) end,
           -- The level on their posts (as share_preview's profile card shows it): scale and number only.
           'skill_system', case when p.profile->>'skillSystem' in ('NTRP', 'UTR', 'ITF') then p.profile->>'skillSystem' end,
           -- A UTR above the line no admin has approved yet (250) goes as unverified_rating, so a page from before
           -- 250 still shows no number for it; an approved one says rating_verified.
           'rating', case when jsonb_typeof(p.profile->'rating') = 'number' and not (p.profile ? 'ratingUnverified') then p.profile->'rating' end,
           'unverified_rating', case when jsonb_typeof(p.profile->'rating') = 'number' and p.profile ? 'ratingUnverified' then p.profile->'rating' end,
           'rating_verified', case when p.profile->'ratingVerified' = 'true'::jsonb then true end))
         order by p.id), '[]'::jsonb)
  from public.profiles p
  where p.id = any (coalesce(ids, '{}'::uuid[])) and public.share_open(p.id)
$function$;

-- ------------------------------------------------------------------ 4. who is waiting now
-- First a copy of how things stand: every player with a rating check, their
-- profile and their check, as they are before this file (a second run keeps
-- the first copy). Server only.
create table if not exists private.rating_backup_250 (
  user_id uuid primary key,
  profile jsonb,
  rating_check jsonb not null,
  saved_at timestamptz not null default now()
);
revoke all on private.rating_backup_250 from public, anon, authenticated;
insert into private.rating_backup_250 (user_id, profile, rating_check)
  select rc.user_id, p.profile, to_jsonb(rc)
    from public.rating_checks rc join public.profiles p on p.id = rc.user_id
  on conflict (user_id) do nothing;

-- Each open UTR claim (27 on Dec 19) goes on its player's profile, marked Not
-- verified. Saved as an app from 241 on saves with no number in it, so the
-- rule itself shows what the check holds: no check is filed, changed or let go.
update public.profiles p
   set profile = (p.profile - 'rating') || '{"ratingCheckLive": true}'::jsonb
  from public.rating_checks rc
 where rc.user_id = p.id
   and rc.status in ('needs_link', 'pending', 'declined')
   and public.rating_shown_unverified(rc.system, rc.rating)
   and jsonb_typeof(p.profile) = 'object';

-- An approved UTR on show gets its Verified mark (none on Dec 19). Saved as it
-- is: the rule marks it, and changes no check.
update public.profiles p
   set profile = p.profile
  from public.rating_checks rc
 where rc.user_id = p.id and rc.approved_system = 'UTR' and jsonb_typeof(p.profile) = 'object';

-- ------------------------------------------------------------------ 5. checks
do $$
declare
  n int;
begin
  drop table if exists rating_250_shown;
  create temp table rating_250_shown on commit drop as
    select p.id, p.profile,
           case when jsonb_typeof(p.profile -> 'rating') = 'number' then (p.profile ->> 'rating')::numeric end as num,
           case p.profile ->> 'skillSystem' when 'UTR' then 'UTR' when 'ITF' then 'ITF' else 'NTRP' end as sys,
           rc.status, rc.system as claim_system, rc.rating as claim_rating, rc.approved_system, rc.approved_rating
      from public.profiles p left join public.rating_checks rc on rc.user_id = p.id
     where jsonb_typeof(p.profile) = 'object';
  -- Every open UTR claim is on its profile, as given, marked Not verified.
  select count(*) into n from rating_250_shown
   where status in ('needs_link', 'pending', 'declined') and public.rating_shown_unverified(claim_system, claim_rating)
     and not (profile ->> 'skillSystem' = 'UTR' and num is not null and num = claim_rating
              and profile ? 'ratingUnverified' and profile ? 'ratingCheck' and not profile ? 'ratingVerified');
  if n > 0 then
    raise exception 'Migration 250 stopped: % UTR players waiting for a check do not show their number marked Not verified. Nothing was changed.', n;
  end if;
  -- No profile shows a number above the line that is neither the approved one nor a UTR marked Not verified.
  select count(*) into n from rating_250_shown
   where num is not null and public.rating_needs_proof(sys, num)
     and not coalesce(approved_rating = num and approved_system = sys, false)
     and not (profile ->> 'skillSystem' = 'UTR' and profile ? 'ratingUnverified' and profile ? 'ratingCheck');
  if n > 0 then
    raise exception 'Migration 250 stopped: % profiles show a rating above the line with no check and no marker. Nothing was changed.', n;
  end if;
  -- The two markers only where they belong: on a UTR above the line, Verified only on the approved number.
  select count(*) into n from rating_250_shown
   where (profile ? 'ratingUnverified' or profile ? 'ratingVerified')
     and not (num is not null and public.rating_shown_unverified(profile ->> 'skillSystem', num)
              and (not profile ? 'ratingVerified'
                   or (approved_system = 'UTR' and approved_rating = num and not profile ? 'ratingUnverified')));
  if n > 0 then
    raise exception 'Migration 250 stopped: % profiles carry a Verified or Not verified marker they should not. Nothing was changed.', n;
  end if;
  -- An NTRP (or ITF) above the line still shows no number until it is approved.
  select count(*) into n from rating_250_shown
   where status in ('needs_link', 'pending', 'declined') and claim_system <> 'UTR' and approved_rating is null
     and (num is not null or not profile ? 'ratingCheck');
  if n > 0 then
    raise exception 'Migration 250 stopped: % NTRP players waiting for a check show a number. Nothing was changed.', n;
  end if;
  if public.rating_mark('UTR', 10.0, null, null) <> '{}'::jsonb
     or public.rating_mark('UTR', 10.1, null, null) <> '{"ratingCheck": true, "ratingUnverified": true}'::jsonb
     or public.rating_mark('UTR', 12.5, 'UTR', 12.5) <> '{"ratingVerified": true}'::jsonb
     or public.rating_mark('UTR', 12.5, 'UTR', 12.0) <> '{"ratingCheck": true, "ratingUnverified": true}'::jsonb
     or public.rating_mark('NTRP', 5.5, null, null) <> '{}'::jsonb
     or public.rating_mark('NTRP', 5.5, 'NTRP', 5.5) <> '{}'::jsonb
     or public.rating_mark('ITF', 2, null, null) <> '{}'::jsonb
     or public.rating_mark(null, 12, null, null) <> '{}'::jsonb then
    raise exception 'Migration 250 stopped: the Verified and Not verified markers read wrong. Nothing was changed.';
  end if;
  if position('unverified_utr_250' in (select prosrc from pg_proc where oid = 'public.share_preview(text, text)'::regprocedure)) = 0
     or position('unverified_utr_250' in (select prosrc from pg_proc where oid = 'private.guest_people(uuid[])'::regprocedure)) = 0
     or position('unverified_utr_250' in (select prosrc from pg_proc where oid = 'public.rating_proof_gate()'::regprocedure)) = 0 then
    raise exception 'Migration 250 stopped: a function was not replaced. Nothing was changed.';
  end if;
  if (select count(*) from private.rating_backup_250) < (select count(*) from public.rating_checks where status <> 'approved') then
    raise exception 'Migration 250 stopped: the copy of the rating checks is missing some. Nothing was changed.';
  end if;
  if has_function_privilege('anon', 'public.rating_mark(text, numeric, text, numeric)', 'execute')
     or has_function_privilege('anon', 'public.rating_shown_unverified(text, numeric)', 'execute') then
    raise exception 'Migration 250 stopped: signed-out visitors could call the marker functions. Nothing was changed.';
  end if;
end $$;

commit;
