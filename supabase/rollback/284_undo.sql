-- Not after step 311 (group codes), which replaced this function.
-- Undo 284: the list opens from 3 letters again (migration 262's function, word for word).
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
