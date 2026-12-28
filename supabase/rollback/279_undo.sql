-- Undo 279: a new hit can ask for 1 to 3 players again. Hits already up that ask for more stay as they are until they
-- are next changed ("not valid": the rule is for new and changed rows). So someone joining one of those would be
-- refused: call them off, or wait for them to be played, before running this.
-- select count(*) from public.hit_requests where spots > 3 and starts_at > now() and not cancelled;
begin;
alter table public.hit_requests drop constraint if exists hit_requests_spots_check;
alter table public.hit_requests add constraint hit_requests_spots_check check (spots between 1 and 3) not valid;
commit;
