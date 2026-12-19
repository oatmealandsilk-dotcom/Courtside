-- CourtSide · migration 20261219000249: an affiliate's own rate per player.
--
-- NOT APPLIED — run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing: if a check fails, it stops and nothing at all changes.
-- Safe to run more than once.
--
-- Owner, Dec 19: "Make Anthony dry an affiliate partner", then "Anthony is
-- 1.25 per user oaid": @antdry4 is paid $1.25 for each real player he brings.
-- Everyone else stays at $1.
--
-- What changes:
--
--   * An affiliate may have their own rate: one row in the private
--     server_settings table, key 'affiliate-rate:<their id>', value the cents
--     for one real player ('125' is $1.25). No row: $1, as before. A value
--     that is not a whole number from 0 to 10000 is ignored (they get $1).
--     invite_rate_cents(<their id>) (new) answers it. The old
--     invite_rate_cents() stays as it was ($1), for anything still asking it.
--   * Everything that works out or records money for players uses the
--     person's own rate: invite_counts (what is owed, and now also says the
--     rate, 'rateCents'), so my_affiliate_stats (the affiliate's own Invites
--     page) and admin_invite_summary (Admin → Invites) show it; and the two
--     "Mark paid" functions (admin_mark_invites_paid, admin_mark_affiliate_paid)
--     record each payout at that rate.
--   * Already-paid history keeps the amounts it was recorded with
--     (invite_payouts.amount_cents): only what is still owed moves to the
--     new rate. Downloads from a link stay 50¢ (link_rate_cents, unchanged).
--   * Anthony (@antdry4, 00b092d2-80e9-444f-9e73-7543acc2d2c2) is set to 125.
--
-- To give someone else their own rate (example: 150 is $1.50; keep the quotes):
--   insert into public.server_settings (key, value)
--   select 'affiliate-rate:' || id, '150' from public.profiles where handle = 'theirhandle'
--   on conflict (key) do update set value = excluded.value, updated_at = now();
-- Back to $1:
--   delete from public.server_settings where key = 'affiliate-rate:' || (select id from public.profiles where handle = 'theirhandle');
--
-- Needs migrations 35, 71, 147, 156 and 242 (all live). Stops before changing
-- anything if one of the four replaced functions has changed since Dec 19.
-- Undo: supabase/rollback/249_undo.sql.

begin;

-- ------------------------------------------------------------------ 0. check
do $$
declare
  -- md5 of each replaced function's body as it is live (Dec 19: 71's, 156's and 242's).
  want constant jsonb := '{
    "invite_counts": "340e9766df1148bc6fe8240efe6af7ac",
    "admin_mark_invites_paid": "1c826bd44cde250d93126ac38e3ad3b2",
    "admin_mark_affiliate_paid": "69c8038affef63482d28cbd0ffaf3f01",
    "my_affiliate_stats": "cfc4a3e608ebf52da8b3d6e7d11d7c9d"}';
  r record;
  seen int := 0;
begin
  if to_regclass('public.server_settings') is null or to_regclass('public.invite_payouts') is null
     or to_regclass('public.invite_qualifications') is null or to_regclass('public.link_download_payouts') is null
     or to_regprocedure('public.invite_rate_cents()') is null
     or to_regprocedure('public.is_affiliate(uuid)') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.invite_settle(uuid)') is null
     or to_regprocedure('public.link_download_counts(uuid)') is null
     or to_regprocedure('public.link_rate_cents()') is null
     or to_regprocedure('public.affiliate_code_owner(text)') is null then
    raise exception 'Migration 249 stopped before changing anything: migrations 71, 147, 156, 157 and 242 have to run first.';
  end if;
  for r in select p.proname, md5(p.prosrc) as m, p.prosrc as src from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname in (select jsonb_object_keys(want)) loop
    seen := seen + 1;
    if r.m <> want->>r.proname and position('affiliate_rate_249' in r.src) = 0 then
      raise exception 'Migration 249 stopped before changing anything: public.% has changed since Dec 19 (md5 %). Bring this file up to date with that change first.', r.proname, r.m;
    end if;
  end loop;
  if seen <> 4 then
    raise exception 'Migration 249 stopped before changing anything: one of invite_counts, admin_mark_invites_paid, admin_mark_affiliate_paid or my_affiliate_stats is missing (or there are two).';
  end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'invite_rate_cents'
               and p.oid <> 'public.invite_rate_cents()'::regprocedure and position('affiliate_rate_249' in p.prosrc) = 0) then
    raise exception 'Migration 249 stopped before changing anything: another public.invite_rate_cents already exists and is not this file''s. Compare before replacing it.';
  end if;
end $$;

-- -------------------------------------------------------------- 1. the rate
-- One person's cents for one real player: their 'affiliate-rate:<id>' row,
-- else invite_rate_cents() ($1). Server only.
create or replace function public.invite_rate_cents(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  -- affiliate_rate_249
  select coalesce(
    (select case when btrim(s.value) ~ '^[0-9]{1,5}$' and btrim(s.value)::int <= 10000 then btrim(s.value)::int end
       from public.server_settings s
      where p_user is not null and s.key = 'affiliate-rate:' || p_user::text),
    public.invite_rate_cents())
$$;
revoke all on function public.invite_rate_cents(uuid) from public, anon, authenticated;

-- Anthony (@antdry4): $1.25 (owner, Dec 19).
insert into public.server_settings (key, value)
values ('affiliate-rate:00b092d2-80e9-444f-9e73-7543acc2d2c2', '125')
on conflict (key) do update set value = excluded.value, updated_at = now();

-- ------------------------------------------------------- 2. what is owed
-- Migration 71's, at the person's own rate, and saying it ('rateCents').
-- paidCents stays what was recorded.
create or replace function public.invite_counts(r uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  -- affiliate_rate_249
  with people as (
    select p.id, p.profile from public.profiles p
    where p.referred_by = r and p.id <> r and p.suspended_at is null
  ), counts as (
    select
      (select count(*) from people)::int as invited,
      (select count(*) from people where public.invite_set_up(profile))::int as set_up,
      (select count(*) from public.invite_qualifications q
         join public.profiles p on p.id = q.invitee_id
        where q.referrer_id = r and q.invitee_id <> r and p.suspended_at is null)::int as qualified,
      (select coalesce(sum(count), 0) from public.invite_payouts where referrer_id = r)::int as paid,
      (select coalesce(sum(amount_cents), 0) from public.invite_payouts where referrer_id = r)::int as paid_cents,
      (select max(paid_at) from public.invite_payouts where referrer_id = r) as last_paid_at,
      public.invite_rate_cents(r) as rate
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'invited', c.invited, 'setUp', c.set_up, 'qualified', c.qualified,
    'paid', c.paid, 'paidCents', c.paid_cents, 'lastPaidAt', c.last_paid_at,
    'owed', greatest(c.qualified - c.paid, 0),
    'owedCents', greatest(c.qualified - c.paid, 0) * c.rate,
    'rateCents', c.rate))
  from counts c
$$;
revoke all on function public.invite_counts(uuid) from public, anon, authenticated;

-- ------------------------------------------------- 3. the affiliate's page
-- Migration 242's, with their own rate.
create or replace function public.my_affiliate_stats()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c jsonb;
begin
  -- affiliate_rate_249
  if me is null then raise exception 'sign in first'; end if;
  if not public.is_affiliate(me) then return jsonb_build_object('affiliate', false); end if;
  perform public.invite_settle(me);
  c := public.invite_counts(me);
  return jsonb_strip_nulls(c || jsonb_build_object(
    'affiliate', true,
    'rateCents', public.invite_rate_cents(me),
    'earnedCents', coalesce((c->>'paidCents')::int, 0) + coalesce((c->>'owedCents')::int, 0),
    'code', (select a.code from public.affiliate_codes a
              where a.user_id = me and public.affiliate_code_owner(a.code) = me
              order by a.created_at, a.code limit 1),
    'link', public.link_download_counts(me)));
end $$;
revoke all on function public.my_affiliate_stats() from public, anon;
grant execute on function public.my_affiliate_stats() to authenticated;

-- -------------------------------------------------------------- 4. "Mark paid"
-- Migration 156's (players only), each payout at the person's own rate.
create or replace function public.admin_mark_invites_paid(referrer uuid, count int, note text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owed int;
begin
  -- affiliate_rate_249
  if me is null or not public.is_admin() then raise exception 'admins only'; end if;
  if referrer is null or not exists (select 1 from public.profiles where id = referrer) then raise exception 'no such person'; end if;
  if not public.is_affiliate(referrer) then raise exception 'not an affiliate'; end if;
  if count is null or count < 1 then raise exception 'count must be at least 1'; end if;
  -- One payout for this person at a time: a second one waits, then sees the first.
  perform pg_advisory_xact_lock(hashtext('invite_payout:' || referrer::text));
  perform public.invite_settle(referrer);
  owed := (public.invite_counts(referrer)->>'owed')::int;
  if count > owed then raise exception 'only % owed', owed; end if;
  insert into public.invite_payouts (referrer_id, count, amount_cents, paid_by, note)
  values (referrer, count, count * public.invite_rate_cents(referrer), me, nullif(left(btrim(coalesce(note, '')), 500), ''));
  return public.invite_counts(referrer);
end $$;
revoke all on function public.admin_mark_invites_paid(uuid, int, text) from public, anon;
grant execute on function public.admin_mark_invites_paid(uuid, int, text) to authenticated;

-- Migration 242's (players and downloads together), players at the person's
-- own rate; downloads still link_rate_cents() (50¢).
create or replace function public.admin_mark_affiliate_paid(referrer uuid, players int, downloads int, note text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owed int;
  clean text := nullif(left(btrim(coalesce(note, '')), 500), '');
  p int := coalesce(players, 0);
  d int := coalesce(downloads, 0);
begin
  -- affiliate_rate_249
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
    values (referrer, p, p * public.invite_rate_cents(referrer), me, clean);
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

-- ------------------------------------------------------------- 5. last check
do $$
declare
  anthony constant uuid := '00b092d2-80e9-444f-9e73-7543acc2d2c2';
  nobody uuid := gen_random_uuid();
  t jsonb;
begin
  if public.invite_rate_cents() <> 100 or public.invite_rate_cents(nobody) <> 100 or public.invite_rate_cents(null) <> 100 then
    raise exception 'Migration 249 stopped: the $1 rate is not $1. Nothing was changed.';
  end if;
  if public.invite_rate_cents(anthony) <> 125 then
    raise exception 'Migration 249 stopped: Anthony''s rate is not 125. Nothing was changed.';
  end if;
  t := public.invite_counts(anthony);
  if (t->>'rateCents')::int <> 125 or (t->>'owedCents')::int <> greatest((t->>'qualified')::int - (t->>'paid')::int, 0) * 125 then
    raise exception 'Migration 249 stopped: Anthony''s counts are not at 125 (%). Nothing was changed.', t;
  end if;
  t := public.invite_counts(nobody);
  if (t->>'rateCents')::int <> 100 or (t->>'owedCents')::int <> 0 then
    raise exception 'Migration 249 stopped: someone with no rate of their own is not at 100 (%). Nothing was changed.', t;
  end if;
  if has_function_privilege('anon', 'public.invite_rate_cents(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.invite_rate_cents(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.invite_counts(uuid)', 'execute')
     or has_function_privilege('anon', 'public.my_affiliate_stats()', 'execute')
     or has_function_privilege('anon', 'public.admin_mark_invites_paid(uuid, int, text)', 'execute')
     or has_function_privilege('anon', 'public.admin_mark_affiliate_paid(uuid, int, int, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.my_affiliate_stats()', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_mark_invites_paid(uuid, int, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_mark_affiliate_paid(uuid, int, int, text)', 'execute')
     or has_table_privilege('authenticated', 'public.server_settings', 'select') then
    raise exception 'Migration 249 stopped: who may use what is not as it should be. Nothing was changed.';
  end if;
end $$;

commit;

-- ------------------------------------------------------- 6. checks to run afterwards
-- Read-only. Paste one at a time into the SQL editor (remove the leading "-- ").
--
-- (a) Everyone with a rate of their own (expect antdry4, 125):
-- select p.handle, s.value from public.server_settings s
--   left join public.profiles p on p.id::text = substr(s.key, length('affiliate-rate:') + 1)
--  where s.key like 'affiliate-rate:%';
--
-- (b) Anthony's numbers (expect rateCents 125, owedCents = owed × 125):
-- select public.invite_counts('00b092d2-80e9-444f-9e73-7543acc2d2c2');
