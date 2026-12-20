-- CourtSide · make Ethan Cyrus an affiliate partner (owner, Dec 19: "Make Ethan
-- Cyrus an affiliate partner").
--
-- NOT A MIGRATION. Run it in the Supabase SQL editor as one piece. It is
-- all-or-nothing and safe to run more than once.
--
-- What it does: finds the one account named Ethan Cyrus and adds its @handle
-- to the server's 'affiliates' list (migration 147), the same list Anthony is
-- on. From then on Ethan's Invites page shows his affiliate numbers, and
-- each real player he brings is paid at the usual $1 (no rate of his own).
--
-- It stops with a plain message, changing nothing, if no account is named
-- Ethan Cyrus or if more than one is (then tell Claude his @handle).
--
-- To take him off later: remove his handle from the list in
--   select value from public.server_settings where key = 'affiliates';

begin;

do $$
declare
  found int;
  h text;
  list text;
begin
  select count(*), min(handle) into found, h
  from public.profiles
  where lower(btrim(regexp_replace(name, '\s+', ' ', 'g'))) = 'ethan cyrus';
  if found = 0 then
    raise exception 'Nothing changed: no account is named Ethan Cyrus. Check the name on his profile, or add him by handle.';
  elsif found > 1 then
    raise exception 'Nothing changed: % accounts are named Ethan Cyrus. Add the right one by handle.', found;
  end if;

  select value into list from public.server_settings where key = 'affiliates';
  if list is null then
    raise exception 'Nothing changed: the affiliates list is missing (migration 147).';
  end if;
  if lower(h) = any (array(select lower(btrim(x, E' \t\r\n@')) from unnest(string_to_array(list, ',')) x)) then
    raise notice 'Ethan Cyrus (@%) is already an affiliate. Nothing changed.', h;
    return;
  end if;

  update public.server_settings
  set value = rtrim(list, ', ') || ',' || h, updated_at = now()
  where key = 'affiliates';
  raise notice 'Done: Ethan Cyrus (@%) is now an affiliate.', h;
end $$;

commit;

-- Check (shows each affiliate's handle):
--   select value from public.server_settings where key = 'affiliates';
