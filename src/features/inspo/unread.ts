import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Unread chats stand out (Dec 15 "top 8 improvements", #3; picture messages-list-new.png). The Messages list the way
 * Instagram's inbox reads: a chat with something new has a bold name, a bold last message and one green dot at the
 * row's right; every other chat is quiet (a regular name, grey words). The time sits in grey after the last message
 * ("Sam called off this hit · 13m") instead of green at the top right, and the selected filter (All / Groups /
 * Coaches) is a soft grey chip, not a black one, the others outlined. Same words, same rows, same swipes and holds.
 *
 * 'off' is exactly today. UNREAD_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'.
 * The demo website (no Supabase) shows it to everyone; there ?r1=unread turns it on for comparison pictures (kept for
 * the visit). Undo: UNREAD_LOOK = 'off', then an update.
 */
export const UNREAD_LOOK: 'off' | 'on' = 'off';
export const UNREAD_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-r1';

/** The demo website's own pick (?r1=unread, kept for the visit), or false. Never read with Supabase set. */
function demoAsk(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    // This file is first read when Messages opens, after the app may have moved off the address it opened on: the
    // address the page was loaded with counts too.
    const opened = (typeof performance !== 'undefined' && (performance.getEntriesByType?.('navigation')[0] as { name?: string } | undefined)?.name) || '';
    const asked = new URLSearchParams(window.location.search).get('r1') ?? (opened ? new URL(opened).searchParams.get('r1') : null);
    if (asked) window.sessionStorage.setItem(ASK_KEY, asked);
    return window.sessionStorage.getItem(ASK_KEY) === 'unread';
  } catch {
    return false;
  }
}

const DEMO_ASK = demoAsk();

/** Whether this account gets the quieter Messages list where unread chats stand out. */
export function useUnreadLook(): boolean {
  const { currentUser } = useApp();
  if (DEMO_ASK) return true;
  if ((UNREAD_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (UNREAD_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
