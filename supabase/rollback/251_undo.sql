-- CourtSide · undo of migration 20261219000251: a high NTRP that no admin has
-- approved is taken off its player's profile again, as 250 had it (no number
-- shown to anyone else until approved), and an approved NTRP's Verified mark
-- goes. UTR stays as 250 left it. The checks themselves (links, the admin's
-- list, approvals) are not touched.
--
-- Puts rating_shown_unverified back to 250's, word for word.
--
-- KEPT on purpose: private.rating_backup_251, the copy 251 made before it
-- changed anything. To remove it as well, run the line at the very bottom.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 1. 250's list: UTR only
create or replace function public.rating_shown_unverified(p_system text, p_rating numeric)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(p_system = 'UTR', false) and public.rating_needs_proof(p_system, p_rating)
$$;
revoke all on function public.rating_shown_unverified(text, numeric) from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. off the profiles again
-- Each NTRP shown Not verified is saved again as the app saves it (its number,
-- the flag that it knows the rule): the rule finds the same claim on file,
-- changes no check, and shows the approved number if there is one, else none.
update public.profiles
   set profile = (profile - 'ratingUnverified' - 'ratingVerified') || '{"ratingCheckLive": true}'::jsonb
 where jsonb_typeof(profile) = 'object' and profile ? 'ratingUnverified' and coalesce(profile ->> 'skillSystem', '') <> 'UTR';
-- An approved NTRP's Verified mark goes; the approved number stays shown.
update public.profiles
   set profile = profile - 'ratingVerified'
 where jsonb_typeof(profile) = 'object' and profile ? 'ratingVerified' and coalesce(profile ->> 'skillSystem', '') <> 'UTR';

-- ------------------------------------------------------------------ 3. checks
do $$
begin
  if md5((select prosrc from pg_proc where oid = 'public.rating_shown_unverified(text, numeric)'::regprocedure)) <> 'a042a6109ae838ea8b14994271e80db1' then
    raise exception 'Undo of 251 stopped: rating_shown_unverified did not go back to 250''s. Nothing was changed.';
  end if;
  if exists (select 1 from public.profiles where (profile ? 'ratingUnverified' or profile ? 'ratingVerified') and coalesce(profile ->> 'skillSystem', '') <> 'UTR') then
    raise exception 'Undo of 251 stopped: an NTRP profile still carries a Verified or Not verified marker. Nothing was changed.';
  end if;
  if exists (select 1 from public.rating_checks rc join public.profiles p on p.id = rc.user_id
              where rc.system = 'NTRP' and rc.status <> 'approved' and rc.approved_rating is null
                and jsonb_typeof(p.profile -> 'rating') = 'number') then
    raise exception 'Undo of 251 stopped: an NTRP waiting for its check still shows a number. Nothing was changed.';
  end if;
end $$;

commit;

-- Only once the copy is no longer wanted (not part of the undo):
-- drop table if exists private.rating_backup_251;
