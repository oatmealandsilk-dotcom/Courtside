import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * "Your week says what happened" (Dec 15 round 2, #14; the motivation board's improvement 1, recap-new.png), waiting
 * on the owner's yes. The weekly recap loses its boxed card and reads the way Strava's and WHOOP's weeks do:
 *  - "Your biggest week yet" as its title, only when it is (the same rule as today's highlight);
 *  - one plain line under it ("6h 38m more than the week before.");
 *  - the app's stacked numbers (On court 9h 38m | Sessions 8 | Matches 3 won), as on a session post;
 *  - slimmer day bars;
 *  - "Your last 8 weeks": quiet bars, this week in green with its time over it;
 *  - the same share row and "Only you see this until you share it.";
 *  - the day streak under a hairline (its rules unchanged), any record the week beat, then Friends on a streak.
 * The Instagram picture the share row makes, a rest week and an empty week stay as they are.
 *
 * WEEKRECAP_LOOK 'on' turns it on for WEEKRECAP_FOR ('admins' to try it, then 'everyone'); the demo (no Supabase)
 * shows it to everyone once it is on. For pictures the demo website also takes `?r2=weekrecap` in the address (several
 * round 2 keys may be listed, comma separated; kept for the visit in sessionStorage 'courtside-r2'). Undo:
 * WEEKRECAP_LOOK = 'off'.
 */
export const WEEKRECAP_LOOK: 'off' | 'on' = 'off';
export const WEEKRECAP_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-r2';

/** The demo website's own pick (?r2=weekrecap, or a list holding it, kept for the visit). Never read with Supabase set. */
function demoAsk(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    // This file may first be read after the app has moved off the address it opened on: the opening address counts too.
    const opened = (typeof performance !== 'undefined' && (performance.getEntriesByType?.('navigation')[0] as { name?: string } | undefined)?.name) || '';
    const asked = new URLSearchParams(window.location.search).get('r2') ?? (opened ? new URL(opened).searchParams.get('r2') : null);
    if (asked != null) window.sessionStorage.setItem(ASK_KEY, asked);
    return (window.sessionStorage.getItem(ASK_KEY) ?? '').split(',').map((k) => k.trim()).includes('weekrecap');
  } catch {
    return false;
  }
}

const DEMO_ASK = demoAsk();

/** Whether this account gets the plain weekly recap. */
export function useWeekRecapLook(): boolean {
  const { currentUser } = useApp();
  if (DEMO_ASK) return true;
  if ((WEEKRECAP_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (WEEKRECAP_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}
