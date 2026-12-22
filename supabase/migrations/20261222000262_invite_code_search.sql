-- 262: "Who invited you?" lists who a code could be, to tap the right one (Dec 22, owner: "if they type the whole code
-- or 3 letters in the longer code ones the auto dropdown will show up and they can click who referred them. That way
-- randoms won't get credits").
--
-- In plain words: invite_code_search(text) answers with up to 5 players the typed letters could mean: an affiliate's
-- short code that starts with them (gabe, bayon), or an @username that starts with them. From 3 letters; under 3, only
-- an exact code or @username. Exact first, then affiliates' codes, then usernames. Saves nothing: the person taps one,
-- and the claim (claim_invite_code) credits exactly that account.
-- Who can appear: an exact code or @username, anyone the claim would credit (as invite_code_preview, migration 261).
-- Only from a few letters: adults (known_adult) with public accounts, never suspended, never someone blocked either way,
-- never yourself. It answers only to someone who can still pick who invited them (signed in, joined in the last day,
-- nobody set yet); anyone else gets an empty list.
-- Undo: supabase/rollback/262_undo.sql.

do $$
begin
  if to_regclass('public.affiliate_codes') is null or to_regprocedure('public.known_adult(uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null then
    raise exception 'Migration 262 stopped before changing anything: something it needs is missing.';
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
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'handle', x.handle, 'name', x.name, 'avatar_url', x.avatar_url, 'code', x.code)) order by x.r, x.handle)
    from (
      select p.id, p.handle, p.name, p.avatar_url, b.code, b.r
      from (
        select c.id, min(c.r) as r, max(c.code) as code
        from (
          -- An affiliate's short code (a real handle always wins, as affiliate_code_owner says).
          select a.user_id as id, a.code, case when a.code = q then 0 else 1 end as r
          from public.affiliate_codes a
          where left(a.code, length(q)) = q and (length(q) >= 3 or a.code = q)
            and not exists (select 1 from public.profiles h where h.handle = a.code and h.id <> a.user_id)
          union all
          select p.id, null, case when p.handle = q then 0 else 2 end
          from public.profiles p
          where left(p.handle, length(q)) = q and (length(q) >= 3 or p.handle = q)
        ) c
        group by c.id
      ) b
      join public.profiles p on p.id = b.id
      where p.id <> me
        and p.suspended_at is null
        and not public.is_blocked_between(me, p.id)
        -- From a few letters, only adults with public accounts; an exact code or username finds anyone.
        and (b.r = 0 or (public.known_adult(p.id) and not coalesce(p.is_private, false)))
      order by b.r, p.handle
      limit 5
    ) x
  ), '[]'::jsonb);
end $$;

revoke all on function public.invite_code_search(text) from public, anon;
grant execute on function public.invite_code_search(text) to authenticated;
