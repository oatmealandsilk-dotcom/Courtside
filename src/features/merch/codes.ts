import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import * as demoApi from '@/data/api';
import { remote } from '@/data/remote';
import type { ID, ShopCode, ShopDeal, ShopSales } from '@/data/types';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Affiliates' codes in the Shop (Dec 28, owner: "find a way so that people can use other people's affiliate codes for a
 * discount and if they do, then the affiliate will get a cut"). Printful's store page takes no codes of ours, so an
 * order with one is paid on our own Stripe page (the shop-checkout function) and the owner places it at Printful by
 * hand (Admin → Shop codes). With no code, Buy still opens Printful's page as before. Off until the owner sets the
 * amounts there (migration 282): the server says so, and then nothing here shows.
 */
const api = isSupabaseConfigured ? remote : demoApi;

const OFF: ShopDeal = { on: false };

/** Whether a code can be typed in the Shop, and what it takes off. Off while not known. */
export function useShopDeal(): ShopDeal {
  const { currentUser } = useApp();
  const me = currentUser?.id;
  const [deal, setDeal] = useState<ShopDeal>(OFF);
  useEffect(() => {
    if (!me) return undefined;
    let on = true;
    api.fetchShopDeal().then((d) => { if (on) setDeal(d); }, () => undefined);
    return () => { on = false; };
  }, [me]);
  return deal;
}

/** The code in use, kept while the app is open so it is typed once for several pieces; never carried to another account. */
let kept: { userId: ID; code: ShopCode } | null = null;
export const keptCode = (userId: ID | undefined) => (kept && kept.userId === userId ? kept.code : null);
export const keepCode = (userId: ID | undefined, code: ShopCode | null) => { kept = userId && code ? { userId, code } : null; };

const WHY: Record<string, string> = {
  'not-found': 'That code didn’t work. Check the spelling.',
  self: 'You can’t use your own code.',
  off: 'Codes are not on right now.',
  offline: 'Couldn’t check that code. Try again.',
};

/** The code, or the plain reason it can't be used. */
export async function checkCode(typed: string): Promise<ShopCode | string> {
  const r = await api.checkShopCode(typed).catch(() => ({ error: 'offline' }));
  return 'error' in r ? WHY[r.error] ?? WHY.offline : r;
}

export type BuyOutcome = { outcome: 'left' | 'cancelled' | 'back'; orderId?: ID };

/** Buy with a code: Stripe's page over the app, or in this tab on the website. Throws a plain sentence when it can't open. */
export async function buyWithCode(itemId: string, size: string, code: string): Promise<BuyOutcome> {
  if (!isSupabaseConfigured) return { outcome: 'back', orderId: 'demo' };
  const back = Linking.createURL('shop-done');
  const { url, orderId } = await remote.shopCheckout(itemId, size, code, back);
  // An earlier go at this piece had gone through after all: that order, not a second one.
  if (!url) return { outcome: 'back', orderId };
  if (Platform.OS === 'web') { window.location.assign(url); return { outcome: 'left', orderId }; }
  const result = await WebBrowser.openAuthSessionAsync(url, back, { preferEphemeralSession: true });
  if (result.type === 'success') return { outcome: /[?&]cancelled=1/.test(result.url) ? 'cancelled' : 'back', orderId };
  // Closed by hand: usually nothing was paid, but the sheet can go while Stripe is still taking the payment, so Stripe is asked.
  if (await confirmOrder(orderId)) return { outcome: 'back', orderId };
  await new Promise((r) => setTimeout(r, 3000));
  // Couldn't be asked (no signal): the order's page, which can ask again.
  return { outcome: (await confirmOrder(orderId)) === false ? 'cancelled' : 'back', orderId };
}

/** Asks Stripe whether an order was paid. Null when it couldn't be asked. */
export async function confirmOrder(orderId: ID): Promise<boolean | null> {
  if (!isSupabaseConfigured) return true;
  return remote.confirmShopOrder(orderId).then((r) => r.paid, () => null);
}

/** An affiliate's own Shop sales, or null (not known yet, codes off, or not an affiliate). */
export function useMyShopSales(userId: ID): ShopSales | null {
  const [sales, setSales] = useState<ShopSales | null>(null);
  useEffect(() => {
    let on = true;
    (isSupabaseConfigured ? remote.fetchMyShopSales() : demoApi.fetchMyShopSales(userId)).then((s) => { if (on) setSales(s); }, () => undefined);
    return () => { on = false; };
  }, [userId]);
  return sales;
}

/** What the admin page asks and saves. */
export const shopAdmin = {
  load: () => api.fetchShopAdmin(),
  /** Null when it can't be asked (the function is not deployed yet). */
  payments: () => (isSupabaseConfigured ? remote.shopPayments().catch(() => null) : Promise.resolve({ stripe: true, live: true, webhook: true })),
  save: (s: Parameters<typeof remote.saveShopSettings>[0]) => api.saveShopSettings(s),
  saveSizes: (itemId: string, sizes: string[]) => api.saveMerchSizes(itemId, sizes),
  placed: (id: ID, placed: boolean) => api.markShopOrderPlaced(id, placed),
  cutPaid: (id: ID, cents: number) => api.markShopCutPaid(id, cents),
};
