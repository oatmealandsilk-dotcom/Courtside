-- CourtSide · migration 20261218000246: "Nice hit. Add a photo to your
-- session.", one phone alert per session, a few hours after it, only while it
-- still has no photo or clip.
--
-- NOT APPLIED. Run it in the Supabase SQL editor as one piece, once the app
-- update with the photos page (app/post-photos, branch feat/add-photos-later)
-- is out on the "production" channel (never "store"). It goes only to an
-- account whose phone has run that update (it says so once a launch,
-- public.add_photo_ready(), into public.add_photo_phones): never to a phone
-- on an older version, as the App Store's build 31, which could not open the
-- page (the alert is spent once sent). Its link stays
-- '/notifications?add=photo&post=<id>', an address every version can open.
-- All-or-nothing: if a check fails, it stops and nothing at all changes.
-- Safe to run more than once. Undo: supabase/rollback/246_undo.sql.
--
-- The owner, Dec 18: "Basically like when you have a session logged or log a
-- session, it should be super easy to add a photo ... maybe it gives a
-- notification to add a photo or like some very obvious easy way to add
-- photo. Cause a lot of sessions get logged and then when u want to add a
-- photo it's not very intuitive to find where to add and how to add".
--
-- Who gets it: the player whose session it is, posted by them or logged by
-- their watch (a session that logged itself counts until they post it
-- themselves: their own post then stands for it), 3 to 36 hours after it
-- went up, with no photo or clip on it, not taken down, not archived. One
-- alert per session, ever (public.nudges, kind 'add-photo', the session's
-- own key: its tracker session, else its session in the log, else the post),
-- the newest such session only, never several at once.
--
-- What it says (the app's own words, no marketing; Apple 4.5.4):
--   "CourtSide" / "Nice hit. Add a photo to your session."
-- No emoji (the owner, Dec 18: "yes remove the tennis ball").
-- No length, heart rate or place on the lock screen. A tap opens that
-- session's photos page in the app: the photo picker opens by itself, and the
-- photo goes on that same post (its likes, comments and date stay). A session
-- that logged itself opens its New post page instead, the picker open on it.
--
-- On their terms, as every reminder (private.nudge_ok, migration 170): only
-- between 9am and 9pm their time, never on a day another reminder went out,
-- only with a phone that takes alerts, never to a suspended account. Off with
-- its own switch, Settings → Notifications → "Photo reminders"
-- (user_state.push_add_photo, on to start).
--
-- New: user_state.push_add_photo, public.add_photo_phones (who has the app
-- that opens the page; read only by the job, written only through
-- public.add_photo_ready()), public.send_add_photo_nudges() and its hourly job.
-- Left as they are: the posts, who sees anything, every other alert.

begin;
set local lock_timeout = '5s';

-- ------------------------------------------------------------------ 0. check
do $$
declare
  r record;
  -- As read from the live database on Dec 18.
  want jsonb := '{
    "private.nudge_ok": "adc4d103bdf2614750836502a20fe093",
    "private.send_nudge": "37d2a560f48535dc551f9ab24b46de85",
    "public.send_push": "1350721d1183cbbf2084a10017aa11ab"
  }';
begin
  if to_regclass('public.nudges') is null or to_regclass('public.posts') is null or to_regclass('public.user_state') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'tz')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'auto_logged')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'removed_at')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'image_urls')
     or to_regprocedure('private.nudge_ok(uuid, timestamp with time zone)') is null
     or to_regprocedure('private.send_nudge(uuid, text, text, text, text, timestamp with time zone)') is null then
    raise exception 'Migration 20261218000246 stopped before changing anything: the reminders (170), photos (159) and sessions that log themselves (193) have to run first.';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'push_add_photo' and data_type <> 'boolean') then
    raise exception 'Migration 20261218000246 stopped before changing anything: user_state already has a push_add_photo column that is not a yes/no.';
  end if;
  for r in select k.key as fn, k.value #>> '{}' as ok,
                  (select max(md5(p.prosrc)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = split_part(k.key, '.', 1) and p.proname = split_part(k.key, '.', 2)) as now_is
             from jsonb_each(want) k loop
    if r.now_is is distinct from r.ok then
      raise exception 'Migration 20261218000246 stopped before changing anything: % changed since it was read on Dec 18. This file must be brought up to date with that change first.', r.fn;
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------ 1. the switch
-- Settings → Notifications → "Photo reminders". On to start; the app
-- shows the switch once this column is there.
alter table public.user_state add column if not exists push_add_photo boolean not null default true;

-- ------------------------------------------- 2. phones that can open the page
-- The app with the photos page says so once a launch for the account signed
-- in (errors ignored; before this runs it simply is not there). The alert
-- goes only to accounts in this list. Nobody can read or change it directly;
-- a second call changes nothing.
create table if not exists public.add_photo_phones (
  user_id  uuid primary key references public.profiles(id) on delete cascade,
  ready_at timestamptz not null default now()
);
alter table public.add_photo_phones enable row level security;
revoke all on public.add_photo_phones from public, anon, authenticated;

create or replace function public.add_photo_ready()
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  insert into public.add_photo_phones (user_id)
    select pr.id from public.profiles pr where pr.id = auth.uid()
  on conflict (user_id) do nothing;
end $$;
revoke all on function public.add_photo_ready() from public, anon, authenticated;
grant execute on function public.add_photo_ready() to authenticated;

-- ------------------------------------------------------------- 3. the alert
-- Who would get it now (or gets it: p_dry_run false), in the exact words.
-- Run by the hourly job below; nobody else can call it.
create or replace function public.send_add_photo_nudges(p_now timestamptz default now(), p_dry_run boolean default false)
returns table (who uuid, post_id uuid, words text, link text)
language plpgsql volatile security definer set search_path = public as $$
declare
  r record;
  w constant text := 'Nice hit. Add a photo to your session.';
  l text;
begin
  for r in
    select distinct on (p.author_id) p.author_id as u, p.id as pid,
           lower(coalesce(nullif(p.session->>'activityId', ''), nullif(p.session->>'sessionId', ''), p.id::text)) as ref
      from public.posts p
      join public.user_state us on us.user_id = p.author_id
     where jsonb_typeof(p.session) = 'object'
       -- A few hours after it went up, and not once it is a day and a half old.
       and p.created_at <= p_now - interval '3 hours'
       and p.created_at > p_now - interval '36 hours'
       -- Still no photo or clip.
       and p.image_url is null and p.video_url is null and p.thumbnail_url is null
       and coalesce(cardinality(p.image_urls), 0) = 0
       and p.removed_at is null and not p.archived
       and us.push_add_photo is not false
       and us.tz is not null
       -- Only a phone that has run the app with the page (an older one could not open it).
       and exists (select 1 from public.add_photo_phones a where a.user_id = p.author_id)
       -- A session that logged itself, not one they posted themselves since (that post stands for it).
       and not (p.auto_logged and exists (
             select 1 from public.posts q
              where q.author_id = p.author_id and not q.auto_logged and jsonb_typeof(q.session) = 'object'
                and ((p.session ? 'sessionId' and lower(q.session->>'sessionId') = lower(p.session->>'sessionId'))
                  or (p.session ? 'activityId' and lower(q.session->>'activityId') = lower(p.session->>'activityId')))))
       -- One alert per session, ever.
       and not exists (
             select 1 from public.nudges n
              where n.user_id = p.author_id and n.kind = 'add-photo'
                and n.ref = lower(coalesce(nullif(p.session->>'activityId', ''), nullif(p.session->>'sessionId', ''), p.id::text)))
     order by p.author_id, p.created_at desc
  loop
    begin
      -- 9am to 9pm their time, one reminder a day, a phone that takes alerts, not suspended.
      continue when not private.nudge_ok(r.u, p_now);
      l := '/notifications?add=photo&post=' || r.pid;
      if not p_dry_run then
        -- Once per session (the nudges row's key): a second run sends nothing.
        continue when not private.send_nudge(r.u, 'add-photo', r.ref, w, l, p_now);
      end if;
      who := r.u; post_id := r.pid; words := w; link := l;
      return next;
    exception when others then
      raise warning 'add photo nudge for %: %', r.u, sqlerrm;
    end;
  end loop;
  return;
end $$;
revoke all on function public.send_add_photo_nudges(timestamptz, boolean) from public, anon, authenticated;

-- ------------------------------------------------------------- 4. the job
-- At 45 past every hour (between the other reminders). Scheduling the same
-- name again replaces it. Where pg_cron is off this says so and carries on.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('courtside-add-photo-nudges', '45 * * * *', 'select count(*) from public.send_add_photo_nudges()');
  else
    raise notice 'pg_cron not turned on: no "Add a photo to your session" alerts until it is';
  end if;
exception when others then
  raise notice 'pg_cron not set up (%): no "Add a photo to your session" alerts until it is', sqlerrm;
end $$;

-- ------------------------------------------------------------- 5. last check
do $$
begin
  if to_regprocedure('public.send_add_photo_nudges(timestamp with time zone, boolean)') is null
     or has_function_privilege('anon', 'public.send_add_photo_nudges(timestamp with time zone, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.send_add_photo_nudges(timestamp with time zone, boolean)', 'execute') then
    raise exception 'Migration 20261218000246 stopped: the result was not as planned; nothing was changed.';
  end if;
  if to_regprocedure('public.add_photo_ready()') is null or to_regclass('public.add_photo_phones') is null
     or not has_function_privilege('authenticated', 'public.add_photo_ready()', 'execute')
     or has_table_privilege('authenticated', 'public.add_photo_phones', 'select')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_state' and column_name = 'push_add_photo') then
    raise exception 'Migration 20261218000246 stopped: the result was not as planned; nothing was changed.';
  end if;
end $$;

commit;
