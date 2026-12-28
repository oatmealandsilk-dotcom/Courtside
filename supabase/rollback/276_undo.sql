-- CourtSide · undo for migration 276 (edit_hit). Hits already changed stay as they are now. Take the app version with
-- "Edit" off first: without edit_hit it says the change didn't go through. The phone alert's words for 'hit-changed'
-- are left in: with nothing filing that note, they are never used.
begin;
drop function if exists public.edit_hit(uuid, jsonb);
commit;
notify pgrst, 'reload schema';
