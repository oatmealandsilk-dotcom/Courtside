-- Undo 254: back to listing an affiliate only once someone joined or downloaded through their link.

CREATE OR REPLACE FUNCTION public.admin_invite_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
