import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import { fetchMerch } from '@/data/api';
import type { MerchItem } from '@/data/types';
import { useApp } from '@/store/AppContext';
import { colors } from '@/theme';

/**
 * The Shop (Dec 17, owner: "Can we make a merch section in our store" … "yes set up the printful store" …
 * "Can I like make it within my app" … "Do A for now"; Dec 18: "Put the shop in the app"): our own page of pieces in
 * the app's look, and Buy opens the print partner's (Printful's) checkout in a sheet over the app (a new tab on the
 * website). No cart and no payment code of ours: the partner takes the order, the money and the shipping.
 *
 * The pieces are the server's (the merch_items table, migration 243: one row a piece and colour), so the real store's
 * pieces, prices and links change without an app update. No rows, and the ☰ row and the page are not there at all.
 *
 * MERCH_FOR says who gets it: everyone signed in since Dec 18 ('admins' takes it back to admins only). The demo
 * follows the demo's own player (an admin only with ?admin=1, or EXPO_PUBLIC_SIM_ADMIN=1 on the Simulator).
 */
export const MERCH_FOR: 'admins' | 'everyone' = 'everyone';

/** The fine print under the pieces, and under Buy on a piece's page. */
export const MERCH_NOTE = 'Made to order and shipped by our print partner. US shipping only.';

type Store = { items: MerchItem[] | null; failed: boolean; asking: boolean };
let store: Store = { items: null, failed: false, asking: false };
const listeners = new Set<() => void>();
const set = (next: Partial<Store>) => { store = { ...store, ...next }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => store;

/** Asks the server for the list again; an answer that could not be had keeps the last one. */
export function refreshMerch(): void {
  if (store.asking) return;
  set({ asking: true });
  fetchMerch().then(
    (items) => set(items ? { items, failed: false, asking: false } : { failed: true, asking: false }),
    () => set({ failed: true, asking: false }),
  );
}

/** Whether this account may see the Shop at all (MERCH_FOR), whatever the list holds. */
export function useMerchAllowed(): boolean {
  const { currentUser } = useApp();
  return (MERCH_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}

/**
 * The pieces for this account: null while not known yet, [] when there are none (or the Shop is not theirs), and
 * `failed` when the last ask did not get through. Asked once per run of the app; `fresh` asks again as it mounts
 * (the page itself, so a list changed on the server shows the next time it opens).
 */
export function useMerch(fresh = false): { items: MerchItem[] | null; failed: boolean; asking: boolean } {
  const allowed = useMerchAllowed();
  const now = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (!allowed) return;
    if (fresh || (store.items === null && !store.failed)) refreshMerch();
  }, [allowed, fresh]);
  if (!allowed) return { items: [], failed: false, asking: false };
  return now;
}

/** Whether there are pieces, as far as is known: it never asks. A guest is refused the list, and a refusal is not asked again. */
export function useMerchKnown(): boolean {
  const allowed = useMerchAllowed();
  return !!useSyncExternalStore(subscribe, snapshot, snapshot).items?.length && allowed;
}

let lastOpen = { url: '', at: 0 };

/**
 * Buy: the print partner's checkout for this piece, over the app. On an iPhone Safari's own page sheet (Done comes
 * straight back to the piece), Chrome's on Android; a new tab in a browser, so the page stays where it was. A quick
 * second tap opens it once.
 */
export function openMerchBuy(url: string): void {
  const now = Date.now();
  if (lastOpen.url === url && now - lastOpen.at < 900) return;
  lastOpen = { url, at: now };
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  void WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    dismissButtonStyle: 'done',
    controlsColor: colors.brand,
    enableBarCollapsing: true,
  }).catch(() => undefined);
}
