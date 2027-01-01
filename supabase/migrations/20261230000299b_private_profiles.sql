-- CourtSide · migration 299b: a private account's tennis profile reaches only its approved followers
-- (sixth bug sweep, Dec 30).
--
-- RAN LIVE Jan 1, 2027, check right (known as step 299b). Do not run it again.
-- Run it in the Supabase SQL editor as one piece. All-or-nothing, and safe to run more than once. Undo: 299b_undo.sql.
-- Needs the steps up to 283. It does not matter which of 285 to 299 are in, nor whether they run before or after this.
-- It holds the list of profiles for itself while it runs (well under a second); a tap at that moment waits for it. If something long
-- is reading profiles just then, it gives up after 2 seconds with "canceling statement due to lock timeout", and nothing was changed: run
-- it again a minute later. before_299b.sql, right before it, shows whether anything is in the way.
-- It does not wait for any app: the website and the phone apps people already have go on working as they are.
--
-- In plain words:
--   A private account's Tennis profile page says "private" to anyone who isn't an approved follower. But only the page was locked:
--   the goals, racket and strings, fitness, years playing, hand, backhand, style, court and sessions a week themselves were sent to
--   everybody signed in, and somebody who knows how to look at what their browser receives could read them. Teens' accounts start
--   private, so theirs too. From here on the server itself holds them back:
--     the account's own person sees all of it, as before, in every app, old or new;
--     an approved follower sees all of it, as before, in every app, old or new;
--     everybody else gets the level (rating) only. That, the bio, the town and the counts are on the locked page today and stay.
--     Someone who blocked the account or was blocked by it, and anyone at all while the account is suspended: the level only.
--   A public account's Tennis profile is for everybody, as before.
--   Going private puts the details away in the same moment, going public brings them back. Nobody has to do anything, and nothing
--   anybody filled in is lost: not by an old app, not by going back and forth.
--
-- How: the details of a private account move from the row everybody can read (profiles.profile) to a list of its own that no app can
-- read (private.tennis_details). In their place the row keeps a small note, "restOf", that says there is more. When an app asks for
-- somebody's tennis profile, the server looks who is asking and lays the details back on for those who may have them. A save that still
-- carries the note comes from somebody who was not shown everything, so it can only add or change things, never take any away.
-- The server does the "looks who is asking" with a feature of the part of Supabase that answers the apps (PostgREST 12 and newer,
-- "domain representations"). Without that feature nothing leaks and nothing is lost, but people would miss their own details in their
-- own app. So: straight after running it, open your own Tennis profile with a PRIVATE account. If the goals or the racket are missing,
-- run 299b_undo.sql: everything is back at once. This can be run again after it: the small rule the undo leaves behind goes then.
--
-- What changes, by name: the type of profiles.profile (public.tennis_profile: the same content under a name of its own), one new list
-- and two new helpers in "private", two new functions the apps' server calls by itself, one new rule (trigger) on profiles. The rules
-- on profiles that name that column are taken off and put back word for word, and the functions that read it are saved again word for
-- word (why: see 3). One of those, words_block_profile, gets a few words more: a racket saved before the word check, with a word in it
-- that is refused now, may stay as it is, as today, also when it is put away. Nothing else that is there today reads differently afterwards.

begin;
set local lock_timeout = '2s';
set local client_min_messages = error;
-- All of it, before anything reads it: taken in two goes, somebody halfway through a save of their own and this could wait for each other.
lock table public.profiles in access exclusive mode;

-- ------------------------------------------------------------------ 0. checks
do $$
declare
  bad text;
  v int;
begin
  if (select count(*) from information_schema.columns
      where (table_schema, table_name, column_name) in (('public', 'profiles', 'profile'), ('public', 'profiles', 'is_private'), ('public', 'profiles', 'suspended_at'), ('public', 'profiles', 'created_at'),
                                                       ('public', 'follows', 'follower_id'), ('public', 'follows', 'following_id'))) <> 6
     or to_regprocedure('public.is_blocked_between(uuid, uuid)') is null or to_regprocedure('auth.uid()') is null or to_regnamespace('private') is null
     or (select count(*) from pg_roles where rolname in ('anon', 'authenticated', 'authenticator', 'service_role')) <> 4 then
    raise exception 'Migration 299b stopped before changing anything: something it needs is missing. Run the steps up to 283 first.';
  end if;
  select format_type(atttypid, null) into bad from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'profile';
  if bad not in ('jsonb', 'tennis_profile', 'public.tennis_profile') then
    raise exception 'Migration 299b stopped before changing anything: the tennis profile is kept differently now (%). Ask Claude to look.', bad;
  end if;
  -- Nothing else on the server may read the details from the row (invite_set_up asks only whether there are goals, and the date
  -- setup was finished, which stays, says the same; words_block_profile reads the racket as it is saved, before it is put away).
  select string_agg(n.nspname || '.' || p.proname, ', ' order by p.proname) into bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname not in ('pg_catalog', 'information_schema')
      and p.prosrc ~ '(->>?|\?|#>>?) *''\{?(goals|gear|playStyle|handedness|backhand|fitnessLevel|preferredSurface|sessionsPerWeek|yearsPlaying|startedYear)'
      and p.oid::regprocedure::text not in ('invite_set_up(jsonb)', 'words_block_profile()', 'private.tennis_added(jsonb,jsonb)', 'private.keep_tennis_details()');
  if bad is not null then
    raise exception 'Migration 299b stopped before changing anything: % read tennis profile details. Ask Claude to look.', bad;
  end if;
  select string_agg(distinct c.oid::regclass::text, ', ') into bad
    from pg_depend d join pg_rewrite r on r.oid = d.objid and d.classid = 'pg_rewrite'::regclass join pg_class c on c.oid = r.ev_class
    where d.refobjid = 'public.profiles'::regclass and d.refobjsubid = (select attnum from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'profile');
  if bad is not null then
    raise exception 'Migration 299b stopped before changing anything: the views % read tennis profiles. Ask Claude to look.', bad;
  end if;
  -- A rule on profiles that somebody switched off would come back switched on.
  if exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and not tgisinternal and tgenabled <> 'O') then
    raise exception 'Migration 299b stopped before changing anything: a rule on profiles is switched off. Ask Claude to look.';
  end if;
  -- The part of Supabase that answers the apps says its version when it is connected.
  select min(substring(application_name from '(?i)postgrest[ /]v?(\d+)')::int) into v from pg_stat_activity where datname = current_database();
  if v < 12 then
    raise exception 'Migration 299b stopped before changing anything: it needs PostgREST 12 or newer, and this is %.', v;
  end if;
end $$;

-- ------------------------------------------------------------------ 1. where the details of a private account live
do $$ begin
  if to_regtype('public.tennis_profile') is null then create domain public.tennis_profile as jsonb; end if;
end $$;
comment on domain public.tennis_profile is 'A tennis profile. Read by an app, it goes through tennis_profile_shown first (299b).';

create table if not exists private.tennis_details (
  user_id uuid primary key references public.profiles (id) on delete cascade deferrable initially deferred,
  details jsonb not null
);
alter table private.tennis_details enable row level security;
revoke all on private.tennis_details from public, anon, authenticated;

-- A save by somebody who was not shown everything: what they filled in is added, or takes the place of the same thing (a goal by its
-- id, the racket, the hand ...). Nothing they left empty takes anything away.
create or replace function private.tennis_added(kept jsonb, sent jsonb)
returns jsonb language sql immutable set search_path to 'public' as $f$
  select kept
    || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(sent) e
                 where e.key not in ('goals', 'gear') and e.value not in ('null'::jsonb, '""'::jsonb, '[]'::jsonb, '{}'::jsonb)), '{}'::jsonb)
    || case when jsonb_typeof(sent -> 'gear') = 'object' then
         jsonb_build_object('gear', case when jsonb_typeof(kept -> 'gear') = 'object' then kept -> 'gear' else '{}'::jsonb end
           || coalesce((select jsonb_object_agg(g.key, g.value) from jsonb_each(sent -> 'gear') g where g.value not in ('null'::jsonb, '""'::jsonb)), '{}'::jsonb))
       else '{}'::jsonb end
    || case when jsonb_typeof(sent -> 'goals') = 'array' and jsonb_array_length(sent -> 'goals') > 0 then
         jsonb_build_object('goals', coalesce((
             select jsonb_agg(coalesce((select s.value from jsonb_array_elements(sent -> 'goals') s where s.value -> 'id' = k.value -> 'id' limit 1), k.value) order by k.ordinality)
             from jsonb_array_elements(case when jsonb_typeof(kept -> 'goals') = 'array' then kept -> 'goals' else '[]'::jsonb end) with ordinality k), '[]'::jsonb)
           || coalesce((
             select jsonb_agg(s.value order by s.ordinality) from jsonb_array_elements(sent -> 'goals') with ordinality s
             where not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(kept -> 'goals') = 'array' then kept -> 'goals' else '[]'::jsonb end) k
                               where k.value -> 'id' = s.value -> 'id')), '[]'::jsonb))
       else '{}'::jsonb end
$f$;

-- As a profile is saved, by whichever app or by the server itself: a private account's details go to the list above, a public one's
-- stay on the row. Runs last of the rules on profiles (they go by name), so it puts away exactly what the others let through.
create or replace function private.keep_tennis_details()
returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare
  -- What everybody may see. Anything else, also something a later app invents, is a detail.
  open constant text[] := '{onboardedAt,skillSystem,rating,ratingCheck,ratingUnverified,ratingVerified}';
  p jsonb := new.profile;
  sent jsonb;
  kept jsonb := '{}';
  was_away boolean := false;
begin
  if jsonb_typeof(p) is distinct from 'object' then
    -- Not a tennis profile at all, a bare list, say (no app sends one). It takes the place of everything, so of what was put away too.
    if tg_op = 'UPDATE' then delete from private.tennis_details where user_id = new.id; end if;
    return new;
  end if;
  -- "Make a row, unless there is one": there is one, and it stays as it is, or the update that follows comes through here itself. Put
  -- away now, what was sent would take the place of the details that row has.
  if tg_op = 'INSERT' and exists (select 1 from public.profiles x where x.id = new.id) then return new; end if;
  if tg_op = 'UPDATE' then
    -- Not about the tennis profile (most saves: a count, a name, a photo).
    if new.is_private = old.is_private and p = old.profile and (p ? 'restOf' or not new.is_private) then return new; end if;
    was_away := old.profile ? 'restOf';
    if was_away then select d.details into kept from private.tennis_details d where d.user_id = new.id;
    elsif jsonb_typeof(old.profile) = 'object' then kept := old.profile - open; end if;
    kept := coalesce(kept, '{}');
  end if;
  sent := p - open - 'restOf';
  if p ? 'restOf' then
    p := p - 'restOf' - array(select jsonb_object_keys(sent));
    sent := private.tennis_added(kept, sent);
  else
    p := p - array(select jsonb_object_keys(sent));
  end if;
  -- As long as a whole one may be (profiles_profile_size): refused like that limit, so it still fits when the account goes public.
  if pg_column_size(p || sent) > 16384 then raise exception 'tennis profile is too long' using errcode = '23514', constraint = 'profiles_profile_size'; end if;
  if new.is_private and sent <> '{}' then
    -- An account from before the app kept the date setup was finished is known by its goals: the date it joined stands in.
    if coalesce(p ->> 'onboardedAt', '') = '' and jsonb_typeof(sent -> 'goals') = 'array' and jsonb_array_length(sent -> 'goals') > 0 then
      p := p || jsonb_build_object('onboardedAt', new.created_at);
    end if;
    if not was_away or sent <> kept then
      insert into private.tennis_details (user_id, details) values (new.id, sent) on conflict (user_id) do update set details = excluded.details;
    end if;
    p := p || jsonb_build_object('restOf', new.id);
  else
    if was_away then delete from private.tennis_details where user_id = new.id; end if;
    p := p || sent;
  end if;
  new.profile := p;
  return new;
end $f$;
revoke all on function private.tennis_added(jsonb, jsonb), private.keep_tennis_details() from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. what an app gets when it asks for a tennis profile
-- Only for one with a "restOf" note. The person themselves and their approved followers get the details laid on; everybody else gets the
-- row as it is, note and all.
-- (Both are "volatile" on purpose, though they change nothing: so a save that asks for the row back is told what it has just saved, and
-- not the details from the moment before.)
create or replace function public.tennis_profile_whole(p public.tennis_profile)
returns json language plpgsql volatile security definer set search_path to 'public' as $f$
declare
  me uuid := auth.uid();
  whose uuid;
  rest jsonb;
begin
  if me is null or coalesce(p ->> 'restOf', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return p::jsonb::json; end if;
  whose := (p ->> 'restOf')::uuid;
  if whose = me or (exists (select 1 from public.follows f where f.follower_id = me and f.following_id = whose)
                    and not public.is_blocked_between(me, whose)
                    and exists (select 1 from public.profiles o where o.id = whose and o.suspended_at is null)) then
    select d.details into rest from private.tennis_details d where d.user_id = whose;
    if rest is not null then return ((p - 'restOf') || rest)::json; end if;
  end if;
  return p::jsonb::json;
end $f$;

-- The one the apps' server calls, for every profile it hands out: small and plain, so a public account costs nothing extra.
create or replace function public.tennis_profile_shown(p public.tennis_profile)
returns json language sql volatile as $f$
  select case when p::jsonb operator(pg_catalog.?) 'restOf' then public.tennis_profile_whole(p) else p::jsonb::json end
$f$;
-- Also for "authenticator", which looks up what there is, and for someone signed out: they get no profiles at all, but without this
-- they would get an error instead of an empty list.
revoke all on function public.tennis_profile_whole(public.tennis_profile), public.tennis_profile_shown(public.tennis_profile) from public;
grant execute on function public.tennis_profile_whole(public.tennis_profile), public.tennis_profile_shown(public.tennis_profile) to anon, authenticated, authenticator, service_role;

do $$ begin
  if not exists (select 1 from pg_cast where castsource = 'public.tennis_profile'::regtype and casttarget = 'json'::regtype) then
    create cast (public.tennis_profile as json) with function public.tennis_profile_shown(public.tennis_profile) as implicit;
  end if;
end $$;

-- ------------------------------------------------------------------ 3. the column, and what is on it now
do $$
declare
  col constant int2 := (select attnum from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'profile');
  open constant text[] := '{onboardedAt,skillSystem,rating,ratingCheck,ratingUnverified,ratingVerified}';
  gear_then constant text := $a$  if (tg_op = 'INSERT' or new.profile -> 'gear' is distinct from old.profile -> 'gear')$a$;
  gear_now constant text := $a$  -- (299b) A private account's racket is put away, not on the row: compared with that one.
  if (tg_op = 'INSERT' or new.profile -> 'gear' is distinct from
        coalesce(old.profile -> 'gear', (select d.details -> 'gear' from private.tennis_details d where d.user_id = new.id)))$a$;
  t record;
  defs text[] := '{}';
  d text;
begin
  -- The rule of this step, or the small one its undo left in the same place. Not among those put back below: it is made afresh.
  drop trigger if exists zz_tennis_details on public.profiles;
  drop function if exists private.short_copy_adds();
  -- The rules that name this column have to step aside while its type changes; they are put back word for word below. The move is
  -- made in between, so nothing but the details moves: no rating is looked at again, no words are checked again.
  for t in select tgname, pg_get_triggerdef(oid) as def from pg_trigger
           where tgrelid = 'public.profiles'::regclass and not tgisinternal and col = any (tgattr::int2[]) order by tgname loop
    defs := defs || t.def;
    execute format('drop trigger %I on public.profiles', t.tgname);
  end loop;
  if (select atttypid from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'profile') = 'jsonb'::regtype then
    alter table public.profiles alter column profile type public.tennis_profile;
  end if;

  -- (299b) The word check looks only at a racket that changed. A private account's is not on the row any more: compared with the one put away.
  d := pg_get_functiondef('public.words_block_profile()'::regprocedure);
  if position('(299b)' in d) = 0 then
    if (length(d) - length(replace(d, gear_then, ''))) / length(gear_then) <> 1 then
      raise exception 'Migration 299b stopped, and nothing was changed: words_block_profile reads differently from when this was written.';
    end if;
    execute replace(d, gear_then, gear_now);
  end if;
  -- Connections that are open already (the sign-in server keeps some for hours) remember how each function read this column. Saved again
  -- word for word, they are all looked at afresh; without this every sign-up over such a connection would fail until it closes, and so would the update below when this
  -- connection has saved a profile before.
  for t in select pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
           where n.nspname in ('public', 'private') and l.lanname = 'plpgsql' and p.prokind = 'f' and p.prosrc ~* '\mprofile\M' loop
    execute t.def;
  end loop;

  insert into private.tennis_details (user_id, details)
    select id, profile::jsonb - open - 'restOf' from public.profiles
    where is_private and not profile ? 'restOf' and case when jsonb_typeof(profile) = 'object' then profile::jsonb - open <> '{}' else false end
    on conflict (user_id) do update set details = excluded.details;
  update public.profiles p
    set profile = (p.profile - array(select jsonb_object_keys(d.details)))
      || case when coalesce(p.profile ->> 'onboardedAt', '') = '' and jsonb_typeof(d.details -> 'goals') = 'array' and jsonb_array_length(d.details -> 'goals') > 0
              then jsonb_build_object('onboardedAt', p.created_at) else '{}' end
      || jsonb_build_object('restOf', p.id)
    from private.tennis_details d where d.user_id = p.id and p.is_private and not p.profile ? 'restOf';

  foreach d in array defs loop execute d; end loop;
  create trigger zz_tennis_details before insert or update on public.profiles for each row execute function private.keep_tennis_details();

  -- Every private account's details are away, and every note has its details.
  if exists (select 1 from public.profiles where is_private and case when jsonb_typeof(profile) = 'object' then profile::jsonb - open - 'restOf' <> '{}' else false end)
     or exists (select 1 from public.profiles p where jsonb_typeof(p.profile) = 'object' and p.profile ? 'restOf' and not exists (select 1 from private.tennis_details x where x.user_id = p.id))
     or exists (select 1 from private.tennis_details x join public.profiles p on p.id = x.user_id where not p.profile ? 'restOf') then
    raise exception 'Migration 299b stopped, and nothing was changed: not every private account came out as it should.';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

-- Afterwards, a read-only check (private accounts with details; put away, should be the same number; still on the row, should be 0):
-- select count(*) filter (where jsonb_typeof(p.profile) = 'object' and p.profile ? 'restOf') as with_details, (select count(*) from private.tennis_details) as put_away,
--        count(*) filter (where p.is_private and p.profile::jsonb ?| '{goals,gear,playStyle,handedness,backhand,fitnessLevel,preferredSurface,sessionsPerWeek,yearsPlaying,startedYear}') as still_on_the_row
--   from public.profiles p;
