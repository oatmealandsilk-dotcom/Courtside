-- 261: "Who invited you?" shows who a code belongs to before it is saved (Dec 22, owner: "a big as screen that says
-- invited by who … super hard to miss who invites them").
--
-- In plain words: invite_code_preview(code) answers with the name, @username and photo of the player a typed code or
-- link would credit, matched exactly as claim_invite_code matches it (a short code like "gabe", an @username, an old
-- username, a link, a friend's waitlist link), so the person sees "Gabriel Polk" appear before they confirm. It saves
-- nothing. It answers only to someone who can still pick who invited them (signed in, joined in the last day, no
-- inviter yet), the same people the claim itself answers; anyone else gets 'closed'. Blocked either way looks the
-- same as no such player, as in the claim.
-- Undo: supabase/rollback/261_undo.sql.

do $$
begin
  if to_regprocedure('public.invite_handle_from(text)') is null or to_regprocedure('public.waitlist_code_owner(text,uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null then
    raise exception 'Migration 261 stopped before changing anything: a function it needs is missing.';
  end if;
end $$;

create or replace function public.invite_code_preview(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  wanted text := public.invite_handle_from(p_code);
  mine public.profiles;
  who uuid;
  them public.profiles;
begin
  if me is null then return jsonb_build_object('error', 'closed'); end if;
  select * into mine from public.profiles where id = me;
  if mine.id is null
     or (mine.referred_by is not null and not coalesce(mine.referral_from_waitlist, false))
     or mine.created_at < now() - interval '1 day' then
    return jsonb_build_object('error', 'closed');
  end if;
  if wanted ~ '^r=[0-9a-f]{8}$' then
    who := public.waitlist_code_owner(substr(wanted, 3));
    if who is null then return jsonb_build_object('error', 'not-found'); end if;
  else
    if wanted !~ '^[a-z0-9_]{2,24}$' then return jsonb_build_object('error', 'not-found'); end if;
    select id into who from public.profiles where handle = wanted;
    if who is null and to_regclass('public.handle_history') is not null then
      execute 'select user_id from public.handle_history where handle = $1 order by released_at desc limit 1' into who using wanted;
    end if;
  end if;
  if who = me then return jsonb_build_object('error', 'self'); end if;
  if who is null or public.is_blocked_between(me, who) then return jsonb_build_object('error', 'not-found'); end if;
  select * into them from public.profiles where id = who;
  if them.id is null or them.suspended_at is not null then return jsonb_build_object('error', 'not-found'); end if;
  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'id', them.id, 'handle', them.handle, 'name', them.name, 'avatar_url', them.avatar_url));
end $$;

revoke all on function public.invite_code_preview(text) from public, anon;
grant execute on function public.invite_code_preview(text) to authenticated;
