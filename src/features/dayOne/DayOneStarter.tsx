import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { router, usePathname } from 'expo-router';

import { useCurtainDown } from '@/features/feed/warmup';
import { isTabPage } from '@/features/navigation/startTab';
import { useTourHeld } from '@/features/tour/tourHold';
import { TOUR_ON, hasSeenTour, isNewAccount } from '@/features/tour/tourSeen';
import { useTourBusy } from '@/features/tour/tourStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAnyUploading } from '@/lib/uploads';
import { useResponsive } from '@/lib/useResponsive';
import { useApp } from '@/store/AppContext';
import { DAY_ONE, dayOneAsked, markDayOneAsked, setDayOneComing } from './dayOne';

/** Where no tutorial came just before, the page has a moment of its own; after one, their court follows straight on. */
const SETTLE_MS = 900;
const AFTER_TOUR_MS = 160;

/** The demo's ?tour=new plays a new account, so what follows the tutorial can be seen there too. */
const PRETEND_NEW = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try { return new URLSearchParams(window.location.search).get('tour') === 'new'; } catch { return false; }
})();

/**
 * Opens "What brings you to CourtSide?" by itself, once, for a new account: on one of the four tabs with nothing over it,
 * after the tutorial has ended (however it ended), or straight away on a computer, where the tutorial does not run. Draws
 * nothing. The same on a phone and in a browser.
 */
export function DayOneStarter({ enabled }: { enabled: boolean }) {
  const { currentUserId, currentUser } = useApp();
  const pathname = usePathname();
  const { isPhone } = useResponsive();
  const touring = useTourBusy();
  const held = useTourHeld();
  const toured = useRef(false);
  if (touring) toured.current = true;
  const posting = useAnyUploading();
  const curtainDown = useCurtainDown();
  const fresh = isNewAccount(currentUser?.joinedAt) || PRETEND_NEW;
  const ask = DAY_ONE && enabled && fresh && !!currentUserId;
  const onTab = isTabPage(pathname);

  // Known to be coming (or not) as soon as the account is, so nothing else takes the moment.
  useEffect(() => {
    if (!ask || !currentUserId) { setDayOneComing(false); return undefined; }
    let live = true;
    void dayOneAsked(currentUserId).then((asked) => { if (live) setDayOneComing(!asked); });
    return () => { live = false; };
  }, [ask, currentUserId]);

  useEffect(() => {
    if (!ask || !currentUserId || !onTab || touring || held || posting || !curtainDown) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      if (await dayOneAsked(currentUserId)) return;
      // On a phone the tutorial comes first: this waits for it to have been, not only to be closed.
      if (isPhone && TOUR_ON && !(await hasSeenTour(currentUserId))) return;
      if (!live) return;
      timer = setTimeout(() => {
        void markDayOneAsked(currentUserId);
        setDayOneComing(false);
        router.push('/day-one');
      }, toured.current ? AFTER_TOUR_MS : SETTLE_MS);
    })();
    return () => { live = false; clearTimeout(timer); };
  }, [ask, currentUserId, onTab, touring, held, posting, curtainDown, isPhone]);
  return null;
}
