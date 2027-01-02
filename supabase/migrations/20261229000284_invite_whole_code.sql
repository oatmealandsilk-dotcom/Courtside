-- 284: "Who invited you?" lists nobody until a whole code or @username is typed (Dec 28, owner: "you have to make it so
-- that randoms can't be on there", "if I just type will and someone pops up I can just put it").
--
-- In plain words: invite_code_search(text) used to answer from 3 letters with up to 5 players they could mean. Now it
-- answers only with the player whose affiliate code or @username is exactly what was typed. A username always wins over
-- a code spelled the same, as affiliate_code_owner says. Everything else is as in migration 262: who may ask (joined in
-- the last day, nobody saved yet), never yourself, never someone suspended or blocked either way. Works with the apps
-- already installed: they show the shorter list. Saves nothing and changes no data. Safe to run more than once (before 311).
-- LIVE since Dec 28. Step 311 (group codes) has since replaced this function and keeps the whole-code rule: don't run
-- this or its undo again after 311, or group codes stop being found.
-- Undo: supabase/rollback/284_undo.sql.

do $$
begin
  if to_regprocedure('public.invite_code_search(text)') is null or to_regclass('public.affiliate_codes') is null
     or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null then
    raise exception 'Migration 284 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

create or replace function public.invite_code_search(p_q text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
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
end $$;

revoke all on function public.invite_code_search(text) from public, anon;
grant execute on function public.invite_code_search(text) to authenticated;
