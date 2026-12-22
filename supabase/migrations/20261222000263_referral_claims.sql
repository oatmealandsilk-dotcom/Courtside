-- 263: affiliates claim the people they brought; the new person says yes or no (Dec 22, owner: "if someone refers
-- another person they have a screen within the app where they can see who signed up and then can select who
-- referred and then if they select the person, the person they selected will receive a notification where they get
-- prompted if they were referred by said person and then if they decline it, then the person can't select them
-- again ... if someone gets declined too many times that they will be flagged and then I could see that").
-- Owner's choices: only affiliates see the list; flagged after 5 declines.
--
-- In plain words:
--   referral_candidates()        An affiliate's list: adults with public accounts who joined in the last 3 days and
--                                have nobody saved as their inviter yet, with how each of the affiliate's claims stands.
--   claim_referral_of(person)    "I brought them": files a claim and asks that person (a notification and a push).
--                                Once per pair, ever: a "no" can never be asked again.
--   answer_referral_claim(c, y)  The new person's answer. Yes saves the affiliate as who invited them (as an invite
--                                link would), and the affiliate hears so. No marks it declined; the affiliate's 5th
--                                "no" flags them and tells the admins.
--   referral_claims_for_me()     The new person's claims and their state, so a Yes/No is only shown while it can count.
--   admin_referral_claims()      For admins: every affiliate who has claimed anyone, flagged ones first.
-- Undo: supabase/rollback/263_undo.sql.

do $$
begin
  if to_regprocedure('public.is_affiliate(uuid)') is null or to_regprocedure('public.known_adult(uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null or to_regprocedure('public.send_push(uuid,text,text,text)') is null
     or to_regprocedure('public.same_age_band(uuid,uuid)') is null or to_regprocedure('public.follow_inviter_now(uuid,uuid)') is null
     or to_regprocedure('public.is_admin()') is null or to_regprocedure('public.push_for_notification()') is null then
    raise exception 'Migration 263 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the claims
create table if not exists public.referral_claims (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  -- pending: asked, no answer yet; accepted / declined: the new person's answer; closed: someone else was saved first.
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'closed')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  unique (referrer_id, invitee_id)
);
create index if not exists referral_claims_invitee on public.referral_claims (invitee_id, status);
create index if not exists referral_claims_referrer on public.referral_claims (referrer_id, status);
alter table public.referral_claims enable row level security;
revoke all on public.referral_claims from public, anon, authenticated;

-- Who was flagged, and when (once each; an admin sees it in admin_referral_claims).
create table if not exists public.referral_flags (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  flagged_at timestamptz not null default now(),
  declines integer not null
);
alter table public.referral_flags enable row level security;
revoke all on public.referral_flags from public, anon, authenticated;

-- The number of "no"s that flags an affiliate (owner: 5). Change it here without a migration.
insert into public.server_settings (key, value) values ('referral-flag-declines', '5') on conflict (key) do nothing;

-- ------------------------------------------------------------------ 2. the affiliate's list
create or replace function public.referral_candidates()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not public.is_affiliate(me) then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'handle', p.handle, 'name', p.name, 'avatar_url', p.avatar_url, 'joined_at', p.created_at,
      'status', case when p.referred_by = me and not coalesce(p.referral_from_waitlist, false) then 'accepted' else c.status end
    )) order by p.created_at desc)
    from (
      select p.* from public.profiles p
      where p.created_at > now() - interval '3 days'
        and p.id <> me
        and p.suspended_at is null
        and (p.referred_by is null or coalesce(p.referral_from_waitlist, false) or p.referred_by = me)
        and public.known_adult(p.id)
        and not coalesce(p.is_private, false)
        and not public.is_blocked_between(me, p.id)
      order by p.created_at desc
      limit 80
    ) p
    left join public.referral_claims c on c.referrer_id = me and c.invitee_id = p.id
  ), '[]'::jsonb);
end $$;
revoke all on function public.referral_candidates() from public, anon;
grant execute on function public.referral_candidates() to authenticated;

-- ------------------------------------------------------------------ 3. "I brought them"
create or replace function public.claim_referral_of(p_invitee uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  them public.profiles;
  claim uuid;
  who text;
begin
  if me is null or not public.is_affiliate(me) then return 'not-affiliate'; end if;
  if exists (select 1 from public.referral_claims where referrer_id = me and invitee_id = p_invitee) then
    return coalesce((select case status when 'declined' then 'declined' else 'already' end from public.referral_claims
                      where referrer_id = me and invitee_id = p_invitee), 'already');
  end if;
  select * into them from public.profiles where id = p_invitee;
  if them.id is null or them.id = me or them.suspended_at is not null or them.created_at < now() - interval '3 days'
     or (them.referred_by is not null and not coalesce(them.referral_from_waitlist, false))
     or not public.known_adult(them.id) or coalesce(them.is_private, false) or public.is_blocked_between(me, them.id) then
    return 'gone';
  end if;
  -- Enough for a real day of bringing people; a flood of claims is what gets declined and flagged.
  if (select count(*) from public.referral_claims where referrer_id = me and created_at > now() - interval '1 day') >= 40 then
    return 'limit';
  end if;
  insert into public.referral_claims (referrer_id, invitee_id) values (me, them.id)
    on conflict (referrer_id, invitee_id) do nothing returning id into claim;
  if claim is null then return 'already'; end if;
  insert into public.notifications (user_id, actor_id, kind, target_id, target_kind, preview)
    values (them.id, me, 'referral-claim', claim::text, 'referral', null);
  select coalesce(nullif(name, ''), handle, 'Someone') into who from public.profiles where id = me;
  begin
    perform public.send_push(them.id, coalesce(who, 'Someone') || ' says they invited you', 'Did they? Tap to answer yes or no.', '/notifications');
  exception when others then
    raise warning 'referral claim push for %: %', them.id, sqlerrm;
  end;
  return 'ok';
end $$;
revoke all on function public.claim_referral_of(uuid) from public, anon;
grant execute on function public.claim_referral_of(uuid) to authenticated;

-- ------------------------------------------------------------------ 4. the new person's answer
create or replace function public.answer_referral_claim(p_claim uuid, p_yes boolean)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c public.referral_claims;
  mine public.profiles;
  who text;
  n integer;
  limit_n integer;
  admin uuid;
begin
  if me is null then return 'gone'; end if;
  select * into c from public.referral_claims where id = p_claim and invitee_id = me for update;
  if c.id is null then return 'gone'; end if;
  if c.status <> 'pending' then return case c.status when 'closed' then 'already' else c.status end; end if;

  if p_yes then
    select * into mine from public.profiles where id = me for update;
    if (mine.referred_by is not null and not coalesce(mine.referral_from_waitlist, false) and mine.referred_by <> c.referrer_id)
       or public.is_blocked_between(me, c.referrer_id) then
      update public.referral_claims set status = 'closed', answered_at = now() where id = c.id;
      return 'already';
    end if;
    perform set_config('courtside.referral', 'on', true);
    update public.profiles set referred_by = c.referrer_id, referral_from_waitlist = false where id = me;
    perform set_config('courtside.referral', 'off', true);
    update public.referral_claims set status = 'accepted', answered_at = now() where id = c.id;
    -- Anyone else who claimed them can no longer be saved.
    update public.referral_claims set status = 'closed', answered_at = now() where invitee_id = me and status = 'pending' and id <> c.id;
    -- The follow, as an invite link makes it: only when both are adults or both are teens.
    if public.same_age_band(me, c.referrer_id) then perform public.follow_inviter_now(me, c.referrer_id); end if;
    insert into public.notifications (user_id, actor_id, kind, target_id, target_kind, preview)
      values (c.referrer_id, me, 'referral-accepted', me::text, 'user', null);
    select coalesce(nullif(name, ''), handle, 'Someone') into who from public.profiles where id = me;
    begin
      perform public.send_push(c.referrer_id, 'CourtSide', coalesce(who, 'Someone') || ' confirmed you invited them. They count for you.', '/invite');
    exception when others then
      raise warning 'referral accepted push for %: %', c.referrer_id, sqlerrm;
    end;
    return 'accepted';
  end if;

  update public.referral_claims set status = 'declined', answered_at = now() where id = c.id;
  select count(*) into n from public.referral_claims where referrer_id = c.referrer_id and status = 'declined';
  limit_n := coalesce(nullif(regexp_replace(coalesce((select value from public.server_settings where key = 'referral-flag-declines'), ''), '[^0-9]', '', 'g'), '')::integer, 5);
  if n >= limit_n and not exists (select 1 from public.referral_flags where user_id = c.referrer_id) then
    insert into public.referral_flags (user_id, declines) values (c.referrer_id, n) on conflict (user_id) do nothing;
    select coalesce(nullif(name, ''), handle, 'Someone') into who from public.profiles where id = c.referrer_id;
    for admin in select id from public.profiles where is_admin loop
      insert into public.notifications (user_id, actor_id, kind, target_id, target_kind, preview)
        values (admin, c.referrer_id, 'referral-flag', c.referrer_id::text, 'user', n::text);
      begin
        perform public.send_push(admin, 'Referral flag', coalesce(who, 'Someone') || ' has had ' || n || ' people say they didn' || chr(8217) || 't invite them.', '/admin-referrals');
      exception when others then
        raise warning 'referral flag push for %: %', admin, sqlerrm;
      end;
    end loop;
  end if;
  return 'declined';
end $$;
revoke all on function public.answer_referral_claim(uuid, boolean) from public, anon;
grant execute on function public.answer_referral_claim(uuid, boolean) to authenticated;

-- ------------------------------------------------------------------ 5. the new person's claims, for their buttons
create or replace function public.referral_claims_for_me()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'status', c.status)), '[]'::jsonb)
  from public.referral_claims c
  where c.invitee_id = auth.uid() and c.created_at > now() - interval '60 days';
$$;
revoke all on function public.referral_claims_for_me() from public, anon;
grant execute on function public.referral_claims_for_me() to authenticated;

-- ------------------------------------------------------------------ 6. the admins' view
create or replace function public.admin_referral_claims()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((
    select jsonb_agg(x order by (x->>'flagged_at') is null, (x->>'declined')::int desc, (x->>'claims')::int desc)
    from (
      select jsonb_strip_nulls(jsonb_build_object(
        'id', p.id, 'handle', p.handle, 'name', p.name, 'avatar_url', p.avatar_url,
        'claims', count(*), 'accepted', count(*) filter (where c.status = 'accepted'),
        'declined', count(*) filter (where c.status = 'declined'), 'pending', count(*) filter (where c.status = 'pending'),
        'flagged_at', f.flagged_at,
        'said_no', (select jsonb_agg(q.handle order by q.answered_at desc) from (
            select i.handle, d.answered_at from public.referral_claims d join public.profiles i on i.id = d.invitee_id
            where d.referrer_id = p.id and d.status = 'declined' order by d.answered_at desc limit 8) q)
      )) x
      from public.referral_claims c
      join public.profiles p on p.id = c.referrer_id
      left join public.referral_flags f on f.user_id = p.id
      group by p.id, p.handle, p.name, p.avatar_url, f.flagged_at
    ) t
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_referral_claims() from public, anon;
grant execute on function public.admin_referral_claims() to authenticated;

-- ------------------------------------------------------------------ 7. phone alerts
-- The three new kinds send their own alert (above), so the general one skips them. Migration 208's trigger, with them added.
drop trigger if exists push_for_notification on public.notifications;
create trigger push_for_notification after insert on public.notifications
  for each row when (new.kind not in ('map-friend-hit', 'map-new-hit', 'map-new-player', 'court-activity', 'hit-invite', 'group-invite', 'friend-court',
                                      'referral-claim', 'referral-accepted', 'referral-flag'))
  execute function public.push_for_notification();
