-- CourtSide · undo for migration 20261217000243_merch (243).
--
-- NOT A MIGRATION (it lives outside supabase/migrations on purpose). Run it in
-- the Supabase SQL editor as one piece only to take 243 back out.
-- All-or-nothing; safe to run more than once.
--
-- It removes the Shop's list (public.merch_items, its rows and its trigger
-- function) and changes nothing else. The app copes: with no table it shows no
-- Shop row in the ☰ menu and no Shop page. To hide the Shop but keep the list,
-- don't run this; instead: delete from public.merch_items; (or flip MERCH_FOR in
-- src/features/merch/merch.ts back to 'admins').

begin;

drop table if exists public.merch_items;
drop function if exists public.merch_items_touch();

commit;
