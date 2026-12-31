import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * "Search: people you know first" (Dec 15, round 2 #11; the people board's improvement 1, people-work/search-new.png),
 * waiting on the owner's yes, so it is committed 'off'.
 *
 * Before you type, Search shows:
 *  - "Find friends from your contacts" (the iPhone app only, where contacts can be read, as today), then "Invite friends
 *    to CourtSide" with your own link (share.courtsidebase.com/join?ref=handle, never the /invite page): a tap opens the
 *    phone's share sheet with that link, the way setup's last page does;
 *  - your recent searches, as today;
 *  - "Players you may know": the same people as today's suggestions (src/features/people/suggestions.ts: who may be
 *    shown, teens included, is unchanged), people who follow you first, saying Follow back. Each has one grey reason line
 *    with the level in words ("Follows you · NTRP 3.5", "You liked their post", "Coach · UTR 10.4") and an x that hides
 *    them for 30 days, the same memory as People you may know on Find Players (src/features/people/pymk.ts). See all
 *    shows the rest of the list in place;
 *  - this week's tags last.
 * Nothing about messaging changes; nothing on the server.
 *
 * 'off' is exactly today. SEARCHFIRST_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'. The demo
 * website (no Supabase) shows it to everyone once on; there ?r2=searchfirst (or a list, ?r2=searchfirst,other) shows it
 * with the switch off, for pictures. Undo: SEARCHFIRST_LOOK = 'off', then an update.
 */
export const SEARCHFIRST_LOOK: 'off' | 'on' = 'on';
export const SEARCHFIRST_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-r2';

/** The demo website's own picks (?r2=a,b, kept for the visit), or an empty list. Never read with Supabase set. */
function demoAsked(): string[] {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return [];
  try {
    // The address now, or the one the website was first opened at (Search opens later, by when the address has moved on).
    const first = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.name;
    const asked = new URLSearchParams(window.location.search).get('r2') ?? (first ? new URL(first).searchParams.get('r2') : null);
    if (asked !== null) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY) ?? '';
    return kept.split(',').map((k) => k.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

/** Shown only because the demo website's address asked for it (?r2=searchfirst), for pictures. */
export const searchFirstAsked = (): boolean => demoAsked().includes('searchfirst');

/** Whether this account gets "people you know first" on Search. */
export function useSearchFirstLook(): boolean {
  const { currentUser } = useApp();
  if (searchFirstAsked()) return true;
  if ((SEARCHFIRST_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (SEARCHFIRST_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
