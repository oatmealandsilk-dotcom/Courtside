-- Undo 279: a hit can ask for 1 to 3 players again. Hits that ask for more are brought down to 3 first (a rule that only
-- skipped them would refuse every later change to them, someone deleting their account included). Whoever is in stays in;
-- such a hit simply reads as full. How many each asked for before is lost.
begin;
alter table public.hit_requests drop constraint if exists hit_requests_spots_check;
update public.hit_requests set spots = 3 where spots > 3;
alter table public.hit_requests add constraint hit_requests_spots_check check (spots between 1 and 3);
commit;
