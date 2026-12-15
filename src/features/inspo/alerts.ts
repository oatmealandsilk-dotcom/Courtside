import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Answer alerts on the row (Dec 15, "top 8 improvements" #4, messages board idea 2: messages-notif-new.png). Waiting
 * for the owner's pick, so it is committed 'off'.
 *
 * On the Notifications page:
 *  - Join (a group's invite), Accept (a tag, a follow request) and Log it (a session your tracker found) sit at the
 *    right of the alert, with a small x for Not now / Decline, so a yes takes one tap. They call the very actions the
 *    buttons under the words call today (AppContext's answerFeedGroupInvite, respondSessionTag, acceptFollowRequest;
 *    Log it opens the same New post page a tap on the row opens).
 *  - Rows that wait on your answer lead the New section; the New / Today / Earlier headings say what is new, so no
 *    row carries a dot.
 *  - Your week and Tennis detected show your own face with a small badge (the week's bars, a watch).
 *  - A hit called off, someone who can't make it and a friend playing at a court show the court's small tile at the
 *    right, where a post's picture goes.
 *  - "Up for a hit today" no longer says how far away the person is.
 *  - The words read at body size, the time on the line under them.
 *
 * 'off' is exactly today. ALERTS_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'. The demo website
 * (no Supabase) shows it to everyone once on; there ?r1=alerts shows it with the switch off, for pictures.
 * Undo: ALERTS_LOOK = 'off', then an update.
 */
export const ALERTS_LOOK: 'off' | 'on' = 'off';
export const ALERTS_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-r1';

/** The demo website's own pick (?r1=alerts, kept for the visit), or null. Never read with Supabase set. */
function demoAsk(): boolean | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    // The address now, or the one the website was first opened at (the app loads this file only when Notifications first
    // opens, by when the address may have moved on).
    const first = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.name;
    const asked = new URLSearchParams(window.location.search).get('r1') ?? (first ? new URL(first).searchParams.get('r1') : null);
    if (asked !== null) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept === 'alerts' ? true : null;
  } catch {
    return null;
  }
}

/** Whether this account gets the alerts answered on their rows. */
export function useAlertsLook(): boolean {
  const { currentUser } = useApp();
  // Asked at each draw (kept for the visit once seen).
  if (demoAsk()) return true;
  if ((ALERTS_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (ALERTS_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
