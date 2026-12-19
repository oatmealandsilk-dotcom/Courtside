-- CourtSide · migration 20261219000251: a high NTRP is shown too, marked "Not
-- verified", until an admin approves it (Dec 19, owner: "Bring back nrtp too",
-- after 250's "Also high utr can be displayed but it won't be verified" and
-- "Also give back everyone UTR. Every current can keep theirs").
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing: if a check below fails it stops, and nothing at all changes.
-- Safe to run more than once. Undo: supabase/rollback/251_undo.sql.
--
-- Ship order: the app first (branch fix/ntrp-back, by an over-the-air update
-- and the website), then this file. The app from 250 (OTA 242a7654) would
-- show a restored NTRP with no "Not verified" beside it; apps from before 250
-- show none.
--
-- In plain words, what changes (NTRP, as 250 did for UTR):
--
--   1. An NTRP above 4.5 that no admin has approved yet is shown on the
--      player's profile as they entered it, marked Not verified; once an admin
--      approves it, marked Verified. rating_shown_unverified (250) now names
--      NTRP as well as UTR: 250's rule, share page and guest website follow it.
--   2. Everyone waiting now (6 NTRP players on Dec 19, all still to send a
--      link) has their NTRP put back on their profile, marked. No check is
--      deleted: the link is still asked for, and an admin can still approve.
--   3. Before anything changes, each player with a rating check has their
--      profile and their check copied to private.rating_backup_251 (kept; the
--      undo does not remove it).
--
-- What does not change: ITF (the app never sets it) still shows no number
-- until approved; ratings at or below the line; UTR (as 250 left it); the
-- proof request, approve_rating, decline_rating and the admin list.
--
-- Needs migration 250 (live). Stops before changing anything if 250's marker
-- function or rule has changed since Dec 19.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
declare
  src text;
begin
  if to_regclass('public.rating_checks') is null
     or to_regprocedure('public.rating_mark(text, numeric, text, numeric)') is null
     or to_regprocedure('public.rating_shown_unverified(text, numeric)') is null
     or position('unverified_utr_250' in coalesce((select prosrc from pg_proc where oid = to_regprocedure('public.rating_proof_gate()')), '')) = 0
     or md5((select prosrc from pg_proc where oid = 'public.rating_mark(text, numeric, text, numeric)'::regprocedure)) <> '0d1c4eeeae1f3fbfd68b941755280acc'
     or position('unverified_utr_250' in (select prosrc from pg_proc where oid = 'private.guest_people(uuid[])'::regprocedure)) = 0
     or position('unverified_utr_250' in (select prosrc from pg_proc where oid = 'public.share_preview(text, text)'::regprocedure)) = 0 then
    raise exception 'Migration 251 stopped before changing anything: migration 250 (unverified UTR) has to be live first, as it was on Dec 19.';
  end if;
  src := (select prosrc from pg_proc where oid = 'public.rating_shown_unverified(text, numeric)'::regprocedure);
  if md5(src) <> 'a042a6109ae838ea8b14994271e80db1' and position('ntrp_back_251' in src) = 0 then
    raise exception 'Migration 251 stopped before changing anything: rating_shown_unverified has changed since Dec 19 (md5 %). Bring this file up to date with that change first.', md5(src);
  end if;
end $$;

-- ------------------------------------------------------------------ 1. which are shown unchecked
-- A rating above the line that is shown before an admin approves it, marked
-- Not verified: a UTR (250) or an NTRP (251). ITF above the line stays off the
-- profile until approved (241). The app's ratingProof.ts SHOWN_UNVERIFIED
-- names the same two.
create or replace function public.rating_shown_unverified(p_system text, p_rating numeric)
returns boolean language sql immutable set search_path = public as $$
  -- ntrp_back_251
  select coalesce(p_system in ('UTR', 'NTRP'), false) and public.rating_needs_proof(p_system, p_rating)
$$;
revoke all on function public.rating_shown_unverified(text, numeric) from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. a copy first
-- Every player with a rating check, their profile and their check, as they
-- are before this file (a second run keeps the first copy). Server only.
create table if not exists private.rating_backup_251 (
  user_id uuid primary key,
  profile jsonb,
  rating_check jsonb not null,
  saved_at timestamptz not null default now()
);
revoke all on private.rating_backup_251 from public, anon, authenticated;
insert into private.rating_backup_251 (user_id, profile, rating_check)
  select rc.user_id, p.profile, to_jsonb(rc)
    from public.rating_checks rc join public.profiles p on p.id = rc.user_id
  on conflict (user_id) do nothing;

-- ------------------------------------------------------------------ 3. who is waiting now
-- Each open NTRP claim (6 on Dec 19) goes on its player's profile, as they
-- entered it, marked Not verified. Saved as an app from 241 on saves with no
-- number in it, so 250's rule shows what the check holds: no check is filed,
-- changed or let go.
update public.profiles p
   set profile = (p.profile - 'rating') || '{"ratingCheckLive": true}'::jsonb
  from public.rating_checks rc
 where rc.user_id = p.id
   and rc.status in ('needs_link', 'pending', 'declined')
   and rc.system = 'NTRP'
   and public.rating_shown_unverified(rc.system, rc.rating)
   and jsonb_typeof(p.profile) = 'object';

-- An approved NTRP on show gets its Verified mark (none on Dec 19). Saved as it
-- is: the rule marks it, and changes no check.
update public.profiles p
   set profile = p.profile
  from public.rating_checks rc
 where rc.user_id = p.id and rc.approved_system = 'NTRP' and jsonb_typeof(p.profile) = 'object';

-- ------------------------------------------------------------------ 4. checks
do $$
declare
  n int;
begin
  drop table if exists rating_251_shown;
  create temp table rating_251_shown on commit drop as
    select p.id, p.profile,
           case when jsonb_typeof(p.profile -> 'rating') = 'number' then (p.profile ->> 'rating')::numeric end as num,
           case p.profile ->> 'skillSystem' when 'UTR' then 'UTR' when 'ITF' then 'ITF' else 'NTRP' end as sys,
           rc.status, rc.system as claim_system, rc.rating as claim_rating, rc.approved_system, rc.approved_rating
      from public.profiles p left join public.rating_checks rc on rc.user_id = p.id
     where jsonb_typeof(p.profile) = 'object';
  -- Every open UTR or NTRP claim is on its profile, as given, marked Not verified.
  select count(*) into n from rating_251_shown
   where status in ('needs_link', 'pending', 'declined') and public.rating_shown_unverified(claim_system, claim_rating)
     and not (profile ->> 'skillSystem' = claim_system and num is not null and num = claim_rating
              and profile ? 'ratingUnverified' and profile ? 'ratingCheck' and not profile ? 'ratingVerified');
  if n > 0 then
    raise exception 'Migration 251 stopped: % players waiting for a check do not show their number marked Not verified. Nothing was changed.', n;
  end if;
  -- No profile shows a number above the line that is neither the approved one nor marked Not verified.
  select count(*) into n from rating_251_shown
   where num is not null and public.rating_needs_proof(sys, num)
     and not coalesce(approved_rating = num and approved_system = sys, false)
     and not (public.rating_shown_unverified(profile ->> 'skillSystem', num) and profile ? 'ratingUnverified' and profile ? 'ratingCheck');
  if n > 0 then
    raise exception 'Migration 251 stopped: % profiles show a rating above the line with no check and no marker. Nothing was changed.', n;
  end if;
  -- The two markers only where they belong: on a UTR or NTRP above the line, Verified only on the approved number.
  select count(*) into n from rating_251_shown
   where (profile ? 'ratingUnverified' or profile ? 'ratingVerified')
     and not (num is not null and public.rating_shown_unverified(profile ->> 'skillSystem', num)
              and (not profile ? 'ratingVerified'
                   or (approved_system = profile ->> 'skillSystem' and approved_rating = num and not profile ? 'ratingUnverified')));
  if n > 0 then
    raise exception 'Migration 251 stopped: % profiles carry a Verified or Not verified marker they should not. Nothing was changed.', n;
  end if;
  -- An ITF above the line still shows no number until it is approved.
  select count(*) into n from rating_251_shown
   where status in ('needs_link', 'pending', 'declined') and claim_system = 'ITF' and approved_rating is null
     and (num is not null or not profile ? 'ratingCheck');
  if n > 0 then
    raise exception 'Migration 251 stopped: % ITF players waiting for a check show a number. Nothing was changed.', n;
  end if;
  if public.rating_mark('NTRP', 4.5, null, null) <> '{}'::jsonb
     or public.rating_mark('NTRP', 5.0, null, null) <> '{"ratingCheck": true, "ratingUnverified": true}'::jsonb
     or public.rating_mark('NTRP', 5.5, 'NTRP', 5.5) <> '{"ratingVerified": true}'::jsonb
     or public.rating_mark('NTRP', 5.5, 'NTRP', 5.0) <> '{"ratingCheck": true, "ratingUnverified": true}'::jsonb
     or public.rating_mark('UTR', 10.0, null, null) <> '{}'::jsonb
     or public.rating_mark('UTR', 12.5, null, null) <> '{"ratingCheck": true, "ratingUnverified": true}'::jsonb
     or public.rating_mark('UTR', 12.5, 'UTR', 12.5) <> '{"ratingVerified": true}'::jsonb
     or public.rating_mark('ITF', 2, null, null) <> '{}'::jsonb
     or public.rating_mark(null, 5.5, null, null) <> '{}'::jsonb then
    raise exception 'Migration 251 stopped: the Verified and Not verified markers read wrong. Nothing was changed.';
  end if;
  if (select count(*) from private.rating_backup_251) < (select count(*) from public.rating_checks where status <> 'approved') then
    raise exception 'Migration 251 stopped: the copy of the rating checks is missing some. Nothing was changed.';
  end if;
  if has_function_privilege('anon', 'public.rating_shown_unverified(text, numeric)', 'execute') then
    raise exception 'Migration 251 stopped: signed-out visitors could call rating_shown_unverified. Nothing was changed.';
  end if;
end $$;

commit;
