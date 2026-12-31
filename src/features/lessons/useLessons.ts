import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';

import type { ID, Lesson, LessonPage } from '@/data/types';
import { useApp } from '@/store/AppContext';

/** Reads now, each time the page comes to the front, as the app does, and once a minute while `watch`. */
function useFresh(on: boolean, key: string, load: () => Promise<boolean>, watch: boolean): { failed: boolean; again: () => void } {
  const [failed, setFailed] = useState(false);
  const focused = useIsFocused();
  const read = () => { void load().then((ok) => setFailed(!ok)); };
  useEffect(() => {
    if (!on || !focused) return undefined;
    read();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') read(); });
    const timer = watch ? setInterval(() => { if (AppState.currentState === 'active') read(); }, 60_000) : undefined;
    return () => { sub.remove(); if (timer) clearInterval(timer); };
  }, [on, focused, key, watch]); // eslint-disable-line react-hooks/exhaustive-deps
  return { failed, again: () => { setFailed(false); read(); } };
}

/** Your lessons (yours to take and yours to teach). `undefined` while they are on their way; `failed`: never read, and the last try didn't go through. */
export function useMyLessons(watch = false, on = true): { lessons: Lesson[] | 'off' | undefined; failed: boolean; again: () => void } {
  const { currentUserId, lessons, actions, coaches } = useApp();
  // (A coach's own row can arrive after the account: then read once more.)
  const { failed, again } = useFresh(on && !!currentUserId, `${currentUserId}|${coaches.some((c) => c.userId === currentUserId)}`, actions.loadLessons, watch);
  return { lessons, failed: failed && lessons === undefined, again };
}

/** A coach's free times, visitors too: null when they take no lessons, undefined on the way. */
export function useLessonPage(coachId: ID | undefined): { page: LessonPage | null | undefined; failed: boolean; again: () => void } {
  const { lessonPages, currentUserId, actions, ready } = useApp();
  const { failed, again } = useFresh(!!coachId && ready, `${coachId}|${currentUserId}`, () => actions.loadLessonPage(coachId!), true);
  const page = coachId ? lessonPages[coachId] : undefined;
  return { page, failed: failed && page === undefined, again };
}
