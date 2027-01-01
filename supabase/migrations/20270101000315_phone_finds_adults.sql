-- CourtSide · migration 315: a linked phone number only finds someone known to be 18 or over.
--
-- Linking a number is offered only to adults (app/link-phone), and is off until texting codes are switched on
-- (src/lib/phoneLinking). This holds the same line on the server, before that switch: match_contacts leaves out a number
-- whose player is not known to be an adult. Matching by email, the limits and what comes back are as they were (97).
--
-- Changes the function as it is live, by one line, and stops if it is not what is expected. Safe to run more than once.
begin;
set local lock_timeout = '5s';
do $$
declare
  body text := pg_get_functiondef('public.match_contacts(text[], text[])'::regprocedure);
  was constant text := 'where u.phone_confirmed_at is not null';
  now_ constant text := 'where u.phone_confirmed_at is not null and public.known_adult(u.id)';
begin
  if position(now_ in body) > 0 then return; end if;
  if (length(body) - length(replace(body, was, ''))) / length(was) <> 1 then raise exception 'match_contacts is not as expected: nothing changed'; end if;
  execute replace(body, was, now_);
end $$;
commit;

-- Check (expect true):
--   select position('known_adult' in pg_get_functiondef('public.match_contacts(text[], text[])'::regprocedure)) > 0;
