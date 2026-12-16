import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * "Welcome shows a real post" (Dec 15, round 2 #9; the first-run board's improvement 1, welcome-new.png), on for
 * everyone since the evening of Dec 15 (asked "first screen for new people shows a real post?", the owner answered
 * "Do what u think is best for this"; it was turned on for him). The welcome's second moment ("Log every session.")
 * stops being the grey session box with its giant numbers and shows a session the way the feed does: made-up Sam
 * Rivera, "Today at 6:10pm · Griffith Park", the title "Evening practice", Time / Max heart rate / Avg in the feed's
 * stacked numbers, a court picture edge to edge (drawn, no photo ships with the app: features/inspo/WelcomePost), then
 * the heart, the comment bubble and "Maya Chen and 11 others". The lockup, the headline, the dots, the buttons and the
 * other two moments stay as they are.
 *
 * 'off' is exactly today. WELCOME_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'. The welcome is
 * shown before anyone signs in, so with 'admins' a real phone or the website shows it to nobody (no account is known
 * yet): try it in the demo, then go straight to 'everyone'. The demo website (no Supabase) shows it to everyone when
 * on, and there ?r2=welcome shows it even when off, for comparison pictures (?r2= may name several looks, commas
 * between; any list without "welcome" shows today). Undo: WELCOME_LOOK = 'off', then an update.
 */
export const WELCOME_LOOK: 'off' | 'on' = 'on';
export const WELCOME_FOR: 'admins' | 'everyone' = 'everyone';
/** Phones (iPhone, Android) keep today's box until the real post has been seen on an iPhone; the website has it now (Dec 15). Turn on: true, then an update. */
export const WELCOME_ON_PHONES = false;

const ASK_KEY = 'courtside-r2';

/** The demo website's own pick (?r2=welcome or a list holding it, kept for the visit): true / false when asked, null when not. Never read with Supabase set. */
function demoAsk(): boolean | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('r2');
    if (asked) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept ? kept.split(',').map((k) => k.trim()).includes('welcome') : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();

/** Whether this visitor's welcome shows the real post on its second moment. */
export function useWelcomeLook(): boolean {
  const { currentUser } = useApp();
  if (DEMO_ASK !== null) return DEMO_ASK;
  if ((WELCOME_LOOK as string) !== 'on') return false;
  if (Platform.OS !== 'web' && !WELCOME_ON_PHONES) return false;
  if (!isSupabaseConfigured) return true;
  return (WELCOME_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
