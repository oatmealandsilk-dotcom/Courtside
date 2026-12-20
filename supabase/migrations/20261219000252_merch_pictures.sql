-- CourtSide · migration 20261219000252: every picture of a Shop piece (Dec 19,
-- owner: "Should be able to see front of sweatshirt design"). The hoodie's
-- main picture in the print partner's store is now its back print, and the
-- app showed one picture a piece, so its front could not be seen. Now a
-- piece's page swipes through all its pictures, front first, the way the
-- store's own page shows them.
--
-- Run it in the Supabase SQL editor as one piece, after 243. It is
-- all-or-nothing, and safe to run more than once: a second run changes no
-- piece whose pictures are already there (so a list changed by hand stays).
-- Undo: supabase/rollback/252_undo.sql.
--
-- What it adds:
--
--   * public.merch_items.image_urls: a piece's pictures in order (front, back,
--     then the sides), each an https address. Empty, and its page shows
--     image_url alone, as before. The Shop's grid still shows image_url.
--   * The pictures of the seven pieces in the live store
--     (https://courtside.printful.me) as they are on Dec 19. The cream cap and
--     the green joggers are no longer in that store, so they get none.
--
-- Everyday changes, one line each (keep the quotes):
--
--   New pictures for the green hoodie, front first:
--     update public.merch_items set image_urls = array['<front address>', '<back address>'] where id = 'hoodie-green';
--   Back to its one picture:  update public.merch_items set image_urls = null where id = 'hoodie-green';
--   To look:                  select id, image_url, image_urls from public.merch_items order by sort;
--
-- Changes no row's name, price, link or main picture, and nothing else.

begin;

-- ------------------------------------------------------------------ 0. check
do $$
begin
  if to_regclass('public.merch_items') is null then
    raise exception 'Migration 252 stopped before changing anything: public.merch_items is missing (run 243 first).';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the column
-- Every address https, at most 12 of them (the app shows 12 at most).
create or replace function public.merch_pictures_ok(urls text[]) returns boolean
language sql immutable set search_path = public as $$
  select urls is null or (
    cardinality(urls) between 1 and 12
    and not exists (
      select 1 from unnest(urls) u
      where u is null or not (u ~ '^https://[^\s/]+\.\S+$') or char_length(u) > 2000
    )
  )
$$;

alter table public.merch_items add column if not exists image_urls text[];
alter table public.merch_items drop constraint if exists merch_items_pictures_ok;
alter table public.merch_items add constraint merch_items_pictures_ok check (public.merch_pictures_ok(image_urls));
comment on column public.merch_items.image_urls is
  'merch_252: the piece''s pictures in order (front, back, sides), swiped through on its page. Null: image_url alone.';

-- ------------------------------------------------------------------ 2. the live store, Dec 19
update public.merch_items set image_urls = array[
      'https://cdn.printful.me/t/quick-stores/variants/212255546b25369f1140b',
      'https://cdn.printful.me/t/quick-stores/variants/212255546b25369f32427'
    ]
  where id = 'tee-cream' and image_urls is null;
update public.merch_items set image_urls = array[
      'https://cdn.printful.me/t/quick-stores/variants/212255696b253707df113',
      'https://cdn.printful.me/t/quick-stores/variants/212255696b2537080982b'
    ]
  where id = 'tee-green' and image_urls is null;
update public.merch_items set image_urls = array[
      'https://cdn.printful.me/t/quick-stores/variants/212257416b261b7663a8e',
      'https://cdn.printful.me/t/quick-stores/variants/212257416b261b768b626',
      'https://cdn.printful.me/t/quick-stores/variants/212257416b261b76a5d63',
      'https://cdn.printful.me/t/quick-stores/variants/212257416b261b76bc415'
    ]
  where id = 'hoodie-cream' and image_urls is null;
update public.merch_items set image_urls = array[
      'https://cdn.printful.me/t/quick-stores/variants/212258396b261bc42785a',
      'https://cdn.printful.me/t/quick-stores/variants/212258396b261bc44999f',
      'https://cdn.printful.me/t/quick-stores/variants/212258396b261bc45fdce',
      'https://cdn.printful.me/t/quick-stores/variants/212258396b261bc475c92'
    ]
  where id = 'hoodie-green' and image_urls is null;
update public.merch_items set image_urls = array[
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce2b2cd',
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce4bad5',
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce6346b',
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce7a9fd',
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce90ff2',
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534cea5d00',
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534cebc98e',
      'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ced29e2'
    ]
  where id = 'sweatpants-cream' and image_urls is null;
update public.merch_items set image_urls = array[
      'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2daa539',
      'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2dcfa06',
      'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2deaa22',
      'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2e0d64b',
      'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2e28464',
      'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2e47a4e'
    ]
  where id = 'cap-green' and image_urls is null;
update public.merch_items set image_urls = array[
      'https://cdn.printful.me/t/quick-stores/variants/212259936b24a7743fab7',
      'https://cdn.printful.me/t/quick-stores/variants/212259936b24a774563ca'
    ]
  where id = 'performance-tee' and image_urls is null;

-- ------------------------------------------------------------------ 3. check
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'merch_items' and column_name = 'image_urls'
  ) then
    raise exception 'Migration 252 check failed: merch_items has no image_urls.';
  end if;
  if exists (select 1 from public.merch_items where id = 'hoodie-cream')
     and (select image_urls from public.merch_items where id = 'hoodie-cream') is null then
    raise exception 'Migration 252 check failed: the cream hoodie has no pictures.';
  end if;
end $$;

commit;
