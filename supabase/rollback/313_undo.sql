-- Undo 313: a confirmed phone number finds its player whatever their age, as before. Safe to run more than once.
begin;
set local lock_timeout = '5s';
do $$
declare body text := pg_get_functiondef('public.match_contacts(text[], text[])'::regprocedure);
begin
  if position(' and public.known_adult(u.id)' in body) > 0 then execute replace(body, ' and public.known_adult(u.id)', ''); end if;
end $$;
commit;
