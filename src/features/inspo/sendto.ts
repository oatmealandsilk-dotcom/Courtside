import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Round 2 #12 (Dec 15, "round 2: the next 10 improvements" board, shareout part, "Send to the people you played
 * with"; NOT picked yet, so it is committed off). The session Share screen (app/share-session) gets a "Send to" row
 * of faces under the colour dots, Spotify's way: Search first (today's Send sheet, app/share), then the players
 * tagged on the session, then your groups, then your recent chats. A tap on a face ticks it, the way today's Send
 * sheet does, and the Stories / Copy / Save / More row gives way to Send (Send separately · 2 for more than one);
 * one tap on it puts the post in each chat ticked. The separate Send circle goes. Drawn by features/inspo/SendToRow.
 *
 * Only people you can already message are in the row (AppContext's canMessage: the teen rule is unchanged, a teen
 * who does not follow you is simply not there), never anyone blocked, and a post shared to a group only offers
 * only chats inside that group, as the Send sheet does.
 *
 * 'off' is exactly today. SENDTO_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'. A demo build
 * (no Supabase) shows it to everyone when it is on.
 *
 * Preview, demo website only (never the live website, a store build or an update): ?r2=sendto turns it on, even
 * when off; ?r2= may name several round 2 looks at once (?r2=sendto,another), kept for the visit as that list in
 * sessionStorage 'courtside-r2'. Any other ?r2= list shows today here.
 *
 * Undo: SENDTO_LOOK back to 'off' and an update.
 */
export const SENDTO_LOOK: 'off' | 'on' = 'off';
export const SENDTO_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-r2';
const KEY = 'sendto';

/** The demo website's own pick (?r2=…, kept for the visit): true when its list has this look, false for a list without it, null when not asked. Never read with Supabase set. */
function demoAsk(): boolean | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    // This file may first be read after the app has moved off the address it opened on: the address the page was
    // loaded with counts too.
    const opened = (typeof performance !== 'undefined' && (performance.getEntriesByType?.('navigation')[0] as { name?: string } | undefined)?.name) || '';
    const asked = new URLSearchParams(window.location.search).get('r2') ?? (opened ? new URL(opened).searchParams.get('r2') : null);
    if (asked !== null) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    if (kept === null) return null;
    return kept.split(',').map((k) => k.trim()).includes(KEY);
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** Whether this account gets the "Send to" row of faces on the session Share screen. */
export function useSendToLook(): boolean {
  const { currentUser } = useApp();
  if (DEMO_ASK !== null) return DEMO_ASK;
  if ((SENDTO_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (SENDTO_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
