import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * "AI coach opens on today" (Dec 15, round 2 #16; the coaching board's improvement 3, coaching-work/ai-new.png).
 * Waiting for the owner's pick, so it is committed 'off'.
 *
 * On the AI coach's Ask page, before anything is asked, under the Ask / This week switch:
 *  - "Today", with the next tournament at its right when there is one ("4 weeks to LA Metro Open");
 *  - today's session from your own weekly plan (the coach's week, or the app's simpler one): named after its longest
 *    block as the week strip and the morning reminder are ("Serve +1 patterns"), then "2h 7m · Serve block, serve +1,
 *    fitness" under it;
 *  - tomorrow ("Tomorrow: rest" and "Then groundstrokes and movement on Wednesday", or tomorrow's session);
 *  - each opens that day in This week, as the morning reminder does;
 *  - the one quiet "Try" line follows today's session ("Walk me through today's serve block"), still no bubbles
 *    (Oct 25 rule). A rest day today keeps today's "What should I work on today?".
 * While the coach is still writing the week (no plan yet), the page is exactly today's. Not AI Coach Pro.
 *
 * AITODAY_LOOK 'on' turns it on for AITODAY_FOR ('admins' to try it, then 'everyone'); the demo (no Supabase) shows it
 * to everyone once on. For pictures, the demo website alone also takes ?r2=aitoday (several keys may be listed,
 * ?r2=aitoday,score), kept for the visit. Undo: AITODAY_LOOK = 'off'.
 */
export const AITODAY_LOOK: 'off' | 'on' = 'off';
export const AITODAY_FOR: 'admins' | 'everyone' = 'admins';

const KEY = 'aitoday';
const ASK_KEY = 'courtside-r2';

/** The demo website's own pick (?r2=a,b, kept for the visit as that list): never read with Supabase set. */
function demoAsked(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    // The address now, or the one the website was first opened at (it may have moved on by the time the coach opens).
    const first = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.name;
    const asked = new URLSearchParams(window.location.search).get('r2') ?? (first ? new URL(first).searchParams.get('r2') : null);
    if (asked !== null) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY) ?? '';
    return kept.split(',').map((k) => k.trim()).includes(KEY);
  } catch {
    return false;
  }
}

/** Whether this account's AI coach opens on today. */
export function useAiTodayLook(): boolean {
  const { currentUser } = useApp();
  if (demoAsked()) return true;
  if ((AITODAY_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (AITODAY_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
