-- CourtSide · undo of migration 20261217000242 (downloads from an affiliate's link).
--
-- Puts my_affiliate_stats back to migration 157's and admin_invite_summary
-- back to migration 156's, word for word; stops the twice-a-day job; removes
-- the new functions (admin_mark_affiliate_paid, link_download_counts, the
-- edge function's asc_store_campaign_downloads and asc_sync_ok, and the
-- helpers) and the job's Vault secret. Affiliates' pages then show players
-- only again, and Admin → Invites the players' money only.
--
-- KEPT on purpose (nothing paid is ever lost): link_download_payouts (the
-- 50¢ payouts already recorded), Apple's numbers (link_campaign_downloads,
-- link_campaign_days, asc_report_instances) and 'store_direct_since'. Running
-- 242 again picks them all up as they were. To remove them as well, run the
-- lines at the very bottom (they cannot be undone).
--
-- The asc-campaigns edge function, if it was deployed, then answers 403 to
-- everyone; delete it in Supabase → Edge Functions if you like.
--
-- Run it in the Supabase SQL editor as one piece. All-or-nothing; safe to run
-- more than once. If migration 244 (reward picks) is in, undo it first.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------- 0. migration 244 out first
-- 244's reward_step_reached counts the half players from link_download_counts,
-- which this removes: undo 244 first (supabase/rollback/244_undo.sql).
do $$
begin
  if to_regprocedure('public.reward_step_reached(int)') is not null then
    raise exception 'Undo of 242 stopped before changing anything: migration 244 (reward picks) uses it. Run supabase/rollback/244_undo.sql first.';
  end if;
end $$;

-- ------------------------------------------------------------ 1. the job
do $$
begin
  if exists (select 1 from cron.job where jobname = 'courtside-asc-campaigns') then
    perform cron.unschedule('courtside-asc-campaigns');
  end if;
end $$;

-- ------------------------------------------- 2. the affiliate's page (157's)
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
  -- affiliate_codes_157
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
              order by a.created_at, a.code limit 1)));
end $function$;
revoke all on function public.my_affiliate_stats() from public, anon;
grant execute on function public.my_affiliate_stats() to authenticated;

-- --------------------------------------------- 3. the admin Invites list (156's)
CREATE OR REPLACE FUNCTION public.admin_invite_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare out jsonb;
begin
  -- invites_affiliates_only_156
  if auth.uid() is null or not public.is_admin() then raise exception 'admins only'; end if;
  perform public.invite_settle(null);
  with inviters as (
    select referred_by as id from public.profiles where referred_by is not null and referred_by <> id
    union select referrer_id from public.invite_qualifications
    union select referrer_id from public.invite_payouts where referrer_id is not null
  ), listed as (
    select pr.id, pr.name, pr.handle, pr.avatar_url, pr.suspended_at is not null as suspended,
           public.invite_suspicious(pr.id) as suspicious, public.is_affiliate(pr.id) as affiliate,
           public.invite_counts(pr.id) as c
    from inviters i join public.profiles pr on pr.id = i.id
  ), shown as (
    -- Not an affiliate: nothing owed. Their counts and any past payout stay.
    select l.*, case when l.affiliate then l.c else l.c || jsonb_build_object('owed', 0, 'owedCents', 0) end as cc
    from listed l
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', id, 'name', name, 'handle', handle, 'avatarUrl', avatar_url,
      'suspended', case when suspended then true end,
      'suspicious', case when suspicious then true end)) || cc || jsonb_build_object('isAffiliate', affiliate)
    order by affiliate desc, (cc->>'owed')::int desc, (cc->>'qualified')::int desc, (cc->>'invited')::int desc, lower(name)), '[]'::jsonb)
  into out from shown;
  return out;
end $function$;
revoke all on function public.admin_invite_summary() from public, anon;
grant execute on function public.admin_invite_summary() to authenticated;

-- ------------------------------------------------------- 4. the new functions
drop function if exists public.admin_mark_affiliate_paid(uuid, int, int, text);
drop function if exists public.asc_store_campaign_downloads(text, text, date, date[], jsonb);
drop function if exists public.asc_sync_ok(text);
drop function if exists public.link_download_counts(uuid);
drop function if exists public.affiliate_campaigns(uuid);
drop function if exists public.affiliate_ids();
drop function if exists public.link_rate_cents();
drop function if exists public.link_cap_per_player();
drop function if exists public.store_direct_since();
delete from vault.secrets where name = 'asc_campaigns_secret';

-- ------------------------------------------------------------- 5. it worked
do $$
begin
  if md5((select prosrc from pg_proc where oid = 'public.my_affiliate_stats()'::regprocedure)) <> '7814973e010b4ad2876509de77e429b8'
     or md5((select prosrc from pg_proc where oid = 'public.admin_invite_summary()'::regprocedure)) <> '3d9c4e575f9d621e40b026e919264b8b' then
    raise exception 'Undo 242 stopped: the two functions are not back to 156''s and 157''s exactly. Nothing was changed.';
  end if;
  if exists (select 1 from cron.job where jobname = 'courtside-asc-campaigns') then
    raise exception 'Undo 242 stopped: the job is still scheduled. Nothing was changed.';
  end if;
end $$;

commit;

-- ------------------------------------------- 6. only if you want the records gone too
-- Cannot be undone: the 50¢ payouts already recorded go with them. Remove
-- the leading "-- " from each line and run them together.
-- begin;
-- drop table if exists public.link_download_payouts;
-- drop table if exists public.link_campaign_downloads;
-- drop table if exists public.link_campaign_days;
-- drop table if exists public.asc_report_instances;
-- delete from public.server_settings where key = 'store_direct_since';
-- commit;
