-- CourtSide · migration 20261216000241: a high rating needs proof (Dec 16,
-- owner: "how can we prevent people from setting their utr as like 16.5", then
-- "any utr above 10 needs to link their utr or usta profile", then "nrtp above
-- 4.5").
--
-- NOT APPLIED. The lead applies it, through the owner's normal ship path for
-- database changes. Run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing: if a check below fails it stops, and nothing at all changes.
-- Safe to run more than once. Undo: supabase/rollback/241_undo.sql.
--
-- Numbered 241: branches go up to 240. It needs nothing newer than migration
-- 123, so it can be renumbered to follow whatever goes live before it.
--
-- Ship order: the app first (branch feature/rating-proof, by an over-the-air
-- update), then this file once that update has reached phones. An app from
-- before it shows a player whose number is hidden here as "UTR 3.0" (its empty
-- profile's number); the new app shows no number for them.
--
-- In plain words, what changes:
--
--   1. The line: UTR above 10.0, or NTRP above 4.5 (ITF, which the app never
--      sets, always). public.rating_needs_proof() holds the two numbers; the
--      app's src/features/players/ratingProof.ts holds the same two.
--   2. A rating above the line is shown to nobody else until an admin has
--      approved it. The player's profile keeps no number for it (and a marker,
--      "ratingCheck", so the app shows none rather than a made-up one), and
--      the number waits in public.rating_checks with the link they sent: a page
--      of their own on utrsports.net or usta.com. Only they and admins can read
--      that row; nobody can write it except the code in this file.
--   3. An admin approves or declines on the app's Admin page (Settings → Admin
--      → Ratings): approve_rating() puts the number on the profile (only the
--      number the admin was shown: one changed meanwhile is not approved);
--      decline_rating() keeps it off and tells the player in the app (no push
--      alert, no email) to send a different link or change the number.
--   4. Changing an approved rating to another number above the line needs a
--      new check (the approved one stays shown meanwhile). Going back to the
--      approved number, or to any number at or below the line, just works.
--   5. Players who already have a rating above the line (27 on Dec 16: 21 UTR
--      above 10, 6 NTRP above 4.5) have their number taken off their profile
--      and filed as waiting for a link. The app asks them once, calmly, on their
--      own Profile. The 2 of them who already sent CourtSide a UTR link with a
--      coach application go straight to the admin's list with that link.
--   6. Junk in the rating (a word, a number past the top of its scale) is never
--      shown to anyone, and a scale is saved only as NTRP, UTR or ITF (any
--      other words there are read and saved as NTRP).
--
-- What does not change: ratings at or below the line, who can read profiles,
-- coach applications, a hit's own level range, and everything that reads the
-- profile (a missing number reads as none: the share page, the guest list and
-- level-matched hit alerts already skip it).
--
-- An app from before this (no "ratingCheckLive" flag on its save) never knows
-- about a number waiting for a check, and would save its empty profile's 3.0
-- over it. So while a check is open, a save without the flag leaves the rating
-- and the scale exactly as they are.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
begin
  if to_regclass('public.profiles') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'profile')
     or to_regprocedure('public.is_admin()') is null
     or to_regclass('public.coach_applications') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coach_applications' and column_name = 'utr_link') then
    raise exception 'Migration 241 stopped before changing anything: it needs profiles.profile, is_admin() and coach_applications.utr_link (migrations 1, 17 and 23).';
  end if;
  if exists (select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
             where t.tgrelid = 'public.profiles'::regclass and t.tgname = 'rating_proof_gate'
               and p.proname <> 'rating_proof_gate') then
    raise exception 'Migration 241 stopped before changing anything: another trigger is called rating_proof_gate. Ask Claude to look.';
  end if;
  if exists (select 1 from public.profiles where profile ? 'ratingCheck' or profile ? 'ratingCheckLive' or profile ? 'ratingProofLink')
     and to_regclass('public.rating_checks') is null then
    raise exception 'Migration 241 stopped before changing anything: profiles already use the names ratingCheck, ratingCheckLive or ratingProofLink. Ask Claude to look.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the line
-- The two numbers live here and in the app's ratingProof.ts (PROOF_LINE).
-- Any scale but UTR and ITF is read as NTRP, as the app's level pill shows it.
create or replace function public.rating_needs_proof(p_system text, p_rating numeric)
returns boolean language sql immutable set search_path = public as $$
  select case
    when p_rating is null then false
    when p_system = 'UTR' then p_rating > 10.0
    when p_system = 'ITF' then true
    else p_rating > 4.5
  end
$$;

-- The top of each scale (the app's ratingScales.ts): past it, a number is junk.
create or replace function public.rating_scale_top(p_system text)
returns numeric language sql immutable set search_path = public as $$
  select case when p_system = 'UTR' then 16.5 when p_system = 'ITF' then 10 else 7.0 end
$$;

-- A link that can prove a rating, as the app checks it (coach-apply.tsx's own
-- checks): a page on utrsports.net or usta.com, "https://" put in front when it
-- was left off, one piece, 300 characters at most. A longer one is kept as its
-- page alone, without what follows "?" or "#" (the UTR app's share links carry
-- hundreds of characters of tracking after the profile's address; one live
-- coach application's is 521 long). Null when it is not such a link.
create or replace function public.rating_proof_link(p_link text)
returns text language sql immutable set search_path = public as $$
  select case
    when l is null or length(l) > 300 or l ~ '\s' then null
    when l ~* '^https?://([a-z0-9-]+\.)*utrsports\.net/\S+$' then l
    when l ~* '^https?://([a-z0-9-]+\.)*usta\.com/\S*$' then l
  end
  from (select case when length(f) > 300 then split_part(split_part(f, '#', 1), '?', 1) else f end as l
          from (select case when btrim(coalesce(p_link, '')) = '' then null
                            when btrim(p_link) ~* '^https?://' then btrim(p_link)
                            else 'https://' || btrim(p_link) end as f) y) x
$$;

revoke all on function public.rating_needs_proof(text, numeric) from public, anon;
revoke all on function public.rating_scale_top(text) from public, anon;
revoke all on function public.rating_proof_link(text) from public, anon;
grant execute on function public.rating_needs_proof(text, numeric) to authenticated;
grant execute on function public.rating_scale_top(text) to authenticated;
grant execute on function public.rating_proof_link(text) to authenticated;

-- ------------------------------------------------------------------ 2. the checks
-- One row a player, while a number above the line is waiting, and after one
-- was approved (approved_*: shown on their profile, and fine to go back to).
create table if not exists public.rating_checks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  system text not null check (system in ('NTRP', 'UTR', 'ITF')),
  rating numeric not null check (rating >= 0 and rating <= 16.5),
  link text check (link is null or length(link) <= 300),
  status text not null default 'needs_link' check (status in ('needs_link', 'pending', 'approved', 'declined')),
  note text check (note is null or length(note) <= 300),
  approved_system text check (approved_system is null or approved_system in ('NTRP', 'UTR', 'ITF')),
  approved_rating numeric check (approved_rating is null or (approved_rating >= 0 and approved_rating <= 16.5)),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rating_checks_waiting on public.rating_checks (status, submitted_at) where status in ('needs_link', 'pending');

alter table public.rating_checks enable row level security;
-- Read: your own row, and admins every row. Written only by the code in this
-- file (security definer): the app can neither file a check nor approve one.
revoke all on public.rating_checks from public, anon, authenticated;
grant select on public.rating_checks to authenticated;
drop policy if exists "your own rating check" on public.rating_checks;
create policy "your own rating check" on public.rating_checks
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ------------------------------------------------------------------ 3. the rule
-- Runs as a profile is saved. Takes what only the app and this file speak out
-- of the bundle (ratingCheckLive, ratingProofLink, and the app's own ratingClaim
-- and ratingApproved, never meant to be saved), sets the marker itself, files a
-- number above the line as a check, and publishes only what may be shown.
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

drop trigger if exists rating_proof_gate on public.profiles;
create trigger rating_proof_gate before insert or update of profile on public.profiles
  for each row execute function public.rating_proof_gate();

-- ------------------------------------------------------------------ 4. the admin page
-- Everyone waiting: those with a link first (the admin's to check), oldest
-- first; then those still to send one. Admins only.
create or replace function public.rating_checks_for_review()
returns table (user_id uuid, name text, handle text, system text, rating numeric, link text, status text,
               submitted_at timestamptz, approved_system text, approved_rating numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    select rc.user_id, p.name, p.handle, rc.system, rc.rating, rc.link, rc.status, rc.submitted_at, rc.approved_system, rc.approved_rating
      from public.rating_checks rc join public.profiles p on p.id = rc.user_id
     where rc.status in ('pending', 'needs_link')
     order by (rc.status = 'pending') desc, rc.submitted_at nulls last, rc.updated_at
     limit 500;
end $$;
revoke all on function public.rating_checks_for_review() from public, anon;
grant execute on function public.rating_checks_for_review() to authenticated;

-- Approve: the number goes on their profile (the rule above lets the approved
-- number through). The admin's app sends the scale and number it showed them,
-- and only that claim is approved: a player who changes the number while the
-- admin has the page open (their link goes on with a new number) is not
-- approved for one nobody looked at. False when nothing with a link is waiting
-- with that number (then the admin's list loads again).
drop function if exists public.approve_rating(uuid);
create or replace function public.approve_rating(p_user uuid, p_system text, p_rating numeric)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  chk public.rating_checks%rowtype;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into chk from public.rating_checks where user_id = p_user and status = 'pending' for update;
  if not found then return false; end if;
  if chk.system is distinct from p_system or chk.rating is distinct from p_rating then return false; end if;
  update public.rating_checks
    set status = 'approved', approved_system = chk.system, approved_rating = chk.rating, note = null,
        reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where user_id = p_user;
  update public.profiles
    set profile = coalesce(profile, '{}'::jsonb) - 'ratingCheck'
                  || jsonb_build_object('skillSystem', chk.system, 'rating', chk.rating, 'ratingCheckLive', true)
    where id = p_user;
  return true;
end $$;
revoke all on function public.approve_rating(uuid, text, numeric) from public, anon;
grant execute on function public.approve_rating(uuid, text, numeric) to authenticated;

-- Decline: the number stays off their profile; their link is let go, so the
-- app asks for a different one, with the admin's note. False when there is
-- nothing waiting with a link.
create or replace function public.decline_rating(p_user uuid, p_note text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.rating_checks
    set status = 'declined', link = null, note = nullif(left(btrim(coalesce(p_note, '')), 300), ''),
        reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where user_id = p_user and status = 'pending';
  return found;
end $$;
revoke all on function public.decline_rating(uuid, text) from public, anon;
grant execute on function public.decline_rating(uuid, text) to authenticated;

-- ------------------------------------------------------------------ 5. who has one already
-- Every rating above the line goes through the rule once: taken off the
-- profile and filed as waiting for a link. Done as the database itself (no
-- app flag, no check open yet), so the rule's ordinary path does it.
update public.profiles
   set profile = profile
 where jsonb_typeof(profile) = 'object'
   and profile ? 'rating'
   and case when jsonb_typeof(profile -> 'rating') <> 'number' then true
            else public.rating_needs_proof(case profile ->> 'skillSystem' when 'UTR' then 'UTR' when 'ITF' then 'ITF' else 'NTRP' end,
                                           (profile ->> 'rating')::numeric)
                 or (profile ->> 'rating')::numeric < 0
                 or (profile ->> 'rating')::numeric > public.rating_scale_top(case profile ->> 'skillSystem' when 'UTR' then 'UTR' when 'ITF' then 'ITF' else 'NTRP' end)
       end;

-- Those who already sent CourtSide a UTR or USTA link (with a coach
-- application, newest first) go straight to the admin's list with it.
update public.rating_checks rc
   set link = l.link, status = 'pending', submitted_at = now(), updated_at = now()
  from (select distinct on (ca.user_id) ca.user_id,
               coalesce(public.rating_proof_link(ca.utr_link), public.rating_proof_link(ca.ntrp_link)) as link
          from public.coach_applications ca
         where coalesce(public.rating_proof_link(ca.utr_link), public.rating_proof_link(ca.ntrp_link)) is not null
         order by ca.user_id, ca.created_at desc) l
 where rc.user_id = l.user_id and rc.status = 'needs_link';

-- ------------------------------------------------------------------ 6. checks
do $$
declare
  shown int;
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'rating_proof_gate' and tgenabled <> 'D') then
    raise exception 'Migration 241 stopped: the rating rule is not on profiles. Nothing was changed.';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.rating_checks'::regclass) then
    raise exception 'Migration 241 stopped: rating_checks is not private. Nothing was changed.';
  end if;
  if has_table_privilege('authenticated', 'public.rating_checks', 'insert')
     or has_table_privilege('authenticated', 'public.rating_checks', 'update')
     or has_table_privilege('anon', 'public.rating_checks', 'select')
     or has_function_privilege('anon', 'public.approve_rating(uuid, text, numeric)', 'execute')
     or has_function_privilege('anon', 'public.decline_rating(uuid, text)', 'execute')
     or has_function_privilege('anon', 'public.rating_checks_for_review()', 'execute') then
    raise exception 'Migration 241 stopped: the app could write rating checks, or signed-out visitors read them. Nothing was changed.';
  end if;
  -- No profile shows a number above the line that is not the approved one.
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
    raise exception 'Migration 241 stopped: % profiles still show a rating above the line. Nothing was changed.', shown;
  end if;
  if public.rating_needs_proof('UTR', 10.0) or not public.rating_needs_proof('UTR', 10.1)
     or public.rating_needs_proof('NTRP', 4.5) or not public.rating_needs_proof('NTRP', 5.0)
     or public.rating_proof_link('app.utrsports.net/profiles/123') is null
     or public.rating_proof_link('https://example.com/utrsports.net/x') is not null
     or public.rating_proof_link('https://app.utrsports.net/profiles/123?t=' || repeat('a', 400)) is distinct from 'https://app.utrsports.net/profiles/123' then
    raise exception 'Migration 241 stopped: the line or the link check reads wrong. Nothing was changed.';
  end if;
end $$;

commit;
