-- CourtSide · undo of migration 20261216000241: ratings above the line no longer
-- need proof. Every number that was waiting for a check goes back on its
-- player's profile, as they last gave it (shown to everyone again, as before),
-- the rule comes off profiles, and the checks, their links and the admin page's
-- functions are deleted. The app keeps working: with no checks it shows every
-- rating as it did before, and its Admin → Ratings page just shows none.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

-- The rule off first, so putting the numbers back is not filed as checks again.
drop trigger if exists rating_proof_gate on public.profiles;

do $$
begin
  if to_regclass('public.rating_checks') is not null then
    -- The number waiting for a check (needs a link, with an admin, or turned down) goes back on the profile.
    execute $sql$
      update public.profiles p
         set profile = (coalesce(p.profile, '{}'::jsonb) - 'ratingCheck')
                       || jsonb_build_object('skillSystem', rc.system, 'rating', rc.rating)
        from public.rating_checks rc
       where rc.user_id = p.id and rc.status in ('needs_link', 'pending', 'declined')
    $sql$;
  end if;
end $$;

-- Any marker left (a number that was never a rating, or one sent with a new profile): just the marker goes.
update public.profiles set profile = profile - 'ratingCheck' where profile ? 'ratingCheck';

drop function if exists public.rating_checks_for_review();
drop function if exists public.approve_rating(uuid, text, numeric);
drop function if exists public.approve_rating(uuid);
drop function if exists public.decline_rating(uuid, text);
drop function if exists public.rating_proof_gate();
drop table if exists public.rating_checks;
drop function if exists public.rating_proof_link(text);
drop function if exists public.rating_scale_top(text);
drop function if exists public.rating_needs_proof(text, numeric);

do $$
begin
  if exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'rating_proof_gate')
     or to_regclass('public.rating_checks') is not null
     or exists (select 1 from public.profiles where profile ? 'ratingCheck') then
    raise exception 'Undo of 241 stopped: something of it is still there. Nothing was changed.';
  end if;
end $$;

commit;
