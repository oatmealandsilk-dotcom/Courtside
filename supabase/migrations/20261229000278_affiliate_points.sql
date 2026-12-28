-- CourtSide · migration 278: which affiliates help the app most
-- (Dec 28, owner: "make a system that can track interactions on the app so ... we want to rank it based off of how much
-- it's gonna help the app"; a like and a message "minimal", a comment a little, scheduling a hit, playing it, posting the
-- activity and turning on Up to hit more; "who is interacting the most you're gonna get paid a bonus"; "Only affiliates").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. Safe to run more than once.
-- Undo: supabase/rollback/278_undo.sql. Needs 43, 58, 62, 80, 147, 185, 189 and 242.
--
-- In plain words:
--   1. affiliate_up_days: one row for each day an affiliate turned on Up to hit. The app only ever kept "up until when",
--      so past days were lost. The day only: no place, no time. Nobody but the server can read it. Counts from the day
--      this runs. Rows older than about 13 months go the next time anyone turns on Up to hit, and with the account.
--   2. affiliate_tracker_ok: affiliates who said yes to their tracker proving their hits, and since when (a switch on their
--      Invites page, off until they turn it on; adults only). Only tennis from after that moment is looked at.
--   3. affiliate_point_values(): what each thing is worth. To change a value, change it there (and only there).
--   4. admin_affiliate_points(month): for admins only, each affiliate's counts and points for that month (US Eastern).
--      It says how many hits a tracker proved, never a heart rate or a time. It counts messages; it never reads or returns
--      one. No money is worked out or moved: the owner decides the bonus and pays it by hand.
--
-- Hard to fake (Dec 28, owner: "I can just schedule 30 hits and not go to a single one or I could also just click I'm
-- into every single hit and not actually play it ... posting a session with like fitness tracker thing because you know
-- that's like tracked"). Scheduling and "I'm in" are worth nothing by themselves:
--   * a TRACKED hit (full points): someone else was in it, it was posted and joined before it began and not called off, and
--     the affiliate's own tracker recorded at least 30 minutes of tennis, with a heart rate, around that time;
--   * a CONFIRMED hit (fewer points, for anyone without a tracker or who said no: Apple 5.1.2(i) does not let a phone
--     permission be the only way to be paid): both of them logged it, or the other said yes to being tagged in it. The same
--     person counts once a month, and 2 a week at most;
--   * hosting, a posted session and Up to hit count only beside tennis the tracker recorded;
--   * a second account on a phone that allowed alerts never counts as the other player;
--   * what is only taps (likes, messages, comments, other posts) stops at about 20 points a week in all;
--   * nothing on their own posts or threads counts, nor anything called off, archived, deleted or taken down.
begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.affiliate_ids()') is null or to_regprocedure('public.is_affiliate(uuid)') is null
     or to_regclass('public.hit_joins') is null or to_regclass('public.practice_sessions') is null
     or to_regclass('public.device_sightings') is null or to_regclass('public.session_tags') is null
     or to_regclass('public.detected_activities') is null or to_regprocedure('public.known_adult(uuid)') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'detected_activities' and column_name = 'unsure')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'last_seen' and column_name = 'until') then
    raise exception 'Migration 278 stopped before changing anything: an earlier step it needs (43, 58, 62, 80, 147, 185, 189 or 242) has not run.';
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

-- ------------------------------------------------ 2. a yes to the tracker as proof
create table if not exists public.affiliate_tracker_ok (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  since   timestamptz not null default now()
);
alter table public.affiliate_tracker_ok enable row level security;
revoke all on table public.affiliate_tracker_ok from public, anon, authenticated;

-- My own switch: on, off, or null when there is none to show (not an affiliate, or not known to be an adult).
create or replace function public.my_tracker_proof()
returns boolean language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.is_affiliate(me) or not public.known_adult(me) then return null; end if;
  return exists (select 1 from public.affiliate_tracker_ok where user_id = me);
end $$;
revoke all on function public.my_tracker_proof() from public, anon;
grant execute on function public.my_tracker_proof() to authenticated;

create or replace function public.set_tracker_proof(p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  -- Off always works, for someone taken off the list too.
  if not coalesce(p_on, false) then
    delete from public.affiliate_tracker_ok where user_id = me;
    return false;
  end if;
  if not public.is_affiliate(me) or not public.known_adult(me) then raise exception 'not for this account'; end if;
  insert into public.affiliate_tracker_ok (user_id) values (me) on conflict do nothing;
  return true;
end $$;
revoke all on function public.set_tracker_proof(boolean) from public, anon;
grant execute on function public.set_tracker_proof(boolean) to authenticated;

-- -------------------------------------------------------------- 3. what each is worth
create or replace function public.affiliate_point_values()
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'tracked', 50, 'confirmed', 20, 'hosted', 10, 'sessionPost', 20, 'up', 10, 'post', 5,
    'comment', 2, 'message', 1, 'like', 1,
    'confirmedPerWeek', 2, 'postsPerWeek', 2, 'smallPerWeek', 10)
$$;
revoke all on function public.affiliate_point_values() from public, anon, authenticated;

-- ------------------------------------------------------------------- 4. the ranking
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
             -- Playing it means some time between its start and 3 hours on (any time that day for Anytime).
             case when extract(second from h.starts_at)::int = 59 then h.starts_at else h.starts_at + interval '3 hours' end as latest,
             -- The court's own day, from how far round the world it is; Eastern when the hit has no spot on the map.
             case when jsonb_typeof(coalesce(h.place->'lng', h.place->'area'->'lng')) = 'number'
                    then make_interval(mins => round(greatest(-180, least(180, coalesce(h.place->>'lng', h.place->'area'->>'lng')::numeric)) * 4)::int)
                  else (h.starts_at at time zone 'America/New_York') - (h.starts_at at time zone 'utc') end as away
        from public.hit_requests h where not h.cancelled
    ) x where began >= t0 and began < t1 and soonest < now()
  ),
  -- Posting or joining has to come before the hit (an hour's grace, as joining has), so one can't be made up afterwards.
  seats as (
    select id as hit_id, author_id as user_id, soonest, latest, day, true as hosted from hits where created_at <= starts_at + interval '1 hour'
    union all
    select h.id, j.user_id, h.soonest, h.latest, h.day, false from hits h join public.hit_joins j on j.hit_id = h.id
     where j.user_id <> h.author_id and h.created_at <= h.starts_at + interval '1 hour' and j.created_at <= h.starts_at + interval '1 hour'
  ),
  -- Tennis the tracker recorded, for those who said yes, from then on. A heart rate means it was worn.
  tracks as (
    select w.id, d.started_at, d.ended_at,
           (d.started_at at time zone 'utc' + make_interval(mins => coalesce(d.tz_offset_min, -300)))::date as day
      from who w join public.affiliate_tracker_ok ok on ok.user_id = w.id
      join public.detected_activities d on d.user_id = w.id
     where d.sport = 'tennis' and d.status in ('new', 'logged') and not d.unsure and d.avg_hr >= 80
       and d.started_at >= ok.since and d.ended_at - d.started_at >= interval '30 minutes'
       and d.started_at >= t0 - interval '3 days' and d.started_at < t1 + interval '3 days'
  ),
  -- Me and each other person in the hit, never two accounts on one phone.
  pairs as (
    select w.id, me.hit_id, me.day, me.soonest, me.latest, me.hosted, o.user_id as other
      from who w
      join seats me on me.user_id = w.id
      join seats o on o.hit_id = me.hit_id and o.user_id <> w.id
     where not exists (
       select 1 from public.device_sightings a join public.device_sightings b on b.token_hash = a.token_hash
        where a.user_id = w.id and b.user_id = o.user_id)
  ),
  proven as (
    select p.* from pairs p
     where exists (
       select 1 from tracks t where t.id = p.id
          and least(t.ended_at, p.latest) - greatest(t.started_at, p.soonest - interval '30 minutes') >= interval '30 minutes')
  ),
  tracked as (
    select id, count(distinct day)::int as n, count(distinct day) filter (where hosted)::int as hosted from proven group by id
  ),
  -- No tracker: my log for that day, and the other's own log or their yes to my tag (or mine to theirs).
  agreed as (
    select p.id, p.other, min(p.day) as day from pairs p
     where not exists (select 1 from proven x where x.id = p.id and x.day = p.day)
       and exists (select 1 from public.practice_sessions s where s.user_id = p.id and s.day = p.day and s.kind <> 'fitness' and s.created_at >= p.soonest)
       and (exists (select 1 from public.practice_sessions s where s.user_id = p.other and s.day = p.day and s.kind <> 'fitness' and s.created_at >= p.soonest)
         or exists (select 1 from public.session_tags g join public.practice_sessions s on s.id = g.session_id
                     where g.status = 'accepted' and s.day = p.day and s.created_at >= p.soonest
                       and ((g.tagger_id = p.id and g.tagged_id = p.other) or (g.tagger_id = p.other and g.tagged_id = p.id))))
     group by p.id, p.other
  ),
  confirmed as (
    select id, sum(n)::int as n, sum(least(n, (v->>'confirmedPerWeek')::int))::int as counted from (
      select id, count(distinct day)::int as n from agreed group by id, date_trunc('week', day::timestamp)
    ) x group by id
  ),
  people as (
    select id, count(distinct other)::int as n from (select id, other from proven union select id, other from agreed) x group by id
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
  -- A session post counts beside a tracked day from the 2 days before it; one post, one day.
  session_posts as (
    select n.id, n.n, least(n.n, coalesce(m.n, 0))::int as counted
      from (select id, count(*)::int as n from shared where of_play group by id) n
      left join (
        select t.id, count(distinct t.day)::int as n from tracks t
         where exists (select 1 from shared s where s.id = t.id and s.of_play
                         and s.created_at >= t.ended_at - interval '30 minutes' and s.created_at < t.ended_at + interval '2 days')
         group by t.id
      ) m on m.id = n.id
  ),
  other_posts as (
    select id, sum(n)::int as n, sum(least(n, (v->>'postsPerWeek')::int))::int as counted from (
      select id, count(*)::int as n from shared where not of_play
       group by id, date_trunc('week', created_at at time zone 'America/New_York')
    ) x group by id
  ),
  -- Up to hit counts when they then played: tracked tennis that day or the next.
  up as (
    select w.id, count(*)::int as n,
           count(*) filter (where exists (select 1 from tracks t where t.id = w.id and t.day between d.day and d.day + 1))::int as counted
      from who w join public.affiliate_up_days d on d.user_id = w.id
     where d.day >= m and d.day < (m + interval '1 month')::date group by w.id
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
    select w.*, ok.user_id is not null as tracker, coalesce(pp.n, 0) as partners,
           coalesce(y.n, 0) as tracked, coalesce(y.hosted, 0) as hosted, coalesce(a.n, 0) as confirmed,
           coalesce(sp.n, 0) as session_posts, coalesce(op.n, 0) as other_posts, coalesce(u.n, 0) as up_days,
           coalesce(c.comments, 0) as comments, coalesce(c.messages, 0) as messages, coalesce(c.likes, 0) as likes,
           coalesce(y.n, 0) * (v->>'tracked')::int as pt_tracked,
           coalesce(y.hosted, 0) * (v->>'hosted')::int as pt_hosted,
           coalesce(a.counted, 0) * (v->>'confirmed')::int as pt_confirmed,
           coalesce(sp.counted, 0) * (v->>'sessionPost')::int as pt_sessions,
           coalesce(op.counted, 0) * (v->>'post')::int as pt_posts,
           coalesce(u.counted, 0) * (v->>'up')::int as pt_up,
           coalesce(c.points, 0) as pt_small
      from who w
      left join public.affiliate_tracker_ok ok on ok.user_id = w.id
      left join tracked y on y.id = w.id left join confirmed a on a.id = w.id left join people pp on pp.id = w.id
      left join session_posts sp on sp.id = w.id left join other_posts op on op.id = w.id
      left join up u on u.id = w.id left join chat c on c.id = w.id
  ),
  totals as (
    select s.*, pt_tracked + pt_hosted + pt_confirmed + pt_sessions + pt_posts + pt_up + pt_small as total from scored s
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'handle', handle, 'avatarUrl', avatar_url, 'points', total, 'partners', partners, 'tracker', tracker,
      'tracked', jsonb_build_object('n', tracked, 'points', pt_tracked),
      'confirmed', jsonb_build_object('n', confirmed, 'points', pt_confirmed),
      'hosted', jsonb_build_object('n', hosted, 'points', pt_hosted),
      'sessionPosts', jsonb_build_object('n', session_posts, 'points', pt_sessions),
      'upDays', jsonb_build_object('n', up_days, 'points', pt_up),
      'posts', jsonb_build_object('n', other_posts, 'points', pt_posts),
      'small', jsonb_build_object('comments', comments, 'messages', messages, 'likes', likes, 'points', pt_small))
    order by total desc, tracked desc, lower(name), id), '[]'::jsonb)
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
     or has_table_privilege('authenticated', 'public.affiliate_tracker_ok', 'select')
     or has_table_privilege('anon', 'public.affiliate_tracker_ok', 'select')
     or not (select relrowsecurity from pg_class where oid = 'public.affiliate_tracker_ok'::regclass)
     or has_function_privilege('anon', 'public.set_tracker_proof(boolean)', 'execute')
     or has_function_privilege('anon', 'public.admin_affiliate_points(date)', 'execute')
     or has_function_privilege('authenticated', 'public.note_affiliate_up(uuid)', 'execute') then
    raise exception 'Migration 278 stopped: who may use what is not as it should be. Nothing was changed.';
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
