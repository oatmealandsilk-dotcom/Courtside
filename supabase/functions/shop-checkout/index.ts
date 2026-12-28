// CourtSide Shop, paid with an affiliate's code — a Supabase Edge Function.
//
// Printful's own store page cannot take our codes, so an order with one is
// paid here, on Stripe's page, to CourtSide's own Stripe account. The
// database works out every price (shop_order_start, migration 282); the app
// only says which piece, which size and which code. The address is typed on
// Stripe's page and stays there. The order is then placed at Printful by
// hand from Settings > Admin > Shop codes.
//   checkout — price an order and return Stripe's pay page
//   confirm  — ask Stripe whether it was paid
// And GET /return: where Stripe sends the browser after paying.
//
// While the key is a test key (sk_test_…), only admins can use it, as with coach payments.
//
// Deploy:   npx supabase functions deploy shop-checkout --no-verify-jwt
//           npx supabase functions deploy stripe-webhook --no-verify-jwt   (it hears about paid Shop orders too)
// Secrets:  STRIPE_SECRET_KEY (shared with coach payments);
//           optional SHOP_STRIPE_TAX=1 once Stripe Tax is set up, to add sales tax at checkout.
import { admin, LIVE, STRIPE_KEY, stripe, SUPABASE_URL } from '../_shared/coaching.ts';
import { takeRate } from '../_shared/rateLimit.ts';
import { markShopPaid } from '../_shared/shop.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const SELF = `${SUPABASE_URL}/functions/v1/shop-checkout`;
const TAX = Deno.env.get('SHOP_STRIPE_TAX') === '1';
const HOME = 'courtside://shop';
/** The only places a browser is ever sent back to: the app or the web app. Expo Go and localhost only while ALLOW_DEV_RETURN is set. */
const DEV_RETURN = Deno.env.get('ALLOW_DEV_RETURN') === '1';
const safeBack = (back: unknown) => {
  if (typeof back !== 'string') return HOME;
  if (/^(courtside:\/\/|https:\/\/app\.courtsidebase\.com\/)/.test(back)) return back;
  if (DEV_RETURN && /^(exps?:\/\/[a-z0-9-]+\.exp\.direct\/|exps?:\/\/(localhost|\d{1,3}(\.\d{1,3}){3}):\d+\/|http:\/\/localhost:\d+\/)/.test(back)) return back;
  return HOME;
};
const withQuery = (base: string, q: Record<string, string>) => `${base}${base.includes('?') ? '&' : '?'}${new URLSearchParams(q)}`;

class Plain extends Error { constructor(message: string, public status = 400) { super(message); } }
const REFUSED: Record<string, string> = {
  off: 'Codes are not on right now.',
  'not-found': 'That code didn’t work. Check the spelling.',
  self: 'You can’t use your own code.',
  size: 'Pick a size first.',
  gone: 'That piece is not for sale right now.',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);

  if (req.method === 'GET' && url.pathname.endsWith('/return')) {
    const q: Record<string, string> = {};
    for (const k of ['order', 'cancelled']) { const v = url.searchParams.get(k); if (v) q[k] = v; }
    return Response.redirect(withQuery(safeBack(url.searchParams.get('back')), q), 302);
  }
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const bearer = req.headers.get('authorization')?.replace(/^Bearer /i, '');
    const user = bearer ? (await admin.auth.getUser(bearer)).data.user : null;
    if (!user) return json({ error: 'Sign in first.' }, 401);
    if (!STRIPE_KEY) throw new Plain('Codes are not on right now.', 503);
    if (!LIVE) {
      const { data } = await admin.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
      if (!data?.is_admin) throw new Plain('Codes are not on right now.', 503);
    }

    if (body.mode === 'checkout') {
      if (!(await takeRate(admin, 'shop-checkout', user.id, 20, 3600))) throw new Plain('That’s a lot of tries. Wait a little and try again.', 429);
      const { data: order, error } = await admin.rpc('shop_order_start', {
        p_buyer: user.id, p_item: String(body.itemId ?? ''), p_size: String(body.size ?? ''), p_code: String(body.code ?? ''), p_live: LIVE,
      });
      if (error) throw new Error(error.message);
      if (order.error) throw new Plain(REFUSED[order.error] ?? REFUSED.off);
      const back = safeBack(body.back);
      const words = `${order.name}, ${order.colour}${order.size === 'One size' ? '' : `, ${order.size}`}`;
      let session;
      try {
        session = await stripe.checkout.sessions.create({
          mode: 'payment',
          payment_method_types: ['card'],
          line_items: [{
            quantity: 1,
            price_data: {
              currency: 'usd', unit_amount: order.priceCents,
              ...(TAX ? { tax_behavior: 'exclusive' as const } : {}),
              product_data: {
                name: `CourtSide ${words}`, description: `${order.discountPercent}% off with code ${order.code}`,
                ...(typeof order.imageUrl === 'string' && order.imageUrl ? { images: [order.imageUrl] } : {}),
              },
            },
          }],
          shipping_address_collection: { allowed_countries: ['US'] },
          shipping_options: [{
            shipping_rate_data: {
              type: 'fixed_amount', display_name: order.shippingCents ? 'Shipping' : 'Free shipping', fixed_amount: { amount: order.shippingCents, currency: 'usd' },
              ...(TAX ? { tax_behavior: 'exclusive' as const } : {}),
            },
          }],
          ...(TAX ? { automatic_tax: { enabled: true } } : {}),
          payment_intent_data: {
            metadata: { shop_order_id: order.id },
            // What the owner reads in Stripe when placing it at Printful.
            description: `Shop · ${words} · code ${order.code}`,
            receipt_email: user.email ?? undefined,
          },
          metadata: { shop_order_id: order.id },
          client_reference_id: order.id,
          customer_email: user.email ?? undefined,
          custom_text: { submit: { message: 'Made to order. Questions or problems: support@courtsidebase.com.' } },
          success_url: withQuery(`${SELF}/return`, { back, order: order.id }),
          cancel_url: withQuery(`${SELF}/return`, { back, order: order.id, cancelled: '1' }),
          expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
        });
      } catch (e) {
        await admin.from('shop_orders').delete().eq('id', order.id).is('paid_at', null);
        throw e;
      }
      const { error: kept } = await admin.from('shop_orders').update({ stripe_session_id: session.id }).eq('id', order.id);
      if (kept) throw new Error(kept.message);
      return json({ url: session.url, orderId: order.id });
    }

    if (body.mode === 'confirm') {
      const id = String(body.orderId ?? '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Plain('No such order.', 404);
      const { data: order, error } = await admin.from('shop_orders').select('id, buyer_id, paid_at, live, stripe_session_id').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!order || order.buyer_id !== user.id) throw new Plain('No such order.', 404);
      if (order.paid_at) return json({ paid: true });
      if (!order.stripe_session_id || order.live !== LIVE) return json({ paid: false });
      const session = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
      if (session.payment_status !== 'paid') return json({ paid: false });
      return json({ paid: (await markShopPaid(session)) !== 'missing' });
    }
    return json({ error: 'Unknown request.' }, 400);
  } catch (err) {
    if (err instanceof Plain) return json({ error: err.message }, err.status);
    console.error('[shop-checkout]', err);
    return json({ error: 'Payments are unavailable right now. Try again in a minute.' }, 500);
  }
});
