import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { ID } from '@/data/types';
import { inFirstDay } from '@/features/dayOne/dayOne';
import { useTourOpen } from '@/features/tour/tourStore';
import { isTabPage } from '@/features/navigation/startTab';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/*
 * The groups welcome (Dec 30, owner: "in the next update show everyone a page … instead of the app it’s gonna be first
 * like welcome to the groups feature and it’s like you have to add two people in your group to continue or joining group
 * that’s invited you"): the first open after it goes out starts on app/groups-welcome instead of the app.
 *
 * - Once for each account, on the first of their phones or browsers they finish it on, or say Not now on.
 * - It never locks (owner, the same day, of three ways: "Push hard, but let them in"): "I don’t have anyone yet" always
 *   leads into the app, on the website and the phones. Apple's rule 5.1.1(v) would be against a lock there.
 * - It takes the app's place only as the app opens. An answer that comes later than OPENING_MS waits for the next open,
 *   so nobody is pulled off a page they are using.
 * - Nothing shows until database step 306 has run: the days picked in it are kept there.
 * - An account less than a day old has just been through sign-up, which asks for two friends itself: it comes the next day.
 */
export const GROUPS_WELCOME_ON: boolean = false; // built and tested, waits for the owner's word (Dec 30)

/** How many people it asks for, besides you. */
export const PEOPLE_NEEDED = 2;

const OPENING_MS = 8000;
const NEW_ACCOUNT_MS = 86_400_000;
export const WELCOME_PATH = '/groups-welcome';

/** ?groups=welcome in the demo's address: it comes up for that visit. */
const FORCED = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('groups') === 'welcome') sessionStorage.setItem('courtside-groups-welcome', '1');
    return sessionStorage.getItem('courtside-groups-welcome') === '1';
  } catch { return false; }
})();

const key = (me: ID) => `courtside-groups-welcome-${me}`;
/** Done with, or on the page now: nothing more is asked in this open. */
const settled = new Set<ID>();
const listeners = new Set<() => void>();
const settle = (me: ID) => { if (settled.has(me)) return; settled.add(me); listeners.forEach((l) => l()); };

/** Finished, or Not now: never by itself again here. */
export function welcomeDone(me: ID | null) {
  if (!me) return;
  settle(me);
  void AsyncStorage.setItem(key(me), '1').catch(() => undefined);
}

/** Whether the app should open on the welcome, now. `able`: signed in, set up, and nothing else to be answered first. */
export function useGroupsWelcome(able: boolean, pathname: string): boolean {
  const { currentUserId: me, currentUser, remoteLoaded, actions } = useApp();
  const touring = useTourOpen();
  const [, bump] = useState(0);
  const [due, setDue] = useState<ID | null>(null);
  useEffect(() => { const l = () => bump((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);

  const joined = Date.parse(currentUser?.joinedAt ?? '');
  const old = FORCED || (Number.isFinite(joined) && Date.now() - joined > NEW_ACCOUNT_MS);
  const where = useRef(pathname);
  where.current = pathname;
  const on = able && old && !!me && (FORCED || (GROUPS_WELCOME_ON && isSupabaseConfigured && remoteLoaded));
  // From when there was a page to look at: a slow connection never takes it away later.
  const shown = useRef(0);
  if (!shown.current && able && me) shown.current = Date.now();
  useEffect(() => {
    if (!on || !me || settled.has(me)) return undefined;
    let live = true;
    void (async () => {
      const seen = FORCED ? null : await AsyncStorage.getItem(key(me)).catch(() => '1');
      if (seen) { settle(me); return; }
      // A new player's first page and this one never come on the same day (an account a day old may have met the first an hour ago).
      if (!FORCED && await inFirstDay(me)) { settle(me); return; }
      const planned = await actions.everPlanned();
      // Done on another phone or browser: remembered here too.
      if (planned === true) { welcomeDone(me); return; }
      // Already reading something (a chat an alert opened): it waits for the next open too.
      if (planned === false && live && (FORCED || Date.now() - shown.current < OPENING_MS) && isTabPage(where.current)) setDue(me);
      else settle(me);
    })();
    return () => { live = false; };
  }, [on, me]); // eslint-disable-line react-hooks/exhaustive-deps

  // Once they are on it, it is theirs to leave: nothing sends them back.
  const here = pathname === WELCOME_PATH;
  useEffect(() => { if (here && me) settle(me); }, [here, me]);
  return on && due === me && !settled.has(me) && !here && !touring && isTabPage(pathname);
}
