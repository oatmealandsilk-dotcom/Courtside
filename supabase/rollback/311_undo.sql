-- Undoes 311 (group codes): "Who invited you?" reads only usernames and affiliates' codes again, links' codes stop working,
-- and the three tables go. Nobody leaves a group they joined, and who invited whom stays. Safe to run more than once.
begin;
drop trigger if exists join_waiting_group_on_setup on public.profiles;
CREATE OR REPLACE FUNCTION public.invite_code_search(p_q text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  q text := lower(regexp_replace(coalesce(p_q, ''), '[\s@]', '', 'g'));
  mine public.profiles;
begin
  if me is null then return '[]'::jsonb; end if;
  select * into mine from public.profiles where id = me;
  if mine.id is null
     or (mine.referred_by is not null and not coalesce(mine.referral_from_waitlist, false))
     or mine.created_at < now() - interval '1 day' then
    return '[]'::jsonb;
  end if;
  if q !~ '^[a-z0-9_]{2,24}$' then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.id, 'handle', p.handle, 'name', p.name, 'avatar_url', p.avatar_url, 'code', c.code)))
    from (
      select h.id, null::text as code from public.profiles h where h.handle = q
      union all
      select a.user_id, a.code from public.affiliate_codes a
      where a.code = q and not exists (select 1 from public.profiles h where h.handle = q)
    ) c
    join public.profiles p on p.id = c.id
    where p.id <> me
      and p.suspended_at is null
      and not public.is_blocked_between(me, p.id)
  ), '[]'::jsonb);
end $function$

;
revoke all on function public.invite_code_search(text) from public, anon;
grant execute on function public.invite_code_search(text) to authenticated;
CREATE OR REPLACE FUNCTION public.claim_invite_code(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  wanted text := public.invite_handle_from(p_code);
  mine public.profiles;
  who uuid;
  followed uuid;
  them public.profiles;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into mine from public.profiles where id = me;
  if mine.id is null then return jsonb_build_object('error', 'not-found'); end if;
  if mine.referred_by is not null and not coalesce(mine.referral_from_waitlist, false) then
    select * into them from public.profiles where id = mine.referred_by;
    return jsonb_strip_nulls(jsonb_build_object('error', 'already', 'handle', them.handle));
  end if;
  if mine.created_at < now() - interval '1 day' then return jsonb_build_object('error', 'too-late'); end if;
  -- A friend's waitlist link: the friend it belongs to, once they have an account.
  if wanted ~ '^r=[0-9a-f]{8}$' then
    who := public.waitlist_code_owner(substr(wanted, 3));
    if who is null then return jsonb_build_object('error', 'not-found'); end if;
    select handle into wanted from public.profiles where id = who;
  end if;
  if wanted !~ '^[a-z0-9_]{2,24}$' then return jsonb_build_object('error', 'not-found'); end if;
  select id into who from public.profiles where handle = wanted;
  if who is null and to_regclass('public.handle_history') is not null then
    execute 'select user_id from public.handle_history where handle = $1 order by released_at desc limit 1' into who using wanted;
  end if;
  if who = me then return jsonb_build_object('error', 'self'); end if;
  -- Someone blocked either way looks the same as no such person.
  if who is null or public.is_blocked_between(me, who) then return jsonb_build_object('error', 'not-found'); end if;
  followed := public.claim_referral(wanted);
  select * into mine from public.profiles where id = me;
  if mine.referred_by is distinct from who then return jsonb_build_object('error', 'not-found'); end if;
  select * into them from public.profiles where id = who;
  return jsonb_build_object('ok', true, 'id', who, 'handle', them.handle, 'followed', followed is not null);
end $function$

;
revoke all on function public.claim_invite_code(text) from public, anon;
grant execute on function public.claim_invite_code(text) to authenticated;
drop function if exists public.join_waiting_group_on_setup();
drop function if exists public.join_waiting_group();
drop function if exists public.group_code_for(text, uuid);
drop function if exists public.group_invite_code(uuid);
drop table if exists public.group_code_misses;
drop table if exists public.group_code_waiting;
drop table if exists public.group_codes;
commit;
