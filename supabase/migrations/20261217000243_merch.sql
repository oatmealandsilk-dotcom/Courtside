-- CourtSide · migration 20261217000243: the Shop's list (Dec 17, owner:
-- "Can we make a merch section in our store" … "Can I like make it within my
-- app" … "Do A for now"; Dec 18: "Put the shop in the app"). Our own Shop
-- page in the app; Buy opens the print partner's (Printful's) checkout over
-- the app. No cart and no payment of ours.
--
-- Run it in the Supabase SQL editor as one piece. It is all-or-nothing, and
-- safe to run more than once: a second run adds nothing and changes no row
-- that is already there (so a price or link changed by hand stays changed).
-- Undo: supabase/rollback/243_undo.sql.
--
-- What it adds:
--
--   * public.merch_items: one row per piece and colour (a spreadsheet tab of
--     the Shop). Rows with the same name are one piece in two colours: its
--     page offers both. The app shows the rows in `sort` order.
--   * Who may do what: anyone signed in reads it; only admins
--     (profiles.is_admin, through public.is_admin()) add, change or remove
--     rows. Signed-out visitors read nothing.
--   * The nine pieces in the live store (https://courtside.printful.me) as
--     they are on Dec 18, at the owner's prices.
--
-- Everyday changes, one line each (keep the quotes):
--
--   A new link or picture for the cream cap:
--     update public.merch_items set buy_url = 'https://courtside.printful.me/product/<slug>', image_url = '<picture address>' where id = 'cap-cream';
--   A new price:          update public.merch_items set price = 70 where id = 'hoodie-green';
--   "Coming soon":        update public.merch_items set soon = true where id = 'cap-cream';
--   Take a piece out:     delete from public.merch_items where id = 'joggers-green';
--   To look:              select * from public.merch_items order by sort;
--
-- Needs migration 35's is_admin() (live).

begin;

-- ------------------------------------------------------------------ 0. check
do $$
begin
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'Migration 243 stopped before changing anything: public.is_admin() is missing.';
  end if;
  if to_regclass('public.merch_items') is not null
     and coalesce(obj_description(to_regclass('public.merch_items'), 'pg_class'), '') not like 'merch_243%' then
    raise exception 'Migration 243 stopped before changing anything: public.merch_items already exists and is not this file''s.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. the table
create table if not exists public.merch_items (
  id         text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  colour     text not null check (char_length(btrim(colour)) between 1 and 30),
  price      numeric(8,2) check (price is null or (price >= 0 and price < 10000)),
  image_url  text check (image_url is null or (image_url ~ '^https://[^\s/]+\.\S+$' and char_length(image_url) <= 2000)),
  buy_url    text check (buy_url is null or (buy_url ~ '^https://[^\s/]+\.\S+$' and char_length(buy_url) <= 2000)),
  soon       boolean not null default false,
  sort       integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint merch_items_for_sale check (soon or (price is not null and buy_url is not null))
);
comment on table public.merch_items is
  'merch_243: the Shop''s pieces, one row per piece and colour. Read by anyone signed in; only admins change it.';

create or replace function public.merch_items_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists merch_items_touch on public.merch_items;
create trigger merch_items_touch before update on public.merch_items
  for each row execute function public.merch_items_touch();

-- ------------------------------------------------------------------ 2. who may do what
alter table public.merch_items enable row level security;
revoke all on public.merch_items from public, anon, authenticated;
grant select, insert, update, delete on public.merch_items to authenticated;

drop policy if exists merch_items_read on public.merch_items;
create policy merch_items_read on public.merch_items
  for select to authenticated using (true);
drop policy if exists merch_items_admin_insert on public.merch_items;
create policy merch_items_admin_insert on public.merch_items
  for insert to authenticated with check (public.is_admin());
drop policy if exists merch_items_admin_update on public.merch_items;
create policy merch_items_admin_update on public.merch_items
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists merch_items_admin_delete on public.merch_items;
create policy merch_items_admin_delete on public.merch_items
  for delete to authenticated using (public.is_admin());

-- ------------------------------------------------------------------ 3. the live store, Dec 18
insert into public.merch_items (id, name, colour, price, image_url, buy_url, sort) values
  ('tee-cream',        'Tee',             'Cream', 38, 'https://cdn.printful.me/t/quick-stores/products/112848-1592-6b25369ddd582',   'https://courtside.printful.me/product/courtside-tee-cream',                      10),
  ('tee-green',        'Tee',             'Green', 38, 'https://cdn.printful.me/t/quick-stores/products/112848-1592-6b253707420ac',   'https://courtside.printful.me/product/courtside-tee-green',                      20),
  ('hoodie-cream',     'Hoodie',          'Cream', 67, 'https://cdn.printful.me/t/quick-stores/products/112848-892-6b24c7784cf0c',    'https://courtside.printful.me/product/courtside-hoodie-cream',                   30),
  ('hoodie-green',     'Hoodie',          'Green', 67, 'https://cdn.printful.me/t/quick-stores/products/112848-892-6b24beabb5de9',    'https://courtside.printful.me/product/courtside-hoodie-green',                   40),
  ('sweatpants-cream', 'Sweatpants',      'Cream', 62, 'https://cdn.printful.me/t/quick-stores/products/19254081-895-6b2534cc61e4a',  'https://courtside.printful.me/product/courtside-sweatpants-cream-6b2534cc8b0c1', 50),
  ('joggers-green',    'Joggers',         'Green', 62, 'https://cdn.printful.me/t/quick-stores/products/19254081-400-6b24c25a23dd2',  'https://courtside.printful.me/product/courtside-joggers-green',                  60),
  ('cap-cream',        'Cap',             'Cream', 29, 'https://cdn.printful.me/t/quick-stores/products/19254081-1686-6b256608e97ba', 'https://courtside.printful.me/product/courtside-cap-cream-6b25660919674',      70),
  ('cap-green',        'Cap',             'Green', 29, 'https://cdn.printful.me/t/quick-stores/products/112848-206-6b24c6c9909fb',    'https://courtside.printful.me/product/courtside-cap-green',                      80),
  ('performance-tee',  'Performance Tee', 'Cream', 48, 'https://cdn.printful.me/t/quick-stores/products/19254081-328-6b24a77264f57',  'https://courtside.printful.me/product/courtside-performance-tee',                90)
on conflict (id) do nothing;

-- ------------------------------------------------------------------ 4. check
do $$
begin
  if (select count(*) from public.merch_items) < 1 then
    raise exception 'Migration 243 check failed: the Shop has no pieces.';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.merch_items'::regclass) then
    raise exception 'Migration 243 check failed: row security is off on merch_items.';
  end if;
  if has_table_privilege('anon', 'public.merch_items', 'select') then
    raise exception 'Migration 243 check failed: signed-out visitors could read merch_items.';
  end if;
end $$;

commit;
