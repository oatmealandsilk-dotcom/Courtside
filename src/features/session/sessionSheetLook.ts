import { Platform } from 'react-native';

import type { Reach } from '@/features/motion/moveIn';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * The Session sheet (+ → Session, app/new-session.tsx), refined (owner, Dec 14: "this screen needs to look updated
 * ui"). The same sheet in the same order (your week, Start a session, Log one you played, Log one yourself), the same
 * words and the same taps; only how it is drawn changes. Pictures: ~/Desktop/CourtSide-Looks-Dec14/session-sheet.png.
 *
 *  - 'today': the sheet as it is (the gradient Start card, the uppercase labels, the tags and tinted icon circles).
 *  - 'A' Quiet: plain sheet, the week as a slim row, the clock big over one full-width green Start button, the
 *    tracker sessions as plain rows on hairlines with the tracker in small grey words and "Log it" as a small
 *    soft-green button (it was green words until the owner picked A, Dec 15: "Do quiet list but the log it needs to
 *    also be more apparent").
 *  - 'B' Fitness: the week's time big with a ring per day, Start as one solid green card (no fade, no sheen), the
 *    sessions and Log one yourself in inset grouped lists, as Apple's Settings draws them.
 *  - 'C' Start row: today's green week numbers kept, Start as one compact solid green row with the clock in it,
 *    the rest plain rows on hairlines. The shortest of the three.
 *
 * It is the log-session sheet, so nothing changes until the owner picks one (memory: activity-experience, no-boxes).
 * He picked A (Dec 15), admins first so it is on his phone before anyone else's. SESSION_SHEET_FOR says who gets the
 * picked look: 'admins' to try it, then 'everyone'. Undo: SESSION_SHEET_LOOK back to 'today' (or SESSION_SHEET_FOR to
 * 'off') and ship an update.
 *
 * The demo website (no Supabase) can show any look for pictures: ?sessionsheet=today|A|B|C in its address (kept for
 * the rest of that visit). The live website and the store apps always follow the two switches.
 */
export type SessionSheetLook = 'today' | 'A' | 'B' | 'C';
export const SESSION_SHEET_LOOK: SessionSheetLook = 'A';
export const SESSION_SHEET_FOR: Reach = 'everyone';

const LOOKS: readonly string[] = ['today', 'A', 'B', 'C'];
const KEY = 'courtside-sessionsheet';

/** The look a demo website was asked for in its address, if any. */
function demoAsked(): SessionSheetLook | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('sessionsheet');
    if (asked && LOOKS.includes(asked)) {
      window.sessionStorage.setItem(KEY, asked);
      return asked as SessionSheetLook;
    }
    const kept = window.sessionStorage.getItem(KEY);
    if (kept && LOOKS.includes(kept)) return kept as SessionSheetLook;
  } catch { /* no storage: the switches */ }
  return null;
}

/** Which look of the Session sheet this account gets. */
export function useSessionSheetLook(): SessionSheetLook {
  const { currentUser } = useApp();
  const asked = demoAsked();
  if (asked) return asked;
  const look = SESSION_SHEET_LOOK as SessionSheetLook;
  if (look === 'today') return 'today';
  const reach = SESSION_SHEET_FOR as Reach;
  return reach === 'everyone' || (reach === 'admins' && !!currentUser?.isAdmin) ? look : 'today';
}
