import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * How the Notifications page is drawn (Nov 30, owner: "I really don't like the notifications of our app how it looks AI
 * and shit even the animation looks kind of AI or even the refresh thing. Looks kind of whack run/impeccable through
 * it."). 'today' is the page exactly as it is: nothing changes until he picks one. What every notification says (but
 * the wording fixes listed below), where each tap goes, the New / Today / This week grouping, likes folding into one
 * row and the moment rows are marked read are the same in all three.
 *
 *   'A'  Instagram's Activity page in CourtSide's colours. One sentence a row at 15pt with the time at its end in grey
 *        ("Sam Ortiz called off the hit. Today at 7:00 AM · Alder Park  24m"); quiet faces for people without a photo
 *        (Avatar `quiet`); one face for everything from CourtSide itself (its mark, like an app's picture); no badge,
 *        no dot, no tint, no lines between rows; New / Today / This week headings at 16pt. The post's picture on the
 *        right with its room kept from the first frame, never faded in, no stand-in tile. Follow stays his quiet
 *        outline and turns into a grey "Following" on the tap, with no tick and no dip. Join / Accept are flat filled
 *        pills, Not now / Decline and Message / Chat flat grey ones. Answering changes the row where it is, at once
 *        ("Accepted · …", "You’re in Silver Lake sunrise. …"): no toast, no glide, a spinner only when the server
 *        takes longer than 0.4 s.
 *   'B'  An iPhone list, like Messages and Mail. The name on the first line with the time at its right, what happened
 *        under it in grey; people round, CourtSide's own rows a rounded square like an app's icon; lines between rows
 *        that start where the words start; Mail's unread dot beside the face; Today / This week / This month /
 *        Earlier headings at 17pt (no "New"). App Store GET-style buttons (a light green fill, green words; grey once
 *        done). The line under the name starts with the verb ("Up for a hit today", "Called off the hit. …"); CourtSide's
 *        own titles drop the sentence's full stop ("Tennis detected"). The
 *        only motion: a row's buttons, or a declined row, going the way an iPhone list deletes a row.
 *
 * Both: the phone's own pull-to-refresh (the grey spinner every iPhone list has) in place of the drawn ring, with no
 * held strip, no minimum spin and no "Updated" note; no colour wash behind the top; the full-width grey press band.
 * The website follows (the page has no website copy of its own) without a pull: a reload refreshes it there.
 * Wording fixes in both: the weekly recap without its em dash or "Your biggest week yet." / "Best streak yet."; no
 * "Tap to log it." / "Tap to log."; the empty page says "Likes, comments and follows show up here." (no second
 * sentence). The toasts after Accept / Decline on a tag and Join on an invite go (the row says it); the one after
 * "Was this tennis?" stays (it says where the sessions went, and Fitbit's watch tip follows it).
 *
 * Rollback: NOTIFS_LOOK_LIVE = 'today', then an update.
 */
export type NotifsLook = 'today' | 'A' | 'B';
export const NOTIFS_LOOK_LIVE: NotifsLook = 'today';

/**
 * A demo build (no Supabase) can be bundled with EXPO_PUBLIC_NOTIFS_LOOK=A|B|today for the pictures; the demo website
 * also takes ?notifs=a|b|today in its address (kept for that visit). The live website and the store apps always follow NOTIFS_LOOK_LIVE.
 */
const KEY = 'courtside-notifs-look';
function lookNow(): NotifsLook {
  if (isSupabaseConfigured) return NOTIFS_LOOK_LIVE;
  const pick = (word: string | null | undefined): NotifsLook | null => {
    const w = (word ?? '').trim().toLowerCase();
    return w === 'a' ? 'A' : w === 'b' ? 'B' : w === 'today' ? 'today' : null;
  };
  let look = pick(process.env.EXPO_PUBLIC_NOTIFS_LOOK) ?? NOTIFS_LOOK_LIVE;
  if (Platform.OS !== 'web' || typeof window === 'undefined') return look;
  try {
    // Kept for the rest of that visit (signing in to the demo reloads the page without it).
    const asked = pick(new URLSearchParams(window.location.search).get('notifs'));
    if (asked) window.sessionStorage.setItem(KEY, asked);
    look = asked ?? pick(window.sessionStorage.getItem(KEY)) ?? look;
  } catch { /* no address or no storage: the default */ }
  return look;
}

/** The look the page is drawn in (read once, as the app opens). */
export const NOTIFS_LOOK: NotifsLook = lookNow();

/**
 * The weekly recap's line (migration 130, recapLine) as these looks say it: "9h 38m, 8 sessions. Up 6h 38m." for
 * "9h 38m, 8 sessions — up 6h 38m. Your biggest week yet.": the dash a full stop, the cheer gone. A won match stays
 * ("2 matches won."): it is a fact. The phone alert's words are the server's and do not change.
 */
export function recapWords(line: string): string {
  return line
    .replace(/\s(?:Your biggest week yet|Best streak yet)\.\s*$/, '')
    .replace(/\s—\s([a-z])/, (_m, c: string) => `. ${c.toUpperCase()}`)
    .trim();
}
