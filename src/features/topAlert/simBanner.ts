import { useSyncExternalStore } from 'react';

import { SIM_DRIVER } from '@/lib/simDriver';

/**
 * The simulator proof harness (simDriver: demo builds bundled with EXPO_PUBLIC_SIM_DRIVER=1 only) keeps the pop-ups that
 * come by themselves away, the message banner among them (AppShell). For the top alert's video (TOP_ALERT_LOOK), the
 * Mac's "banner kind=one|group|pile" lets the banner show from then on and has a demo message arrive (SimDriverHost).
 * Nothing at all outside the harness: SIM_DRIVER is false in every other build.
 */
let asked = false;
const listeners = new Set<() => void>();

/** From now on the message banner may show in the harness. */
export function allowSimBanners() {
  if (!SIM_DRIVER || asked) return;
  asked = true;
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Whether the harness has asked for message banners (always false outside it). */
export function useSimBanners(): boolean {
  return useSyncExternalStore(subscribe, () => asked, () => asked);
}
