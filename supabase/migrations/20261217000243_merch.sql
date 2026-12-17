-- CourtSide · migration 20261217000243: the Merch page's list (Dec 17, owner:
-- "Can we make a merch section in our store" … "Can I like make it within my
-- app" … "Do A for now": our own Merch page, Buy opens the print partner's
-- checkout over the app).
--
-- NOT APPLIED. The lead applies it, through the owner's normal ship path for
-- database changes. Run it in the Supabase SQL editor as one piece. Safe to
-- run more than once. It adds one read-only function and changes no table and
-- no row: it does NOT add the list itself (step 2 below does, once the store
-- exists). Undo: drop function if exists public.merch_items();
--
-- Numbered 243: branches go up to 242. It needs only server_settings
-- (migration 35), so it can be renumbered to follow whatever goes live first.
--
-- In plain words:
--
--   1. The pieces live in the private server_settings shelf under 'merch', as
--      JSON text the owner (or Claude) types once the print partner's store
--      exists, so pieces, prices and links change without an app update. The
--      app reads that one row through merch_items() below, signed in, and
--      never the rest of the shelf (the Stripe secret sits on it too).
--   2. To fill it in (one row; price in US dollars; soon is optional):
--
--        insert into public.server_settings (key, value) values ('merch', '[
--          {"id": "hoodie-cream", "name": "Hoodie", "colour": "Cream", "price": 55,
--           "imageUrl": "https://…", "buyUrl": "https://…"},
--          {"id": "hoodie-green", "name": "Hoodie", "colour": "Green", "price": 55,
--           "imageUrl": "https://…", "buyUrl": "https://…", "soon": true}
--        ]') on conflict (key) do update set value = excluded.value, updated_at = now();
--
--      Items with the same name are one piece in two colours: its page offers
--      both. Links and pictures must be https. A piece for sale needs a price
--      and a buyUrl; a "soon" one shows "Coming soon" and no Buy.
--   3. No row, an empty list, or text that is not JSON: merch_items() answers
--      [] and the app shows no Merch row and no page. Who sees it at all is the
--      app's MERCH_FOR (src/features/merch/merch.ts): admins only for now.
--
--   To look:   select value from public.server_settings where key = 'merch';
--   To hide it again: delete from public.server_settings where key = 'merch';

create or replace function public.merch_items() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  raw text;
  list jsonb;
begin
  if auth.uid() is null then
    return '[]'::jsonb;
  end if;
  select value into raw from public.server_settings where key = 'merch';
  if raw is null or btrim(raw) = '' then
    return '[]'::jsonb;
  end if;
  begin
    list := raw::jsonb;
  exception when others then
    return '[]'::jsonb;
  end;
  if jsonb_typeof(list) = 'object' and jsonb_typeof(list -> 'items') = 'array' then
    list := list -> 'items';
  end if;
  if jsonb_typeof(list) <> 'array' then
    return '[]'::jsonb;
  end if;
  return list;
end;
$$;

revoke all on function public.merch_items() from public, anon;
grant execute on function public.merch_items() to authenticated;
