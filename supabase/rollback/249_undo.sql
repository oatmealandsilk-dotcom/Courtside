-- CourtSide · undo of migration 20261219000249 (an affiliate's own rate per player).
--
-- Puts invite_counts back to migration 71's, admin_mark_invites_paid to 156's,
-- and my_affiliate_stats and admin_mark_affiliate_paid to 242's, word for
-- word, and removes invite_rate_cents(uuid). Everyone, Anthony included, is
-- then $1 a player again for what is still owed.
--
-- KEPT on purpose: every payout already recorded keeps its amount (a payout
-- made at $1.25 stays $1.25), and the 'affiliate-rate:<id>' rows in
-- server_settings stay (unused), so running 249 again picks them up. To
-- remove them as well, run the line at the very bottom.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------- 1. what is owed (71's)
CREATE OR REPLACE FUNCTION public.invite_counts(r uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      (select max(paid_at) from public.invite_payouts where referrer_id = r) as last_paid_at
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'invited', c.invited, 'setUp', c.set_up, 'qualified', c.qualified,
    'paid', c.paid, 'paidCents', c.paid_cents, 'lastPaidAt', c.last_paid_at,
    'owed', greatest(c.qualified - c.paid, 0),
    'owedCents', greatest(c.qualified - c.paid, 0) * public.invite_rate_cents()))
  from counts c
$function$;
revoke all on function public.invite_counts(uuid) from public, anon, authenticated;

-- -------------------------------------------- 2. the affiliate's page (242's)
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

-- ------------------------------------------------- 3. "Mark paid" (156's, 242's)
CREATE OR REPLACE FUNCTION public.admin_mark_invites_paid(referrer uuid, count integer, note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  owed int;
begin
  -- invites_affiliates_only_156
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
  values (referrer, count, count * public.invite_rate_cents(), me, nullif(left(btrim(coalesce(note, '')), 500), ''));
  return public.invite_counts(referrer);
end $function$;
revoke all on function public.admin_mark_invites_paid(uuid, int, text) from public, anon;
grant execute on function public.admin_mark_invites_paid(uuid, int, text) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_mark_affiliate_paid(referrer uuid, players integer, downloads integer, note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
revoke all on function public.admin_mark_affiliate_paid(uuid, int, int, text) from public, anon;
grant execute on function public.admin_mark_affiliate_paid(uuid, int, int, text) to authenticated;

-- ------------------------------------------------------------- 4. the rate
-- Nothing uses it now. invite_rate_cents() ($1) stays.
drop function if exists public.invite_rate_cents(uuid);

commit;

-- ------------------------------------------- to remove the rates too (optional)
-- Run alone, only if you are sure (running 249 again sets Anthony back to 125):
-- delete from public.server_settings where key like 'affiliate-rate:%';
