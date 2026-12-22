-- Courts light up by themselves (Dec 22, owner: "we'd be able to light courts up if [people] are there for a couple
-- minutes automatically"), for people who switch on "Light up courts I'm at" in Settings → Privacy → Court
-- detection. Additive: no app out today calls any of it.
--
-- Anonymous only (App Review, 5.1.2(i)): an arrival never shows anyone's name, face or pin, to friends or anyone.
-- It only adds one to a court's "playing" count, which court_right_now already shows only once 2 or more people
-- with accounts over a week old are there. Friends see you at a court only after you tap "I'm playing here", as
-- ever (the app offers that tap: "You're at Larkspur. Show friends?").
--
--   * court_arrivals: where a phone said it arrived (iOS region monitoring, or the open app). It counts from 2
--     minutes after arriving, for 4 hours at most; leaving deletes it at once.
--   * arrive_at_court(court, lat, lng): adults only, never while suspended, never for someone who chose No one,
--     never at someone's home court, only within 300 m of the court. The spot itself is never kept.
--   * leave_court(court): the arrival is gone.
--   * court_right_now: its `playing` count also counts arrivals 2 minutes old (never twice for someone also
--     checked in there, never in friend_ids). Every other column is word for word as it was.
--
-- Undo: supabase/rollback/257_undo.sql.

begin;

-- ------------------------------------------------------------------ 0. check
-- court_right_now exactly as it is live today (md5 of its body), or already as this file makes it (run twice).
do $$
begin
  if not exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.court_right_now(text[])')
                 and (md5(p.prosrc) = 'c462c9ff3b1e6811fbf8a53b43905c1a' or p.prosrc like '%court_arrivals%')) then
    raise exception 'Migration 257 stopped before changing anything: court_right_now changed since it was written. Ask Claude to look.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. arrivals
create table if not exists public.court_arrivals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  court_id text not null references public.courts (id) on delete cascade,
  arrived_at timestamptz not null default now()
);
create index if not exists court_arrivals_court on public.court_arrivals (court_id, arrived_at);
alter table public.court_arrivals enable row level security;
-- No policies: only the functions below read or write it.
revoke all on public.court_arrivals from public, anon, authenticated;

create or replace function public.arrive_at_court(p_court text, p_lat double precision, p_lng double precision)
returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare
  me uuid := auth.uid();
  c public.courts;
begin
  if me is null then raise exception 'not signed in'; end if;
  if not public.known_adult(me) or public.is_suspended(me) then return false; end if;
  if exists (select 1 from public.user_state where user_id = me and map_visibility = 'none') then return false; end if;
  select * into c from public.courts where id = p_court;
  if c.id is null or c.access = 'private' then return false; end if;
  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then return false; end if;
  -- Where the phone is now, only to check you are really at the court; it is never kept.
  if public.km_between(p_lat, p_lng, c.lat, c.lng) > 0.3 then return false; end if;
  insert into public.court_arrivals as a (user_id, court_id, arrived_at) values (me, c.id, now())
    on conflict (user_id) do update
      set arrived_at = case when a.court_id = excluded.court_id and a.arrived_at > now() - interval '4 hours' then a.arrived_at else excluded.arrived_at end,
          court_id = excluded.court_id;
  delete from public.court_arrivals where arrived_at < now() - interval '6 hours';
  return true;
end $$;
revoke all on function public.arrive_at_court(text, double precision, double precision) from public, anon;
grant execute on function public.arrive_at_court(text, double precision, double precision) to authenticated, service_role;

create or replace function public.leave_court(p_court text)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.court_arrivals where user_id = auth.uid() and court_id = p_court;
end $$;
revoke all on function public.leave_court(text) from public, anon;
grant execute on function public.leave_court(text) to authenticated, service_role;

-- ------------------------------------------------- 2. the count counts arrivals
CREATE OR REPLACE FUNCTION public.court_right_now(ids text[])
 RETURNS TABLE(court_id text, status text, status_at timestamp with time zone, playing integer, friend_ids uuid[], you_here boolean, you_until timestamp with time zone, lit_status text, lit_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select auth.uid() as id, public.known_adult(auth.uid()) as adult),
  wanted as (select distinct x as id from unnest(ids[1:50]) as x where x is not null),
  here as (
    select k.court_id, k.user_id, k.created_at, p.created_at < now() - interval '7 days' as settled,
      public.follow_each_other(me.id, k.user_id) as mutual
    from public.court_checkins k
    join public.profiles p on p.id = k.user_id
    left join public.user_state us on us.user_id = k.user_id
    cross join me
    where k.court_id in (select id from wanted) and k.until > now() and k.user_id <> me.id
      and public.known_adult(k.user_id)
      -- Only someone who said yes to "Who can see you on the map?" counts (migration 191); no answer is not a yes.
      and us.map_visibility in ('nearby', 'mutuals')
      and not public.is_blocked_between(me.id, k.user_id)
    union all
    -- Court detection (migration 257): someone there 2 minutes or more, counted and never named (mutual false).
    select a.court_id, a.user_id, a.arrived_at, p.created_at < now() - interval '7 days', false
    from public.court_arrivals a
    join public.profiles p on p.id = a.user_id
    left join public.user_state us on us.user_id = a.user_id
    cross join me
    where a.court_id in (select id from wanted) and a.user_id <> me.id
      and a.arrived_at <= now() - interval '2 minutes' and a.arrived_at > now() - interval '4 hours'
      and public.known_adult(a.user_id) and not public.is_suspended(a.user_id)
      and coalesce(us.map_visibility, '') <> 'none'
      and not public.is_blocked_between(me.id, a.user_id)
      and not exists (select 1 from public.court_checkins k where k.user_id = a.user_id and k.court_id = a.court_id and k.until > now())
  )
  select w.id, st.status, st.created_at,
    case when me.adult and coalesce(h.settled, 0) >= 2 then h.n else 0 end,
    case when me.adult then coalesce(h.friends, '{}'::uuid[]) else '{}'::uuid[] end,
    exists (select 1 from public.court_checkins k where k.user_id = me.id and k.court_id = w.id and k.until > now()),
    -- When yours there ends, so "You're here · till 6:30pm" survives the app reopening (migration 204).
    (select k.until from public.court_checkins k where k.user_id = me.id and k.court_id = w.id and k.until > now()),
    -- The latest answer given AT the court (migration 207): only this lights it up on the map, and only while the
    -- latest answer of all still says Busy or Full: a calmer one (Free, Wet, Locked) from anyone turns it off.
    case when st.status in ('wait', 'full') then lt.status end, case when st.status in ('wait', 'full') then lt.created_at end
  from wanted w cross join me
  left join lateral (
    select s.status, s.created_at from public.court_status s
    where s.court_id = w.id and s.created_at > now() - interval '90 minutes'
    order by s.created_at desc limit 1) st on true
  left join lateral (
    select s.status, s.created_at from public.court_status s
    where s.court_id = w.id and s.at_court and s.created_at > now() - interval '90 minutes'
    order by s.created_at desc limit 1) lt on true
  left join lateral (
    select count(*)::int as n, (count(*) filter (where here.settled))::int as settled,
      array_agg(here.user_id order by here.created_at desc) filter (where here.mutual) as friends
    from here where here.court_id = w.id) h on true
  where me.id is not null
$function$;

commit;
