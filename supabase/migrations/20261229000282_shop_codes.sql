-- 282: affiliates' codes work in the Shop (Dec 28, owner: "find a way so that people can use other people's affiliate
-- codes for a discount and if they do, then the affiliate will get a cut … build that out in the app first and then
-- I'll figure out the pricing").
--
-- In plain words: someone buying clothes types an affiliate's code (chen, or their @username), pays less, and that
-- affiliate earns a share of what was paid for the piece. Printful's own store page takes no codes from us and cannot
-- tell us which one was used, so an order with a code is paid on our own Stripe page (the shop-checkout function) and
-- kept here. Buying without a code still goes to Printful's page, exactly as before.
--
-- IT STARTS SWITCHED OFF, at 10% off for the buyer and 10% + $2 a piece for the affiliate (Dec 28), with no shipping
-- price. The owner changes any of them in Settings > Admin > Shop codes; with no shipping price it can't be switched on.
--
--   * merch_items.sizes: the sizes a piece can be ordered in with a code. Empty: no code on that piece.
--   * shop_code_settings: one row, the switch and the amounts.
--   * shop_orders: one row for each order with a code. No address and no card: those stay at Stripe.
--   * shop_cut_payouts: one row each time an affiliate's share is paid out by hand.
-- Nobody reads or writes the last three directly: only through the functions below, which check who is asking.
-- The amounts are copied onto each order as it starts, so changing them later never changes an old order.
--
-- All-or-nothing, safe to run twice. Undo: supabase/rollback/282_undo.sql. Needs 157, 147, 243 (all live).

begin;

do $$
begin
  if to_regclass('public.merch_items') is null or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.is_affiliate(uuid)') is null or to_regprocedure('public.invite_handle_from(text)') is null
     or to_regprocedure('public.is_blocked_between(uuid,uuid)') is null or to_regclass('public.affiliate_codes') is null then
    raise exception 'Migration 282 stopped before changing anything: something it needs is missing.';
  end if;
end $$;

-- ------------------------------------------------------------------ 1. tables
alter table public.merch_items add column if not exists sizes text[];
update public.merch_items set sizes = array['One size'] where sizes is null and name = 'Cap';

create table if not exists public.shop_code_settings (
  only_row         boolean primary key default true check (only_row),
  who              text not null default 'off' check (who in ('off', 'admins', 'everyone')),
  discount_percent int check (discount_percent between 1 and 50),
  cut_percent      int check (cut_percent between 0 and 50),
  -- Dollars on top of the percentage, for each piece sold (Dec 28, owner: "Increase everything by 2 dollars and give it to affiliates").
  cut_fixed_cents  int not null default 0 check (cut_fixed_cents between 0 and 1000),
  shipping_cents   int check (shipping_cents between 0 and 5000),
  updated_at       timestamptz not null default now(),
  check (who = 'off' or (discount_percent is not null and cut_percent is not null and shipping_cents is not null))
);
insert into public.shop_code_settings (only_row, discount_percent, cut_percent, cut_fixed_cents) values (true, 10, 10, 200) on conflict do nothing;

create table if not exists public.shop_orders (
  id                uuid primary key default gen_random_uuid(),
  buyer_id          uuid references public.profiles(id) on delete set null,
  affiliate_id      uuid references public.profiles(id) on delete set null,
  code              text not null,
  item_id           text not null,
  item_name         text not null,
  colour            text not null,
  size              text not null,
  list_cents        int not null check (list_cents > 0),
  discount_percent  int not null,
  price_cents       int not null check (price_cents >= 50 and price_cents <= list_cents),
  shipping_cents    int not null check (shipping_cents >= 0),
  cut_percent       int not null,
  cut_fixed_cents   int not null default 0,
  cut_cents         int not null check (cut_cents >= 0 and cut_cents <= price_cents),
  live              boolean not null default false,
  stripe_session_id text,
  payment_intent_id text,
  total_cents       int,
  created_at        timestamptz not null default now(),
  paid_at           timestamptz,
  placed_at         timestamptz,
  -- Everything given back so far; refunded_at once that covers the piece itself (the shipping may be kept).
  refunded_cents    int not null default 0,
  refunded_at       timestamptz,
  disputed_at       timestamptz
);
create index if not exists shop_orders_affiliate_idx on public.shop_orders (affiliate_id) where paid_at is not null;
create index if not exists shop_orders_paid_idx on public.shop_orders (paid_at desc) where paid_at is not null;
create index if not exists shop_orders_buyer_idx on public.shop_orders (buyer_id);
create index if not exists shop_orders_intent_idx on public.shop_orders (payment_intent_id);

create table if not exists public.shop_cut_payouts (
  id           uuid primary key default gen_random_uuid(),
  affiliate_id uuid references public.profiles(id) on delete set null,
  amount_cents int not null check (amount_cents > 0),
  paid_by      uuid references public.profiles(id) on delete set null,
  note         text,
  paid_at      timestamptz not null default now()
);
create index if not exists shop_cut_payouts_affiliate_idx on public.shop_cut_payouts (affiliate_id);

alter table public.shop_code_settings enable row level security;
alter table public.shop_orders enable row level security;
alter table public.shop_cut_payouts enable row level security;
revoke all on public.shop_code_settings, public.shop_orders, public.shop_cut_payouts from public, anon, authenticated;
grant select, insert, update, delete on public.shop_code_settings, public.shop_orders, public.shop_cut_payouts to service_role;

-- ------------------------------------------------------------------ 2. helpers (server only)
create or replace function public.shop_codes_on(u uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case s.who when 'everyone' then true
      when 'admins' then coalesce((select p.is_admin from public.profiles p where p.id = u), false) else false end
    from public.shop_code_settings s), false)
    and exists (select 1 from public.profiles p where p.id = u and p.suspended_at is null)
$$;

-- Whose code it is, for this buyer. Read as "Invited by?" reads it (a code, an @username, a link), but only an
-- affiliate's counts, and never your own. Someone blocked either way looks the same as no such code.
create or replace function public.shop_code_find(p_buyer uuid, p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  wanted text := public.invite_handle_from(left(coalesce(p_code, ''), 200));
  typed text := ltrim(lower(regexp_replace(left(coalesce(p_code, ''), 200), '\s', '', 'g')), '@');
  them public.profiles;
begin
  if p_buyer is null or not public.shop_codes_on(p_buyer) then return jsonb_build_object('error', 'off'); end if;
  select * into them from public.profiles where handle = wanted;
  if them.id is null or them.suspended_at is not null or not public.is_affiliate(them.id) then
    return jsonb_build_object('error', 'not-found');
  end if;
  if them.id = p_buyer then return jsonb_build_object('error', 'self'); end if;
  if public.is_blocked_between(p_buyer, them.id) then return jsonb_build_object('error', 'not-found'); end if;
  return jsonb_build_object('ok', true, 'id', them.id, 'name', them.name,
    'code', case when exists (select 1 from public.affiliate_codes where code = typed and user_id = them.id) then typed else them.handle end,
    'discountPercent', (select discount_percent from public.shop_code_settings));
end $$;

-- What one affiliate has made in the Shop: real money only (never Stripe's test mode), nothing refunded or disputed.
-- Part of the money given back: their share is of what is left. More paid out than earned (a refund after a payout)
-- is said as overCents, and comes off what they make next.
create or replace function public.shop_cut_counts(a uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with sold as (
    select count(*)::int as n, coalesce(sum(round(cut_cents * greatest(price_cents - refunded_cents, 0)::numeric / price_cents)), 0)::int as cents from public.shop_orders
     where affiliate_id = a and live and paid_at is not null and refunded_at is null and disputed_at is null
  ), paid as (
    select coalesce(sum(amount_cents), 0)::int as cents, max(paid_at) as last from public.shop_cut_payouts where affiliate_id = a
  )
  select jsonb_strip_nulls(jsonb_build_object('sold', sold.n, 'earnedCents', sold.cents, 'paidCents', paid.cents,
    'owedCents', greatest(sold.cents - paid.cents, 0), 'overCents', nullif(greatest(paid.cents - sold.cents, 0), 0), 'lastPaidAt', paid.last)) from sold, paid
$$;

-- ------------------------------------------------------------------ 3. what the app asks
-- Is there a box for a code in the Shop, for me?
create or replace function public.shop_code_deal()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.shop_codes_on(auth.uid())
    then (select jsonb_build_object('on', true, 'discountPercent', discount_percent, 'shippingCents', shipping_cents) from public.shop_code_settings)
    else jsonb_build_object('on', false) end
$$;

create or replace function public.shop_code_check(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.shop_code_find(auth.uid(), p_code) - 'id'
$$;

-- An affiliate's own Shop sales. Never who bought. Null: not an affiliate, or codes are off and nothing was ever sold.
create or replace function public.my_shop_sales()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c jsonb;
begin
  if me is null or not public.is_affiliate(me) then return null; end if;
  c := public.shop_cut_counts(me);
  if not public.shop_codes_on(me) and (c->>'sold')::int = 0 and (c->>'paidCents')::int = 0 then return null; end if;
  return c || jsonb_build_object('on', public.shop_codes_on(me))
    || (select jsonb_strip_nulls(jsonb_build_object('discountPercent', discount_percent, 'cutPercent', cut_percent, 'cutFixedCents', cut_fixed_cents)) from public.shop_code_settings);
end $$;

-- ------------------------------------------------------------------ 4. the checkout (the server's own key only)
-- Prices an order and files it unpaid. The app sends only the piece, the size and the code, never a price.
create or replace function public.shop_order_start(p_buyer uuid, p_item text, p_size text, p_code text, p_live boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  s public.shop_code_settings;
  m public.merch_items;
  who jsonb := public.shop_code_find(p_buyer, p_code);
  list int;
  price int;
  o public.shop_orders;
begin
  if who ? 'error' then return who; end if;
  select * into s from public.shop_code_settings;
  select * into m from public.merch_items where id = p_item;
  if m.id is null or m.soon or m.price is null then return jsonb_build_object('error', 'gone'); end if;
  if p_size is null or not coalesce(p_size = any (m.sizes), false) then return jsonb_build_object('error', 'size'); end if;
  list := round(m.price * 100)::int;
  price := list - round(list * s.discount_percent / 100.0)::int;
  if price < 50 then return jsonb_build_object('error', 'gone'); end if;
  insert into public.shop_orders (buyer_id, affiliate_id, code, item_id, item_name, colour, size, list_cents, discount_percent,
                                  price_cents, shipping_cents, cut_percent, cut_fixed_cents, cut_cents, live)
  values (p_buyer, (who->>'id')::uuid, who->>'code', m.id, m.name, m.colour, p_size, list, s.discount_percent,
          price, s.shipping_cents, s.cut_percent, s.cut_fixed_cents,
          least(price, round(price * s.cut_percent / 100.0)::int + s.cut_fixed_cents), coalesce(p_live, false))
  returning * into o;
  return jsonb_build_object('id', o.id, 'name', o.item_name, 'colour', o.colour, 'size', o.size, 'code', o.code,
    'discountPercent', o.discount_percent, 'priceCents', o.price_cents, 'shippingCents', o.shipping_cents, 'imageUrl', m.image_url);
end $$;

-- Paid (Stripe's message and the way back can both say so): only the first one counts.
create or replace function public.shop_order_paid(p_order uuid, p_intent text, p_live boolean, p_total int)
returns text language plpgsql volatile security definer set search_path = public as $$
begin
  update public.shop_orders set paid_at = now(), payment_intent_id = p_intent, total_cents = p_total
   where id = p_order and paid_at is null and live = p_live;
  if found then return 'paid'; end if;
  return case when exists (select 1 from public.shop_orders where id = p_order and live = p_live) then 'already' else 'missing' end;
end $$;

-- Money given back (p_refunded: all of it so far) or argued over with a bank (p_dispute: open, won or lost). Found by the
-- order's own id when Stripe carries it, so a refund that lands before "paid" still counts; else by the payment.
create or replace function public.shop_order_money(p_order uuid, p_intent text, p_refunded int, p_dispute text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  update public.shop_orders set
      refunded_cents = greatest(refunded_cents, coalesce(p_refunded, 0)),
      refunded_at = case when refunded_at is null and (p_dispute = 'lost' or coalesce(p_refunded, 0) >= price_cents) then now() else refunded_at end,
      disputed_at = case p_dispute when 'open' then coalesce(disputed_at, now()) when 'won' then null else disputed_at end
   where (p_order is not null and id = p_order) or (p_order is null and p_intent is not null and payment_intent_id = p_intent);
  return found;
end $$;

-- ------------------------------------------------------------------ 5. the admin page
create or replace function public.admin_shop()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'admins only'; end if;
  return jsonb_build_object(
    'settings', (select jsonb_build_object('who', who, 'discountPercent', discount_percent, 'cutPercent', cut_percent, 'cutFixedCents', cut_fixed_cents, 'shippingCents', shipping_cents)
                   from public.shop_code_settings),
    'orders', (select coalesce(jsonb_agg(x.j order by x.waiting desc, x.paid_at desc), '[]'::jsonb) from (
        select o.paid_at, (o.placed_at is null and o.refunded_at is null) as waiting,
               jsonb_strip_nulls(jsonb_build_object('id', o.id, 'item', o.item_name, 'colour', o.colour, 'size', o.size, 'code', o.code,
                 'listCents', o.list_cents, 'priceCents', o.price_cents, 'shippingCents', o.shipping_cents, 'totalCents', o.total_cents,
                 'cutCents', case when o.refunded_at is not null then 0 else round(o.cut_cents * greatest(o.price_cents - o.refunded_cents, 0)::numeric / o.price_cents)::int end, 'live', o.live, 'paymentIntent', o.payment_intent_id, 'paidAt', o.paid_at,
                 'placedAt', o.placed_at, 'refundedAt', o.refunded_at, 'refundedCents', nullif(o.refunded_cents, 0), 'disputedAt', o.disputed_at,
                 'buyer', b.handle, 'affiliate', a.handle)) as j
          from public.shop_orders o
          left join public.profiles b on b.id = o.buyer_id
          left join public.profiles a on a.id = o.affiliate_id
         where o.paid_at is not null
         order by (o.placed_at is null and o.refunded_at is null) desc, o.paid_at desc limit 200) x),
    'affiliates', (select coalesce(jsonb_agg(y.j order by (y.j->>'owedCents')::int desc, y.j->>'handle'), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'handle', p.handle, 'name', p.name) || public.shop_cut_counts(p.id) as j
          from public.profiles p
         where p.id in (select affiliate_id from public.shop_orders where paid_at is not null and live
                        union select affiliate_id from public.shop_cut_payouts)) y));
end $$;

create or replace function public.admin_shop_save(p_who text, p_discount int, p_cut int, p_fixed int, p_shipping int)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'admins only'; end if;
  if p_who is null or p_who not in ('off', 'admins', 'everyone') then raise exception 'who must be off, admins or everyone'; end if;
  if p_who <> 'off' and (p_discount is null or p_cut is null or p_shipping is null) then raise exception 'set all three amounts first'; end if;
  if p_who <> 'off' and not exists (select 1 from public.merch_items where cardinality(sizes) > 0) then raise exception 'no piece has sizes yet'; end if;
  update public.shop_code_settings set who = p_who, discount_percent = p_discount, cut_percent = p_cut, cut_fixed_cents = coalesce(p_fixed, 0), shipping_cents = p_shipping, updated_at = now()
   where only_row;
end $$;

-- "I ordered this one at Printful" (and back, for a slip).
create or replace function public.admin_shop_placed(p_order uuid, p_placed boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'admins only'; end if;
  update public.shop_orders set placed_at = case when p_placed then coalesce(placed_at, now()) end
   where id = p_order and paid_at is not null;
  if not found then raise exception 'no such order'; end if;
end $$;

create or replace function public.admin_shop_cut_paid(p_affiliate uuid, p_cents int, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  owed int;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'admins only'; end if;
  if p_affiliate is null or p_cents is null or p_cents < 1 then raise exception 'nothing to pay'; end if;
  perform pg_advisory_xact_lock(hashtext('shop_cut_payout:' || p_affiliate::text));
  owed := (public.shop_cut_counts(p_affiliate)->>'owedCents')::int;
  if p_cents > owed then raise exception 'only % cents owed', owed; end if;
  insert into public.shop_cut_payouts (affiliate_id, amount_cents, paid_by, note)
  values (p_affiliate, p_cents, auth.uid(), nullif(left(btrim(coalesce(p_note, '')), 500), ''));
  return public.shop_cut_counts(p_affiliate);
end $$;

-- ------------------------------------------------------------------ 6. who may call what
revoke all on function public.shop_codes_on(uuid), public.shop_code_find(uuid, text), public.shop_cut_counts(uuid),
  public.shop_order_start(uuid, text, text, text, boolean), public.shop_order_paid(uuid, text, boolean, int),
  public.shop_order_money(uuid, text, int, text), public.shop_code_deal(), public.shop_code_check(text), public.my_shop_sales(),
  public.admin_shop(), public.admin_shop_save(text, int, int, int, int), public.admin_shop_placed(uuid, boolean),
  public.admin_shop_cut_paid(uuid, int, text) from public, anon, authenticated;
grant execute on function public.shop_code_deal(), public.shop_code_check(text), public.my_shop_sales(),
  public.admin_shop(), public.admin_shop_save(text, int, int, int, int), public.admin_shop_placed(uuid, boolean),
  public.admin_shop_cut_paid(uuid, int, text) to authenticated;
grant execute on function public.shop_codes_on(uuid), public.shop_order_start(uuid, text, text, text, boolean),
  public.shop_order_paid(uuid, text, boolean, int), public.shop_order_money(uuid, text, int, text) to service_role;

do $$
begin
  if has_table_privilege('authenticated', 'public.shop_orders', 'select') or has_table_privilege('anon', 'public.shop_orders', 'select')
     or has_table_privilege('authenticated', 'public.shop_code_settings', 'update') or has_table_privilege('authenticated', 'public.shop_cut_payouts', 'insert')
     or has_function_privilege('authenticated', 'public.shop_order_start(uuid, text, text, text, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.shop_order_paid(uuid, text, boolean, int)', 'execute')
     or has_function_privilege('authenticated', 'public.shop_order_money(uuid, text, int, text)', 'execute')
     or has_function_privilege('authenticated', 'public.shop_cut_counts(uuid)', 'execute')
     or has_function_privilege('anon', 'public.shop_code_check(text)', 'execute')
     or has_function_privilege('anon', 'public.admin_shop()', 'execute') then
    raise exception 'Migration 282 stopped: who may use what is not as it should be. Nothing was changed.';
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
