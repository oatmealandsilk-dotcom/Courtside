-- CourtSide · migration 277: hits that repeat (Dec 28, owner: "we should be able to schedule reoccurring hits").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more
-- than once. Undo: supabase/rollback/277_undo.sql. Needs 76 (invites), 95, 110 (app_opens), 187, 266 and 267.
--
-- In plain words: a hit can be set to happen every day, every week, or every two weeks (Dec 28, owner: "my club has practice
-- every day at nine"). Only one is up at a time. A couple of hours
-- after it starts (between 9am and 9pm where its poster is), the next one goes up by itself: the same day and time by the
-- clock on the wall (so a clock change never moves it), court, game, level, note and who can join, and the same people are
-- invited again. Its poster gets one phone alert saying it is up, with its date. The note is the latest one's, as it reads by then; anything else changed on one hit
-- is for that one only. Each one is an ordinary hit: called off, joined and
-- chatted in as any other, with a chat of its own. Calling one off does not end the repeating; "Stop repeating" does.
--
-- One that is on every day is quieter: its poster is not alerted each time, the people invited are alerted for the first one
-- only, and it sends no "new hit near you" alerts and no invite reminders after the first
-- (unless its poster opens an invite-first one to everyone by hand).
--
-- It ends by itself when the poster has not opened the app for two weeks (three, for every two weeks), when nobody joined
-- four in a row (seven, for every day) (called-off ones don't count), when posting it failed on five days, or when the poster is
-- suspended or their account is deleted. The poster is told on their phone in the first three.
--
-- What changes, by name:
--   hit_repeats (new): what to post again. Nobody can read or write it from the app.
--   hit_requests: + repeat_id, repeat_days (1, 7 or 14 while it repeats). The server's alone.
--     + auto_posted: the server put it up. It is not its author doing something, so invite_second_day
--     (invite rewards) leaves it out, as it does auto-logged sessions.
--   repeat_hit(hit, days, zone), stop_repeating(hit), my_repeats(), stop_repeat(id): new, what the app calls, for your own.
--   hit_when: a hit a week or more off says its date too ("Tuesday, Jan 12 at 6:00 PM"), so it is never taken for this week's.
--     It and invite_second_day are changed where they stand, and this stops before changing anything if they
--     no longer read as expected.
--   invite_to_hit: with courtside.quiet_invites on (only post_repeat_hits turns it on) it invites without alerts.
--   send_hit_invite_nudges: leaves out a daily hit the server put up. The triggers tell_hit_matches and tell_map_about_hit too.
--     (All changed where they stand, as above.)
--   post_repeat_hits(now): new, run by the scheduler (pg_cron) at 25 past every hour. Each next hit is posted as its poster
--     would post it, through the same checks (suspension, blocked words, 20 a day, blocks, the under-18 rules on invites).

begin;

do $$
begin
  if to_regprocedure('public.invite_to_hit(uuid, uuid[])') is null or to_regprocedure('public.save_hit_spots(uuid, uuid[])') is null
     or to_regprocedure('public.hit_when(timestamptz, jsonb)') is null or to_regprocedure('public.is_suspended(uuid)') is null
     or to_regprocedure('public.send_push(uuid, text, text, text)') is null or to_regprocedure('public.guard_hit_place()') is null
     or to_regprocedure('public.invite_second_day(uuid, timestamptz)') is null
     or to_regclass('public.hit_invites') is null or to_regclass('public.app_opens') is null
     or to_regprocedure('public.send_hit_invite_nudges(timestamptz, boolean)') is null or to_regprocedure('public.tell_hit_matches_open()') is null
     or to_regprocedure('public.tell_map_about_hit()') is null
     or (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'hit_requests'
           and column_name in ('joined_count', 'audience', 'include_groups', 'saved_until')) <> 4 then
    raise exception 'Migration 277 stopped before changing anything: something it needs is missing.';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'Migration 277 stopped before changing anything: the scheduler (pg_cron) is off, so no next hit would ever go up.';
  end if;
end $$;

-- ------------------------------------------------------------- 1. what repeats
create table if not exists public.hit_repeats (
  id             uuid primary key default gen_random_uuid(),
  author_id      uuid not null references public.profiles (id) on delete cascade,
  every_days     smallint not null check (every_days in (1, 7, 14)),
  tz             text not null,
  -- The usual start of the latest one, by the clock on the poster's wall.
  local_start    timestamp not null,
  place          jsonb not null,
  level_min      numeric(4,1),
  level_max      numeric(4,1),
  format         text not null,
  spots          smallint not null,
  note           text,
  audience       text not null,
  include_groups boolean not null default false,
  invited        uuid[] not null default '{}',
  -- The first one kept spots for the people invited ("Save a spot"), so the next ones do.
  saves_spots    boolean not null default false,
  failures       smallint not null default 0,
  retry_at       timestamptz,
  created_at     timestamptz not null default now(),
  ended_at       timestamptz,
  ended_why      text
);
create index if not exists hit_repeats_going on public.hit_repeats (author_id) where ended_at is null;
alter table public.hit_repeats enable row level security;
revoke all on public.hit_repeats from public, anon, authenticated;

alter table public.hit_requests add column if not exists repeat_id uuid references public.hit_repeats (id) on delete set null;
alter table public.hit_requests add column if not exists repeat_days smallint;
alter table public.hit_requests add column if not exists auto_posted boolean not null default false;
create index if not exists hit_requests_repeat on public.hit_requests (repeat_id, starts_at desc) where repeat_id is not null;

-- Whether a hit repeats is the server's to say.
create or replace function public.guard_hit_repeat() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and coalesce(current_setting('courtside.hit_system', true), '') <> 'on' then
    if tg_op = 'INSERT' then new.repeat_id := null; new.repeat_days := null; new.auto_posted := false;
    else new.repeat_id := old.repeat_id; new.repeat_days := old.repeat_days; new.auto_posted := old.auto_posted; end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_hit_repeat() from public, anon, authenticated;
drop trigger if exists guard_hit_repeat on public.hit_requests;
create trigger guard_hit_repeat before insert or update on public.hit_requests
  for each row execute function public.guard_hit_repeat();

do $$
declare
  f text;
  def text;
  was text := 'else to_char(d, ''FMDay'') end';
  now_is text := 'when d > today + 6 then to_char(d, ''FMDay, Mon FMDD'') else to_char(d, ''FMDay'') end';
begin
  def := pg_get_functiondef('public.hit_when(timestamptz, jsonb)'::regprocedure);
  if position(now_is in def) = 0 then
    if (length(def) - length(replace(def, was, ''))) / length(was) <> 1 then
      raise exception 'Migration 277 stopped before changing anything: hit_when changed since it was written.';
    end if;
    execute replace(def, was, now_is);
  end if;
  for f, was, now_is in values
    ('public.invite_to_hit(uuid, uuid[])', 'continue when exists (select 1 from public.user_state s where s.user_id = who',
     'continue when coalesce(current_setting(''courtside.quiet_invites'', true), '''') = ''on''; continue when exists (select 1 from public.user_state s where s.user_id = who'),
    ('public.send_hit_invite_nudges(timestamptz, boolean)', 'and not h.cancelled',
     'and not (h.auto_posted and h.repeat_days is not distinct from 1) and not h.cancelled')
  loop
    def := pg_get_functiondef(f::regprocedure);
    continue when position(now_is in def) > 0;
    if (length(def) - length(replace(def, was, ''))) / length(was) <> 1 then
      raise exception 'Migration 277 stopped before changing anything: % changed since it was written.', f;
    end if;
    execute replace(def, was, now_is);
  end loop;
  foreach f in array array['public.invite_second_day(uuid, timestamptz)'] loop
    def := pg_get_functiondef(f::regprocedure);
    continue when def ~ 'public\.hit_requests\s+where author_id = u and not auto_posted';
    if (select count(*) from regexp_matches(def, 'public\.hit_requests\s+where author_id = u', 'g')) <> 1 then
      raise exception 'Migration 277 stopped before changing anything: % changed since it was written.', f;
    end if;
    execute regexp_replace(def, '(public\.hit_requests\s+where author_id = u)', '\1 and not auto_posted');
  end loop;
end $$;

-- As migration 76 left them, and quiet for the next one of a daily hit.
drop trigger if exists tell_hit_matches on public.hit_requests;
create trigger tell_hit_matches after insert on public.hit_requests
  for each row when (new.audience = 'everyone' and not (new.auto_posted and new.repeat_days is not distinct from 1)) execute function public.tell_hit_matches_open();
drop trigger if exists tell_map_about_hit on public.hit_requests;
create trigger tell_map_about_hit after insert on public.hit_requests
  for each row when (new.audience = 'everyone' and not (new.auto_posted and new.repeat_days is not distinct from 1)) execute function public.tell_map_about_hit();

-- ------------------------------------------------------------- 2. what the app calls
-- Called once the hit is up and its invites have gone: what repeats is read off the hit itself.
create or replace function public.repeat_hit(hit uuid, days integer, zone text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  h public.hit_requests;
  made uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if public.is_suspended(me) then raise exception 'suspended'; end if;
  if days is null or days not in (1, 7, 14) then raise exception 'bad_repeat'; end if;
  if zone is null or not exists (select 1 from pg_timezone_names z where z.name = zone) then raise exception 'bad_zone'; end if;
  -- One at a time per player, so a burst cannot squeeze under the limit.
  perform pg_advisory_xact_lock(hashtext('hit_repeat:' || me::text));
  select * into h from public.hit_requests where id = hit for update;
  if not found or h.author_id <> me then raise exception 'not_yours'; end if;
  if h.cancelled or h.starts_at <= now() then raise exception 'That hit is no longer on.'; end if;
  -- Asked twice (a retry): it repeats already.
  if exists (select 1 from public.hit_repeats r where r.id = h.repeat_id and r.ended_at is null) then return; end if;
  if (select count(*) from public.hit_repeats r where r.author_id = me and r.ended_at is null) >= 5 then
    raise exception 'too_many_repeats';
  end if;
  insert into public.hit_repeats (author_id, every_days, tz, local_start, place, level_min, level_max, format, spots, note, audience, include_groups, saves_spots, invited)
    values (me, days, zone, h.starts_at at time zone zone, h.place, h.level_min, h.level_max, h.format, h.spots, h.note, h.audience, h.include_groups, h.saved_until is not null,
            coalesce((select array_agg(i.user_id) from public.hit_invites i where i.hit_id = hit), '{}'))
    returning id into made;
  perform set_config('courtside.hit_system', 'on', true);
  update public.hit_requests set repeat_id = made, repeat_days = days where id = hit;
  perform set_config('courtside.hit_system', 'off', true);
end $$;
revoke all on function public.repeat_hit(uuid, integer, text) from public, anon;
grant execute on function public.repeat_hit(uuid, integer, text) to authenticated;

-- Your hits that repeat now, whether or not one is up at this moment.
create or replace function public.my_repeats()
returns table (id uuid, every_days smallint, local_start timestamp, place_name text)
language sql stable security definer set search_path = public as $$
  select r.id, r.every_days, r.local_start, coalesce(r.place->>'name', 'A court')
    from public.hit_repeats r where r.author_id = auth.uid() and r.ended_at is null order by r.created_at
$$;
revoke all on function public.my_repeats() from public, anon;
grant execute on function public.my_repeats() to authenticated;

-- No more after the one that is up, which stays up.
create or replace function public.stop_repeat(which uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  -- The scheduler holds this row while it posts, so the two never cross.
  perform 1 from public.hit_repeats r where r.id = which and r.author_id = auth.uid() for update;
  if not found then raise exception 'not_yours'; end if;
  update public.hit_repeats set ended_at = now(), ended_why = 'stopped' where id = which and ended_at is null;
  perform set_config('courtside.hit_system', 'on', true);
  update public.hit_requests set repeat_days = null where repeat_id = which and repeat_days is not null;
  perform set_config('courtside.hit_system', 'off', true);
end $$;
revoke all on function public.stop_repeat(uuid) from public, anon;
grant execute on function public.stop_repeat(uuid) to authenticated;

-- The same, from one of its hits.
create or replace function public.stop_repeating(hit uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  which uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select h.repeat_id into which from public.hit_requests h where h.id = hit and h.author_id = me;
  if not found then raise exception 'not_yours'; end if;
  if which is not null then perform public.stop_repeat(which); end if;
end $$;
revoke all on function public.stop_repeating(uuid) from public, anon;
grant execute on function public.stop_repeating(uuid) to authenticated;

-- ------------------------------------------------------------- 3. the next one
create or replace function public.post_repeat_hits(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = public as $$
declare
  r public.hit_repeats;
  one uuid;
  latest timestamptz;
  next_local timestamp;
  fresh uuid;
  why text;
  words text;
  last_note text;
  tried smallint;
  posted integer := 0;
begin
  for one in select x.id from public.hit_repeats x where x.ended_at is null and (x.retry_at is null or x.retry_at <= p_now) order by x.created_at loop
    begin
      select * into r from public.hit_repeats x where x.id = one and x.ended_at is null for update skip locked;
      continue when not found;
      -- The latest one is over: its usual time, or later if it was moved.
      select max(h.starts_at) into latest from public.hit_requests h where h.repeat_id = r.id and not h.cancelled;
      latest := greatest(r.local_start at time zone r.tz, latest);
      continue when latest + interval '2 hours' > p_now;
      continue when extract(hour from p_now at time zone r.tz) not between 9 and 20;

      why := null;
      if public.is_suspended(r.author_id) then why := 'suspended';
      elsif coalesce((select max(o.day) from public.app_opens o where o.user_id = r.author_id), r.created_at::date) < (p_now at time zone 'utc')::date - (case r.every_days when 14 then 21 else 14 end) then why := 'away';
      elsif (select count(*) = case r.every_days when 1 then 7 else 4 end and max(z.joined_count) = 0 from (select h.joined_count from public.hit_requests h
               where h.repeat_id = r.id and not h.cancelled order by h.starts_at desc limit case r.every_days when 1 then 7 else 4 end) z) then why := 'nobody';
      end if;
      if why is not null then
        update public.hit_repeats set ended_at = p_now, ended_why = why where id = r.id;
        perform set_config('courtside.hit_system', 'on', true);
        update public.hit_requests set repeat_days = null where repeat_id = r.id and repeat_days is not null;
        perform set_config('courtside.hit_system', 'off', true);
        if why <> 'suspended' then
          perform public.send_push(r.author_id, 'Your repeating hit has stopped', case why when 'nobody' then 'Nobody joined the last ' || case r.every_days when 1 then 'seven' else 'four' end || '.'
            else 'You haven''t opened CourtSide in a while.' end || ' You can schedule it again any time.', '/discuss');
        end if;
        continue;
      end if;

      -- The same day and time on the wall, the first one at least half a day off, or three hours for a daily one (some are skipped if this has not run for a while).
      next_local := r.local_start;
      loop
        next_local := next_local + make_interval(days => r.every_days::int);
        exit when next_local at time zone r.tz > p_now + case r.every_days when 1 then interval '3 hours' else interval '12 hours' end;
      end loop;

      -- The note as it reads now: one taken back or put right never comes up again. (The words it began with, if every hit was deleted.)
      last_note := r.note;
      select h.note into last_note from public.hit_requests h where h.repeat_id = r.id order by h.starts_at desc limit 1;
      if not found then last_note := r.note; end if;

      -- Posted as its poster, so every check on posting and inviting asks about them.
      perform set_config('request.jwt.claims', json_build_object('sub', r.author_id, 'role', 'authenticated')::text, true);
      perform set_config('courtside.hit_system', 'on', true);
      insert into public.hit_requests (author_id, starts_at, place, level_min, level_max, format, spots, note, audience, include_groups, repeat_id, repeat_days, auto_posted)
        values (r.author_id, next_local at time zone r.tz, r.place, r.level_min, r.level_max, r.format, r.spots, last_note, r.audience, r.include_groups, r.id, r.every_days, true)
        returning id into fresh;
      perform set_config('courtside.hit_system', 'off', true);
      perform set_config('courtside.quiet_invites', case r.every_days when 1 then 'on' else 'off' end, true);
      if cardinality(r.invited) > 0 then
        if r.audience = 'everyone' and r.saves_spots then perform public.save_hit_spots(fresh, r.invited);
        else perform public.invite_to_hit(fresh, r.invited); end if;
      end if;
      perform set_config('courtside.quiet_invites', 'off', true);
      perform set_config('request.jwt.claims', '', true);
      update public.hit_repeats set local_start = next_local, note = last_note, failures = 0, retry_at = null where id = r.id;
      -- Said on the poster's phone, so a hit never goes up in their name without them knowing.
      words := to_char(next_local, 'FMDay, Mon FMDD') || case when extract(second from next_local)::int = 59 then ', anytime' else ' at ' || to_char(next_local, 'FMHH12:MI AM') end || ' ' || chr(183) || ' ' || coalesce(r.place->>'name', 'a court');
      if r.every_days > 1 then begin
        perform public.send_push(r.author_id, 'Your next hit is up', words, '/hit-request/' || fresh);
      exception when others then null;
      end; end if;
      posted := posted + 1;
    exception when others then
      -- One that cannot be posted never holds up the others; tried again the next day, five times in all.
      perform set_config('request.jwt.claims', '', true);
      perform set_config('courtside.quiet_invites', 'off', true);
      perform set_config('courtside.hit_system', 'off', true);
      raise warning 'repeat hit %: %', one, sqlerrm;
      update public.hit_repeats set failures = failures + 1, retry_at = p_now + interval '11 hours 30 minutes',
          ended_at = case when failures >= 4 then p_now end, ended_why = case when failures >= 4 then 'failed' end
        where id = one and ended_at is null returning failures into tried;
      if tried >= 5 then
        perform set_config('courtside.hit_system', 'on', true);
        update public.hit_requests set repeat_days = null where repeat_id = one and repeat_days is not null;
        perform set_config('courtside.hit_system', 'off', true);
        begin
          perform public.send_push(r.author_id, 'Your repeating hit has stopped', 'The next one couldn''t go up. You can schedule it again any time.', '/discuss');
        exception when others then null;
        end;
      end if;
    end;
  end loop;
  return posted;
end $$;
revoke all on function public.post_repeat_hits(timestamptz) from public, anon, authenticated;

select cron.schedule('courtside-repeat-hits', '25 * * * *', 'select public.post_repeat_hits()');

-- ------------------------------------------------------------- 4. last check
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.hit_repeats'::regclass)
     or has_table_privilege('anon', 'public.hit_repeats', 'select') or has_table_privilege('authenticated', 'public.hit_repeats', 'select')
     or has_table_privilege('authenticated', 'public.hit_repeats', 'insert')
     or has_function_privilege('authenticated', 'public.post_repeat_hits(timestamptz)', 'execute')
     or has_function_privilege('anon', 'public.repeat_hit(uuid, integer, text)', 'execute')
     or has_function_privilege('anon', 'public.stop_repeating(uuid)', 'execute') or has_function_privilege('anon', 'public.stop_repeat(uuid)', 'execute')
     or has_function_privilege('anon', 'public.my_repeats()', 'execute') then
    raise exception 'Migration 277 stopped: the result was not as planned; nothing was changed.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- Afterwards, read-only check: expect one row, 25 * * * *:
-- select jobname, schedule from cron.job where jobname = 'courtside-repeat-hits';
