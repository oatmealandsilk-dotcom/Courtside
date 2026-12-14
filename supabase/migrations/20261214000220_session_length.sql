-- CourtSide · migration 20261214000220: the length of a session that logged
-- itself can be put right (Dec 14, owner, asked: "Let people fix the length of
-- a session that logged itself? If you forget to stop your watch, a 1h 20m hit
-- can say 3h 10m, and nobody can change it." Yes).
--
-- NOT APPLIED. The lead applies it. Run it in the Supabase SQL editor as one
-- piece. It is all-or-nothing: if a check below fails it stops, and nothing at
-- all changes. Safe to run more than once. Undo: the last part of this file.
--
-- NOT TRIED ON THE REAL DATABASE YET, only on an empty copy built from this
-- folder's files (Dec 14). Rehearse it first (part 9, (d)): one paste that runs
-- all of this on one real session and then takes every bit of it back by itself.
--
-- Ship order: any. The app works the same before this runs: until a session's
-- row says it can keep its length (the new column), the length of one that
-- logged itself is simply not offered.
--
-- In plain words, what changes:
--
--   1. A session that logged itself remembers how long its tracker's own
--      recording is, from the moment its player sets a different length
--      (practice_sessions.tracker_minutes). Nobody's phone can write that
--      number: the server works it out, from the player's own tracker row.
--      Empty (as on every session today) means nobody has set the length.
--   2. Setting the length is the change the app already makes on a session
--      logged by hand, on the same row, under the same rule ("own sessions:
--      change": only its owner), inside the same limits (5 to 600 minutes).
--      So nothing new can be called from a phone.
--   3. The tracker sending the same workout again never undoes it: its own
--      record is kept up to date as before, the player's length stays. And a
--      phone that has not heard yet cannot log the workout a second time over it.
--   4. Every post carrying the session says the new length, the server's own
--      card included. A tracker's heart rate, zones, Strain and calories are
--      for its whole recording, so while the length is SHORTER than that they
--      come off the post (no number is ever worked out again or guessed).
--      Set back to the recording's length, or longer, they are back, however
--      old the session is: the recording itself is deleted 30 days after it
--      ended (migration 58), so the ones the player shares on the post are put
--      by inside it meanwhile ("whole", which no page shows). Nobody can read
--      more there than before: only people who can open that post, and only
--      the numbers its player chose to share on it. They go with the post.
--      If the session is taken off the log while it is shorter, its post stays
--      that long, without them.
--   5. A friend tagged in it is asked to confirm again, as they already are when
--      the length of one logged by hand changes; when they say yes, the copy in
--      their log (and their post of it) says the new length too.
--
-- What does not change: the totals, the weekly recap and the app's own numbers
-- read the length from the log, so they follow by themselves. The city board,
-- active courts, courts' leaders and streaks count sessions and days, never
-- minutes, and whether a session logs itself at all (20 minutes or more) goes
-- by the tracker's recording, so no length set here can win anything.
--
-- What changes, by name (each function word for word as it is live, apart from
-- the lines marked 220):
--   practice_sessions: new column tracker_minutes int (5 to 600, or empty), and
--     a trigger, keep_tracker_minutes, that keeps it.
--   put_session_with (154's): the length and the numbers on a post.
--   post_session_stats (154's): a post keeps that length after its session is
--     taken off the log.
--   record_activity (185's): a length the player set is never overwritten.
--   replace_auto_log (185's): nor replaced by a late "Log it".
--   respond_session_tag (77's): a friend's copy follows when they say yes again.
--
-- Stops without changing anything if any of the five has changed since.

begin;

-- ------------------------------------------------------------------ 0. check
do $$
declare
  f record;
begin
  if to_regclass('public.practice_sessions') is null or to_regclass('public.detected_activities') is null
     or to_regclass('public.session_tags') is null or to_regclass('public.posts') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'practice_sessions' and column_name = 'auto_logged')
     or to_regprocedure('public.session_unposted(uuid,uuid)') is null then
    raise exception 'Migration 220 stopped before changing anything: it needs sessions that log themselves (migrations 58, 62, 154 and 185).';
  end if;
  -- As live on Dec 14, or this file's own (run again).
  for f in select * from (values
    ('put_session_with(jsonb,uuid)', '645dadf7bb32daccd8946c6173d7bb01', '20680629d146920ddb353565d24a4aff'),
    ('post_session_stats()', 'd561fb9e21e84a2c4d298bb9f72fd835', 'f287c28056c0f21e1826f431ce34d52e'),
    ('record_activity(uuid,text,text,jsonb,boolean)', 'be86a0c3b9b708784d420575f42cdd48', '8c66c20721db1b6a50674ea3a5dc6fc8'),
    ('replace_auto_log()', '0a214f57016f1731e7202588dc8d5fda', '9fc3e5392381893abaeca094935d1e5a'),
    ('respond_session_tag(uuid,boolean,boolean)', '974d2e708042ab226a5b7e4823ffebab', 'ee9d640671ac5b5b848bfd3c008d539f')
  ) as t(fn, was, mine) loop
    if coalesce(md5((select p.prosrc from pg_proc p where p.oid = to_regprocedure('public.' || f.fn))), '') not in (f.was, f.mine) then
      raise exception 'Migration 220 stopped before changing anything: % has changed since this file was written. It must be brought up to date with that change first.', f.fn;
    end if;
  end loop;
  -- Who may change a session is the table's own rule, not this file's, so it is looked at here: its owner, nobody else.
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.practice_sessions'::regclass)
     or exists (select 1 from pg_policy p where p.polrelid = 'public.practice_sessions'::regclass and p.polcmd in ('w', '*') and p.polpermissive
                 and (coalesce(pg_get_expr(p.polqual, p.polrelid), '') !~ 'user_id' or coalesce(pg_get_expr(p.polqual, p.polrelid), '') !~ 'auth[.]uid[(][)]')) then
    raise exception 'Migration 220 stopped before changing anything: somebody other than its owner may change a session. Ask Claude to look.';
  end if;
end $$;

-- ------------------------------------------------- 1. how long the recording is
alter table public.practice_sessions add column if not exists tracker_minutes int;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.practice_sessions'::regclass and conname = 'practice_sessions_tracker_minutes_check') then
    alter table public.practice_sessions add constraint practice_sessions_tracker_minutes_check check (tracker_minutes is null or tracker_minutes between 5 and 600);
  end if;
end $$;
comment on column public.practice_sessions.tracker_minutes is 'On a session that logged itself whose length its player has set: how long the tracker''s own recording is (5-600 minutes). Empty: nobody has set it, the length is the tracker''s. Written only by keep_tracker_minutes (migration 220).';

create or replace function public.keep_tracker_minutes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_rec int;
begin
  -- The server's alone to write: what a phone sends in it is never kept.
  if tg_op = 'INSERT' then
    new.tracker_minutes := null;
    return new;
  end if;
  new.tracker_minutes := old.tracker_minutes;
  if new.auto_logged and new.minutes is distinct from old.minutes then
    select d.minutes into v_rec from public.detected_activities d where d.id = new.activity_id and d.user_id = new.user_id;
    -- One nobody has set stays so while it only follows its own recording to
    -- a new length (record_activity, after a WHOOP re-score). Anything else is
    -- the player's doing: from then on the length is theirs.
    if old.tracker_minutes is not null or v_rec is null or new.minutes <> v_rec then
      new.tracker_minutes := coalesce(v_rec, old.tracker_minutes, old.minutes);
    end if;
  end if;
  return new;
end $$;

revoke all on function public.keep_tracker_minutes() from public, anon, authenticated;
drop trigger if exists keep_tracker_minutes on public.practice_sessions;
create trigger keep_tracker_minutes before insert or update of minutes, tracker_minutes on public.practice_sessions
  for each row execute function public.keep_tracker_minutes();

-- ------------------------------------------------------------ 2. on the post
-- 154's, word for word but for the places marked 220.
CREATE OR REPLACE FUNCTION public.put_session_with(sess jsonb, author uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_out jsonb;
  v_ref uuid;
  v_ps public.practice_sessions;
  v_a public.detected_activities;
  v_with jsonb;
  v_hr boolean;
  v_day text;
  v_share text[];
  v_whoop boolean;
  v_kept text;
  v_short boolean := false; -- 220
  v_rec int; -- 220
begin
  if sess is null or jsonb_typeof(sess) <> 'object' then return sess; end if;
  -- A tracker's post already cut short (220, below): its numbers are read from
  -- where they were put by, as if they had never left it.
  if sess ? 'activityId' and jsonb_typeof(sess->'whole') = 'object' then
    v_short := true;
    sess := sess || (sess->'whole');
  end if;
  v_out := sess - 'with' - 'zones' - 'day' - 'distanceM' - 'whole';
  if v_out ? 'activityId' then
    select * into v_a from public.detected_activities where id::text = lower(v_out->>'activityId') and user_id = author;
  end if;
  if v_a.id is not null then
    select * into v_ps from public.practice_sessions where activity_id = v_a.id and user_id = author;
  else
    v_ref := public.post_session_ref(v_out, author);
    if v_ref is not null then select * into v_ps from public.practice_sessions where id = v_ref and user_id = author; end if;
  end if;
  v_ref := v_ps.id;
  -- How long the recording is, once the player has set this session's length (220). Empty: nobody has.
  v_rec := coalesce(v_ps.tracker_minutes, case when v_short and v_ref is not null then v_a.minutes end);

  if v_ref is not null then
    v_out := (v_out - 'won' - 'kind' - 'focus' - 'workout')
      || jsonb_build_object(
           'sessionId', v_ref::text,
           'kind', v_ps.kind,
           'focus', case when v_ps.kind = 'match' and v_ps.won is not null then 'Match · ' || case when v_ps.won then 'Won' else 'Lost' end
                         when v_ps.kind = 'fitness' and v_ps.workout is not null then public.workout_name(v_ps.workout)
                         else initcap(v_ps.kind) end)
      || case when v_ps.kind = 'match' and v_ps.won is not null then jsonb_build_object('won', v_ps.won) else '{}'::jsonb end
      || case when v_ps.kind = 'fitness' and v_ps.workout is not null then jsonb_build_object('workout', v_ps.workout) else '{}'::jsonb end
      -- The tracker's own time, unless the player has set this session's length (220): then theirs.
      || case when v_out ? 'activityId' and v_rec is null then '{}'::jsonb else jsonb_build_object('minutes', v_ps.minutes) end;
  elsif v_out ? 'activityId' then
    -- Not logged: a workout says what it was; tennis says "Tennis", as before.
    v_kept := case when v_a.id is not null then v_a.sport
                   when sess->>'workout' ~ '^[a-z][a-z0-9-]{1,39}$' then sess->>'workout' end;
    if v_kept is not null and v_kept <> 'tennis' then
      v_out := (v_out - 'won' - 'kind' - 'sessionId' - 'workout') || jsonb_build_object('kind', 'fitness', 'focus', public.workout_name(v_kept), 'workout', v_kept);
    else
      v_out := (v_out - 'won' - 'kind' - 'sessionId' - 'workout') || jsonb_build_object('focus', 'Tennis');
    end if;
  end if;

  -- distance (107): a workout's, from its row while it is there, else as the server wrote it.
  if v_out ? 'activityId' then
    if v_a.id is not null then
      if v_a.sport <> 'tennis' and v_a.distance_m is not null then v_out := v_out || jsonb_build_object('distanceM', v_a.distance_m); end if;
    elsif v_out ? 'workout' and sess->>'distanceM' ~ '^[0-9]{1,7}$' and (sess->>'distanceM')::int <= 1000000 then
      v_out := v_out || jsonb_build_object('distanceM', (sess->>'distanceM')::int);
    end if;
  end if;

  v_day := case
    when v_ref is not null then to_char(v_ps.day, 'YYYY-MM-DD')
    when v_a.id is not null then
      case when v_a.tz_offset_min is not null
        then to_char((v_a.started_at at time zone 'UTC') + make_interval(mins => v_a.tz_offset_min), 'YYYY-MM-DD') end
    else public.session_day_text(sess->>'day') end;
  if v_day is not null then v_out := v_out || jsonb_build_object('day', v_day); end if;

  -- health numbers
  v_share := public.health_share_list(sess->'share');
  if not (v_out ? 'activityId') then
    -- A session logged by hand (154): only the calories and average heart
    -- rate typed into the author's own log, only those chosen on the post
    -- ("Share health data", any age, as a tracker's), and never what the
    -- phone wrote on the post. No log, no list, or nothing typed: none.
    v_out := v_out - 'share' - 'strain' - 'kcal' - 'avgHr' - 'maxHr';
    if v_ref is not null and v_share is not null and v_ps.activity_id is null then
      v_share := array(select k.n from unnest(v_share) as k(n) where k.n in ('hr', 'kcal'));
      if 'hr' = any (v_share) and v_ps.avg_hr is not null then v_out := v_out || jsonb_build_object('avgHr', v_ps.avg_hr); end if;
      if 'kcal' = any (v_share) and v_ps.kcal is not null then v_out := v_out || jsonb_build_object('kcal', v_ps.kcal); end if;
      if v_ps.avg_hr is not null or v_ps.kcal is not null then v_out := v_out || jsonb_build_object('share', to_jsonb(v_share)); end if;
    end if;
  elsif v_share is not null then
    -- Chosen (72), any age: only the chosen numbers, from the author's own
    -- tracker row while it is there, else as the server wrote them.
    v_out := v_out - 'share' - 'avgHr' - 'maxHr' - 'strain' - 'kcal';
    v_whoop := case when v_a.id is not null then v_a.source = 'whoop' else sess->>'source' = 'whoop' end;
    if not v_whoop then v_share := array_remove(v_share, 'strain'); end if;
    if v_a.id is not null then
      if 'hr' = any (v_share) then
        v_out := v_out || jsonb_strip_nulls(jsonb_build_object('maxHr', v_a.max_hr, 'avgHr', v_a.avg_hr));
      end if;
      if 'zones' = any (v_share) and v_a.hr_zones is not null then
        v_out := v_out || jsonb_build_object('zones', to_jsonb(v_a.hr_zones));
      end if;
      if 'strain' = any (v_share) and v_a.strain is not null then
        v_out := v_out || jsonb_build_object('strain', v_a.strain);
      end if;
      if 'kcal' = any (v_share) and v_a.kcal is not null then
        v_out := v_out || jsonb_build_object('kcal', v_a.kcal);
      end if;
    else
      if 'hr' = any (v_share) then
        if sess->>'maxHr' ~ '^[0-9]{2,3}$' and (sess->>'maxHr')::int between 30 and 250 then v_out := v_out || jsonb_build_object('maxHr', (sess->>'maxHr')::int); end if;
        if sess->>'avgHr' ~ '^[0-9]{2,3}$' and (sess->>'avgHr')::int between 30 and 250 then v_out := v_out || jsonb_build_object('avgHr', (sess->>'avgHr')::int); end if;
      end if;
      if 'zones' = any (v_share) and public.session_zones_ok(sess->'zones') then
        v_out := v_out || jsonb_build_object('zones', sess->'zones');
      end if;
      if 'strain' = any (v_share) and sess->>'strain' ~ '^[0-9]{1,2}([.][0-9])?$' and (sess->>'strain')::numeric <= 21 then
        v_out := v_out || jsonb_build_object('strain', (sess->>'strain')::numeric);
      end if;
      if 'kcal' = any (v_share) and sess->>'kcal' ~ '^[0-9]{1,5}$' and (sess->>'kcal')::int <= 10000 then
        v_out := v_out || jsonb_build_object('kcal', (sess->>'kcal')::int);
      end if;
    end if;
    v_out := v_out || jsonb_build_object('share', to_jsonb(v_share));
  else
    -- No list (an older phone): migration 65's rule, unchanged. Heart rate
    -- as post_session_stats wrote it; zones beside it for a known adult;
    -- never Strain or calories.
    v_out := v_out - 'share' - 'strain' - 'kcal';
    if v_out ? 'maxHr' or v_out ? 'avgHr' then
      v_hr := public.known_adult(author);
      if v_hr and v_a.id is not null then
        if v_a.hr_zones is not null then v_out := v_out || jsonb_build_object('zones', to_jsonb(v_a.hr_zones)); end if;
      elsif v_hr and public.session_zones_ok(sess->'zones') then
        v_out := v_out || jsonb_build_object('zones', sess->'zones');
      end if;
    end if;
  end if;

  -- Shorter than the tracker's recording, because the player set the length (220):
  -- its heart rate, zones, Strain and calories are for the whole recording, so
  -- none of them goes beside the shorter time. They are put by in 'whole', which
  -- no page shows: the recording is deleted after 30 days (58), and from then on
  -- nothing else has them. Once the length is back they are read from there
  -- (above). 'whole' being there at all says the post was cut short: one whose
  -- session was deleted from the log since keeps its time and stays without
  -- them, and as nothing can bring them back then, they are not kept either.
  if v_out ? 'activityId'
     and ((v_rec is not null and v_ps.minutes < least(v_rec, v_a.minutes)) or (v_rec is null and v_short)) then
    v_out := (v_out - 'avgHr' - 'maxHr' - 'zones' - 'strain' - 'kcal')
      || jsonb_build_object('whole', case when v_ref is null then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object(
           'avgHr', v_out->'avgHr', 'maxHr', v_out->'maxHr', 'zones', v_out->'zones', 'strain', v_out->'strain', 'kcal', v_out->'kcal')) end);
  end if;

  if v_ref is not null then
    v_with := public.session_with(v_ref);
    if v_with is not null then v_out := v_out || jsonb_build_object('with', v_with); end if;
  end if;
  return v_out;
end $function$;

-- 154's, word for word but for the lines marked 220.
CREATE OR REPLACE FUNCTION public.post_session_stats()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_a public.detected_activities; v_adult boolean; v_src text; v_s jsonb; v_share text[];
begin
  if new.session is null or jsonb_typeof(new.session) <> 'object' then return new; end if;
  if tg_op = 'UPDATE' and old.session is not null and jsonb_typeof(old.session) = 'object'
     and (new.session - 'with') is not distinct from (old.session - 'with') then
    -- Nothing changed but (at most) the list of players: keep the stats, work the list out again.
    if new.session is distinct from old.session then new.session := public.put_session_with(new.session, new.author_id); end if;
    if new.session ? 'activityId' then new.feature_ok := false; end if;
    return new;
  end if;
  if pg_column_size(new.session) > 4000 then raise exception 'session too large'; end if;
  if not (new.session ? 'activityId') then
    new.session := public.put_session_with(new.session - 'source' - 'avgHr' - 'maxHr' - 'kcal' - 'strain' - 'startedAt' - 'device' - 'show' - 'with' - 'workout' - 'distanceM', new.author_id);
    return new;
  end if;
  select * into v_a from public.detected_activities where id::text = new.session->>'activityId' and user_id = new.author_id;
  if not found then
    new.session := public.put_session_with(new.session - 'activityId' - 'source' - 'avgHr' - 'maxHr' - 'kcal' - 'strain' - 'startedAt' - 'device' - 'show' - 'with' - 'workout' - 'distanceM', new.author_id);
    return new;
  end if;
  v_src := case v_a.source when 'apple-health' then case when v_a.device ~ '^Watch[0-9]+,[0-9]+$' then 'apple-watch' else 'apple-health' end else v_a.source end;
  v_s := jsonb_build_object('focus', case when v_a.sport = 'tennis' then 'Tennis' else public.workout_name(v_a.sport) end, 'minutes', v_a.minutes, 'drills', '[]'::jsonb, 'activityId', v_a.id, 'source', v_src);
  -- (220) Its player set it shorter, then took the session off their log: nothing but the post says so
  -- any more. It stays that long, and put_session_with keeps the recording's numbers off it.
  if tg_op = 'UPDATE' and jsonb_typeof(old.session->'whole') = 'object' and lower(old.session->>'activityId') = v_a.id::text then
    v_s := v_s || jsonb_build_object('minutes', old.session->'minutes', 'whole', '{}'::jsonb);
  end if;
  v_share := public.health_share_list(new.session->'share');
  if v_share is not null then
    -- Chosen on the post (72): any age. put_session_with reads the numbers.
    v_s := v_s || jsonb_build_object('share', to_jsonb(v_share));
  else
    v_adult := public.known_adult(new.author_id);
    if v_adult and new.session ? 'maxHr' then v_s := v_s || jsonb_strip_nulls(jsonb_build_object('maxHr', v_a.max_hr, 'avgHr', v_a.avg_hr)); end if;
  end if;
  if (new.session->>'intensity') in ('1', '2', '3', '4', '5') then v_s := v_s || jsonb_build_object('intensity', (new.session->>'intensity')::int); end if;
  new.session := public.put_session_with(v_s, new.author_id);
  new.feature_ok := false;
  return new;
end $function$;

-- ------------------------------------------- 3. the tracker sends it again
-- 185's, word for word but for the line marked 220.
create or replace function public.record_activity(u uuid, src text, ext text, p jsonb, quiet boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t0 timestamptz;
  t1 timestamptz;
  mins int;
  pct int;
  v_pct text;
  hr_ok boolean;
  v_strain numeric;
  v_sport text;
  v_id uuid;
  v_note text;
  v_status text;
  v_prev int;
begin
  -- What it was: 'tennis' when the sender does not say (WHOOP and the other trackers, older phones).
  v_sport := coalesce(nullif(lower(btrim(p->>'sport')), ''), 'tennis');
  if u is null or src not in ('whoop', 'apple-health', 'health-connect', 'fitbit', 'oura', 'polar') or coalesce(char_length(ext), 0) not between 1 and 100
     or v_sport !~ '^[a-z][a-z0-9-]{1,39}$' or not public.activity_allowed(u, src, v_sport) then
    return null;
  end if;
  begin
    t0 := (p->>'started_at')::timestamptz;
    t1 := (p->>'ended_at')::timestamptz;
  exception when others then
    return null;
  end;
  if t0 is null or t1 is null or t1 <= t0 or t1 > now() + interval '10 minutes' or t0 < now() - interval '30 days' then return null; end if;
  mins := round(extract(epoch from t1 - t0) / 60)::int;
  if mins not between 5 and 600 then return null; end if;
  -- Heart rate (and its zones) from a strap that was barely on is not worth showing.
  -- How much of it the strap heard, as a percent. WHOOP sends a fraction, 0 to
  -- 1 (1 for a whole session), though its docs say 0 to 100: so 1 or less is a
  -- fraction (migration 155). Anything else is read exactly as before.
  v_pct := p->>'percent_recorded';
  if v_pct ~ '^[0-9]+([.][0-9]+)?$' then
    if v_pct::numeric <= 1 then v_pct := (v_pct::numeric * 100)::text; end if;
  end if;
  pct := public.activity_int(v_pct, 0, 100);
  hr_ok := pct is null or pct >= 50;
  v_strain := case when p->>'strain' ~ '^[0-9]+([.][0-9]+)?$' then case when (p->>'strain')::numeric <= 21 then round((p->>'strain')::numeric, 1) end end;
  -- This row's length before this filing (null when it is new): see below.
  select d.minutes into v_prev from public.detected_activities d where d.user_id = u and d.source = src and d.external_id = ext;

  insert into public.detected_activities as d (user_id, source, external_id, sport, started_at, ended_at, tz_offset_min, minutes, avg_hr, max_hr, kcal, strain, score_state, device, hr_zones, distance_m, unsure)
  values (
    u, src, ext, v_sport, t0, t1,
    public.activity_int(p->>'tz_offset_min', -840, 840),
    mins,
    case when hr_ok then public.activity_int(p->>'avg_hr', 30, 250) end,
    case when hr_ok then public.activity_int(p->>'max_hr', 30, 250) end,
    public.activity_int(p->>'kcal', 0, 10000),
    v_strain,
    case when p->>'score_state' in ('SCORED', 'PENDING_SCORE', 'UNSCORABLE') then p->>'score_state' end,
    nullif(left(btrim(p->>'device'), 60), ''),
    case when hr_ok then public.activity_zones(p->'hr_zones', mins) end,
    public.activity_int(p->>'distance_m', 0, 1000000),
    -- A tracker's "maybe tennis" (Fitbit's Sport): asked, never auto-logged (185).
    coalesce(p->>'unsure', '') = 'true'
  )
  on conflict (user_id, source, external_id) do update set
    sport = excluded.sport,
    started_at = excluded.started_at,
    ended_at = excluded.ended_at,
    minutes = excluded.minutes,
    tz_offset_min = coalesce(excluded.tz_offset_min, d.tz_offset_min),
    -- A re-score from a strap that was barely on takes the heart rate (and
    -- its zones) off, rather than keeping the earlier numbers.
    avg_hr = case when hr_ok then coalesce(excluded.avg_hr, d.avg_hr) end,
    max_hr = case when hr_ok then coalesce(excluded.max_hr, d.max_hr) end,
    kcal = coalesce(excluded.kcal, d.kcal),
    strain = coalesce(excluded.strain, d.strain),
    score_state = coalesce(excluded.score_state, d.score_state),
    device = coalesce(excluded.device, d.device),
    hr_zones = case when hr_ok then coalesce(excluded.hr_zones, d.hr_zones) end,
    distance_m = coalesce(excluded.distance_m, d.distance_m),
    unsure = excluded.unsure,
    -- The tracker took it back and then sent it again: it is news once more.
    status = case when d.status = 'withdrawn' then 'new' else d.status end,
    updated_at = now()
  returning d.id into v_id;

  -- A tracker that changed the length (a WHOOP re-score): an auto-logged
  -- session nobody posted yet follows it (185), only while it still has this
  -- row's earlier length. One logged on a longer twin's length (Apple's 15
  -- minutes, WHOOP's 60) keeps it when the short copy is sent again, and
  -- minutes the player changed are never overwritten.
  update public.practice_sessions s set minutes = mins
    from public.detected_activities d
   where d.id = v_id and s.id = d.session_id and s.user_id = u and s.auto_logged
     and s.minutes = v_prev and s.minutes <> mins
     -- Never a length the player set themselves, even one that happens to match (220).
     and (s.tracker_minutes is null or s.tracker_minutes = s.minutes)
     and public.session_unposted(s.id, u);

  v_note := public.note_detected_activity(v_id, quiet);
  select status into v_status from public.detected_activities where id = v_id;
  perform public.expire_activities(u);
  -- 'auto': logged by the server just now or before, privately (185).
  return jsonb_build_object('id', v_id, 'status', v_status, 'note', v_note,
                            'auto', exists (select 1 from public.practice_sessions s where s.activity_id = v_id and s.auto_logged));
end $$;

-- ------------------------------------- 4. a phone that has not heard yet
-- 185's, word for word but for the line marked 220.
create or replace function public.replace_auto_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.activity_id is not null and not new.auto_logged then
    perform set_config('courtside.replacing_auto', '1', true);
    delete from public.practice_sessions s
     where s.activity_id = new.activity_id and s.user_id = new.user_id and s.auto_logged
       and s.kind = 'practice' and s.sets is null and s.won is null and coalesce(s.opponent, '') = '' and coalesce(s.note, '') = '' and s.court_id is null
       -- Nor one whose length the player has set (220): it is theirs already.
       and (s.tracker_minutes is null or s.tracker_minutes = s.minutes)
       and public.session_unposted(s.id, s.user_id)
       and not exists (select 1 from public.session_tags t where t.session_id = s.id);
    perform set_config('courtside.replacing_auto', '', true);
  end if;
  return new;
end $$;

-- ------------------------------------------------ 5. a friend tagged in it
-- 77's, word for word but for the part marked 220.
create or replace function public.respond_session_tag(t uuid, accept boolean, add_to_mine boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v_sid uuid;
  v_t public.session_tags;
  v_s public.practice_sessions;
  v_m public.practice_sessions;
  v_name text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select session_id into v_sid from public.session_tags where id = t and tagged_id = me;
  if not found then raise exception 'not_yours'; end if;
  -- The session is held still first, as tag_session holds it, so a late yes
  -- and a new tag can never both take the last place.
  select * into v_s from public.practice_sessions where id = v_sid for update;
  select * into v_t from public.session_tags where id = t for update;
  if not found or v_t.tagged_id <> me then raise exception 'not_yours'; end if;
  update public.notifications set read = true where user_id = me and kind = 'session-tag' and target_id = v_t.session_id::text;
  if not coalesce(accept, false) then
    if v_t.status in ('pending', 'accepted') then
      update public.session_tags set status = case when v_t.status = 'accepted' then 'removed' else 'declined' end, responded_at = now() where id = t;
    end if;
    return null;
  end if;

  if v_t.status = 'removed' or v_t.tagger_dropped then raise exception 'removed'; end if;
  if v_s.kind not in ('match', 'practice') then raise exception 'not_a_match_or_practice'; end if;
  if v_t.status = 'declined'
     and (select count(*) from public.session_tags where session_id = v_sid and status in ('pending', 'accepted') and id <> t) >= public.session_tag_room(v_s.kind) then
    raise exception 'too_many';
  end if;

  if v_t.mirrored_session_id is not null then
    select * into v_m from public.practice_sessions where id = v_t.mirrored_session_id and user_id = me;
  elsif coalesce(add_to_mine, true) then
    -- A copy made for an earlier tag on the same session is used again.
    select * into v_m from public.practice_sessions where user_id = me and from_session_id = v_t.session_id order by created_at limit 1;
    if v_m.id is null then
      select left(coalesce(nullif(split_part(btrim(name), ' ', 1), ''), handle), 60) into v_name from public.profiles where id = v_t.tagger_id;
      insert into public.practice_sessions (user_id, day, minutes, kind, won, opponent, note, from_session_id)
      values (
        me, v_s.day, v_s.minutes, v_s.kind,
        -- The other side of the result: an opponent's win is your loss; a partner's is yours too.
        case when v_s.kind = 'match' and v_s.won is not null then case when v_t.role = 'partner' then v_s.won else not v_s.won end end,
        -- Who it was with, as your log says it: "vs Sam" across the net, "Practice with Sam"; a doubles partner as a note.
        case when not (v_s.kind = 'match' and v_t.role = 'partner') then v_name end,
        case when v_s.kind = 'match' and v_t.role = 'partner' then 'With ' || v_name end,
        v_t.session_id
      )
      returning * into v_m;
    end if;
  end if;
  -- The length of a session that logged itself was set since (220), and they
  -- said yes to the new one: their copy of it says it too.
  if v_m.id is not null and v_s.tracker_minutes is not null and v_m.from_session_id = v_t.session_id and v_m.minutes <> v_s.minutes then
    update public.practice_sessions set minutes = v_s.minutes where id = v_m.id and user_id = me returning * into v_m;
  end if;

  update public.session_tags
     set status = 'accepted', responded_at = now(), mirrored_session_id = coalesce(v_m.id, mirrored_session_id)
   where id = t;
  return case when v_m.id is null then null else to_jsonb(v_m) end;
end $$;

-- ------------------------------------------------------------ 6. who may call
-- Server only, as before.
revoke all on function public.put_session_with(jsonb, uuid) from public, anon, authenticated;
revoke all on function public.post_session_stats() from public, anon, authenticated;
revoke all on function public.record_activity(uuid, text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.record_activity(uuid, text, text, jsonb, boolean) to service_role;
revoke all on function public.replace_auto_log() from public, anon, authenticated;
-- Signed-in players, as before: a tag only ever answered by the person tagged.
revoke all on function public.respond_session_tag(uuid, boolean, boolean) from public, anon;
grant execute on function public.respond_session_tag(uuid, boolean, boolean) to authenticated;

-- ------------------------------------------------------------- 7. last check
do $$
declare
  f record;
  r record;
begin
  for f in select * from (values
    ('keep_tracker_minutes()', 'c996faa284cbb42a2552d7a8aaa0b26a'),
    ('put_session_with(jsonb,uuid)', '20680629d146920ddb353565d24a4aff'),
    ('post_session_stats()', 'f287c28056c0f21e1826f431ce34d52e'),
    ('record_activity(uuid,text,text,jsonb,boolean)', '8c66c20721db1b6a50674ea3a5dc6fc8'),
    ('replace_auto_log()', '9fc3e5392381893abaeca094935d1e5a'),
    ('respond_session_tag(uuid,boolean,boolean)', 'ee9d640671ac5b5b848bfd3c008d539f')
  ) as t(fn, mine) loop
    select md5(p.prosrc) as src, p.prosecdef as definer, p.proconfig as config,
           has_function_privilege('anon', p.oid, 'execute') as anon,
           has_function_privilege('authenticated', p.oid, 'execute') as signed_in
      into r from pg_proc p where p.oid = to_regprocedure('public.' || f.fn);
    if r.src is distinct from f.mine or not r.definer or r.config is distinct from array['search_path=public'] then
      raise exception 'Migration 220 stopped: % is not this file''s. Nothing was changed.', f.fn;
    end if;
    if r.anon or r.signed_in is distinct from (f.fn = 'respond_session_tag(uuid,boolean,boolean)') then
      raise exception 'Migration 220 stopped: who may call % is wrong. Nothing was changed.', f.fn;
    end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'practice_sessions' and column_name = 'tracker_minutes')
     or not exists (select 1 from pg_constraint where conrelid = 'public.practice_sessions'::regclass and conname = 'practice_sessions_tracker_minutes_check') then
    raise exception 'Migration 220 stopped: the new column or its limits are not there. Nothing was changed.';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.practice_sessions'::regclass and tgname = 'keep_tracker_minutes' and tgfoid = 'public.keep_tracker_minutes()'::regprocedure and tgenabled <> 'D')
     or not exists (select 1 from pg_trigger where tgrelid = 'public.practice_sessions'::regclass and tgname = 'hand_log_replaces_auto' and tgfoid = 'public.replace_auto_log()'::regprocedure)
     or not exists (select 1 from pg_trigger where tgrelid = 'public.practice_sessions'::regclass and tgname = 'session_posts_follow_log' and tgfoid = 'public.session_posts_follow_log()'::regprocedure)
     or not exists (select 1 from pg_trigger where tgrelid = 'public.posts'::regclass and tgname = 'fill_post_session_stats' and tgfoid = 'public.post_session_stats()'::regprocedure) then
    raise exception 'Migration 220 stopped: a trigger is not as it should be. Nothing was changed.';
  end if;
end $$;

-- END OF THE MIGRATION (to rehearse it, paste part 9 (d) in place of the next line)
commit;

-- ------------------------------------------------------- 8. checks to run afterwards
-- Read-only: each of these only looks. Paste one at a time into the SQL
-- editor (remove the leading "-- ") after running this file.
--
-- (a) The new column (expect tracker_minutes | integer | YES), and that nobody's session changed (expect 0):
-- select column_name, data_type, is_nullable from information_schema.columns
--   where table_schema = 'public' and table_name = 'practice_sessions' and column_name = 'tracker_minutes';
-- select count(*) from public.practice_sessions where tracker_minutes is not null;
--
-- (b) The rules on your sessions are the same four as before (expect read, add, change, remove, each with user_id = auth.uid()):
-- select polname, polcmd, pg_get_expr(polqual, polrelid), pg_get_expr(polwithcheck, polrelid) from pg_policy where polrelid = 'public.practice_sessions'::regclass order by 1;
--
-- (c) Later on: how many have had their length set, and that no post of one shows a number beside a shorter time (expect 0):
-- select count(*) from public.practice_sessions where tracker_minutes is not null;
-- select count(*) from public.posts p join public.practice_sessions s on s.user_id = p.author_id and lower(p.session->>'sessionId') = s.id::text
--   left join public.detected_activities d on d.id = s.activity_id
--   where s.minutes < least(s.tracker_minutes, d.minutes) and s.tracker_minutes is not null and p.session ? 'activityId'
--     and p.session ?| array['avgHr', 'maxHr', 'zones', 'strain', 'kcal'];
--
-- ------------------------------------------------------------- 9. the rehearsal
-- (d) Takes one real session that logged itself (its card shows its numbers,
-- nobody is tagged in it) through everything above, then ends in an error ON
-- PURPOSE, which takes all of it back: nothing is kept, nobody is told. The
-- words of that error are the result: "REHEARSAL WENT WELL" or what went wrong.
-- Before applying: run this whole file with these lines (leading "-- " removed)
-- in place of its "commit;". After applying: run them on their own.
--
-- do $$
-- declare
--   s public.practice_sessions;
--   d public.detected_activities;
--   v_post uuid;
--   v_own uuid;
--   v_was jsonb;
--   v_now jsonb;
--   v_min int;
--   v_rec int;
--   v_same jsonb;
--   v_longer jsonb;
-- begin
--   select x.* into s from public.practice_sessions x
--     join public.detected_activities a on a.id = x.activity_id and a.user_id = x.user_id
--     join public.posts q on q.author_id = x.user_id and q.auto_logged and lower(q.session->>'sessionId') = x.id::text
--    where x.auto_logged and x.tracker_minutes is null and x.minutes = a.minutes and x.minutes between 30 and 590
--      and q.session ? 'kcal' and a.started_at > now() - interval '25 days' and a.ended_at < now() - interval '1 hour'
--      and public.activity_allowed(x.user_id, a.source, a.sport) and public.session_unposted(x.id, x.user_id)
--      and not exists (select 1 from public.session_tags t where t.session_id = x.id)
--    order by x.created_at desc limit 1;
--   if s.id is null then raise exception 'Nothing to rehearse on: no session that logged itself has a card with its numbers. Nothing was kept.'; end if;
--   select * into d from public.detected_activities where id = s.activity_id;
--   select q.id, q.session into v_post, v_was from public.posts q where q.author_id = s.user_id and q.auto_logged and lower(q.session->>'sessionId') = s.id::text limit 1;
--   v_same := jsonb_build_object('sport', d.sport, 'started_at', d.started_at, 'ended_at', d.ended_at);
--   v_longer := jsonb_build_object('sport', d.sport, 'started_at', d.started_at, 'ended_at', d.ended_at + interval '2 minutes');
--
--   -- 1. Nobody has set it: it still follows its recording.
--   perform public.record_activity(s.user_id, d.source, d.external_id, v_longer, true);
--   select minutes, tracker_minutes into v_min, v_rec from public.practice_sessions where id = s.id;
--   if v_min <> d.minutes + 2 or v_rec is not null then raise exception 'REHEARSAL FAILED at 1: % / %. Nothing was kept.', v_min, v_rec; end if;
--
--   -- 2. Its player sets 20 minutes: the log and the card say so, without the recording's numbers.
--   update public.practice_sessions set day = s.day, minutes = 20 where id = s.id;
--   select minutes, tracker_minutes into v_min, v_rec from public.practice_sessions where id = s.id;
--   select q.session into v_now from public.posts q where q.id = v_post;
--   if v_min <> 20 or v_rec is distinct from (d.minutes + 2) or (v_now->>'minutes')::int <> 20 or (v_now ?| array['avgHr', 'maxHr', 'zones', 'strain', 'kcal']) then
--     raise exception 'REHEARSAL FAILED at 2: % / % / %. Nothing was kept.', v_min, v_rec, v_now;
--   end if;
--
--   -- 3. The tracker sends the workout again: still 20, on the log and on the card.
--   perform public.record_activity(s.user_id, d.source, d.external_id, v_same, true);
--   perform public.refresh_session_posts(s.id, s.user_id);
--   select minutes into v_min from public.practice_sessions where id = s.id;
--   select q.session into v_now from public.posts q where q.id = v_post;
--   if v_min <> 20 or (v_now->>'minutes')::int <> 20 or v_now ? 'kcal' then raise exception 'REHEARSAL FAILED at 3: % / %. Nothing was kept.', v_min, v_now; end if;
--
--   -- 4. A phone cannot write how long the recording is.
--   update public.practice_sessions set tracker_minutes = 7 where id = s.id;
--   select tracker_minutes into v_rec from public.practice_sessions where id = s.id;
--   if v_rec is not distinct from 7 then raise exception 'REHEARSAL FAILED at 4. Nothing was kept.'; end if;
--
--   -- 5. Put back to the recording's own length: the card has its numbers again.
--   update public.practice_sessions set day = s.day, minutes = d.minutes where id = s.id;
--   select q.session into v_now from public.posts q where q.id = v_post;
--   if (v_now->>'minutes')::int <> d.minutes or not (v_now ? 'kcal') or v_now ? 'whole' then
--     raise exception 'REHEARSAL FAILED at 5: % was %. Nothing was kept.', v_now, v_was;
--   end if;
--
--   -- 6. A post of the player's own, the session set to 20 minutes and then taken off the log: it stays 20, without
--   --    the numbers, also once what it shares is changed. (Taken back at once, so step 7 has the session.)
--   begin
--     insert into public.posts (author_id, kind, body, session) values (s.user_id, 'note', 'Rehearsal', v_was) returning id into v_own;
--     update public.practice_sessions set day = s.day, minutes = 20 where id = s.id;
--     delete from public.practice_sessions where id = s.id;
--     update public.posts set session = session || '{"share": ["kcal"], "minutes": 600}'::jsonb where id = v_own;
--     select q.session into v_now from public.posts q where q.id = v_own;
--     if (v_now->>'minutes')::int is distinct from 20 or (v_now ?| array['avgHr', 'maxHr', 'zones', 'strain', 'kcal']) then
--       raise exception 'REHEARSAL FAILED at 6: %. Nothing was kept.', v_now;
--     end if;
--     raise exception 'Step 6 taken back.' using errcode = 'RB220';
--   exception when sqlstate 'RB220' then null;
--   end;
--
--   -- 7. A month on, its recording is gone: set to 20 minutes and put back, the card still has its numbers.
--   delete from public.detected_activities where id = d.id;
--   update public.practice_sessions set day = s.day, minutes = 20 where id = s.id;
--   select q.session into v_now from public.posts q where q.id = v_post;
--   if (v_now->>'minutes')::int <> 20 or (v_now ?| array['avgHr', 'maxHr', 'zones', 'strain', 'kcal']) then
--     raise exception 'REHEARSAL FAILED at 7: %. Nothing was kept.', v_now;
--   end if;
--   update public.practice_sessions set day = s.day, minutes = d.minutes where id = s.id;
--   select q.session into v_now from public.posts q where q.id = v_post;
--   if (v_now->>'minutes')::int <> d.minutes or v_now->'kcal' is distinct from v_was->'kcal' or v_now->'maxHr' is distinct from v_was->'maxHr' then
--     raise exception 'REHEARSAL FAILED at 7, put back: % was %. Nothing was kept.', v_now, v_was;
--   end if;
--
--   raise exception 'REHEARSAL WENT WELL: all seven steps. Nothing was kept.';
-- end $$;

-- ------------------------------------------------------------------ 10. UNDO
-- Everything back as it was: run only what is between the two marks, as one
-- piece. All-or-nothing; safe to run more than once. Lengths already set stay
-- as their players set them (their totals do not jump); what goes is the memory of
-- how long each recording was, so those posts get their tracker's numbers back
-- the next time something on them changes, while the recording is still there.
-- What 220 put by in older posts ("whole") stays in them, unseen: run 220 again
-- and a length put back brings it back. The app goes back to not offering it.
--
-- UNDO 220 starts here: copy from the line under this one's "/*" to the line above the "*/".
/*
begin;

do $$
declare
  f record;
begin
  for f in select * from (values
    ('put_session_with(jsonb,uuid)', '20680629d146920ddb353565d24a4aff', '645dadf7bb32daccd8946c6173d7bb01'),
    ('post_session_stats()', 'f287c28056c0f21e1826f431ce34d52e', 'd561fb9e21e84a2c4d298bb9f72fd835'),
    ('record_activity(uuid,text,text,jsonb,boolean)', '8c66c20721db1b6a50674ea3a5dc6fc8', 'be86a0c3b9b708784d420575f42cdd48'),
    ('replace_auto_log()', '9fc3e5392381893abaeca094935d1e5a', '0a214f57016f1731e7202588dc8d5fda'),
    ('respond_session_tag(uuid,boolean,boolean)', 'ee9d640671ac5b5b848bfd3c008d539f', '974d2e708042ab226a5b7e4823ffebab')
  ) as t(fn, mine, was) loop
    if coalesce(md5((select p.prosrc from pg_proc p where p.oid = to_regprocedure('public.' || f.fn))), '') not in (f.mine, f.was) then
      raise exception 'Undo 220 stopped before changing anything: % has changed since migration 220.', f.fn;
    end if;
  end loop;
end $$;

CREATE OR REPLACE FUNCTION public.put_session_with(sess jsonb, author uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_out jsonb;
  v_ref uuid;
  v_ps public.practice_sessions;
  v_a public.detected_activities;
  v_with jsonb;
  v_hr boolean;
  v_day text;
  v_share text[];
  v_whoop boolean;
  v_kept text;
begin
  if sess is null or jsonb_typeof(sess) <> 'object' then return sess; end if;
  v_out := sess - 'with' - 'zones' - 'day' - 'distanceM';
  if v_out ? 'activityId' then
    select * into v_a from public.detected_activities where id::text = lower(v_out->>'activityId') and user_id = author;
  end if;
  if v_a.id is not null then
    select * into v_ps from public.practice_sessions where activity_id = v_a.id and user_id = author;
  else
    v_ref := public.post_session_ref(v_out, author);
    if v_ref is not null then select * into v_ps from public.practice_sessions where id = v_ref and user_id = author; end if;
  end if;
  v_ref := v_ps.id;

  if v_ref is not null then
    v_out := (v_out - 'won' - 'kind' - 'focus' - 'workout')
      || jsonb_build_object(
           'sessionId', v_ref::text,
           'kind', v_ps.kind,
           'focus', case when v_ps.kind = 'match' and v_ps.won is not null then 'Match · ' || case when v_ps.won then 'Won' else 'Lost' end
                         when v_ps.kind = 'fitness' and v_ps.workout is not null then public.workout_name(v_ps.workout)
                         else initcap(v_ps.kind) end)
      || case when v_ps.kind = 'match' and v_ps.won is not null then jsonb_build_object('won', v_ps.won) else '{}'::jsonb end
      || case when v_ps.kind = 'fitness' and v_ps.workout is not null then jsonb_build_object('workout', v_ps.workout) else '{}'::jsonb end
      || case when v_out ? 'activityId' then '{}'::jsonb else jsonb_build_object('minutes', v_ps.minutes) end;
  elsif v_out ? 'activityId' then
    -- Not logged: a workout says what it was; tennis says "Tennis", as before.
    v_kept := case when v_a.id is not null then v_a.sport
                   when sess->>'workout' ~ '^[a-z][a-z0-9-]{1,39}$' then sess->>'workout' end;
    if v_kept is not null and v_kept <> 'tennis' then
      v_out := (v_out - 'won' - 'kind' - 'sessionId' - 'workout') || jsonb_build_object('kind', 'fitness', 'focus', public.workout_name(v_kept), 'workout', v_kept);
    else
      v_out := (v_out - 'won' - 'kind' - 'sessionId' - 'workout') || jsonb_build_object('focus', 'Tennis');
    end if;
  end if;

  -- distance (107): a workout's, from its row while it is there, else as the server wrote it.
  if v_out ? 'activityId' then
    if v_a.id is not null then
      if v_a.sport <> 'tennis' and v_a.distance_m is not null then v_out := v_out || jsonb_build_object('distanceM', v_a.distance_m); end if;
    elsif v_out ? 'workout' and sess->>'distanceM' ~ '^[0-9]{1,7}$' and (sess->>'distanceM')::int <= 1000000 then
      v_out := v_out || jsonb_build_object('distanceM', (sess->>'distanceM')::int);
    end if;
  end if;

  v_day := case
    when v_ref is not null then to_char(v_ps.day, 'YYYY-MM-DD')
    when v_a.id is not null then
      case when v_a.tz_offset_min is not null
        then to_char((v_a.started_at at time zone 'UTC') + make_interval(mins => v_a.tz_offset_min), 'YYYY-MM-DD') end
    else public.session_day_text(sess->>'day') end;
  if v_day is not null then v_out := v_out || jsonb_build_object('day', v_day); end if;

  -- health numbers
  v_share := public.health_share_list(sess->'share');
  if not (v_out ? 'activityId') then
    -- A session logged by hand (154): only the calories and average heart
    -- rate typed into the author's own log, only those chosen on the post
    -- ("Share health data", any age, as a tracker's), and never what the
    -- phone wrote on the post. No log, no list, or nothing typed: none.
    v_out := v_out - 'share' - 'strain' - 'kcal' - 'avgHr' - 'maxHr';
    if v_ref is not null and v_share is not null and v_ps.activity_id is null then
      v_share := array(select k.n from unnest(v_share) as k(n) where k.n in ('hr', 'kcal'));
      if 'hr' = any (v_share) and v_ps.avg_hr is not null then v_out := v_out || jsonb_build_object('avgHr', v_ps.avg_hr); end if;
      if 'kcal' = any (v_share) and v_ps.kcal is not null then v_out := v_out || jsonb_build_object('kcal', v_ps.kcal); end if;
      if v_ps.avg_hr is not null or v_ps.kcal is not null then v_out := v_out || jsonb_build_object('share', to_jsonb(v_share)); end if;
    end if;
  elsif v_share is not null then
    -- Chosen (72), any age: only the chosen numbers, from the author's own
    -- tracker row while it is there, else as the server wrote them.
    v_out := v_out - 'share' - 'avgHr' - 'maxHr' - 'strain' - 'kcal';
    v_whoop := case when v_a.id is not null then v_a.source = 'whoop' else sess->>'source' = 'whoop' end;
    if not v_whoop then v_share := array_remove(v_share, 'strain'); end if;
    if v_a.id is not null then
      if 'hr' = any (v_share) then
        v_out := v_out || jsonb_strip_nulls(jsonb_build_object('maxHr', v_a.max_hr, 'avgHr', v_a.avg_hr));
      end if;
      if 'zones' = any (v_share) and v_a.hr_zones is not null then
        v_out := v_out || jsonb_build_object('zones', to_jsonb(v_a.hr_zones));
      end if;
      if 'strain' = any (v_share) and v_a.strain is not null then
        v_out := v_out || jsonb_build_object('strain', v_a.strain);
      end if;
      if 'kcal' = any (v_share) and v_a.kcal is not null then
        v_out := v_out || jsonb_build_object('kcal', v_a.kcal);
      end if;
    else
      if 'hr' = any (v_share) then
        if sess->>'maxHr' ~ '^[0-9]{2,3}$' and (sess->>'maxHr')::int between 30 and 250 then v_out := v_out || jsonb_build_object('maxHr', (sess->>'maxHr')::int); end if;
        if sess->>'avgHr' ~ '^[0-9]{2,3}$' and (sess->>'avgHr')::int between 30 and 250 then v_out := v_out || jsonb_build_object('avgHr', (sess->>'avgHr')::int); end if;
      end if;
      if 'zones' = any (v_share) and public.session_zones_ok(sess->'zones') then
        v_out := v_out || jsonb_build_object('zones', sess->'zones');
      end if;
      if 'strain' = any (v_share) and sess->>'strain' ~ '^[0-9]{1,2}([.][0-9])?$' and (sess->>'strain')::numeric <= 21 then
        v_out := v_out || jsonb_build_object('strain', (sess->>'strain')::numeric);
      end if;
      if 'kcal' = any (v_share) and sess->>'kcal' ~ '^[0-9]{1,5}$' and (sess->>'kcal')::int <= 10000 then
        v_out := v_out || jsonb_build_object('kcal', (sess->>'kcal')::int);
      end if;
    end if;
    v_out := v_out || jsonb_build_object('share', to_jsonb(v_share));
  else
    -- No list (an older phone): migration 65's rule, unchanged. Heart rate
    -- as post_session_stats wrote it; zones beside it for a known adult;
    -- never Strain or calories.
    v_out := v_out - 'share' - 'strain' - 'kcal';
    if v_out ? 'maxHr' or v_out ? 'avgHr' then
      v_hr := public.known_adult(author);
      if v_hr and v_a.id is not null then
        if v_a.hr_zones is not null then v_out := v_out || jsonb_build_object('zones', to_jsonb(v_a.hr_zones)); end if;
      elsif v_hr and public.session_zones_ok(sess->'zones') then
        v_out := v_out || jsonb_build_object('zones', sess->'zones');
      end if;
    end if;
  end if;

  if v_ref is not null then
    v_with := public.session_with(v_ref);
    if v_with is not null then v_out := v_out || jsonb_build_object('with', v_with); end if;
  end if;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.post_session_stats()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_a public.detected_activities; v_adult boolean; v_src text; v_s jsonb; v_share text[];
begin
  if new.session is null or jsonb_typeof(new.session) <> 'object' then return new; end if;
  if tg_op = 'UPDATE' and old.session is not null and jsonb_typeof(old.session) = 'object'
     and (new.session - 'with') is not distinct from (old.session - 'with') then
    -- Nothing changed but (at most) the list of players: keep the stats, work the list out again.
    if new.session is distinct from old.session then new.session := public.put_session_with(new.session, new.author_id); end if;
    if new.session ? 'activityId' then new.feature_ok := false; end if;
    return new;
  end if;
  if pg_column_size(new.session) > 4000 then raise exception 'session too large'; end if;
  if not (new.session ? 'activityId') then
    new.session := public.put_session_with(new.session - 'source' - 'avgHr' - 'maxHr' - 'kcal' - 'strain' - 'startedAt' - 'device' - 'show' - 'with' - 'workout' - 'distanceM', new.author_id);
    return new;
  end if;
  select * into v_a from public.detected_activities where id::text = new.session->>'activityId' and user_id = new.author_id;
  if not found then
    new.session := public.put_session_with(new.session - 'activityId' - 'source' - 'avgHr' - 'maxHr' - 'kcal' - 'strain' - 'startedAt' - 'device' - 'show' - 'with' - 'workout' - 'distanceM', new.author_id);
    return new;
  end if;
  v_src := case v_a.source when 'apple-health' then case when v_a.device ~ '^Watch[0-9]+,[0-9]+$' then 'apple-watch' else 'apple-health' end else v_a.source end;
  v_s := jsonb_build_object('focus', case when v_a.sport = 'tennis' then 'Tennis' else public.workout_name(v_a.sport) end, 'minutes', v_a.minutes, 'drills', '[]'::jsonb, 'activityId', v_a.id, 'source', v_src);
  v_share := public.health_share_list(new.session->'share');
  if v_share is not null then
    -- Chosen on the post (72): any age. put_session_with reads the numbers.
    v_s := v_s || jsonb_build_object('share', to_jsonb(v_share));
  else
    v_adult := public.known_adult(new.author_id);
    if v_adult and new.session ? 'maxHr' then v_s := v_s || jsonb_strip_nulls(jsonb_build_object('maxHr', v_a.max_hr, 'avgHr', v_a.avg_hr)); end if;
  end if;
  if (new.session->>'intensity') in ('1', '2', '3', '4', '5') then v_s := v_s || jsonb_build_object('intensity', (new.session->>'intensity')::int); end if;
  new.session := public.put_session_with(v_s, new.author_id);
  new.feature_ok := false;
  return new;
end $function$;

create or replace function public.record_activity(u uuid, src text, ext text, p jsonb, quiet boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t0 timestamptz;
  t1 timestamptz;
  mins int;
  pct int;
  v_pct text;
  hr_ok boolean;
  v_strain numeric;
  v_sport text;
  v_id uuid;
  v_note text;
  v_status text;
  v_prev int;
begin
  -- What it was: 'tennis' when the sender does not say (WHOOP and the other trackers, older phones).
  v_sport := coalesce(nullif(lower(btrim(p->>'sport')), ''), 'tennis');
  if u is null or src not in ('whoop', 'apple-health', 'health-connect', 'fitbit', 'oura', 'polar') or coalesce(char_length(ext), 0) not between 1 and 100
     or v_sport !~ '^[a-z][a-z0-9-]{1,39}$' or not public.activity_allowed(u, src, v_sport) then
    return null;
  end if;
  begin
    t0 := (p->>'started_at')::timestamptz;
    t1 := (p->>'ended_at')::timestamptz;
  exception when others then
    return null;
  end;
  if t0 is null or t1 is null or t1 <= t0 or t1 > now() + interval '10 minutes' or t0 < now() - interval '30 days' then return null; end if;
  mins := round(extract(epoch from t1 - t0) / 60)::int;
  if mins not between 5 and 600 then return null; end if;
  -- Heart rate (and its zones) from a strap that was barely on is not worth showing.
  -- How much of it the strap heard, as a percent. WHOOP sends a fraction, 0 to
  -- 1 (1 for a whole session), though its docs say 0 to 100: so 1 or less is a
  -- fraction (migration 155). Anything else is read exactly as before.
  v_pct := p->>'percent_recorded';
  if v_pct ~ '^[0-9]+([.][0-9]+)?$' then
    if v_pct::numeric <= 1 then v_pct := (v_pct::numeric * 100)::text; end if;
  end if;
  pct := public.activity_int(v_pct, 0, 100);
  hr_ok := pct is null or pct >= 50;
  v_strain := case when p->>'strain' ~ '^[0-9]+([.][0-9]+)?$' then case when (p->>'strain')::numeric <= 21 then round((p->>'strain')::numeric, 1) end end;
  -- This row's length before this filing (null when it is new): see below.
  select d.minutes into v_prev from public.detected_activities d where d.user_id = u and d.source = src and d.external_id = ext;

  insert into public.detected_activities as d (user_id, source, external_id, sport, started_at, ended_at, tz_offset_min, minutes, avg_hr, max_hr, kcal, strain, score_state, device, hr_zones, distance_m, unsure)
  values (
    u, src, ext, v_sport, t0, t1,
    public.activity_int(p->>'tz_offset_min', -840, 840),
    mins,
    case when hr_ok then public.activity_int(p->>'avg_hr', 30, 250) end,
    case when hr_ok then public.activity_int(p->>'max_hr', 30, 250) end,
    public.activity_int(p->>'kcal', 0, 10000),
    v_strain,
    case when p->>'score_state' in ('SCORED', 'PENDING_SCORE', 'UNSCORABLE') then p->>'score_state' end,
    nullif(left(btrim(p->>'device'), 60), ''),
    case when hr_ok then public.activity_zones(p->'hr_zones', mins) end,
    public.activity_int(p->>'distance_m', 0, 1000000),
    -- A tracker's "maybe tennis" (Fitbit's Sport): asked, never auto-logged (185).
    coalesce(p->>'unsure', '') = 'true'
  )
  on conflict (user_id, source, external_id) do update set
    sport = excluded.sport,
    started_at = excluded.started_at,
    ended_at = excluded.ended_at,
    minutes = excluded.minutes,
    tz_offset_min = coalesce(excluded.tz_offset_min, d.tz_offset_min),
    -- A re-score from a strap that was barely on takes the heart rate (and
    -- its zones) off, rather than keeping the earlier numbers.
    avg_hr = case when hr_ok then coalesce(excluded.avg_hr, d.avg_hr) end,
    max_hr = case when hr_ok then coalesce(excluded.max_hr, d.max_hr) end,
    kcal = coalesce(excluded.kcal, d.kcal),
    strain = coalesce(excluded.strain, d.strain),
    score_state = coalesce(excluded.score_state, d.score_state),
    device = coalesce(excluded.device, d.device),
    hr_zones = case when hr_ok then coalesce(excluded.hr_zones, d.hr_zones) end,
    distance_m = coalesce(excluded.distance_m, d.distance_m),
    unsure = excluded.unsure,
    -- The tracker took it back and then sent it again: it is news once more.
    status = case when d.status = 'withdrawn' then 'new' else d.status end,
    updated_at = now()
  returning d.id into v_id;

  -- A tracker that changed the length (a WHOOP re-score): an auto-logged
  -- session nobody posted yet follows it (185), only while it still has this
  -- row's earlier length. One logged on a longer twin's length (Apple's 15
  -- minutes, WHOOP's 60) keeps it when the short copy is sent again, and
  -- minutes the player changed are never overwritten.
  update public.practice_sessions s set minutes = mins
    from public.detected_activities d
   where d.id = v_id and s.id = d.session_id and s.user_id = u and s.auto_logged
     and s.minutes = v_prev and s.minutes <> mins
     and public.session_unposted(s.id, u);

  v_note := public.note_detected_activity(v_id, quiet);
  select status into v_status from public.detected_activities where id = v_id;
  perform public.expire_activities(u);
  -- 'auto': logged by the server just now or before, privately (185).
  return jsonb_build_object('id', v_id, 'status', v_status, 'note', v_note,
                            'auto', exists (select 1 from public.practice_sessions s where s.activity_id = v_id and s.auto_logged));
end $$;

create or replace function public.replace_auto_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.activity_id is not null and not new.auto_logged then
    perform set_config('courtside.replacing_auto', '1', true);
    delete from public.practice_sessions s
     where s.activity_id = new.activity_id and s.user_id = new.user_id and s.auto_logged
       and s.kind = 'practice' and s.sets is null and s.won is null and coalesce(s.opponent, '') = '' and coalesce(s.note, '') = '' and s.court_id is null
       and public.session_unposted(s.id, s.user_id)
       and not exists (select 1 from public.session_tags t where t.session_id = s.id);
    perform set_config('courtside.replacing_auto', '', true);
  end if;
  return new;
end $$;

create or replace function public.respond_session_tag(t uuid, accept boolean, add_to_mine boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v_sid uuid;
  v_t public.session_tags;
  v_s public.practice_sessions;
  v_m public.practice_sessions;
  v_name text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select session_id into v_sid from public.session_tags where id = t and tagged_id = me;
  if not found then raise exception 'not_yours'; end if;
  -- The session is held still first, as tag_session holds it, so a late yes
  -- and a new tag can never both take the last place.
  select * into v_s from public.practice_sessions where id = v_sid for update;
  select * into v_t from public.session_tags where id = t for update;
  if not found or v_t.tagged_id <> me then raise exception 'not_yours'; end if;
  update public.notifications set read = true where user_id = me and kind = 'session-tag' and target_id = v_t.session_id::text;
  if not coalesce(accept, false) then
    if v_t.status in ('pending', 'accepted') then
      update public.session_tags set status = case when v_t.status = 'accepted' then 'removed' else 'declined' end, responded_at = now() where id = t;
    end if;
    return null;
  end if;

  if v_t.status = 'removed' or v_t.tagger_dropped then raise exception 'removed'; end if;
  if v_s.kind not in ('match', 'practice') then raise exception 'not_a_match_or_practice'; end if;
  if v_t.status = 'declined'
     and (select count(*) from public.session_tags where session_id = v_sid and status in ('pending', 'accepted') and id <> t) >= public.session_tag_room(v_s.kind) then
    raise exception 'too_many';
  end if;

  if v_t.mirrored_session_id is not null then
    select * into v_m from public.practice_sessions where id = v_t.mirrored_session_id and user_id = me;
  elsif coalesce(add_to_mine, true) then
    -- A copy made for an earlier tag on the same session is used again.
    select * into v_m from public.practice_sessions where user_id = me and from_session_id = v_t.session_id order by created_at limit 1;
    if v_m.id is null then
      select left(coalesce(nullif(split_part(btrim(name), ' ', 1), ''), handle), 60) into v_name from public.profiles where id = v_t.tagger_id;
      insert into public.practice_sessions (user_id, day, minutes, kind, won, opponent, note, from_session_id)
      values (
        me, v_s.day, v_s.minutes, v_s.kind,
        -- The other side of the result: an opponent's win is your loss; a partner's is yours too.
        case when v_s.kind = 'match' and v_s.won is not null then case when v_t.role = 'partner' then v_s.won else not v_s.won end end,
        -- Who it was with, as your log says it: "vs Sam" across the net, "Practice with Sam"; a doubles partner as a note.
        case when not (v_s.kind = 'match' and v_t.role = 'partner') then v_name end,
        case when v_s.kind = 'match' and v_t.role = 'partner' then 'With ' || v_name end,
        v_t.session_id
      )
      returning * into v_m;
    end if;
  end if;

  update public.session_tags
     set status = 'accepted', responded_at = now(), mirrored_session_id = coalesce(v_m.id, mirrored_session_id)
   where id = t;
  return case when v_m.id is null then null else to_jsonb(v_m) end;
end $$;

drop trigger if exists keep_tracker_minutes on public.practice_sessions;
drop function if exists public.keep_tracker_minutes();
alter table public.practice_sessions drop column if exists tracker_minutes;

commit;
*/
-- UNDO 220 ends here
