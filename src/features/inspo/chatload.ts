import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * "Chats open instantly" (Dec 15 top-8 pictures, #8; system board, "Opening a chat: its shape, not a spinner"; NOT
 * picked yet, so it is committed off).
 *
 *  - 'off': a chat the app is still fetching (an alert tapped for a chat this phone has not loaded, a link, the other
 *    person new to this phone) is an empty page with the green spinner (CourtSpinner) until it comes in.
 *  - 'on':  the chat's own shape at once: the back arrow and, when the app already knows it, the name and face in the
 *    header (grey shapes in their place when it does not), grey shapes where the messages go (who it is with, a day
 *    line, a photo and three bubbles), breathing gently, and the message box's outline at the foot with its
 *    "Message…". Nothing in it can be tapped but Back. "This chat didn’t load" and "Conversation not found" are
 *    unchanged.
 *
 * CHATLOAD_FOR says who gets 'on': 'admins' to try it, then 'everyone'. A demo build (no Supabase) shows it to
 * everyone when it is on.
 *
 * Preview, demo website only (never the live website, a store build or an update): add ?r1=chatload to the address to
 * see it on; add &r1slow=1 as well (with or without r1) to have every chat opened take 3 seconds to come in, the way it
 * does on slow court wifi, so the loading page can be seen at all (the demo's chats are all on the phone already).
 *
 * Undo: CHATLOAD_LOOK back to 'off' and an update.
 */
export const CHATLOAD_LOOK: 'off' | 'on' = 'off';
export const CHATLOAD_FOR: 'admins' | 'everyone' = 'admins';

/**
 * The demo website's address as the page was first opened. The chat page's code is only read when a chat first
 * opens, by when the app's own pages have dropped the address's ?…, so the browser's record of the page's first load
 * is asked as well.
 */
function demoAsked(): URLSearchParams | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const first = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.name;
    return new URLSearchParams(window.location.search || (first ? new URL(first).search : ''));
  } catch { return null; }
}
const asked = demoAsked();
const DEMO_ON = !!asked && asked.getAll('r1').includes('chatload');

/** Demo only (&r1slow=1): how long a chat pretends to take to come in, in milliseconds; 0 everywhere else. */
export const DEMO_CHAT_WAIT = asked?.get('r1slow') === '1' ? 3000 : 0;

/** Whether this account sees a loading chat as its shape rather than a spinner. */
export function useChatLoadLook(): boolean {
  const { currentUser } = useApp();
  if (DEMO_ON) return true;
  if ((CHATLOAD_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (CHATLOAD_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
