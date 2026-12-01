import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * Nov 30, owner: "I meant the one that pops down from the top like an alert and also when you refresh the screen the
 * thing that pops down is not best". Then, Nov 30 evening: "The new refresh is good acrually" / "Every page use iphones" /
 * "Don't need to send stuff it's it's OK save some storage and just ship them". Both switches LIVE as 'new' for everyone
 * (every page that pulls to refresh), website and iPhone.
 *
 * TOP_ALERT_LOOK: what drops in at the top while the app is open.
 *   'today'  the message banner (components/MessageBanner) a glass card that springs down; the quick notes
 *            (components/Toast) a glass capsule that slides down while growing from 97% to full size
 *   'new'    the message banner drawn as the iPhone's own notification banner and Instagram's in-app one: one solid
 *            surface (no glass), a hairline edge and one small shadow, compact (a 36pt face, the name over one line of
 *            what they said), sliding down on a plain ease-out and back up on a plain ease-in: no spring, no scale.
 *            A flick up still puts it away, a tap still opens the chat, its four seconds and its words are the same.
 *            The quick notes keep their look (TOAST_LOOK in theme/look) and only lose the grow: they just slide.
 *
 * REFRESH_LOOK: what shows when a page is pulled down to refresh (components/ui/Screen, every page that refreshes, and
 * components/ui/PaneScroller, Community's sections).
 *   'today'  the drawn brand ring that closes with a pop at the line, a held 56pt strip above the page, at least
 *            700ms of turning, then the "Updated" pill dropping in under the header
 *   'new'    the phone's own: iOS's grey spinner (UIRefreshControl) and Android's, tinted from the theme as the
 *            Activities list's already is. No strip (the page bounces at its top like any list), it turns exactly as
 *            long as the fetch takes, and no "Updated" pill: the page's new rows are the answer. A browser has no
 *            pull of its own, so there the pull stays as today's with a plain small spinner in the ring's place: no
 *            pop, no least time turning, no pill.
 *   The Feed's reels (components/VerticalPager: the logo ring in its corner, Oct 4) keep theirs under both.
 *
 * Preview, demo builds only (no Supabase: never the live website, a store build or an update): bundle with
 * EXPO_PUBLIC_TOP_ALERT_LOOK=new and EXPO_PUBLIC_REFRESH_LOOK=new, or on the demo website add ?topalert=new and
 * ?refresh=new to the address (=today for today's).
 *
 * Rollback: either (or both) back to 'today' above, then an update.
 */
export type TopAlertLook = 'today' | 'new';
export type RefreshLook = 'today' | 'new';

const TOP_ALERT_LOOK_LIVE: TopAlertLook = 'new';
const REFRESH_LOOK_LIVE: RefreshLook = 'new';

type Look = 'today' | 'new';

/** The look in force: always the committed one with a real database; a demo build or the demo website may preview. */
function pick(live: Look, built: string | undefined, asked: string): Look {
  if (isSupabaseConfigured) return live;
  let look: Look = built === 'new' || built === 'today' ? built : live;
  if (Platform.OS !== 'web' || typeof window === 'undefined') return look;
  try {
    const q = new URLSearchParams(window.location.search).get(asked);
    if (q === 'new' || q === 'today') look = q;
  } catch { /* no address: the default */ }
  return look;
}

/** How the alert that drops in at the top is drawn and moves (read once, as the app opens). */
export const TOP_ALERT_LOOK: TopAlertLook = pick(TOP_ALERT_LOOK_LIVE, process.env.EXPO_PUBLIC_TOP_ALERT_LOOK, 'topalert');
/** What a pull to refresh shows (read once, as the app opens). */
export const REFRESH_LOOK: RefreshLook = pick(REFRESH_LOOK_LIVE, process.env.EXPO_PUBLIC_REFRESH_LOOK, 'refresh');

export const TOP_ALERT_NEW = TOP_ALERT_LOOK === 'new';
export const REFRESH_NEW = REFRESH_LOOK === 'new';
/** The phone's own pull to refresh (an iPhone or Android with REFRESH_LOOK 'new'): no drawn strip above the page. */
export const NATIVE_PULL = REFRESH_NEW && Platform.OS !== 'web';
