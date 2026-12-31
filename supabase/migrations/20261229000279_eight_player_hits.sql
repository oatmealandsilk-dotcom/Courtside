-- CourtSide · migration 279: a hit can need up to 7 more players, so 8 in all (Dec 28, owner: "up to 8", "So 8 total").
--
-- NOT APPLIED: needs the owner's OK. Run it in the Supabase SQL editor as one piece. Safe to run more than once.
-- Undo: supabase/rollback/279_undo.sql. Needs 43.
--
-- In plain words: the database refused any hit that asked for more than 3 players. Now it takes 1 to 7. Nothing else
-- changes: who can see, join or invite is as before, and a hit still fills up at the number it asks for.
begin;

-- Every hit there is asks for 1 to 3, so the wider rule has nothing to refuse.
alter table public.hit_requests drop constraint if exists hit_requests_spots_check;
alter table public.hit_requests add constraint hit_requests_spots_check check (spots between 1 and 7);

commit;

-- Afterwards, read-only check: expect exactly one row, saying 1 and 7:
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'public.hit_requests'::regclass and contype = 'c' and pg_get_constraintdef(oid) ~ '\mspots\M';
