import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, usePathname } from 'expo-router';

import { useOpenSettled } from '@/features/feed/warmup';
import { isTabPage } from '@/features/navigation/startTab';
import { needGroupSoon } from '@/features/practiceGroup/practiceGroup';
import { useNeedsGroup } from '@/features/practiceGroup/usePracticeGroup';
import { localDay } from '@/features/practice/stats';
import { useTourBusy } from '@/features/tour/tourStore';
import { sheetOnTop } from '@/lib/goBack';
import { isShowing as toastShowing } from '@/lib/toast';
import { useAnyUploading } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';

const SETTLE_MS = 2000;
const RETRY_MS = 5000;
const key = (me: string) => `courtside-group-notice-${me}`;

/**
 * The week before the lock (owner, Dec 25: "Give them a week first"): once a day, on one of the tabs, someone in no
 * group of two or more gets the page they will wait on (app/need-group), with the day it starts and Not now. Only on
 * the website, where the lock is. Draws nothing itself.
 */
export function NeedGroupNotice({ enabled }: { enabled: boolean }) {
  const { currentUserId } = useApp();
  const pathname = usePathname();
  const touring = useTourBusy();
  const uploading = useAnyUploading();
  const settled = useOpenSettled();
  const needs = useNeedsGroup();
  const live = enabled && needs === true && !!needGroupSoon();
  // The day it was last shown: undefined until read.
  const [shown, setShown] = useState<string | null | undefined>(undefined);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!live || !currentUserId) return undefined;
    let on = true;
    void AsyncStorage.getItem(key(currentUserId)).catch(() => localDay(new Date())).then((v) => { if (on) setShown(v); });
    return () => { on = false; };
  }, [live, currentUserId]);

  const due = live && shown !== undefined && shown !== localDay(new Date()) && settled && !touring && !uploading && isTabPage(pathname);
  useEffect(() => {
    if (!due || !currentUserId) return undefined;
    const t = setTimeout(() => {
      if (toastShowing() || sheetOnTop()) { setRetry((n) => n + 1); return; }
      const today = localDay(new Date());
      setShown(today);
      void AsyncStorage.setItem(key(currentUserId), today).catch(() => undefined);
      router.push('/need-group');
    }, retry ? RETRY_MS : SETTLE_MS);
    return () => clearTimeout(t);
  }, [due, currentUserId, retry]);

  return null;
}
