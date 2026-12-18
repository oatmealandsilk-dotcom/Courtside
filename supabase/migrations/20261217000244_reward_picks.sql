-- CourtSide · migration 20261217000244: affiliates pick their reward gear
-- (Dec 17, owner: "And each tier people should be able to switch for
-- something. So tier 1 they can get a regular shirt or performance tee or
-- cap, and tier two same and then 3 and 4 is joggers hoodie etc they can make
-- an exchange"; then the steps themselves: "25,50,75", and "75 is sweapants
-- and ambassador"; and cash instead of the gear: "Or instead of a shot or
-- hoodie etc they can pick to get 80% of the referral number in cash so 25
-- referred would be 20 dollars cash", then "Ok so 60%").
--
-- NOT APPLIED. The lead applies it, through the owner's normal ship path for
-- database changes. Run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing: if a check below fails it stops, and nothing at all changes.
-- Safe to run more than once. Undo: supabase/rollback/244_undo.sql.
--
-- NEEDS MIGRATION 242 FIRST: apply 242 (downloads from an affiliate's link),
-- then this one. A step is reached on the same count the Invites page's ladder
-- shows: real players, plus half a player for each download from their link
-- that counts (242's link_download_counts, its capped "counted"; owner, Dec
-- 17: a download that didn't use the code is "worth .5 of a person"). Run
-- before 242, it stops at its first check and changes nothing. To undo 242
-- later, undo this one first (242's undo checks).
--
-- Numbered 244: branches and worktrees go up to 243 (243 is the Merch
-- page's). It can be renumbered to follow whatever goes live before it, as
-- long as it stays after 242.
--
-- In plain words, what changes:
--
--   1. affiliate_reward_picks, a small table: one row per affiliate per
--      reward step (25, 50 and 75 counted players). Each row is what they
--      picked for that step: the item (a tee, a performance tee or a cap at
--      25, the hoodie at 50, the sweatpants at 75), the colour (cream or
--      court green), the size, when they picked it, and when it was sent.
--      Or the item is 'cash' (60% of the step: $15, $30, $45, the app's
--      sums), with no colour or size. (The Ambassador badge at 75 is not a
--      row: it comes with the step, gear or cash.)
--      The gear is still sent by hand;
--      "sent" is the owner pressing Mark sent on Admin → Invites.
--
--      Which items each step offers is the app's list, not this table's
--      (src/features/invite/affiliate.ts, REWARDS[].choices). Moving a piece
--      to another step is an app change only: the table stores the item's id
--      and checks only that it looks like one. The steps themselves (25, 50,
--      75) are checked here and in that list; change both together.
--
--   2. Who may do what (row-level security):
--        * an affiliate sees their own picks, and nobody else's;
--        * picks, or changes a pick, only for a step they have reached, and
--          only until it is sent. "Reached" is the same number their Invites
--          page's ladder shows: counted players (my_affiliate_stats'), plus
--          half a player for each download from their link that counts
--          (migration 242's link_download_counts);
--        * admins see every pick and mark one sent. After that the affiliate
--          can no longer change it. Nobody can delete one from the app.
--
--   3. reward_step_reached(step): yes or no for the signed-in person only
--      (never anyone else's count). The rules above use it.
--
-- To see the picks in the SQL editor (read-only):
--   select p.handle, r.tier, r.item, r.colour, r.size, r.picked_at, r.sent_at
--     from public.affiliate_reward_picks r join public.profiles p on p.id = r.affiliate_id
--    order by r.sent_at nulls first, r.picked_at;

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
declare
  r record;
begin
  if to_regclass('public.profiles') is null or to_regclass('public.invite_qualifications') is null
     or to_regprocedure('public.is_affiliate(uuid)') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.invite_counts(uuid)') is null
     or to_regprocedure('public.my_affiliate_stats()') is null then
    raise exception 'Migration 244 stopped before changing anything: migrations 71, 80 and 147 have to run first.';
  end if;
  -- The half players from their link: migration 242's.
  if to_regprocedure('public.link_download_counts(uuid)') is null then
    raise exception 'Migration 244 stopped before changing anything: migration 242 (downloads from an affiliate''s link) has to run first.';
  end if;
  for r in select p.proname, p.prosrc as src from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('reward_step_reached', 'affiliate_reward_picks_guard') loop
    if position('reward_picks_244' in r.src) = 0 then
      raise exception 'Migration 244 stopped before changing anything: public.% already exists and is not this file''s. Compare before replacing it.', r.proname;
    end if;
  end loop;
  if to_regclass('public.affiliate_reward_picks') is not null and (
       select count(*) from information_schema.columns
        where table_schema = 'public' and table_name = 'affiliate_reward_picks'
          and column_name in ('affiliate_id', 'tier', 'item', 'colour', 'size', 'picked_at', 'sent_at')) <> 7 then
    raise exception 'Migration 244 stopped before changing anything: public.affiliate_reward_picks already exists and is not this file''s.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. the picks
create table if not exists public.affiliate_reward_picks (
  affiliate_id uuid not null references public.profiles(id) on delete cascade,
  -- The step, in counted players. To add or move a step, change this list and the app's REWARDS together.
  tier int not null constraint affiliate_reward_picks_tier check (tier in (25, 50, 75)),
  -- The app's item id ('tee', 'performance-tee', 'cap', 'hoodie', 'sweatpants', or 'cash'): only its shape is checked here.
  item text not null constraint affiliate_reward_picks_item check (item ~ '^[a-z][a-z0-9-]{1,31}$'),
  -- 'cream' or 'green' today; the shape only, so a new colour is an app change. None for cash.
  colour text constraint affiliate_reward_picks_colour check (colour ~ '^[a-z][a-z0-9-]{1,31}$'),
  -- Clothes XS to XXL; the cap 'one-size'. None for cash.
  size text constraint affiliate_reward_picks_size check (size in ('XS', 'S', 'M', 'L', 'XL', 'XXL', 'one-size')),
  -- Cash has no colour or size; a piece has both.
  constraint affiliate_reward_picks_cash check (
    case when item = 'cash' then colour is null and size is null else colour is not null and size is not null end
  ),
  picked_at timestamptz not null default now(),
  -- Set when the owner marks it sent (Admin → Invites); then the affiliate cannot change it.
  sent_at timestamptz,
  primary key (affiliate_id, tier)
);
-- Admin → Invites lists the ones not sent yet first.
create index if not exists affiliate_reward_picks_unsent_idx on public.affiliate_reward_picks (picked_at) where sent_at is null;

-- ------------------------------------------- 2. has the signed-in person reached a step
-- The Invites page's own number: counted players (invite_counts, as
-- my_affiliate_stats sends it), plus half a player for each download from
-- their link that counts (migration 242's link_download_counts, its capped
-- "counted"), as that page's ladder adds them: 24 players and 2 such
-- downloads reach 25; 24 and 1 do not. Only ever about auth.uid(): nobody
-- can ask about anyone else.
create or replace function public.reward_step_reached(p_tier int)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n numeric := 0;
begin
  -- reward_picks_244
  if me is null or p_tier is null or not public.is_affiliate(me) then return false; end if;
  n := coalesce((public.invite_counts(me)->>'qualified')::int, 0);
  if n < p_tier then
    n := n + 0.5 * coalesce((public.link_download_counts(me)->>'counted')::int, 0);
  end if;
  return n >= p_tier;
end $$;
revoke all on function public.reward_step_reached(int) from public, anon;
-- The rules below run as the person asking, so they need to be able to ask it.
grant execute on function public.reward_step_reached(int) to authenticated;

-- --------------------------------------------------- 3. a pick kept tidy
-- A pick stays with its affiliate and its step. Changing the item, colour or
-- size stamps a new picked_at; marking it sent stamps the server's own time.
create or replace function public.affiliate_reward_picks_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  -- reward_picks_244
  new.item := lower(btrim(new.item));
  new.colour := lower(btrim(new.colour));
  if tg_op = 'INSERT' then
    new.picked_at := now();
    if new.sent_at is not null then new.sent_at := now(); end if;
    return new;
  end if;
  if new.affiliate_id is distinct from old.affiliate_id or new.tier is distinct from old.tier then
    raise exception 'A pick stays with its affiliate and its step.';
  end if;
  if (new.item, new.colour, new.size) is distinct from (old.item, old.colour, old.size) then
    new.picked_at := now();
  else
    new.picked_at := old.picked_at;
  end if;
  if new.sent_at is not null and old.sent_at is null then new.sent_at := now(); end if;
  return new;
end $$;
revoke all on function public.affiliate_reward_picks_guard() from public, anon, authenticated;

drop trigger if exists affiliate_reward_picks_guard on public.affiliate_reward_picks;
create trigger affiliate_reward_picks_guard before insert or update on public.affiliate_reward_picks
  for each row execute function public.affiliate_reward_picks_guard();

-- --------------------------------------------------------- 4. who may do what
alter table public.affiliate_reward_picks enable row level security;
revoke all on table public.affiliate_reward_picks from public, anon, authenticated;
grant select on table public.affiliate_reward_picks to authenticated;
-- Only these columns can be written from the app: never picked_at, and sent_at only as an update (admins, below).
grant insert (affiliate_id, tier, item, colour, size) on table public.affiliate_reward_picks to authenticated;
grant update (item, colour, size, sent_at) on table public.affiliate_reward_picks to authenticated;

drop policy if exists "reward picks: own, admins all" on public.affiliate_reward_picks;
create policy "reward picks: own, admins all" on public.affiliate_reward_picks
  for select to authenticated
  using (affiliate_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "reward picks: pick a reached step" on public.affiliate_reward_picks;
create policy "reward picks: pick a reached step" on public.affiliate_reward_picks
  for insert to authenticated
  with check (affiliate_id = (select auth.uid()) and sent_at is null and public.reward_step_reached(tier));

drop policy if exists "reward picks: change until sent" on public.affiliate_reward_picks;
create policy "reward picks: change until sent" on public.affiliate_reward_picks
  for update to authenticated
  using (affiliate_id = (select auth.uid()) and sent_at is null)
  with check (affiliate_id = (select auth.uid()) and sent_at is null and public.reward_step_reached(tier));

drop policy if exists "reward picks: admins mark sent" on public.affiliate_reward_picks;
create policy "reward picks: admins mark sent" on public.affiliate_reward_picks
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ------------------------------------------------------ 5. checked before it is kept
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.affiliate_reward_picks'::regclass) then
    raise exception 'Migration 244 stopped: row-level security is off on affiliate_reward_picks. Nothing was changed.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'affiliate_reward_picks') <> 4 then
    raise exception 'Migration 244 stopped: affiliate_reward_picks does not have exactly its four rules. Nothing was changed.';
  end if;
  if has_table_privilege('anon', 'public.affiliate_reward_picks', 'select')
     or has_table_privilege('anon', 'public.affiliate_reward_picks', 'insert')
     or has_table_privilege('authenticated', 'public.affiliate_reward_picks', 'delete')
     or has_column_privilege('authenticated', 'public.affiliate_reward_picks', 'picked_at', 'update')
     or has_column_privilege('authenticated', 'public.affiliate_reward_picks', 'sent_at', 'insert')
     or has_column_privilege('authenticated', 'public.affiliate_reward_picks', 'tier', 'update')
     or not has_table_privilege('authenticated', 'public.affiliate_reward_picks', 'select')
     or has_function_privilege('anon', 'public.reward_step_reached(int)', 'execute')
     or not has_function_privilege('authenticated', 'public.reward_step_reached(int)', 'execute') then
    raise exception 'Migration 244 stopped: who may use what is not as it should be. Nothing was changed.';
  end if;
  -- Nobody signed in reaches anything.
  if public.reward_step_reached(25) then
    raise exception 'Migration 244 stopped: reward_step_reached says yes with nobody signed in. Nothing was changed.';
  end if;
end $$;

commit;
