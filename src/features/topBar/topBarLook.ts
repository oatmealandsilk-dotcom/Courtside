import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/*
 * The top of the four tabs (Dec 14, owner, on his page of three: C "One slim row", "the new top bar looks good", "Do C").
 *
 *  - 'slim': at the top of a page everything is where it is today, only without the hard cut under it (no grey line;
 *    the green line as wide as its word). Once the page scrolls, the title leaves: Discover's "Posts | Discussions"
 *    becomes one small glass pill at the top left, Community, Coaching and Profile shrink their name into one; the
 *    buttons on the right are round glass buttons, always there. The posts run up to the top edge of the phone and
 *    blur and fade behind them. Only on a phone (an iPhone, Android, a phone-width browser), only the four tabs
 *    (Screen's `slimTop`): every other page is as it was.
 *  - 'today': the tops as they were before Dec 14.
 *
 * Preview, demo builds only (no Supabase: never the live website, a store build or an update): bundle with
 * EXPO_PUBLIC_TOP_BAR_LOOK=slim, or on the demo website add ?topbar=slim to the address (=today for today's).
 *
 * Rollback: this one line back to 'today', then an update (no store build, no database change).
 */
export type TopBarLook = 'today' | 'slim';
/** Who gets the slim top while the switch is on (Dec 14: admins first, so Robert tries it on his phone). */
export type TopBarReach = 'admins' | 'everyone';

/** THE SWITCH. */
export const TOP_BAR_LOOK: TopBarLook = 'today';
export const TOP_BAR_REACH: TopBarReach = 'admins';

function pick(): TopBarLook {
  if (isSupabaseConfigured) return TOP_BAR_LOOK;
  const built = process.env.EXPO_PUBLIC_TOP_BAR_LOOK;
  let look: TopBarLook = built === 'slim' || built === 'today' ? built : TOP_BAR_LOOK;
  if (Platform.OS !== 'web' || typeof window === 'undefined') return look;
  try {
    const q = new URLSearchParams(window.location.search).get('topbar');
    if (q === 'slim' || q === 'today') look = q;
  } catch { /* no address: the default */ }
  return look;
}

/** The look in force (read once, as the app opens): the switch, or in a demo build its preview. */
export const TOP_BAR_LOOK_NOW: TopBarLook = pick();

/** The four tabs' slim top (on a phone: Screen decides that part). */
export const TOP_BAR_SLIM = TOP_BAR_LOOK_NOW === 'slim';

/** Whether this account gets the slim top: the look in force, for everyone or (TOP_BAR_REACH 'admins') only admins; a demo build's preview is for everyone. */
export function useTopBarSlim(): boolean {
  const { currentUser } = useApp();
  if (!TOP_BAR_SLIM) return false;
  if (!isSupabaseConfigured || (TOP_BAR_REACH as TopBarReach) === 'everyone') return true;
  return !!currentUser?.isAdmin;
}
