-- The Shop's prices up $2 (Dec 28, owner: "Increase everything by 2 dollars and give it to affiliates").
-- Run it only right after the same prices are changed at Printful: Buy without a code opens Printful's own page, which
-- charges Printful's price. Safe to run twice: each line changes a price only while it is still the old one.
begin;
update public.merch_items m set price = v.new
  from (values ('Tee', 38, 40), ('Hoodie', 67, 69), ('Sweatpants', 62, 64), ('Joggers', 62, 64), ('Cap', 29, 31), ('Performance Tee', 48, 50)) as v (name, old, new)
 where m.name = v.name and m.price = v.old;
commit;
select id, name, colour, price from public.merch_items order by sort;
