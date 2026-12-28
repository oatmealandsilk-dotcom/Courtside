// Shared by `shop-checkout` and `stripe-webhook`: Shop orders paid with an affiliate's code (migration 282).
import { admin, LIVE } from './coaching.ts';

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

/** Money went back, or is being argued over with a bank: the affiliate earns nothing on that order (while it lasts). */
export async function markShop(intent: string | null, change: { refunded_at: string } | { disputed_at: string | null }): Promise<void> {
  if (!intent) return;
  const { error } = await admin.from('shop_orders').update(change).eq('payment_intent_id', intent);
  // Before migration 282 there is no such table, and no such order either.
  if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw new Error(error.message);
}
