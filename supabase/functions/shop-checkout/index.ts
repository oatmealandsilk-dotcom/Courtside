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
//   admin-status — (admin) is Stripe ready: real money or test, and are its messages reaching us?
// And GET /return: where Stripe sends the browser after paying.
//
// While the key is a test key (sk_test_…), only admins can use it, as with coach payments.
//
// Deploy, in this order (stripe-webhook must know Shop orders before anyone can pay for one):
//           npx supabase functions deploy stripe-webhook --no-verify-jwt
//           npx supabase functions deploy shop-checkout --no-verify-jwt
// Secrets:  STRIPE_SECRET_KEY (shared with coach payments);
//           optional SHOP_STRIPE_TAX=1 once Stripe Tax is set up, to add sales tax at checkout.
import { admin, LIVE, STRIPE_KEY, stripe, SUPABASE_URL, webhookSecret } from '../_shared/coaching.ts';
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
/** Asks Stripe about an order's own pay page, and files it when it was paid. */
async function settle(order: { stripe_session_id: string | null; paid_at: string | null; live: boolean }): Promise<boolean> {
  if (order.paid_at) return true;
  if (!order.stripe_session_id || order.live !== LIVE) return false;
  const session = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
  return session.payment_status === 'paid' && (await markShopPaid(session)) !== 'missing';
}
const ORDER = 'id, buyer_id, paid_at, live, stripe_session_id';
const isId = (v: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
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
    // Filed here too, so an order is never lost to a browser closed on the way back or a message of Stripe's that never came.
    if (STRIPE_KEY && q.order && isId(q.order) && !q.cancelled) {
      try {
        const { data } = await admin.from('shop_orders').select(ORDER).eq('id', q.order).maybeSingle();
        if (data) await settle(data);
      } catch (e) { console.error('[shop-checkout] return', e); }
    }
    return Response.redirect(withQuery(safeBack(url.searchParams.get('back')), q), 302);
  }
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const bearer = req.headers.get('authorization')?.replace(/^Bearer /i, '');
    const user = bearer ? (await admin.auth.getUser(bearer)).data.user : null;
    if (!user) return json({ error: 'Sign in first.' }, 401);
    const isAdmin = async () => !!(await admin.from('profiles').select('is_admin').eq('id', user.id).maybeSingle()).data?.is_admin;
    if (body.mode === 'admin-status') {
      if (!(await isAdmin())) throw new Plain('Not allowed.', 403);
      return json({ stripe: !!STRIPE_KEY, live: LIVE, webhook: !!STRIPE_KEY && !!(await webhookSecret('bookings')) });
    }
    if (!STRIPE_KEY || (!LIVE && !(await isAdmin()))) throw new Plain(REFUSED.off, 503);

    if (body.mode === 'checkout') {
      if (!(await takeRate(admin, 'shop-checkout', user.id, 20, 3600))) throw new Plain('That’s a lot of tries. Wait a little and try again.', 429);
      // Stripe's messages have to reach us before any money is taken (Admin → Coaches and payments → Finish Stripe setup).
      if (!(await webhookSecret('bookings'))) throw new Plain('Payments are not switched on yet.', 503);
      const { data: order, error } = await admin.rpc('shop_order_start', {
        p_buyer: user.id, p_item: String(body.itemId ?? ''), p_size: String(body.size ?? ''), p_code: String(body.code ?? ''), p_live: LIVE,
      });
      if (error) throw new Error(error.message);
      if (order.error) throw new Plain(REFUSED[order.error] ?? REFUSED.off);
      const drop = (id: string) => admin.from('shop_orders').delete().eq('id', id).is('paid_at', null);
      // Their earlier pay pages for this piece are closed first, so it can't be paid for twice. Looked for once this order
      // is on file, so of two started at the same moment at least one sees the other. One that turns out to be paid is that
      // order: they are taken to it, not asked to pay again.
      const { data: open, error: openError } = await admin.from('shop_orders').select(`${ORDER}, created_at`).eq('buyer_id', user.id).eq('item_id', String(body.itemId ?? ''))
        .eq('live', LIVE).is('paid_at', null).neq('id', order.id).gt('created_at', new Date(Date.now() - 3_600_000).toISOString());
      if (openError) { await drop(order.id); throw new Error(openError.message); }
      for (const old of open ?? []) {
        try {
          if (!old.stripe_session_id) {
            // Being set up this very moment, somewhere else.
            if (Date.now() - Date.parse(old.created_at) < 2 * 60_000) throw new Plain('This is already open in another window. Pay there, or wait two minutes.', 409);
            continue;
          }
          const s = await stripe.checkout.sessions.expire(old.stripe_session_id).catch(() => stripe.checkout.sessions.retrieve(old.stripe_session_id!));
          if (s.payment_status === 'paid') {
            await markShopPaid(s);
            await drop(order.id);
            return json({ paid: true, orderId: old.id });
          }
          if (s.status !== 'expired') throw new Plain('Your last payment is still going through. Wait a minute, then look again.', 409);
          await drop(old.id);
        } catch (e) { await drop(order.id); throw e; }
      }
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
        await drop(order.id);
        throw e;
      }
      const { error: kept } = await admin.from('shop_orders').update({ stripe_session_id: session.id }).eq('id', order.id);
      if (kept) throw new Error(kept.message);
      return json({ url: session.url, orderId: order.id });
    }

    if (body.mode === 'confirm') {
      const id = String(body.orderId ?? '');
      if (!isId(id)) throw new Plain('No such order.', 404);
      const { data: order, error } = await admin.from('shop_orders').select(ORDER).eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!order || order.buyer_id !== user.id) throw new Plain('No such order.', 404);
      return json({ paid: await settle(order) });
    }
    return json({ error: 'Unknown request.' }, 400);
  } catch (err) {
    if (err instanceof Plain) return json({ error: err.message }, err.status);
    console.error('[shop-checkout]', err);
    return json({ error: 'Payments are unavailable right now. Try again in a minute.' }, 500);
  }
});
