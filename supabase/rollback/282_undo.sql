-- Undo 282: codes in the Shop. It refuses while there is any paid order or payout, so no record of real money is lost;
-- to only switch codes off, use Settings > Admin > Shop codes instead (or the one line below).
--   update public.shop_code_settings set who = 'off';
begin;
lock table public.shop_orders in access exclusive mode;
do $$
begin
  if exists (select 1 from public.shop_orders where paid_at is not null or created_at > now() - interval '4 days') or exists (select 1 from public.shop_cut_payouts) then
    raise exception 'Not undone: there are paid orders or payouts on record, or someone may be paying right now (an order under 4 days old: Stripe can be that late telling us). Switch codes off instead.';
  end if;
end $$;
drop function if exists public.admin_shop_cut_paid(uuid, int, text);
drop function if exists public.admin_shop_placed(uuid, boolean);
drop function if exists public.admin_shop_save(text, int, int, int, int);
drop function if exists public.admin_shop();
drop function if exists public.shop_order_money(uuid, text, int, text);
drop function if exists public.shop_order_paid(uuid, text, boolean, int);
drop function if exists public.shop_order_start(uuid, text, text, text, boolean);
drop function if exists public.my_shop_sales();
drop function if exists public.shop_code_check(text);
drop function if exists public.shop_code_deal();
drop function if exists public.shop_cut_counts(uuid);
drop function if exists public.shop_code_find(uuid, text);
drop function if exists public.shop_codes_on(uuid);
drop table if exists public.shop_cut_payouts;
drop table if exists public.shop_orders;
drop table if exists public.shop_code_settings;
alter table public.merch_items drop column if exists sizes;
commit;
notify pgrst, 'reload schema';
