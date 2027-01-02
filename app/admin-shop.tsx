import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Press } from '@/components/Press';
import { Button, DottedRule, EmptyState, Field, Screen, SegmentedControl } from '@/components/ui';
import type { MerchItem, ShopAdmin, ShopPayments, ShopOrder, ShopSettings } from '@/data/types';
import { shopAdmin } from '@/features/merch/codes';
import { refreshMerch, useMerch } from '@/features/merch/merch';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
/** A whole number in range, or null for anything else (an empty box too). */
const whole = (v: string, min: number, max: number) => { const n = Number(v.trim()); return v.trim() && Number.isInteger(n) && n >= min && n <= max ? n : null; };
const money = (v: string) => { const n = Number(v.trim().replace(/^\$/, '')); return v.trim() && Number.isFinite(n) && n >= 0 && n <= 50 ? Math.round(n * 100) : null; };
const stripeLink = (o: ShopOrder) => `https://dashboard.stripe.com/${o.live ? '' : 'test/'}payments/${o.paymentIntent}`;

type Draft = { who: ShopSettings['who']; discount: string; cut: string; fixed: string; shipping: string };
const draftOf = (s: ShopSettings): Draft => ({
  who: s.who, discount: s.discountPercent?.toString() ?? '', cut: s.cutPercent?.toString() ?? '', fixed: String(s.cutFixedCents / 100), shipping: s.shippingCents === null ? '' : String(s.shippingCents / 100),
});

/**
 * Admin: affiliates' codes in the Shop (Dec 28, migration 282; owner: "build that out in the app first and then I'll
 * figure out the pricing"). The discount, the affiliate's share and the shipping price are typed here, with a switch
 * for who can use codes; an old order keeps the amounts it was made with. Then the orders paid with a code, each to be
 * placed at Printful by hand (the address is on the payment in Stripe), and what each affiliate is owed.
 */
export default function AdminShop() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const { items } = useMerch(true);
  const [data, setData] = useState<ShopAdmin | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [payments, setPayments] = useState<ShopPayments | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    void shopAdmin.payments().then(setPayments);
    try {
      const next = await shopAdmin.load();
      setData(next);
      setDraft((was) => was ?? draftOf(next.settings));
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the Shop.'); }
  }, []);
  useEffect(() => { if (currentUser?.isAdmin) void load(); }, [currentUser?.isAdmin, load]);

  if (!currentUser?.isAdmin) return <Screen title="Shop codes" compactTitle onBack={() => goBack()}><EmptyState icon="lock-closed-outline" title="Admins only" /></Screen>;

  /** Runs one save, says so, and reads everything again. */
  const run = async (key: string, work: () => Promise<void>, done: string) => {
    if (busy) return;
    setBusy(key);
    try { await work(); haptics.commit(); showToast({ title: done, icon: 'checkmark-circle' }); await load(); }
    catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' }); }
    finally { setBusy(null); }
  };

  const discount = draft ? whole(draft.discount, 1, 50) : null;
  const cut = draft ? whole(draft.cut, 0, 50) : null;
  const fixed = !draft ? null : draft.fixed.trim() ? money(draft.fixed) : 0;
  const shipping = draft ? money(draft.shipping) : null;
  const wrong = !draft ? '' : (draft.discount.trim() && discount === null) ? 'The discount is a whole number from 1 to 50.'
    : (draft.cut.trim() && cut === null) ? 'Their share is a whole number from 0 to 50.'
      : (fixed === null || fixed > 1000) ? 'Their extra is $0 to $10.'
      : (draft.shipping.trim() && shipping === null) ? 'Shipping is $0 to $50.'
        : draft.who !== 'off' && (discount === null || cut === null || shipping === null) ? 'Fill in the discount, share and shipping to switch codes on.' : '';
  const save = () => run('settings', () => shopAdmin.save({ who: draft!.who, discountPercent: discount, cutPercent: cut, cutFixedCents: fixed ?? 0, shippingCents: shipping }), 'Saved');
  const notReady = payments === undefined ? '' : payments === null ? 'Couldn’t reach the checkout. It may not be set up on the server yet; until it is, nobody can pay with a code.'
    : !payments.stripe ? 'Stripe isn’t connected yet, so nobody can pay with a code.'
      : !payments.webhook ? 'Stripe setup isn’t finished: open Coaches and payments and press Finish. Until then nobody can pay with a code.'
        : !payments.live ? 'Stripe is in test mode, so only admins can pay, with pretend money. Keep this on Admins until it’s real.' : '';
  // A worked example on a real piece, so the two percentages can be seen as dollars before they go live.
  const example = items?.find((i) => i.price !== undefined && !i.soon);
  const list = example ? Math.round(example.price! * 100) : 0;
  const gets = (paid: number) => Math.min(paid, Math.round((paid * (cut ?? 0)) / 100) + (fixed ?? 0));
  const pays = discount === null ? null : list - Math.round((list * discount) / 100);

  return (
    <Screen title="Shop codes" compactTitle onBack={() => goBack()} onRefresh={load}>
      {error ? <Text style={styles.wrong}>{error}</Text> : null}
      {!data || !draft ? (error ? null : <View style={styles.loading}><CourtSpinner size={28} /></View>) : (
        <>
          <Text style={styles.note}>Someone types an affiliate’s code in the Shop, pays less, and that affiliate gets a share.</Text>
          <View style={styles.form}>
            <Field soft edged label="Discount for the buyer (%)" value={draft.discount} keyboardType="number-pad" maxLength={2} onChangeText={(discount) => setDraft({ ...draft, discount })} />
            <Field soft edged label="Share for the affiliate (% of what is paid for the piece)" value={draft.cut} keyboardType="number-pad" maxLength={2} onChangeText={(cut) => setDraft({ ...draft, cut })} />
            <Field soft edged label="Plus this much for the affiliate, per piece ($)" value={draft.fixed} keyboardType="decimal-pad" maxLength={5} onChangeText={(fixed) => setDraft({ ...draft, fixed })} />
            <Field soft edged label="Shipping the buyer pays ($)" value={draft.shipping} keyboardType="decimal-pad" maxLength={5} onChangeText={(shipping) => setDraft({ ...draft, shipping })} />
            {example && pays !== null && cut !== null ? (
              <Text style={styles.note}>{`${example.name}: ${dollars(list)} becomes ${dollars(pays)}. The affiliate gets ${dollars(gets(pays))}, which leaves ${dollars(pays - gets(pays))} before Printful’s cost and Stripe’s card fee.`}</Text>
            ) : null}
            <Text style={styles.label}>Who can use codes</Text>
            <SegmentedControl<ShopSettings['who']> calm value={draft.who} onChange={(who) => setDraft({ ...draft, who })} accessibilityLabel="Who can use codes"
              segments={[{ value: 'off', label: 'Off' }, { value: 'admins', label: 'Admins' }, { value: 'everyone', label: 'Everyone' }]} />
            {notReady ? <Text style={styles.wrong}>{notReady}</Text> : null}
            {wrong ? <Text style={styles.wrong}>{wrong}</Text> : null}
            <Button label={busy === 'settings' ? 'Saving…' : 'Save'} disabled={!!wrong || !!busy} onPress={() => void save()} full />
          </View>

          <DottedRule />
          <Text style={styles.section}>Orders</Text>
          <Text style={styles.note}>Order each one at Printful, sent to the address on its payment in Stripe, then mark it. Any money you give back in Stripe lowers the affiliate’s share too.</Text>
          {data.orders.length ? data.orders.map((o, i) => (
            <View key={o.id} style={[styles.row, i > 0 && styles.line]}>
              <View style={styles.words}>
                <Text style={styles.strong}>{`${o.item} · ${o.colour} · ${o.size}`}</Text>
                <Text style={styles.small}>{`${dollars(o.totalCents ?? o.priceCents + o.shippingCents)} paid ${shortDate(o.paidAt)}${o.buyer ? ` by @${o.buyer}` : ''}`}</Text>
                <Text style={styles.small}>{`Code ${o.code}${o.affiliate ? `, ${dollars(o.cutCents)} to @${o.affiliate}` : ''}`}</Text>
                {!o.live ? <Text style={styles.small}>Test order, no real money</Text> : null}
                {o.refundedAt ? <Text style={styles.wrong}>Refunded. Don’t send it.</Text> : o.disputedAt ? <Text style={styles.wrong}>The buyer’s bank is asking about this payment.</Text> : o.refundedCents ? <Text style={styles.small}>{`${dollars(o.refundedCents)} given back`}</Text> : null}
                {o.paymentIntent ? (
                  <Press accessibilityRole="link" accessibilityLabel="Open the payment in Stripe" hitSlop={8} onPress={() => void Linking.openURL(stripeLink(o))} style={styles.linkHit}>
                    <Text style={styles.action}>Address in Stripe</Text>
                  </Press>
                ) : null}
              </View>
              {o.refundedAt && !o.placedAt ? null : (
                <Press accessibilityRole="button" accessibilityLabel={o.placedAt ? `Ordered ${shortDate(o.placedAt)}. Undo` : `Mark ${o.item} ordered at Printful`} hitSlop={7} disabled={!!busy}
                  onPress={() => void run(o.id, () => shopAdmin.placed(o.id, !o.placedAt), o.placedAt ? 'Back on the list' : 'Marked ordered')} style={[styles.pill, !!o.placedAt && styles.pillDone]}>
                  <Text style={o.placedAt ? styles.small : styles.pillText}>{o.placedAt ? `Ordered ${shortDate(o.placedAt)}` : 'Mark ordered'}</Text>
                </Press>
              )}
            </View>
          )) : <Text style={styles.small}>No orders with a code yet.</Text>}

          <DottedRule />
          <Text style={styles.section}>Affiliates’ shares</Text>
          {data.affiliates.length ? data.affiliates.map((a, i) => (
            <View key={a.id} style={[styles.row, i > 0 && styles.line]}>
              <View style={styles.words}>
                <Text style={styles.strong}>{`@${a.handle}`}</Text>
                <Text style={styles.small}>{`${a.sold} sold · ${dollars(a.paidCents)} paid · ${a.overCents ? `${dollars(a.overCents)} overpaid` : `${dollars(a.owedCents)} owed`}`}</Text>
              </View>
              {a.owedCents > 0 ? (
                <Press accessibilityRole="button" accessibilityLabel={`Mark ${dollars(a.owedCents)} paid to ${a.handle}`} hitSlop={7} disabled={!!busy} style={styles.pill}
                  onPress={() => confirm({ title: `Mark ${dollars(a.owedCents)} paid to @${a.handle}?`, message: 'This only records it. Send the money yourself first.', confirmLabel: 'Mark paid', onConfirm: () => run(a.id, () => shopAdmin.cutPaid(a.id, a.owedCents), 'Marked paid') })}>
                  <Text style={styles.pillText}>Mark paid</Text>
                </Press>
              ) : null}
            </View>
          )) : <Text style={styles.small}>Nothing earned yet.</Text>}

          <DottedRule />
          <Text style={styles.section}>Sizes</Text>
          <Text style={styles.note}>The sizes Printful sells each piece in, with commas between them. Codes don’t work on a piece with none.</Text>
          <View style={styles.form}>
            {(items ?? []).map((item) => <Sizes key={item.id} item={item} busy={!!busy} onSave={(sizes) => run(`sizes-${item.id}`, async () => { await shopAdmin.saveSizes(item.id, sizes); refreshMerch(); }, 'Sizes saved')} />)}
          </View>
        </>
      )}
    </Screen>
  );
}

/** One piece's sizes, with Save only once they differ from what is kept. */
function Sizes({ item, busy, onSave }: { item: MerchItem; busy: boolean; onSave: (sizes: string[]) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const kept = (item.sizes ?? []).join(', ');
  const [typed, setTyped] = useState(kept);
  useEffect(() => { setTyped(kept); }, [kept]);
  const sizes = [...new Set(typed.split(',').map((s) => s.trim()).filter(Boolean))];
  const changed = sizes.join(', ') !== kept;
  return (
    <Field soft edged label={`${item.name}, ${item.colour}`} accessibilityLabel={`Sizes of the ${item.name}, ${item.colour}`} placeholder="S, M, L, XL" value={typed} maxLength={80} autoCapitalize="characters" autoCorrect={false} onChangeText={setTyped}
      labelRight={changed ? <Press accessibilityRole="button" accessibilityLabel={`Save sizes of the ${item.name}, ${item.colour}`} hitSlop={10} disabled={busy} onPress={() => onSave(sizes)}><Text style={styles.action}>Save</Text></Press> : undefined} />
  );
}

const styleDefinitions = StyleSheet.create({
  loading: { paddingVertical: spacing.xxl, alignItems: 'center' },
  form: { gap: spacing.lg, paddingVertical: spacing.md },
  section: { ...typography.heading, letterSpacing: -0.3, color: colors.text, paddingBottom: spacing.xs },
  label: { ...typography.smallStrong, color: colors.text },
  note: { ...typography.small, lineHeight: 19, color: colors.textMuted, paddingBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
  strong: { ...typography.bodyStrong, color: colors.text },
  small: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  wrong: { ...typography.small, color: colors.danger },
  linkHit: { alignSelf: 'flex-start', paddingTop: 4 },
  action: { ...typography.smallStrong, color: colors.brand },
  pill: { height: 32, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  pillDone: { borderColor: colors.border },
  pillText: { ...typography.smallStrong, color: colors.text },
});
