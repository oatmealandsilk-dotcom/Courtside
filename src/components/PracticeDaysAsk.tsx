import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, usePathname } from 'expo-router';

import { isBusy } from '@/components/HitFollowUp';
import { isDemo } from '@/features/activity/flags';
import { weekKey } from '@/features/commit/week';
import { useOpenSettled } from '@/features/feed/warmup';
import { isTabPage } from '@/features/navigation/startTab';
import { GROUP_MIN, daysWords } from '@/features/practiceGroup/practiceGroup';
import { usePracticeGroup } from '@/features/practiceGroup/usePracticeGroup';
import { useTourBusy } from '@/features/tour/tourStore';
import { sheetOnTop } from '@/lib/goBack';
import { isShowing as toastShowing, show as showToast } from '@/lib/toast';
import { useAnyUploading } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';

/** After "How was the hit?" (2.5 s) has had its chance. */
const SETTLE_MS = 4000;
const RETRY_MS = 8000;
const HOLD_MS = 9000;
const key = (me: string) => `courtside-practice-asked-${me}`;

/**
 * "New week with Wakefield crew. Playing 3 days again? · Same · Change": once a week on this phone or browser, the first
 * time the app is open on one of its tabs, for someone in a practice group who has not said a number for this week (the
 * last one carries over if they never answer). Someone in a group of two or more with no practice group yet is asked to
 * pick their days instead. The app's own note at the top, never a phone alert, and never in the demo unless asked for
 * (?ask=days). Draws nothing itself.
 */
export function PracticeDaysAsk({ enabled }: { enabled: boolean }) {
  const { currentUserId, feedGroups, feedGroupsOn, actions } = useApp();
  const pathname = usePathname();
  const touring = useTourBusy();
  const uploading = useAnyUploading();
  const curtainDown = useOpenSettled();
  const live = enabled && !!currentUserId && (!isDemo(currentUserId) || demoWanted());
  // The week last asked about: undefined until read.
  const [asked, setAsked] = useState<string | null | undefined>(undefined);
  const [retry, setRetry] = useState(0);
  const up = useRef(false);

  useEffect(() => {
    if (!live || !currentUserId) return undefined;
    let on = true;
    setAsked(undefined);
    void AsyncStorage.getItem(key(currentUserId)).catch(() => weekKey()).then((v) => { if (on) setAsked(v); });
    return () => { on = false; };
  }, [live, currentUserId]);

  // Nothing is read from the server in a week already asked about.
  const open = live && asked !== undefined && asked !== weekKey();
  const practice = usePracticeGroup(open);
  useEffect(() => {
    if (open && practice !== undefined && practice !== 'off' && feedGroupsOn === null) void actions.loadFeedGroups();
  }, [open, practice, feedGroupsOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = practice && practice !== 'off' ? practice.rows.find((r) => r.id === currentUserId) : undefined;
  const group = practice && practice !== 'off' ? feedGroups.find((g) => g.id === practice.groupId)
    : practice === null ? feedGroups.find((g) => g.members.length >= GROUP_MIN) : undefined;
  const due = open && !!group && feedGroupsOn === true && (mine ? !mine.picked : practice === null);
  const clear = curtainDown && !touring && !uploading && isTabPage(pathname) && !isBusy(pathname);

  useEffect(() => {
    if (!due || !clear || !group || !currentUserId || up.current) return undefined;
    const t = setTimeout(() => {
      if (toastShowing() || sheetOnTop()) { setRetry((n) => n + 1); return; }
      up.current = true;
      const page = () => router.push({ pathname: '/practice-group', params: { group: group.id } });
      const goal = mine?.goal;
      showToast({
        title: goal ? `New week with ${group.name}` : `Start a streak with ${group.name}`,
        body: goal ? `Playing ${daysWords(goal)} again?` : 'How many days will you play this week?',
        icon: 'flame-outline',
        href: `/practice-group?group=${group.id}`,
        ...(goal ? { secondary: { label: 'Change', onPress: page } } : {}),
        action: goal
          ? { label: 'Same', onPress: () => { void actions.setPracticeDays(group.id, goal).catch((e: unknown) => showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' })); } }
          : { label: 'Pick', onPress: page },
        holdMs: HOLD_MS,
        onClosed: (how) => {
          up.current = false;
          if (how === 'replaced' || how === 'withdrawn') { setRetry((n) => n + 1); return; }
          const week = weekKey();
          setAsked(week);
          void AsyncStorage.setItem(key(currentUserId), week).catch(() => undefined);
        },
      });
    }, retry ? RETRY_MS : SETTLE_MS);
    return () => clearTimeout(t);
  }, [due, clear, group?.id, mine?.goal, currentUserId, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

/** ?ask=days in the demo's address. */
function demoWanted(): boolean {
  try { return typeof window !== 'undefined' && !!window.location && new URLSearchParams(window.location.search).get('ask') === 'days'; } catch { return false; }
}
