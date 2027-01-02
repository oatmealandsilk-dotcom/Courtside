// Shared by `shop-checkout` and `stripe-webhook`: Shop orders paid with an affiliate's code (migration 282).
import { admin, LIVE, stripe } from './coaching.ts';

type Paid = { metadata?: Record<string, string> | null; payment_intent?: string | { id: string } | null; amount_total?: number | null };
const intentOf = (o: { payment_intent?: string | { id: string } | null }) => (typeof o.payment_intent === 'string' ? o.payment_intent : o.payment_intent?.id ?? null);

/** Files a paid Stripe session on its order. Safe to call twice; a database failure throws, so Stripe tells us again. */
export async function markShopPaid(session: Paid): Promise<'paid' | 'already' | 'missing'> {
  const { data, error } = await admin.rpc('shop_order_paid', {
    p_order: session.metadata?.shop_order_id, p_intent: intentOf(session), p_live: LIVE, p_total: session.amount_total ?? null,
  });
  if (error) throw new Error(error.message);
  return data as 'paid' | 'already' | 'missing';
}

/**
 * Money given back (all of it so far), or a dispute with the buyer's bank: the affiliate's share follows. True when it was
 * a Shop order's. A dispute carries no order id of ours, so it is looked up on the payment when the payment is not known yet.
 */
export async function markShopMoney(orderId: string | null | undefined, intent: string | null, change: { refunded?: number; dispute?: 'open' | 'won' | 'lost' }): Promise<boolean> {
  const mark = async (id: string | null) => {
    const { data, error } = await admin.rpc('shop_order_money', { p_order: id, p_intent: intent, p_refunded: change.refunded ?? null, p_dispute: change.dispute ?? null });
    // Before migration 282 there is no such function, and no such order either.
    if (error && error.code !== 'PGRST202') throw new Error(error.message);
    return data === true;
  };
  if (orderId || !intent) return orderId ? mark(orderId) : false;
  if (await mark(null)) return true;
  const known = (await stripe.paymentIntents.retrieve(intent)).metadata?.shop_order_id;
  return known ? mark(known) : false;
}
