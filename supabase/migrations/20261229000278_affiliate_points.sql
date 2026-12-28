-- CourtSide · migration 278: which affiliates help the app most
-- (Dec 28, owner: "make a system that can track interactions on the app so ... we want to rank it based off of how much
-- it's gonna help the app"; a like and a message "minimal", a comment a little, scheduling a hit, playing it, posting the
-- activity and turning on Up to hit more; "who is interacting the most you're gonna get paid a bonus"; "Only affiliates").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. Safe to run more than once.
-- Undo: supabase/rollback/278_undo.sql. Needs 43, 80, 147, 189 and 242.
--
-- In plain words:
--   1. affiliate_up_days: one row for each day an affiliate turned on Up to hit. The app only ever kept "up until when",
--      so past days were lost. The day only: no place, no time. Nobody but the server can read it. Counts from the day
--      this runs. Rows older than about 13 months go the next time anyone turns on Up to hit, and with the account.
--   2. affiliate_point_values(): what each thing is worth. To change a value, change it there (and only there).
--   3. admin_affiliate_points(month): for admins only, each affiliate's counts and points for that month (US Eastern).
--      Everything else is counted from what the app already keeps. It counts messages; it never reads or returns one.
--      No money is worked out or moved: the owner decides the bonus and pays it by hand.
--
-- What stops easy points:
--   * a hit counts as played only when someone else was in it, it wasn't called off, it was posted and joined
--     before it began, that someone does not share a phone with the affiliate (only phones that allowed alerts are
--     known), and the affiliate logged tennis for that day. One a day;
--   * hits posted and Up to hit: 3 a week each. Session posts and other posts: one a day each. A session that posted
--     itself from a tracker doesn't count;
--   * likes, messages and comments together stop at 30 points a week;
--   * nothing on their own posts or threads counts, nor anything called off, archived, deleted or taken down.
begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.affiliate_ids()') is null or to_regprocedure('public.is_affiliate(uuid)') is null
     or to_regclass('public.hit_joins') is null or to_regclass('public.practice_sessions') is null
     or to_regclass('public.device_sightings') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'last_seen' and column_name = 'until') then
    raise exception 'Migration 278 stopped before changing anything: an earlier step it needs (43, 80, 147, 189 or 242) has not run.';
  end if;
end $$;

-- ------------------------------------------------------- 1. the days they were up
create table if not exists public.affiliate_up_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day     date not null,
  primary key (user_id, day)
);
alter table public.affiliate_up_days enable row level security;
revoke all on table public.affiliate_up_days from public, anon, authenticated;

create or replace function public.note_affiliate_up(u uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- Old days go whoever they belong to, someone taken off the list too.
  delete from public.affiliate_up_days where day < current_date - 400;
  if not public.is_affiliate(u) then return; end if;
  insert into public.affiliate_up_days (user_id, day) values (u, (now() at time zone 'America/New_York')::date)
    on conflict do nothing;
exception when others then
  -- Counting must never stop someone turning on Up to hit.
  null;
end $$;
revoke all on function public.note_affiliate_up(uuid) from public, anon, authenticated;

create or replace function public.affiliate_up_noted()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'profiles' then perform public.note_affiliate_up(new.id);
  else perform public.note_affiliate_up(new.user_id); end if;
  return null;
end $$;
revoke all on function public.affiliate_up_noted() from public, anon, authenticated;

-- Up to hit is kept in three places: the ring (on the profile; for a teen, in their own settings), and the map's button.
drop trigger if exists affiliate_up_noted on public.profiles;
create trigger affiliate_up_noted after update of open_to_hit_until on public.profiles
  for each row when (new.open_to_hit_until > now() and new.open_to_hit_until is distinct from old.open_to_hit_until)
  execute function public.affiliate_up_noted();
drop trigger if exists affiliate_up_noted on public.user_state;
create trigger affiliate_up_noted after update of open_to_hit_until on public.user_state
  for each row when (new.open_to_hit_until > now() and new.open_to_hit_until is distinct from old.open_to_hit_until)
  execute function public.affiliate_up_noted();
drop trigger if exists affiliate_up_noted_first on public.user_state;
create trigger affiliate_up_noted_first after insert on public.user_state
  for each row when (new.open_to_hit_until > now())
  execute function public.affiliate_up_noted();
drop trigger if exists affiliate_up_noted on public.last_seen;
create trigger affiliate_up_noted after update of until on public.last_seen
  for each row when (new.until > now() and new.until is distinct from old.until)
  execute function public.affiliate_up_noted();
drop trigger if exists affiliate_up_noted_first on public.last_seen;
create trigger affiliate_up_noted_first after insert on public.last_seen
  for each row when (new.until > now())
  execute function public.affiliate_up_noted();

-- -------------------------------------------------------------- 2. what each is worth
create or replace function public.affiliate_point_values()
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'played', 50, 'sessionPost', 20, 'hitPosted', 15, 'up', 10, 'post', 5,
    'comment', 2, 'message', 1, 'like', 1,
    'hitsPerWeek', 3, 'upPerWeek', 3, 'smallPerWeek', 30)
$$;
revoke all on function public.affiliate_point_values() from public, anon, authenticated;

-- ------------------------------------------------------------------- 3. the ranking
create or replace function public.admin_affiliate_points(p_month date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb := public.affiliate_point_values();
  m date := date_trunc('month', coalesce(p_month, (now() at time zone 'America/New_York')::date))::date;
  t0 timestamptz;
  t1 timestamptz;
  out jsonb;
begin
  -- affiliate_points_278
  if auth.uid() is null or not public.is_admin() then raise exception 'admins only'; end if;
  t0 := m::timestamp at time zone 'America/New_York';
  t1 := (m + interval '1 month')::timestamp at time zone 'America/New_York';

  with who as (
    -- Admins pay the bonus, so they are not in the running for it.
    select p.id, p.name, p.handle, p.avatar_url
      from public.affiliate_ids() a(id) join public.profiles p on p.id = a.id
     where p.suspended_at is null and not coalesce(p.is_admin, false)
  ),
  -- Everyone in each hit: who posted it and who joined.
  hits as (
    select x.*, (began at time zone 'utc' + away)::date as day from (
      select h.id, h.author_id, h.created_at, h.starts_at,
             -- "Anytime" is kept as 23:59:59 that day (migration 266): it can be played from the day's start.
             case when extract(second from h.starts_at)::int = 59 then h.starts_at - interval '12 hours' else h.starts_at end as began,
             case when extract(second from h.starts_at)::int = 59 then h.starts_at - interval '24 hours' + interval '1 second' else h.starts_at end as soonest,
             -- The court's own day, from how far round the world it is; Eastern when the hit has no spot on the map.
             case when jsonb_typeof(coalesce(h.place->'lng', h.place->'area'->'lng')) = 'number'
                    then make_interval(mins => round(greatest(-180, least(180, coalesce(h.place->>'lng', h.place->'area'->>'lng')::numeric)) * 4)::int)
                  else (h.starts_at at time zone 'America/New_York') - (h.starts_at at time zone 'utc') end as away
        from public.hit_requests h where not h.cancelled
    ) x where began >= t0 and began < t1 and soonest < now()
  ),
  -- Posting or joining has to come before the hit (an hour's grace, as joining has), so one can't be made up afterwards.
  seats as (
    select id as hit_id, author_id as user_id, soonest, day from hits where created_at <= starts_at + interval '1 hour'
    union
    select h.id, j.user_id, h.soonest, h.day from hits h join public.hit_joins j on j.hit_id = h.id
     where h.created_at <= h.starts_at + interval '1 hour' and j.created_at <= h.starts_at + interval '1 hour'
  ),
  played as (
    -- One a day at most, and only the day the hit was on.
    select w.id, count(distinct me.day)::int as n, count(distinct o.user_id)::int as partners
      from who w
      join seats me on me.user_id = w.id
      join seats o on o.hit_id = me.hit_id and o.user_id <> w.id
      join public.practice_sessions s on s.user_id = w.id and s.kind <> 'fitness'
       and s.day = me.day and s.created_at >= me.soonest
     where not exists (
       select 1 from public.device_sightings a join public.device_sightings b on b.token_hash = a.token_hash
        where a.user_id = w.id and b.user_id = o.user_id)
     group by w.id
  ),
  posted as (
    select id, sum(n)::int as n, sum(least(n, (v->>'hitsPerWeek')::int))::int as counted from (
      select w.id, count(*)::int as n
        from who w join public.hit_requests h on h.author_id = w.id
       where not h.cancelled and h.created_at >= t0 and h.created_at < t1
       group by w.id, date_trunc('week', h.created_at at time zone 'America/New_York')
    ) x group by id
  ),
  shared as (
    select w.id, p.created_at, (p.kind in ('session', 'match') or p.session is not null or p.match is not null) as of_play
      from who w join public.posts p on p.author_id = w.id
     where p.created_at >= t0 and p.created_at < t1 and not p.archived and not p.auto_held and not p.auto_logged and p.removed_at is null
    union all
    select w.id, q.created_at, false
      from who w join public.questions q on q.author_id = w.id
     where q.created_at >= t0 and q.created_at < t1 and q.removed_at is null
  ),
  posts as (
    select id,
           count(*) filter (where of_play)::int as session_n,
           count(distinct (created_at at time zone 'America/New_York')::date) filter (where of_play)::int as session_counted,
           count(*) filter (where not of_play)::int as post_n,
           count(distinct (created_at at time zone 'America/New_York')::date) filter (where not of_play)::int as post_counted
      from shared group by id
  ),
  up as (
    select id, sum(n)::int as n, sum(least(n, (v->>'upPerWeek')::int))::int as counted from (
      select w.id, count(*)::int as n from who w join public.affiliate_up_days d on d.user_id = w.id
       where d.day >= m and d.day < (m + interval '1 month')::date group by w.id, date_trunc('week', d.day::timestamp)
    ) x group by id
  ),
  small as (
    select w.id, c.created_at, 'comment' as what
      from who w join public.comments c on c.author_id = w.id join public.posts p on p.id = c.post_id
     where c.created_at >= t0 and c.created_at < t1 and c.removed_at is null and p.author_id <> w.id
    union all
    select w.id, a.created_at, 'comment'
      from who w join public.answers a on a.author_id = w.id join public.questions q on q.id = a.question_id
     where a.created_at >= t0 and a.created_at < t1 and a.removed_at is null and q.author_id <> w.id
    union all
    select w.id, g.created_at, 'message'
      from who w join public.messages g on g.sender_id = w.id
     where g.created_at >= t0 and g.created_at < t1 and g.kind <> 'system'
    union all
    select w.id, l.created_at, 'like'
      from who w join public.post_likes l on l.user_id = w.id join public.posts p on p.id = l.post_id
     where l.created_at >= t0 and l.created_at < t1 and p.author_id <> w.id
  ),
  weeks as (
    select id,
           count(*) filter (where what = 'comment')::int as comments,
           count(*) filter (where what = 'message')::int as messages,
           count(*) filter (where what = 'like')::int as likes,
           least(sum((v->>what)::int), (v->>'smallPerWeek')::int)::int as points
      from small group by id, date_trunc('week', created_at at time zone 'America/New_York')
  ),
  chat as (
    select id, sum(comments)::int as comments, sum(messages)::int as messages, sum(likes)::int as likes, sum(points)::int as points
      from weeks group by id
  ),
  scored as (
    select w.*,
           coalesce(y.n, 0) as played, coalesce(y.partners, 0) as partners,
           coalesce(h.n, 0) as hits_posted, coalesce(p.session_n, 0) as session_posts, coalesce(p.post_n, 0) as other_posts,
           coalesce(u.n, 0) as up_days,
           coalesce(c.comments, 0) as comments, coalesce(c.messages, 0) as messages, coalesce(c.likes, 0) as likes,
           coalesce(y.n, 0) * (v->>'played')::int as pt_played,
           coalesce(h.counted, 0) * (v->>'hitPosted')::int as pt_hits,
           coalesce(p.session_counted, 0) * (v->>'sessionPost')::int as pt_sessions,
           coalesce(p.post_counted, 0) * (v->>'post')::int as pt_posts,
           coalesce(u.counted, 0) * (v->>'up')::int as pt_up,
           coalesce(c.points, 0) as pt_small
      from who w
      left join played y on y.id = w.id left join posted h on h.id = w.id left join posts p on p.id = w.id
      left join up u on u.id = w.id left join chat c on c.id = w.id
  ),
  totals as (
    select s.*, pt_played + pt_hits + pt_sessions + pt_posts + pt_up + pt_small as total from scored s
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'handle', handle, 'avatarUrl', avatar_url, 'points', total, 'partners', partners,
      'played', jsonb_build_object('n', played, 'points', pt_played),
      'sessionPosts', jsonb_build_object('n', session_posts, 'points', pt_sessions),
      'hitsPosted', jsonb_build_object('n', hits_posted, 'points', pt_hits),
      'upDays', jsonb_build_object('n', up_days, 'points', pt_up),
      'posts', jsonb_build_object('n', other_posts, 'points', pt_posts),
      'small', jsonb_build_object('comments', comments, 'messages', messages, 'likes', likes, 'points', pt_small))
    order by total desc, played desc, lower(name), id), '[]'::jsonb)
  into out from totals;
  return jsonb_build_object('month', m, 'values', v, 'rows', out);
end $$;
revoke all on function public.admin_affiliate_points(date) from public, anon;
grant execute on function public.admin_affiliate_points(date) to authenticated;

do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.affiliate_up_days'::regclass)
     or has_table_privilege('authenticated', 'public.affiliate_up_days', 'select')
     or has_table_privilege('anon', 'public.affiliate_up_days', 'select')
     or has_function_privilege('anon', 'public.admin_affiliate_points(date)', 'execute')
     or has_function_privilege('authenticated', 'public.note_affiliate_up(uuid)', 'execute') then
    raise exception 'Migration 278 stopped: who may use what is not as it should be. Nothing was changed.';
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
