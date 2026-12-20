-- CourtSide · undo for migration 20261219000252_merch_pictures (252).
--
-- NOT A MIGRATION (it lives outside supabase/migrations on purpose). Run it in
-- the Supabase SQL editor as one piece only to take 252 back out.
-- All-or-nothing; safe to run more than once.
--
-- It removes every piece's list of pictures (merch_items.image_urls) and
-- changes nothing else. The app copes: each piece's page shows its one main
-- picture again, as before 252.

begin;

alter table if exists public.merch_items drop constraint if exists merch_items_pictures_ok;
alter table if exists public.merch_items drop column if exists image_urls;
drop function if exists public.merch_pictures_ok(text[]);

commit;
