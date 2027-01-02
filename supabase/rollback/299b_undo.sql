-- THIS OPENS WHAT 299b CLOSED AGAIN: every signed-in person receives the tennis details of private accounts, as before. Only for when
-- 299b itself broke something. Undo 299b: the details go back on their rows, and the column, the rules and the functions are as they
-- were. Nothing anybody filled in is lost, also not what was saved while 299b was in.
-- Two things stay:
--   a small rule on profiles (zz_tennis_details, with its two helpers short_copy_adds and tennis_added in "private"). An app that was opened
--   while 299b was in, and was not shown everything, still holds the short copy with the note "restOf", and the phone apps from before
--   Dec 30 save their whole copy. Without the rule, such a save would wipe the owner's goals and racket. With it, a save that carries the
--   note can only add or change things, never take any away, and the note comes off. Every other save goes through as it is. 299b can be
--   run again with the rule there. Once everybody has opened their app again it has nothing left to do: the lines at the foot take it off;
--   an old account that had goals but no date for "setup finished" keeps the date it joined there. No app shows it.
-- All-or-nothing, and safe to run more than once. It does not matter which of 285 to 299 are in. For about a second after it, until the
-- apps' server has noticed, opening the app can fail once; it tries again by itself.
-- 299b ran live Jan 1, 2027.
begin;
set local lock_timeout = '2s';
set local client_min_messages = error;
do $$
declare
  col constant int2 := (select attnum from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'profile');
  gear_then constant text := $a$  if (tg_op = 'INSERT' or new.profile -> 'gear' is distinct from old.profile -> 'gear')$a$;
  gear_now constant text := $a$  -- (299b) A private account's racket is put away, not on the row: compared with that one.
  if (tg_op = 'INSERT' or new.profile -> 'gear' is distinct from
        coalesce(old.profile -> 'gear', (select d.details -> 'gear' from private.tennis_details d where d.user_id = new.id)))$a$;
  t record;
  defs text[] := '{}';
  d text;
begin
  if to_regtype('public.tennis_profile') is null then return; end if; -- not in, or undone already
  if exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and not tgisinternal and tgenabled <> 'O') then
    raise exception 'The undo of 299b stopped, and nothing was changed: a rule on profiles is switched off.';
  end if;
  drop trigger if exists zz_tennis_details on public.profiles;
  for t in select tgname, pg_get_triggerdef(oid) as def from pg_trigger
           where tgrelid = 'public.profiles'::regclass and not tgisinternal and col = any (tgattr::int2[]) order by tgname loop
    defs := defs || t.def;
    execute format('drop trigger %I on public.profiles', t.tgname);
  end loop;
  -- The word check as it was, before the list it looks at goes. (An older copy of it put back meanwhile has nothing to take out.)
  d := pg_get_functiondef('public.words_block_profile()'::regprocedure);
  if position('(299b)' in d) > 0 then
    if (length(d) - length(replace(d, gear_now, ''))) / length(gear_now) <> 1 then
      raise exception 'The undo of 299b stopped, and nothing was changed: words_block_profile reads differently from when this was written.';
    end if;
    execute replace(d, gear_now, gear_then);
  end if;
  update public.profiles p set profile = (p.profile - 'restOf') || x.details from private.tennis_details x where x.user_id = p.id and jsonb_typeof(p.profile) = 'object' and p.profile ? 'restOf';
  if exists (select 1 from public.profiles where jsonb_typeof(profile) = 'object' and profile ? 'restOf') then
    raise exception 'The undo of 299b stopped, and nothing was changed: somebody''s details could not be found.';
  end if;
  drop cast if exists (public.tennis_profile as json);
  alter table public.profiles alter column profile type jsonb;
  foreach d in array defs loop execute d; end loop;
  -- The small rule that stays (see the top). Under the name of the one that goes, so it runs last too, on what the others let through.
  create or replace function private.short_copy_adds()
  returns trigger language plpgsql security definer set search_path to 'public' as $f$
  declare
    open constant text[] := '{onboardedAt,skillSystem,rating,ratingCheck,ratingUnverified,ratingVerified}'; -- what everybody was shown: the copy has all of it
    sent jsonb;
  begin
    if jsonb_typeof(new.profile) is distinct from 'object' or not new.profile ? 'restOf' then return new; end if;
    -- "Make a row, unless there is one": there is one, and the update that follows comes through here itself, note and all.
    if tg_op = 'INSERT' and exists (select 1 from public.profiles x where x.id = new.id) then return new; end if;
    sent := new.profile - open - 'restOf';
    if tg_op = 'UPDATE' and jsonb_typeof(old.profile) = 'object' then
      new.profile := (new.profile - 'restOf' - array(select jsonb_object_keys(sent))) || private.tennis_added(old.profile - open - 'restOf', sent);
    else
      new.profile := new.profile - 'restOf';
    end if;
    return new;
  end $f$;
  revoke all on function private.short_copy_adds() from public, anon, authenticated;
  create trigger zz_tennis_details before insert or update of profile on public.profiles for each row execute function private.short_copy_adds();
  -- As in 299b: connections that are open already look at each function that reads this column afresh.
  for t in select pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
           where n.nspname in ('public', 'private') and l.lanname = 'plpgsql' and p.prokind = 'f' and p.prosrc ~* '\mprofile\M'
             and p.proname not in ('tennis_profile_whole', 'keep_tennis_details', 'short_copy_adds') loop
    execute t.def;
  end loop;
end $$;
drop function if exists public.tennis_profile_shown(public.tennis_profile);
drop function if exists public.tennis_profile_whole(public.tennis_profile);
drop function if exists private.keep_tennis_details();
drop domain if exists public.tennis_profile;
drop table if exists private.tennis_details;
notify pgrst, 'reload schema';
commit;

-- Afterwards, a read-only check: expect jsonb, 0, 1.
-- select (select format_type(atttypid, null) from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'profile'),
--        (select count(*) from public.profiles where jsonb_typeof(profile) = 'object' and profile ? 'restOf'),
--        (select count(*) from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'zz_tennis_details' and tgfoid = to_regprocedure('private.short_copy_adds()'));

-- Later, to take the small rule off as well (not while 299b is in):
-- begin; drop trigger zz_tennis_details on public.profiles; drop function private.short_copy_adds(); drop function private.tennis_added(jsonb, jsonb); commit;
