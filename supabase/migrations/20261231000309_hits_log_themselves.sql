-- CourtSide · migration 309: a hit you played logs itself as a session (Dec 31, Robert: "if you do a hit with someone it
-- should automatically log as a session"; picked "Yes, one tap logs it for everyone").
--
-- NOT APPLIED: needs the owner's OK.
--
-- HOW TO RUN IT: Supabase, SQL Editor, paste the whole file, Run, as one piece. All-or-nothing, and safe to run more than
-- once. Needs 272, 281, 285, 292 and everything before them. Run it before the app that uses it goes live (that app copes
-- without it: it then asks "How was the hit?" as before). Undo: supabase/rollback/309_undo.sql.
--
-- In plain words:
--   1. One "Yes, we played", from anyone in the hit, saves a private session for them and for everyone else in it. The one
--      who says it can leave out whoever didn't come. Never for a hit that was called off, or that nobody joined.
--   2. One session each, however many people tap, whenever they tap: later taps, a watch's copy and a session logged by hand
--      after the hit began are all the same session. Two people who played different lengths each keep their own.
--   3. "No, it didn't happen" counts for the person saying it: what someone else's word saved for them is taken away again,
--      and nobody's word saves it for them after that. Deleting the session from the log says the same.
--   4. One clock for a hit: whoever starts it, starts it for everyone in the hit. End for all stops it and logs the hit;
--      End logs it for the one tapping alone, and the clock runs on for the others until the last of them ends.
--   5. Nothing is posted, and nobody outside the hit is told anything. The others in it get one phone alert ("Your hit is
--      logged"). Someone who may not see a player in the hit (a block, the under-18 rules) neither logs for them nor hears
--      of them: that player is asked on their own phone.
--   6. A session saved on someone else's word is not that person "doing something" in an invite's or the first day's counts.
--
-- What changes, by name: new columns practice_sessions.hit_id and .hit_auto; new tables hit_plays and hit_clocks, which
-- nobody reads or writes except through the functions; new functions hit_played, hit_not_played, start_hit_clock,
-- set_hit_clock, drop_hit_clock, my_hit_plays; guard_session_court lets the server add a hit's court; invite_first_action,
-- invite_second_day and first_day_stats leave hit_auto sessions out; respond_session_tag uses the session you have of the same hit. No saved row is touched.

begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.hit_joins') is null or to_regclass('public.detected_activities') is null
     or to_regprocedure('private.join_shown_to_you(uuid, uuid)') is null or to_regprocedure('private.hit_shown_to_you(uuid)') is null
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.tennis_allowed(uuid, text)') is null or to_regprocedure('public.activity_day(uuid, timestamptz, integer)') is null
     or to_regprocedure('public.send_push(uuid, text, text, text)') is null or to_regprocedure('public.guard_session_court()') is null
     or to_regprocedure('public.respond_session_tag(uuid, boolean, boolean)') is null or to_regprocedure('public.known_adult(uuid)') is null
     or to_regprocedure('public.invite_second_day(uuid, timestamptz)') is null or to_regprocedure('public.invite_first_action(uuid, uuid)') is null
     or to_regprocedure('private.mute_hides(uuid, uuid)') is null or to_regprocedure('public.session_unposted(uuid, uuid)') is null or to_regprocedure('public.tell_practice_group()') is null or to_regprocedure('public.first_day_stats()') is null
     or not exists (select 1 from pg_attribute where attrelid = 'public.practice_sessions'::regclass and attname = 'auto_logged' and not attisdropped) then
    raise exception 'Migration 309 stopped before changing anything: something it needs is missing. Run the steps up to 292 first.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. what is kept
-- The hit a session is, and whether it is there only on someone else's word (until its player says so too, or changes it).
alter table public.practice_sessions add column if not exists hit_id uuid references public.hit_requests (id) on delete set null;
alter table public.practice_sessions add column if not exists hit_auto boolean not null default false;
create unique index if not exists practice_sessions_one_per_hit on public.practice_sessions (user_id, hit_id) where hit_id is not null;
create index if not exists practice_sessions_hit on public.practice_sessions (hit_id) where hit_id is not null;

-- What each person in a hit said, or had said for them: 'yes' (they said so), 'logged' (someone else's yes), 'out'
-- (someone said they didn't come; they can still say yes), 'no'.
create table if not exists public.hit_plays (
  hit_id  uuid not null references public.hit_requests (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  said    text not null check (said in ('yes', 'logged', 'out', 'no')),
  said_by uuid references public.profiles (id) on delete set null,
  at      timestamptz not null default now(),
  -- End, not End for all: a yes for yourself, with the hit still on for the others.
  alone   boolean not null default false,
  primary key (hit_id, user_id)
);
create index if not exists hit_plays_user on public.hit_plays (user_id);
create index if not exists hit_plays_by on public.hit_plays (said_by);
alter table public.hit_plays enable row level security;
revoke all on public.hit_plays from public, anon, authenticated;

create table if not exists public.hit_clocks (
  hit_id     uuid primary key references public.hit_requests (id) on delete cascade,
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  -- How long they said they would play. Empty: no limit.
  minutes    smallint check (minutes between 15 and 600),
  ended_at   timestamptz
);
create index if not exists hit_clocks_by on public.hit_clocks (started_by);
alter table public.hit_clocks enable row level security;
revoke all on public.hit_clocks from public, anon, authenticated;

-- The two columns are the server's alone. (Its name comes before guard_session_court, so it goes first.)
create or replace function private.guard_hit_session() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  old_one uuid;
  its_hit uuid;
begin
  if coalesce(current_setting('courtside.hit_play', true), '') = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    new.hit_id := null;
    new.hit_auto := false;
    -- Logged by hand (an older app's own clock, say) soon after someone else's word logged the same hit: theirs is the one
    -- that stays, as that hit's. Never one they said yes to, changed, posted or tagged somebody in. A watch's must have been
    -- during the hit; one with no time of its own counts for two hours after it (later, it is more likely another session).
    if new.user_id = auth.uid() and new.kind in ('practice', 'match', 'drills') and not new.auto_logged and new.from_session_id is null then
      select s.id, s.hit_id into old_one, its_hit from public.practice_sessions s join public.hit_requests h on h.id = s.hit_id
       where s.user_id = new.user_id and s.hit_auto and s.day = new.day
         and case when new.activity_id is null then now() < private.hit_until(h.starts_at) + interval '2 hours'
           else exists (select 1 from public.detected_activities d where d.id = new.activity_id and d.user_id = new.user_id
             and d.started_at < private.hit_until(h.starts_at) and d.ended_at > private.hit_from(h.starts_at) - interval '30 minutes') end
         and (s.activity_id is null or s.activity_id = new.activity_id)
         and public.session_unposted(s.id, s.user_id) and not exists (select 1 from public.session_tags t where t.session_id = s.id)
       order by s.created_at desc limit 1;
      if old_one is not null then
        perform set_config('courtside.replacing_auto', '1', true);
        delete from public.practice_sessions where id = old_one;
        perform set_config('courtside.replacing_auto', '', true);
        new.hit_id := its_hit;
        update public.hit_plays set said = 'yes', said_by = null, at = now() where hit_id = its_hit and user_id = new.user_id;
      end if;
    end if;
    return new;
  end if;
  -- (Emptied when the hit itself is deleted.)
  if new.hit_id is not null then new.hit_id := old.hit_id; end if;
  -- Changed by its player: it is theirs now.
  new.hit_auto := old.hit_auto and (auth.uid() is distinct from new.user_id
    or (new.minutes, new.day, new.kind, new.note, new.opponent, new.sets, new.won) is not distinct from (old.minutes, old.day, old.kind, old.note, old.opponent, old.sets, old.won));
  return new;
end $$;
revoke all on function private.guard_hit_session() from public, anon, authenticated;
drop trigger if exists guard_hit_session on public.practice_sessions;
create trigger guard_hit_session before insert or update on public.practice_sessions
  for each row execute function private.guard_hit_session();

-- 130's, but the server may add a hit's court, and says itself when the session was (the hit's own end).
create or replace function public.guard_session_court()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('courtside.hit_play', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' then
    if new.court_id is distinct from old.court_id and new.court_id is not null then new.court_id := old.court_id; end if;
  elsif new.court_id is not null then
    new.created_at := now();
  end if;
  return new;
end $$;
revoke all on function public.guard_session_court() from public, anon, authenticated;

-- Taken out of the log: nobody's word puts it back. (Not when their own fuller log of it takes its place.)
create or replace function private.hit_session_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('courtside.replacing_auto', true), '') <> '1' then
    update public.hit_plays set said = 'no', said_by = null, at = now() where hit_id = old.hit_id and user_id = old.user_id;
  end if;
  return null;
end $$;
revoke all on function private.hit_session_gone() from public, anon, authenticated;
drop trigger if exists hit_session_gone on public.practice_sessions;
create trigger hit_session_gone after delete on public.practice_sessions
  for each row when (old.hit_id is not null) execute function private.hit_session_gone();

-- ------------------------------------------------------------------ 2. helpers (nobody can call these directly)
create or replace function private.in_hit(hit uuid, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hit_requests h where h.id = hit and h.author_id = who)
      or exists (select 1 from public.hit_joins j where j.hit_id = hit and j.user_id = who);
$$;
-- An Anytime hit's start is the last second of its day (features/hits/anytime).
create or replace function private.hit_from(t timestamptz) returns timestamptz
language sql immutable set search_path = public as $$
  select case when extract(second from t) = 59 then t - interval '1 day' + interval '1 second' else t end;
$$;
create or replace function private.hit_until(t timestamptz) returns timestamptz
language sql immutable set search_path = public as $$
  select case when extract(second from t) = 59 then t else t + interval '3 hours' end;
$$;
-- Whether you (the caller) may log for, or be told of, this person in this hit.
create or replace function private.hit_mate(hit uuid, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select who <> auth.uid() and private.in_hit(hit, who)
     and not public.is_blocked_between(auth.uid(), who) and not public.is_suspended(who)
     and case when exists (select 1 from public.hit_requests h where h.id = hit and h.author_id = who)
              then private.hit_shown_to_you(hit) else private.join_shown_to_you(hit, who) end;
$$;

-- The same from the other side: whether this person may see you in it. Both ways, or nobody is logged on the other's word.
create or replace function private.hit_mate_back(hit uuid, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hit_requests h where h.id = hit and not private.mute_hides(who, auth.uid())
    and (h.author_id in (auth.uid(), who) or public.known_adult(auth.uid()) or public.follow_each_other(auth.uid(), who)));
$$;
create or replace function private.first_name(who uuid) returns text
language sql stable security definer set search_path = public as $$
  -- (Someone whose name is their email address goes by their username, as in the app: lib/shownName.)
  select left(coalesce(nullif(split_part(btrim(case when name like '%@%' then '' else name end), ' ', 1), ''), handle), 60) from public.profiles where id = who;
$$;

-- One person's session for a hit: the one they have, or a new one. `own`: they said so themselves.
create or replace function private.log_hit_for(h public.hit_requests, who uuid, own boolean, mins int, on_day date, t0 timestamptz, t1 timestamptz, played_with text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s public.practice_sessions;
  a public.detected_activities;
  court text := case when own and h.place->>'id' ~ '^(node|way|relation)[0-9]{1,15}$' then h.place->>'id' end;
begin
  -- The same lock a tracker's session is filed under: the two never both log it.
  perform pg_advisory_xact_lock(hashtextextended('activity:' || who::text, 0));
  select * into s from public.practice_sessions where user_id = who and hit_id = h.id;
  if s.id is null then
    -- Their watch had it, logged already.
    select x.* into s from public.detected_activities d join public.practice_sessions x on x.id = d.session_id
     where d.user_id = who and d.sport = 'tennis' and d.status = 'logged' and x.user_id = who and x.hit_id is null
       and x.kind in ('practice', 'match', 'drills') and d.started_at < t1 and d.ended_at > t0
     order by least(d.ended_at, t1) - greatest(d.started_at, t0) desc limit 1;
  end if;
  if s.id is null then
    -- Logged by hand since it began (the app's own rule, features/hits/followUp).
    select x.* into s from public.practice_sessions x
     where x.user_id = who and x.hit_id is null and x.activity_id is null and x.day = on_day
       and x.kind in ('practice', 'match', 'drills') and x.created_at >= private.hit_from(h.starts_at)
     order by x.created_at limit 1;
  end if;
  perform set_config('courtside.hit_play', 'on', true);
  if s.id is not null then
    -- A length someone else gave gives way to your own; a watch's, and one you set, stay.
    update public.practice_sessions x set
        hit_id = h.id,
        minutes = case when own and s.hit_auto and s.activity_id is null then mins else x.minutes end,
        court_id = case when own then coalesce(x.court_id, court) else x.court_id end,
        hit_auto = x.hit_auto and not own
     where x.id = s.id;
    perform set_config('courtside.hit_play', '', true);
    return s.id;
  end if;
  -- Their watch had it, waiting to be logged: that is the one logged.
  select d.* into a from public.detected_activities d
   where d.user_id = who and d.sport = 'tennis' and d.status = 'new' and d.session_id is null and d.minutes between 5 and 600
     and d.started_at < t1 and d.ended_at > t0 and public.tennis_allowed(who, d.source)
   order by least(d.ended_at, t1) - greatest(d.started_at, t0) desc limit 1;
  -- Saved as of when it ended, so a watch that sends its copy later finds it already logged (note_detected_activity).
  insert into public.practice_sessions (user_id, day, minutes, kind, activity_id, court_id, hit_id, hit_auto, opponent, note, created_at)
  values (who, case when a.id is null then on_day else public.activity_day(who, a.started_at, a.tz_offset_min) end,
          coalesce(a.minutes, mins), case when h.format = 'hit' then 'practice' else 'match' end, a.id, court, h.id, not own, played_with,
          case when h.place ? 'flexible' then null else left('At ' || btrim(h.place->>'name'), 280) end,
          least(now(), greatest(t0, t1 - interval '1 minute')))
  returning * into s;
  perform set_config('courtside.hit_play', '', true);
  return s.id;
end $$;

-- Finished: someone said so for everyone, or each of them has ended their own.
create or replace function private.hit_finished(hit uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hit_plays p where p.hit_id = hit and p.said = 'yes' and not p.alone)
      or (exists (select 1 from public.hit_plays p where p.hit_id = hit and p.said = 'yes')
          and not exists (select 1 from (select h.author_id as id from public.hit_requests h where h.id = hit union select j.user_id from public.hit_joins j where j.hit_id = hit) x
                           where not exists (select 1 from public.hit_plays p where p.hit_id = hit and p.user_id = x.id)));
$$;

-- A hit as you may see it: your own word on it, its clock, whether it is finished.
create or replace function private.hit_play_row(h public.hit_requests, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'hit', h.id,
    'said', p.said,
    'by', case when p.said = 'logged' and private.hit_mate(h.id, p.said_by) then p.said_by end,
    'session', (select s.id from public.practice_sessions s where s.user_id = me and s.hit_id = h.id),
    'finished', private.hit_finished(h.id),
    'clock', case when c.hit_id is not null then jsonb_build_object('at', c.started_at, 'minutes', c.minutes, 'ended', c.ended_at,
      'by', case when c.started_by = me or private.hit_mate(h.id, c.started_by) then c.started_by end) end))
  from (select 1) one
  left join public.hit_plays p on p.hit_id = h.id and p.user_id = me
  left join public.hit_clocks c on c.hit_id = h.id;
$$;

-- ------------------------------------------------------------------ 3. what the app calls
-- "Yes, we played", Finish hit, and the clock's Finish. `on_day`: the day on the caller's own calendar. `absent`: who didn't come.
-- `just_me` (End, on the clock): logged for the caller alone; the clock runs on for the others until the last one ends.
create or replace function public.hit_played(hit uuid, mins int, on_day date default null, absent uuid[] default '{}', just_me boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  h public.hit_requests;
  c public.hit_clocks;
  t0 timestamptz;
  t1 timestamptz;
  d date;
  m int := least(greatest(coalesce(mins, 90), 5), 600);
  just_two boolean;
  told uuid[] := '{}';
  who record;
  my_name text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  -- Held still: two people tapping at once go one after the other, and the second finds it done.
  select * into h from public.hit_requests where id = hit for update;
  if h.id is null or not private.in_hit(hit, me) then raise exception 'not_in_hit'; end if;
  if h.cancelled then raise exception 'called_off'; end if;
  if not exists (select 1 from public.hit_joins where hit_id = hit) then raise exception 'nobody_joined'; end if;
  select * into c from public.hit_clocks where hit_id = hit;
  if now() < coalesce(c.started_at, private.hit_from(h.starts_at)) then raise exception 'not_yet'; end if;
  if now() > h.starts_at + interval '7 days' then raise exception 'too_late'; end if;
  t0 := coalesce(c.started_at, private.hit_from(h.starts_at) - interval '30 minutes');
  -- (A clock nobody stopped, as the others only ended their own: over an hour after its length, for pauses, or six hours in.)
  t1 := case when c.hit_id is null then private.hit_until(h.starts_at)
    else greatest(coalesce(c.ended_at, least(now(), c.started_at + make_interval(mins => coalesce(c.minutes, 300) + 60))), c.started_at + interval '5 minutes') end;
  -- The caller's day, when it can be the hit's; else worked out from the poster's own clock (an Anytime hit's from its noon).
  d := public.activity_day(h.author_id, case when private.hit_from(h.starts_at) = h.starts_at then coalesce(c.started_at, h.starts_at) else h.starts_at - interval '12 hours' end, null);
  if abs(on_day - d) <= 1 then d := on_day; end if;

  -- With one other person, the log says who: they can see each other in it, so their names are no news to either.
  just_two := (select count(distinct user_id) from public.hit_joins where hit_id = hit and user_id <> h.author_id) = 1;
  my_name := private.first_name(me);
  -- Everyone in the same order, so two hits with the same people never wait for each other.
  for who in
    select x.id from (select h.author_id as id union select j.user_id from public.hit_joins j where j.hit_id = hit) x order by x.id
  loop
    if who.id = me then
      perform private.log_hit_for(h, me, true, m, d, t0, t1, case when just_two then (select private.first_name(x.id) from (select h.author_id as id union select j.user_id from public.hit_joins j where j.hit_id = hit) x where private.hit_mate(hit, x.id) limit 1) end);
      insert into public.hit_plays (hit_id, user_id, said, alone) values (hit, me, 'yes', coalesce(just_me, false))
        on conflict (hit_id, user_id) do update set said = 'yes', said_by = null, at = now(), alone = excluded.alone and (hit_plays.alone or hit_plays.said <> 'yes');
    elsif not coalesce(just_me, false) and private.hit_mate(hit, who.id) and private.hit_mate_back(hit, who.id) and not exists (select 1 from public.hit_plays where hit_id = hit and user_id = who.id) then
      if who.id = any (coalesce(absent, '{}')) then
        insert into public.hit_plays (hit_id, user_id, said, said_by) values (hit, who.id, 'out', me);
      else
        begin
          perform private.log_hit_for(h, who.id, false, least(m, 240), d, t0, t1, case when just_two then my_name end);
          insert into public.hit_plays (hit_id, user_id, said, said_by) values (hit, who.id, 'logged', me);
          told := told || who.id;
        exception when others then
          -- Theirs could not be saved (thirty in a day, say): they are asked on their own phone, and yours is still logged.
          perform set_config('courtside.hit_play', '', true);
        end;
      end if;
    end if;
  end loop;
  update public.hit_clocks set ended_at = now() where hit_id = hit and ended_at is null and private.hit_finished(hit);

  for who in select unnest(told) as id loop
    -- chr(8217) is the curly apostrophe, written so it survives any copy and paste.
    perform public.send_push(who.id, 'Your hit is logged', my_name || ' said you played. Tap to see it, or to take it off if you weren' || chr(8217) || 't there.', '/hit-request/' || hit);
  end loop;
  return private.hit_play_row(h, me) || jsonb_build_object('others', cardinality(told));
end $$;

-- "No, it didn't happen", or "I wasn't there": only for the person saying it.
create or replace function public.hit_not_played(hit uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  h public.hit_requests;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into h from public.hit_requests where id = hit for update;
  if h.id is null or not private.in_hit(hit, me) then raise exception 'not_in_hit'; end if;
  -- Only what someone else's word put there. One they said yes to, or changed, is theirs to delete.
  delete from public.practice_sessions where user_id = me and hit_id = hit and hit_auto;
  -- Someone's word was tied to a session of theirs that was there already (their watch's, one logged by hand): it stays, but
  -- it isn't this hit.
  if not exists (select 1 from public.hit_plays where hit_id = hit and user_id = me and said = 'yes') then
    update public.practice_sessions set hit_id = null where user_id = me and hit_id = hit;
  end if;
  if not exists (select 1 from public.practice_sessions where user_id = me and hit_id = hit) then
    insert into public.hit_plays (hit_id, user_id, said) values (hit, me, 'no')
      on conflict (hit_id, user_id) do update set said = 'no', said_by = null, at = now();
  end if;
  -- The last one still on its clock: it stops.
  update public.hit_clocks set ended_at = now() where hit_id = hit and ended_at is null and private.hit_finished(hit);
  return private.hit_play_row(h, me);
end $$;

-- Starts the hit's clock, or answers with the one already going. `mins`: how long they mean to play; empty, no limit.
create or replace function public.start_hit_clock(hit uuid, mins int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  h public.hit_requests;
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  select * into h from public.hit_requests where id = hit for update;
  if h.id is null or not private.in_hit(hit, me) then raise exception 'not_in_hit'; end if;
  if h.cancelled then raise exception 'called_off'; end if;
  if not exists (select 1 from public.hit_joins where hit_id = hit) then raise exception 'nobody_joined'; end if;
  if private.hit_finished(hit) or exists (select 1 from public.hit_plays where hit_id = hit and user_id = me and said = 'yes') then raise exception 'finished'; end if;
  if now() < private.hit_from(h.starts_at) - interval '30 minutes' then raise exception 'not_yet'; end if;
  if now() > private.hit_until(h.starts_at) then raise exception 'too_late'; end if;
  insert into public.hit_clocks (hit_id, started_by, minutes) values (hit, me, case when mins is not null then least(greatest(mins, 15), 600) end)
    on conflict (hit_id) do nothing;
  return private.hit_play_row(h, me);
end $$;

-- Add time (or take the limit off), while it is going.
create or replace function public.set_hit_clock(hit uuid, mins int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  h public.hit_requests;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into h from public.hit_requests where id = hit;
  if h.id is null or not private.in_hit(hit, me) then raise exception 'not_in_hit'; end if;
  update public.hit_clocks set minutes = case when mins is not null then least(greatest(mins, 15), 600) end where hit_id = hit and ended_at is null;
  return private.hit_play_row(h, me);
end $$;

-- Discard: whoever started it by mistake takes it away for everyone. Nothing is logged.
create or replace function public.drop_hit_clock(hit uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.hit_clocks where hit_id = hit and started_by = auth.uid() and ended_at is null;
  return found;
end $$;

-- Your hits of the last week that have begun or are about to: what you said, the clock, whether it is finished.
create or replace function public.my_hit_plays() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.hit_play_row(h, auth.uid())), '[]'::jsonb)
    from public.hit_requests h
   where auth.uid() is not null and not h.cancelled
     and h.starts_at > now() - interval '8 days' and private.hit_from(h.starts_at) < now() + interval '1 hour'
     and (h.author_id = auth.uid() or h.id in (select j.hit_id from public.hit_joins j where j.user_id = auth.uid()))
     and (exists (select 1 from public.hit_plays p where p.hit_id = h.id) or exists (select 1 from public.hit_clocks c where c.hit_id = h.id));
$$;

revoke all on function private.in_hit(uuid, uuid), private.first_name(uuid), private.hit_from(timestamptz), private.hit_until(timestamptz), private.hit_mate(uuid, uuid), private.hit_mate_back(uuid, uuid), private.hit_finished(uuid),
  private.log_hit_for(public.hit_requests, uuid, boolean, int, date, timestamptz, timestamptz, text), private.hit_play_row(public.hit_requests, uuid)
  from public, anon, authenticated;
revoke all on function public.hit_played(uuid, int, date, uuid[], boolean), public.hit_not_played(uuid), public.start_hit_clock(uuid, int),
  public.set_hit_clock(uuid, int), public.drop_hit_clock(uuid), public.my_hit_plays() from public, anon;
grant execute on function public.hit_played(uuid, int, date, uuid[], boolean), public.hit_not_played(uuid), public.start_hit_clock(uuid, int),
  public.set_hit_clock(uuid, int), public.drop_hit_clock(uuid), public.my_hit_plays() to authenticated;

-- ------------------------------------------------------------------ 4. someone else's word is not you doing something
do $$
declare
  edits constant text[][] := array[
    ['public.invite_first_action(uuid, uuid)', 'from public.practice_sessions where user_id = u and not auto_logged', 'from public.practice_sessions where user_id = u and not auto_logged and not hit_auto'],
    ['public.invite_second_day(uuid, timestamptz)', 'from public.practice_sessions where user_id = u and not auto_logged', 'from public.practice_sessions where user_id = u and not auto_logged and not hit_auto'],
    ['public.first_day_stats()', 'where s.user_id = pe.id and not s.auto_logged and s.created_at < pe.until', 'where s.user_id = pe.id and not s.auto_logged and not s.hit_auto and s.created_at < pe.until'],
    -- Saying yes to a tag on a hit you have already: that session is yours of it, never a second one.
    ['public.respond_session_tag(uuid, boolean, boolean)', 'order by created_at limit 1;
    if v_m.id is null then', 'order by created_at limit 1;
    if v_m.id is null and v_s.hit_id is not null then
      select * into v_m from public.practice_sessions where user_id = me and hit_id = v_s.hit_id;
    end if;
    if v_m.id is null then']
  ];
  def text;
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0;
    if (length(def) - length(replace(def, edits[i][2], ''))) / length(edits[i][2]) <> 1 then
      raise exception 'Migration 309 stopped, and nothing was changed: % reads differently from when this was written.', edits[i][1];
    end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $$;

-- Your practice group hears you are done for the week from your own logs, never from someone else's word.
drop trigger if exists tell_practice_group on public.practice_sessions;
create trigger tell_practice_group after insert on public.practice_sessions
  for each row when (not new.hit_auto) execute function public.tell_practice_group();

commit;
notify pgrst, 'reload schema';
