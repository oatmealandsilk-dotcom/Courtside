-- CourtSide · migration 20261217000242: downloads from an affiliate's link.
--
-- NOT APPLIED — run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing: if a check fails, it stops and nothing at all changes.
-- Safe to run more than once.
--
-- Owner, Dec 17: "ok so lets just make it so it send straight to app store
-- and ill tell them to use their link. and then also make them a area under
-- their invites that show like downloaded with your code but didnt credit
-- you. ythose could be 50c per" — "worth .5 of a person. but if they use his
-- code and complete then its 1 dollar and 1 person worth".
--
-- What changes:
--
--   * An affiliate's link (courtsidebase.com/?ref=<handle or code>) now sends
--     an iPhone straight to the App Store as Apple's campaign link,
--     ct=ref-<handle or code> (the website, branch ship/store-direct). Apple
--     counts the App Store downloads per campaign. The asc-campaigns edge
--     function reads those counts twice a day from the App Store Connect API
--     ("App Downloads Detailed" report, its Campaign column) into
--     link_campaign_downloads: first-time downloads per day and campaign.
--     Every campaign is kept; only ref-<handle or code> ones are paid.
--   * The rule, per affiliate, counted from the day the links went straight
--     to the App Store ('store_direct_since' in server_settings, set here to
--     the moment this runs):
--       downloads    = Apple's first-time downloads for ct ref-<their handle>
--                      or ref-<any short code of theirs>
--       credited     = players credited to them who signed up since then
--       didn't use the code (uncredited) = downloads − credited, never below 0
--     Each uncredited download pays 50¢ and counts as half a player on the
--     rewards ladder. A credited, real player still pays $1 and counts as one.
--   * The cap (owner, Dec 17: "yes add the cap", to "Should I add the cap, so
--     50¢ downloads can't be more than 3 times an affiliate's real players?"):
--     the 50¢ downloads counted (paid, and halves on the ladder) are never
--     more than 3 for each real ($1) player of theirs who joined since the
--     switch. 4 such players: at most 12 downloads ($6), even if Apple shows
--     100. The 3 is link_cap_per_player() below, the one place it is set
--     (the app shows the number the server sends).
--     Nobody is paid twice: every credited sign-up takes one download out of
--     the 50¢ pile, and downloads already paid for are never owed again (if
--     the pile shrinks later, nothing is taken back and nothing more is owed
--     until it grows past what was paid).
--   * Payouts for downloads are written in their own record,
--     link_download_payouts, so the players' payouts (invite_payouts) and
--     everything already paid stay exactly as they are.
--   * my_affiliate_stats (the affiliate's own Invites page) and
--     admin_invite_summary (Admin → Invites) each gain a "link" block with
--     those numbers; nothing they already said changes. An affiliate whose
--     link brought downloads now shows on Admin → Invites even with nobody
--     credited yet. admin_mark_affiliate_paid (new) records one payout for
--     players and downloads together; admin_mark_invites_paid is unchanged.
--   * Apple's numbers come a day or two late, and Apple leaves out any row
--     with fewer than 5 people (its privacy rule), so small numbers may never
--     show. Each month is counted from whichever is bigger: the days added up,
--     or Apple's own month total (which hides less), never both.
--
-- The scheduled job: at 35 past 9am and 9pm (UTC), pg_cron calls the
-- asc-campaigns function through pg_net with the Vault secret
-- "asc_campaigns_secret" (made here, never typed or seen by anyone). Until
-- the function is deployed the call just fails quietly; until the App Store
-- Connect key is in the function's secrets it logs one line and does nothing.
--
-- To stop it:      select cron.unschedule('courtside-asc-campaigns');
-- To change the day the 50¢ rule counts from (example, keep the quotes):
--   update public.server_settings set value = '2026-12-17 18:00:00+00', updated_at = now() where key = 'store_direct_since';
--
-- Needs migrations 71, 147, 156 and 157 (all live), pg_cron, pg_net and Vault.
-- Stops before changing anything if my_affiliate_stats or
-- admin_invite_summary has changed since Dec 17. Undo: supabase/rollback/242_undo.sql.

begin;

-- ------------------------------------------------------------------ 0. check
do $$
declare
  -- md5 of each replaced function's body as it is live (Dec 17: 157's and 156's).
  want constant jsonb := '{
    "my_affiliate_stats": "7814973e010b4ad2876509de77e429b8",
    "admin_invite_summary": "3d9c4e575f9d621e40b026e919264b8b"}';
  r record;
  seen int := 0;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron')
     or not exists (select 1 from pg_extension where extname = 'pg_net')
     or not exists (select 1 from pg_extension where extname = 'supabase_vault')
     or to_regprocedure('vault.create_secret(text, text, text, uuid)') is null then
    raise exception 'Migration 242 stopped before changing anything: it needs pg_cron, pg_net and Vault (Database → Extensions).';
  end if;
  if to_regclass('public.server_settings') is null or to_regclass('public.invite_payouts') is null
     or to_regclass('public.invite_qualifications') is null or to_regclass('public.affiliate_codes') is null
     or to_regprocedure('public.is_affiliate(uuid)') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.invite_counts(uuid)') is null
     or to_regprocedure('public.invite_settle(uuid)') is null
     or to_regprocedure('public.invite_rate_cents()') is null
     or to_regprocedure('public.invite_suspicious(uuid)') is null
     or to_regprocedure('public.affiliate_code_owner(text)') is null then
    raise exception 'Migration 242 stopped before changing anything: migrations 71, 80, 147, 156 and 157 have to run first.';
  end if;
  for r in select p.proname, md5(p.prosrc) as m, p.prosrc as src from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname in (select jsonb_object_keys(want)) loop
    seen := seen + 1;
    if r.m <> want->>r.proname and position('link_downloads_242' in r.src) = 0 then
      raise exception 'Migration 242 stopped before changing anything: public.% has changed since Dec 17 (md5 %). Bring this file up to date with that change first.', r.proname, r.m;
    end if;
  end loop;
  if seen <> 2 then
    raise exception 'Migration 242 stopped before changing anything: my_affiliate_stats or admin_invite_summary is missing.';
  end if;
  for r in select p.proname, p.prosrc as src from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('store_direct_since', 'link_rate_cents', 'link_cap_per_player', 'affiliate_ids', 'affiliate_campaigns', 'link_download_counts',
                               'asc_store_campaign_downloads', 'asc_sync_ok', 'admin_mark_affiliate_paid') loop
    if position('link_downloads_242' in r.src) = 0 then
      raise exception 'Migration 242 stopped before changing anything: public.% already exists and is not this file''s. Compare before replacing it.', r.proname;
    end if;
  end loop;
end $$;

-- ------------------------------------------------- 1. the day it counts from
-- The moment the links went straight to the App Store. A second run keeps it.
insert into public.server_settings (key, value)
values ('store_direct_since', to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') || '+00')
on conflict (key) do nothing;

-- ------------------------------------------------------------- 2. the records
-- Apple's first-time App Store downloads per campaign (ct) and day. DAILY rows
-- are one day each; MONTHLY rows are a whole month, dated its first day.
create table if not exists public.link_campaign_downloads (
  campaign        text not null check (char_length(campaign) between 1 and 100),
  granularity     text not null check (granularity in ('DAILY', 'MONTHLY')),
  day             date not null,
  first_downloads int  not null check (first_downloads >= 0),
  processing_date date not null,
  updated_at      timestamptz not null default now(),
  primary key (campaign, granularity, day)
);
create index if not exists link_campaign_downloads_day_idx on public.link_campaign_downloads (granularity, day);

-- Which Apple report written each day last: a newer one replaces an older
-- one's numbers for that day, never the other way round.
create table if not exists public.link_campaign_days (
  granularity     text not null check (granularity in ('DAILY', 'MONTHLY')),
  day             date not null,
  processing_date date not null,
  updated_at      timestamptz not null default now(),
  primary key (granularity, day)
);

-- Apple's report instances already read (so each is read once).
create table if not exists public.asc_report_instances (
  id              text primary key check (char_length(id) between 1 and 200),
  granularity     text not null,
  processing_date date not null,
  days            int  not null default 0,
  saved_rows      int  not null default 0,
  done_at         timestamptz not null default now()
);

-- Each payout for downloads: to whom, how many downloads, how much, when and
-- by which admin. Kept apart from invite_payouts (players), so what was paid
-- for players never changes. Outlives an account that is later deleted.
create table if not exists public.link_download_payouts (
  id           uuid primary key default gen_random_uuid(),
  referrer_id  uuid references public.profiles(id) on delete set null,
  count        int not null check (count between 1 and 100000),
  amount_cents int not null check (amount_cents >= 0),
  paid_at      timestamptz not null default now(),
  paid_by      uuid references public.profiles(id) on delete set null,
  note         text check (note is null or char_length(note) <= 500)
);
create index if not exists link_download_payouts_referrer_idx on public.link_download_payouts (referrer_id, paid_at desc);

-- None of them readable or writable from the app or the website; the server's
-- own functions (and the edge function, as the service role) only.
alter table public.link_campaign_downloads enable row level security;
alter table public.link_campaign_days enable row level security;
alter table public.asc_report_instances enable row level security;
alter table public.link_download_payouts enable row level security;
revoke all on table public.link_campaign_downloads, public.link_campaign_days,
                    public.asc_report_instances, public.link_download_payouts from public, anon, authenticated;

-- ------------------------------------------------------------ 3. helpers (server only)
-- The day it counts from, or null when it is not set (or not a date).
create or replace function public.store_direct_since()
returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  -- link_downloads_242
  select value into v from public.server_settings where key = 'store_direct_since';
  if v is null or btrim(v) = '' then return null; end if;
  return btrim(v)::timestamptz;
exception when others then
  return null;
end $$;
revoke all on function public.store_direct_since() from public, anon, authenticated;

-- 50¢ for each download that did not use the code, in cents.
create or replace function public.link_rate_cents()
returns int language sql immutable set search_path = public as $$
  -- link_downloads_242
  select 50
$$;
revoke all on function public.link_rate_cents() from public, anon, authenticated;

-- The cap: at most this many 50¢ downloads for each real ($1) player of
-- theirs who joined since the switch. The one place it is set.
create or replace function public.link_cap_per_player()
returns int language sql immutable set search_path = public as $$
  -- link_downloads_242
  select 3
$$;
revoke all on function public.link_cap_per_player() from public, anon, authenticated;

-- Everyone on the affiliates list: the same reading of it as is_affiliate
-- (migration 147: any case, spaces and @ ignored, an account's id works too).
create or replace function public.affiliate_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  -- link_downloads_242
  with l as (
    select array(
      select n from (
        select lower(btrim(x, E' \t\r\n@')) as n
        from unnest(string_to_array(coalesce((select value from public.server_settings where key = 'affiliates'), ''), ',')) x
      ) e
      where n <> ''
    ) as names
  )
  select p.id from public.profiles p, l
  where lower(p.handle) = any (l.names) or p.id::text = any (l.names)
$$;
revoke all on function public.affiliate_ids() from public, anon, authenticated;

-- The App Store campaigns that are this person's: ref-<handle> and
-- ref-<short code> for each code that credits them, written as the website
-- writes them (lower case, at most 40 characters).
create or replace function public.affiliate_campaigns(r uuid)
returns text[] language sql stable security definer set search_path = public as $$
  -- link_downloads_242
  select coalesce(array_agg(distinct c), '{}'::text[]) from (
    select left('ref-' || lower(p.handle), 40) as c from public.profiles p where p.id = r
    union all
    select left('ref-' || a.code, 40) from public.affiliate_codes a
     where a.user_id = r and public.affiliate_code_owner(a.code) = r
  ) x
$$;
revoke all on function public.affiliate_campaigns(uuid) from public, anon, authenticated;

-- ------------------------------------------------------- 4. the counting rule
-- One person's downloads from their link since 'store_direct_since': how many,
-- how many used their code, how many did not, how many of those count (50¢
-- each, half a player: at most link_cap_per_player() for each real player of
-- theirs who joined since), and what of that was paid and is owed. Server
-- only: my_affiliate_stats (their own) and admin_invite_summary /
-- admin_mark_affiliate_paid (admins) call it, after invite_settle.
create or replace function public.link_download_counts(r uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := public.store_direct_since();
  from_day date;
  camps text[];
  dl int := 0;
  credited int := 0;
  real_players int := 0;
  per_player int := public.link_cap_per_player();
  cap int;
  counted int;
  paid int := 0;
  paid_cents int := 0;
  last_paid timestamptz;
  unc int;
  owed int;
  rate int := public.link_rate_cents();
begin
  -- link_downloads_242
  if r is not null and since is not null then
    from_day := (since at time zone 'utc')::date;
    camps := public.affiliate_campaigns(r);
    -- Month by month, the bigger of the days added up and Apple's month total
    -- (Apple drops rows under 5 people, and drops fewer from a month's).
    -- A month total only for whole months after the switch.
    select coalesce(sum(greatest(coalesce(d.n, 0), coalesce(m.n, 0))), 0)::int into dl
      from (select date_trunc('month', day)::date as mon, sum(first_downloads) as n
              from public.link_campaign_downloads
             where granularity = 'DAILY' and campaign = any (camps) and day >= from_day
             group by 1) d
      full join
           (select day as mon, sum(first_downloads) as n
              from public.link_campaign_downloads
             where granularity = 'MONTHLY' and campaign = any (camps) and day >= from_day
             group by 1) m on m.mon = d.mon;
    -- Credited to them and signed up since: each one is a download that used the code.
    select count(*)::int into credited from public.profiles p
     where p.referred_by = r and p.id <> r and p.created_at >= since;
    -- Of those, the real players ($1 each, migration 80's test; suspended never count).
    select count(*)::int into real_players from public.invite_qualifications q
      join public.profiles p on p.id = q.invitee_id
     where q.referrer_id = r and q.invitee_id <> r and p.suspended_at is null and p.created_at >= since;
  end if;
  select coalesce(sum(count), 0)::int, coalesce(sum(amount_cents), 0)::int, max(paid_at)
    into paid, paid_cents, last_paid
    from public.link_download_payouts where referrer_id = r;
  unc := greatest(dl - credited, 0);
  cap := real_players * per_player;
  counted := least(unc, cap);
  owed := greatest(counted - paid, 0);
  return jsonb_strip_nulls(jsonb_build_object(
    'downloads', dl, 'credited', credited, 'usedCode', least(credited, dl), 'uncredited', unc,
    'realPlayers', real_players, 'capPerPlayer', per_player, 'cap', cap, 'counted', counted,
    'paid', paid, 'paidCents', paid_cents, 'owed', owed, 'owedCents', owed * rate,
    'rateCents', rate, 'lastPaidAt', last_paid, 'since', since));
end $$;
revoke all on function public.link_download_counts(uuid) from public, anon, authenticated;

-- ------------------------------------------------- 5. Apple's numbers in (edge function only)
-- One report instance: replaces each of its days (unless a newer instance
-- already wrote that day) with its rows [{campaign, day, firstDownloads}].
-- Re-running the same instance writes the same numbers again.
create or replace function public.asc_store_campaign_downloads(
  p_instance text, p_granularity text, p_processing_date date, p_days date[], p_rows jsonb)
returns int language plpgsql volatile security definer set search_path = public as $$
declare
  d date;
  kept date[] := '{}';
  n int := 0;
begin
  -- link_downloads_242
  if p_granularity is null or p_granularity not in ('DAILY', 'MONTHLY') then raise exception 'granularity must be DAILY or MONTHLY'; end if;
  if p_instance is null or btrim(p_instance) = '' or p_processing_date is null then raise exception 'instance and processing date needed'; end if;
  if p_rows is not null and jsonb_typeof(p_rows) <> 'array' then raise exception 'rows must be a list'; end if;
  foreach d in array coalesce(p_days, '{}'::date[]) loop
    if d is null or d = any (kept) then continue; end if;
    if exists (select 1 from public.link_campaign_days
               where granularity = p_granularity and day = d and processing_date > p_processing_date) then
      continue;
    end if;
    kept := kept || d;
    delete from public.link_campaign_downloads where granularity = p_granularity and day = d;
    insert into public.link_campaign_days (granularity, day, processing_date, updated_at)
    values (p_granularity, d, p_processing_date, now())
    on conflict (granularity, day) do update set processing_date = excluded.processing_date, updated_at = now();
  end loop;
  insert into public.link_campaign_downloads (campaign, granularity, day, first_downloads, processing_date)
  select x.campaign, p_granularity, x.day, sum(x.n)::int, p_processing_date
    from (select left(lower(btrim(e->>'campaign')), 100) as campaign, (e->>'day')::date as day,
                 greatest(coalesce((e->>'firstDownloads')::int, 0), 0) as n
            from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e) x
   where x.campaign <> '' and x.day = any (kept)
   group by x.campaign, x.day;
  get diagnostics n = row_count;
  insert into public.asc_report_instances (id, granularity, processing_date, days, saved_rows)
  values (p_instance, p_granularity, p_processing_date, coalesce(array_length(kept, 1), 0), n)
  on conflict (id) do update set days = excluded.days, saved_rows = excluded.saved_rows, done_at = now();
  return n;
end $$;
revoke all on function public.asc_store_campaign_downloads(text, text, date, date[], jsonb) from public, anon, authenticated;
grant execute on function public.asc_store_campaign_downloads(text, text, date, date[], jsonb) to service_role;

-- The scheduler's secret: made once (2 × 122 random bits); a second run keeps it.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'asc_campaigns_secret') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'asc_campaigns_secret',
      'Lets the twice-a-day pg_cron job (courtside-asc-campaigns) into the asc-campaigns function. Migration 242.');
  end if;
end $$;

-- True only for the exact secret. The function calls it with the header it was sent; only the server may.
create or replace function public.asc_sync_ok(s text) returns boolean
language sql stable security definer set search_path = '' as $$
  -- link_downloads_242
  select coalesce(char_length(s) >= 32 and s = (select d.decrypted_secret from vault.decrypted_secrets d where d.name = 'asc_campaigns_secret' limit 1), false);
$$;
revoke all on function public.asc_sync_ok(text) from public, anon, authenticated;
grant execute on function public.asc_sync_ok(text) to service_role;

-- ------------------------------------------------------ 6. the affiliate's page
-- Migration 157's, plus one field: "link", their downloads (section 4).
CREATE OR REPLACE FUNCTION public.my_affiliate_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  c jsonb;
begin
  -- link_downloads_242
  if me is null then raise exception 'sign in first'; end if;
  if not public.is_affiliate(me) then return jsonb_build_object('affiliate', false); end if;
  perform public.invite_settle(me);
  c := public.invite_counts(me);
  return jsonb_strip_nulls(c || jsonb_build_object(
    'affiliate', true,
    'rateCents', public.invite_rate_cents(),
    'earnedCents', coalesce((c->>'paidCents')::int, 0) + coalesce((c->>'owedCents')::int, 0),
    'code', (select a.code from public.affiliate_codes a
              where a.user_id = me and public.affiliate_code_owner(a.code) = me
              order by a.created_at, a.code limit 1),
    'link', public.link_download_counts(me)));
end $function$;
revoke all on function public.my_affiliate_stats() from public, anon;
grant execute on function public.my_affiliate_stats() to authenticated;

-- ------------------------------------------------- 7. the admin Invites list
-- Migration 156's, plus: each affiliate's "link" block; an affiliate whose
-- link brought downloads (or was paid for some) is listed even with nobody
-- credited yet; most owed first counts the downloads' money too.
create or replace function public.admin_invite_summary()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare out jsonb;
begin
  -- link_downloads_242
  if auth.uid() is null or not public.is_admin() then raise exception 'admins only'; end if;
  perform public.invite_settle(null);
  with inviters as (
    select referred_by as id from public.profiles where referred_by is not null and referred_by <> id
    union select referrer_id from public.invite_qualifications
    union select referrer_id from public.invite_payouts where referrer_id is not null
    union select referrer_id from public.link_download_payouts where referrer_id is not null
    union select a.id from public.affiliate_ids() a(id) where (public.link_download_counts(a.id)->>'downloads')::int > 0
  ), listed as (
    select pr.id, pr.name, pr.handle, pr.avatar_url, pr.suspended_at is not null as suspended,
           public.invite_suspicious(pr.id) as suspicious, public.is_affiliate(pr.id) as affiliate,
           public.invite_counts(pr.id) as c
    from inviters i join public.profiles pr on pr.id = i.id
  ), shown as (
    -- Not an affiliate: nothing owed and no downloads block. Their counts and any past payout stay.
    select l.*,
           case when l.affiliate then l.c else l.c || jsonb_build_object('owed', 0, 'owedCents', 0) end as cc,
           case when l.affiliate then public.link_download_counts(l.id) end as link
    from listed l
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', id, 'name', name, 'handle', handle, 'avatarUrl', avatar_url,
      'suspended', case when suspended then true end,
      'suspicious', case when suspicious then true end)) || cc || jsonb_build_object('isAffiliate', affiliate)
      || case when link is not null then jsonb_build_object('link', link) else '{}'::jsonb end
    order by affiliate desc, (cc->>'owedCents')::int + coalesce((link->>'owedCents')::int, 0) desc,
             (cc->>'qualified')::int desc, (cc->>'invited')::int desc, lower(name)), '[]'::jsonb)
  into out from shown;
  return out;
end $$;
revoke all on function public.admin_invite_summary() from public, anon;
grant execute on function public.admin_invite_summary() to authenticated;

-- ------------------------------------------------------------- 8. "Mark paid"
-- One payout for players ($1 each, into invite_payouts as before) and
-- downloads (50¢ each, into link_download_payouts) together, only for someone
-- on the affiliates list, never more than is owed of either. Shares the
-- players' payout lock, so it and admin_mark_invites_paid never cross.
create or replace function public.admin_mark_affiliate_paid(referrer uuid, players int, downloads int, note text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owed int;
  clean text := nullif(left(btrim(coalesce(note, '')), 500), '');
  p int := coalesce(players, 0);
  d int := coalesce(downloads, 0);
begin
  -- link_downloads_242
  if me is null or not public.is_admin() then raise exception 'admins only'; end if;
  if referrer is null or not exists (select 1 from public.profiles where id = referrer) then raise exception 'no such person'; end if;
  if not public.is_affiliate(referrer) then raise exception 'not an affiliate'; end if;
  if p < 0 or d < 0 or p + d < 1 then raise exception 'count must be at least 1'; end if;
  perform pg_advisory_xact_lock(hashtext('invite_payout:' || referrer::text));
  -- Who is a real player now: what is owed for players, and the downloads' cap.
  perform public.invite_settle(referrer);
  if p > 0 then
    owed := (public.invite_counts(referrer)->>'owed')::int;
    if p > owed then raise exception 'only % owed', owed; end if;
    insert into public.invite_payouts (referrer_id, count, amount_cents, paid_by, note)
    values (referrer, p, p * public.invite_rate_cents(), me, clean);
  end if;
  if d > 0 then
    owed := (public.link_download_counts(referrer)->>'owed')::int;
    if d > owed then raise exception 'only % downloads owed', owed; end if;
    insert into public.link_download_payouts (referrer_id, count, amount_cents, paid_by, note)
    values (referrer, d, d * public.link_rate_cents(), me, clean);
  end if;
  return public.invite_counts(referrer) || jsonb_build_object('link', public.link_download_counts(referrer));
end $$;
revoke all on function public.admin_mark_affiliate_paid(uuid, int, int, text) from public, anon;
grant execute on function public.admin_mark_affiliate_paid(uuid, int, int, text) to authenticated;

-- ---------------------------------------------------------- 9. the scheduler
-- At 35 past 9am and 9pm UTC (Apple adds a day's numbers once a day; the
-- second run catches a late one). Scheduling the same job name again
-- replaces it. pg_net waits 10 seconds at most: the function answers at once.
do $$
begin
  perform cron.schedule('courtside-asc-campaigns', '35 9,21 * * *', $job$
    select net.http_post(
      url := 'https://auth.courtsidebase.com/functions/v1/asc-campaigns',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-courtside-sync', (select decrypted_secret from vault.decrypted_secrets where name = 'asc_campaigns_secret' limit 1)),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000)
  $job$);
end $$;

-- ------------------------------------------------------------- 10. last check
do $$
declare
  t jsonb;
begin
  if public.store_direct_since() is null then
    raise exception 'Migration 242 stopped: store_direct_since is not a date. Nothing was changed.';
  end if;
  if (select count(*) from vault.secrets where name = 'asc_campaigns_secret') <> 1 then
    raise exception 'Migration 242 stopped: the Vault secret is not there exactly once. Nothing was changed.';
  end if;
  if public.asc_sync_ok('wrong-wrong-wrong-wrong-wrong-wrong-wrong') or public.asc_sync_ok(null)
     or not public.asc_sync_ok((select decrypted_secret from vault.decrypted_secrets where name = 'asc_campaigns_secret' limit 1)) then
    raise exception 'Migration 242 stopped: asc_sync_ok does not answer as it should. Nothing was changed.';
  end if;
  -- Nobody yet: no downloads, nothing owed.
  t := public.link_download_counts(gen_random_uuid());
  if (t->>'downloads')::int <> 0 or (t->>'owedCents')::int <> 0 or (t->>'rateCents')::int <> 50 or (t->>'capPerPlayer')::int <> 3 then
    raise exception 'Migration 242 stopped: link_download_counts does not start at zero (%). Nothing was changed.', t;
  end if;
  if has_function_privilege('anon', 'public.my_affiliate_stats()', 'execute')
     or has_function_privilege('anon', 'public.admin_invite_summary()', 'execute')
     or has_function_privilege('anon', 'public.admin_mark_affiliate_paid(uuid, int, int, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.my_affiliate_stats()', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_invite_summary()', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_mark_affiliate_paid(uuid, int, int, text)', 'execute')
     or has_function_privilege('authenticated', 'public.link_download_counts(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.asc_store_campaign_downloads(text, text, date, date[], jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.asc_sync_ok(text)', 'execute')
     or not has_function_privilege('service_role', 'public.asc_store_campaign_downloads(text, text, date, date[], jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.asc_sync_ok(text)', 'execute')
     or has_table_privilege('authenticated', 'public.link_download_payouts', 'select')
     or has_table_privilege('anon', 'public.link_campaign_downloads', 'select') then
    raise exception 'Migration 242 stopped: who may use what is not as it should be. Nothing was changed.';
  end if;
  if not exists (select 1 from cron.job where jobname = 'courtside-asc-campaigns' and schedule = '35 9,21 * * *' and active) then
    raise exception 'Migration 242 stopped: the twice-a-day job is not scheduled. Nothing was changed.';
  end if;
end $$;

commit;

-- ------------------------------------------------------- 11. checks to run afterwards
-- Read-only. Paste one at a time into the SQL editor (remove the leading "-- ").
--
-- (a) The day the 50¢ rule counts from:
-- select value from public.server_settings where key = 'store_direct_since';
--
-- (b) The job (expect one row, 35 9,21 * * *, active), and its last runs:
-- select jobname, schedule, active from cron.job where jobname = 'courtside-asc-campaigns';
-- select status, start_time from cron.job_run_details
--  where jobid = (select jobid from cron.job where jobname = 'courtside-asc-campaigns') order by start_time desc limit 5;
--
-- (c) What Apple has sent so far, affiliates' links first:
-- select campaign, granularity, sum(first_downloads) as downloads, min(day), max(day)
--   from public.link_campaign_downloads group by 1, 2 order by (campaign like 'ref-%') desc, 3 desc;
--
-- (d) Each affiliate's numbers (downloads, used code, didn't, counted under the cap, owed):
-- select p.handle, public.link_download_counts(p.id) from public.affiliate_ids() a(id) join public.profiles p on p.id = a.id order by 1;
