import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * The "no boxes" look (Nov 28, owner: "but i mena in general i think the currenct box look is bad. and i think we
 * have other spots where stuff like that exists"). The website sign-up ask he chose (D, "Plain") in every other
 * spot that drew the box: a centred card with an icon tile on top, a centred bold headline, centred grey words and
 * a full-width green button (or an outlined box button) stacked under it.
 *
 * In the no-boxes look the words sit left-aligned (centred where the spot is a single statement), the main action
 * is a compact ink button sized to its word (a plain text action where it is not the main point), the second
 * choice is words, corners are small, nothing glows, and a pop-up is a sheet from the foot on a phone. Brand green
 * stays a small accent.
 *
 * LIVE for everyone (Nov 29, owner: "Don't ship new 27 or 47. Ship all others"): the website, the iPhone and
 * Android, store builds included. Every spot that changes asks with its number on his boards
 * (~/Desktop/CourtSide-No-Boxes, "NN · name.png"), e.g. noBoxes(13).
 *
 * Rollback, all of it: NO_BOXES_LIVE = false, then an update.
 * Rollback, one spot: add its number to NO_BOX_TODAY, then an update.
 */
export const NO_BOXES_LIVE = true;

/**
 * The spots that keep TODAY's look, whatever NO_BOXES_LIVE says (owner's picks):
 *   24 Find Players "Where do you play?" with no city ("keep 24")
 *   26 a private player's profile ("keep 24,26")
 *   27 a group's page when you're not in it, and the member's page after Join ("Don't ship new 27")
 *   30 Find friends from contacts ("keep 30")
 *   47 the weekly challenge: the card in the Feed and its page ("Don't ship new ... 47")
 *   48 People you may know / Suggested for you ("so keep current")
 * 24, 26, 30 and 48 have no new look in the code at all; they are listed so a later change asks the same way.
 * #29 (the group is made) is today's arrangement with only its bottom button in ink: that button is the sheets'
 * main button (#42), so it follows 42.
 * 10 (the open hits join sheet, the hit cards' I'm in) and 16 (the visitor's Coaching/Profile asks, the visitor's
 * Find Players I'm in) were held here until the "Sign in" → "Log in" question was settled (Nov 29, owner: "do
 * login"). With "Log in" as the words beside the ink button their two answers sit on one row at 390 wide, as on
 * his boards, so both show their new look; today's headline and small print stay.
 */
export const NO_BOX_TODAY: ReadonlySet<number> = new Set([24, 26, 27, 30, 47, 48]);

/**
 * The demo website (no Supabase) can still show today's look for comparison pictures: ?noboxes=0 in its address
 * (kept for the rest of that visit; ?noboxes=1 turns it back on). A demo build can set EXPO_PUBLIC_NO_BOXES=0|1.
 * The live website and the store apps always follow NO_BOXES_LIVE.
 */
const KEY = 'courtside-noboxes';
let on: boolean | null = null;

function lookOn(): boolean {
  if (on !== null) return on;
  on = NO_BOXES_LIVE;
  if (isSupabaseConfigured) return on;
  const built = process.env.EXPO_PUBLIC_NO_BOXES;
  if (built === '0' || built === '1') on = built === '1';
  if (Platform.OS !== 'web' || typeof window === 'undefined') return on;
  try {
    const asked = new URLSearchParams(window.location.search).get('noboxes');
    if (asked === '1' || asked === '0') {
      window.sessionStorage.setItem(KEY, asked);
      on = asked === '1';
    } else {
      const kept = window.sessionStorage.getItem(KEY);
      if (kept === '1' || kept === '0') on = kept === '1';
    }
  } catch { /* no storage: the default */ }
  return on;
}

/** Whether spot `spot` (its number on the boards) draws the no-boxes look. */
export function noBoxes(spot: number): boolean {
  return lookOn() && !NO_BOX_TODAY.has(spot);
}
