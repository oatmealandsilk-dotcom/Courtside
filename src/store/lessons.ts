import { useCallback, useMemo } from 'react';

import { remote } from '@/data/remote';
import type { Coach, ID, Lesson, LessonPage, LessonPeople, LessonSetup, OpenLesson } from '@/data/types';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { demoLessons, demoOpen, demoPage, demoSetups } from '@/features/lessons/demo';
import * as haptics from '@/lib/haptics';

/*
 * Private lessons (migration 290): a coach's weekly hours, the times players can book, and the lessons themselves. Every
 * rule is the server's (who can set hours, who can book, what is free), so a booking waits for its yes: a time is never
 * shown as yours before it is.
 */

export interface LessonsState {
  /** Yours, as a player and as a coach, soonest first: undefined until read, 'off' on a database without lessons. */
  lessons: Lesson[] | 'off' | undefined;
  /** How your own lessons are set up; null when you have none. */
  lessonSetup: LessonSetup | null;
  /** Coaches' free times, by coach, as last read; null: they take none (or none from you). */
  lessonPages: Record<ID, LessonPage | null>;
  /** Coaches with a free time, for the open hits list. */
  openLessons: OpenLesson[] | undefined;
}

export const emptyLessons: LessonsState = { lessons: undefined, lessonSetup: null, lessonPages: {}, openLessons: undefined };

export interface LessonsActions {
  /** Your lessons and your setup, read again. False when they could not be (what was there stays). */
  loadLessons: () => Promise<boolean>;
  /** A coach's free times, visitors too. */
  loadLessonPage: (coachId: ID) => Promise<boolean>;
  loadOpenLessons: () => Promise<boolean>;
  /** Each of these throws a plain sentence when it cannot. */
  saveLessonSetup: (setup: LessonSetup) => Promise<void>;
  setLessonDayOff: (day: string, off: boolean) => Promise<void>;
  bookLesson: (coachId: ID, start: string, minutes: number, people: LessonPeople, price: number | null, place: string, forChild: boolean, note: string) => Promise<ID>;
  holdLessonTime: (start: string, minutes: number, heldFor: string) => Promise<void>;
  cancelLesson: (id: ID) => Promise<void>;
}

function lessonSentence(word: string): string {
  switch (word) {
    case 'adults_only': return 'Lessons are booked and taught by people 18 or over. If that’s you, add your birthday in Settings.';
    case 'not_coach': return 'Only approved coaches can take lessons.';
    case 'bad_hours': return 'Check the days, times and prices, then try again.';
    case 'blocked_words': return BLOCKED_WORDS_NOTE;
    case 'time_taken': return 'That time was just taken. Pick another.';
    case 'offer_gone': return 'Your coach just changed their lessons. Close this and pick again.';
    case 'too_many': return 'That’s the most you can have coming up at once.';
    case 'slow_down': return 'That’s a lot of bookings for one day. Try again tomorrow.';
    case 'not_found': return 'This isn’t there anymore.';
    case 'lesson_over': return 'This lesson has already started.';
    case 'own_lesson': return 'This is your own page. Players book you here.';
    case 'suspended': return 'Your account is suspended, so you can’t do that right now.';
    case 'not_ready': return 'Lessons aren’t switched on yet. Try again soon.';
    default: return 'That didn’t go through. Check your connection and try again.';
  }
}

interface Reads extends LessonsState { currentUserId: ID | null; coaches: Coach[] }

const inOrder = (list: Lesson[]) => [...list].sort((a, b) => a.startsAt.localeCompare(b.startsAt));

export function useLessons<S extends Reads>(
  stateRef: { current: S },
  setState: (update: (prev: S) => S) => void,
  live: (...ids: (ID | null | undefined)[]) => boolean,
): LessonsActions {
  const loadLessons = useCallback(async (): Promise<boolean> => {
    const you = stateRef.current.currentUserId;
    if (!you) return false;
    if (!live(you)) {
      setState((prev) => {
        if (prev.lessons) return prev;
        const demo = demoLessons(you, prev.coaches.find((c) => c.userId === you));
        return { ...prev, lessons: demo.lessons, lessonSetup: demo.setup };
      });
      return true;
    }
    try {
      const got = await remote.myLessons();
      if (stateRef.current.currentUserId !== you) return false;
      setState((prev) => (got === 'off' ? { ...prev, lessons: 'off', lessonSetup: null } : { ...prev, lessons: inOrder(got.lessons), lessonSetup: got.setup }));
      return true;
    } catch { return false; }
  }, [stateRef, setState, live]);

  const loadLessonPage = useCallback(async (coachId: ID): Promise<boolean> => {
    const you = stateRef.current.currentUserId;
    const put = (page: LessonPage | null) => setState((prev) => ({ ...prev, lessonPages: { ...prev.lessonPages, [coachId]: page } }));
    if (!live(coachId)) {
      const s = stateRef.current;
      const own = s.coaches.find((c) => c.id === coachId)?.userId === you;
      put(demoPage(coachId, own ? s.lessonSetup : demoSetups()[coachId], Array.isArray(s.lessons) ? s.lessons : []));
      return true;
    }
    try {
      const page = await remote.lessonPage(coachId);
      if (stateRef.current.currentUserId !== you) return false;
      put(page);
      return true;
    } catch { return false; }
  }, [stateRef, setState, live]);

  const loadOpenLessons = useCallback(async (): Promise<boolean> => {
    const you = stateRef.current.currentUserId;
    if (!you) return false;
    if (!live(you)) {
      setState((prev) => ({ ...prev, openLessons: demoOpen(prev.coaches, Array.isArray(prev.lessons) ? prev.lessons : [], you) }));
      return true;
    }
    try {
      const got = await remote.openLessons();
      if (stateRef.current.currentUserId !== you) return false;
      setState((prev) => ({ ...prev, openLessons: got }));
      return true;
    } catch { return false; }
  }, [stateRef, setState, live]);

  /** Sends it, then reads what is true now; `demo` is what it does where there is no server. */
  const change = useCallback(async <T,>(send: () => Promise<T>, demo: (prev: S) => S, demoOut: T): Promise<T> => {
    const you = stateRef.current.currentUserId;
    if (!you) throw new Error('Log in first.');
    if (!live(you)) { setState(demo); return demoOut; }
    try {
      const out = await send();
      await loadLessons();
      return out;
    } catch (e) {
      haptics.reject();
      void loadLessons();
      throw new Error(lessonSentence(e instanceof Error ? e.message : ''));
    }
  }, [stateRef, setState, live, loadLessons]);

  const saveLessonSetup = useCallback((setup: LessonSetup) => change(() => remote.setLessonSetup(setup), (p) => ({ ...p, lessonSetup: setup }), undefined), [change]);

  const setLessonDayOff = useCallback((day: string, off: boolean) => change(() => remote.setLessonDayOff(day, off), (p) => (p.lessonSetup
    ? { ...p, lessonSetup: { ...p.lessonSetup, daysOff: off ? [...p.lessonSetup.daysOff.filter((d) => d !== day), day] : p.lessonSetup.daysOff.filter((d) => d !== day) } } : p), undefined), [change]);

  const bookLesson = useCallback(async (coachId: ID, start: string, minutes: number, people: LessonPeople, price: number | null, place: string, forChild: boolean, note: string): Promise<ID> => {
    const id = `l-${Date.now().toString(36)}`;
    try {
      return await change(() => remote.bookLesson(coachId, start, minutes, people, price, place, forChild, note), (p) => {
        const page = p.lessonPages[coachId];
        const coach = p.coaches.find((c) => c.id === coachId);
        if (!page || !coach || !p.currentUserId) return p;
        const made: Lesson = {
          id, coachId, coachUserId: coach.userId, playerId: p.currentUserId, heldFor: null, startsAt: start, endsAt: new Date(Date.parse(start) + minutes * 60_000).toISOString(), tz: page.tz,
          people, price, place: page.place, forChild, note: note || null, cancelledBy: null, yours: false,
        };
        return { ...p, lessons: inOrder([...(Array.isArray(p.lessons) ? p.lessons : []), made]) };
      }, id);
    } catch (e) {
      // It may have gone through with only its answer lost: then this time is "taken", by the very person asking for it.
      const you = stateRef.current.currentUserId;
      const got = live(you) ? await remote.myLessons().catch(() => null) : null;
      const there = got && got !== 'off' ? got.lessons.find((l) => l.coachId === coachId && l.playerId === you && !l.cancelledBy && Date.parse(l.startsAt) === Date.parse(start)) : undefined;
      if (there) return there.id;
      throw e;
    } finally {
      // Booked, or taken by someone else meanwhile: the times as they are now.
      void loadLessonPage(coachId);
      void loadOpenLessons();
    }
  }, [stateRef, live, change, loadLessonPage, loadOpenLessons]);

  const holdLessonTime = useCallback(async (start: string, minutes: number, heldFor: string) => {
    await change(() => remote.holdLessonTime(start, minutes, heldFor), (p) => {
      const coach = p.coaches.find((c) => c.userId === p.currentUserId);
      if (!coach || !p.lessonSetup) return p;
      const made: Lesson = {
        id: `l-${Date.now().toString(36)}`, coachId: coach.id, coachUserId: coach.userId, playerId: null, heldFor: heldFor || null, startsAt: start, endsAt: new Date(Date.parse(start) + minutes * 60_000).toISOString(),
        tz: p.lessonSetup.tz, people: 1, price: null, place: p.lessonSetup.place, forChild: false, note: null, cancelledBy: null, yours: true,
      };
      return { ...p, lessons: inOrder([...(Array.isArray(p.lessons) ? p.lessons : []), made]) };
    }, '');
  }, [change]);

  const cancelLesson = useCallback(async (id: ID) => {
    const { lessons } = stateRef.current;
    const was = Array.isArray(lessons) ? lessons.find((l) => l.id === id) : undefined;
    await change(() => remote.cancelLesson(id), (p) => (Array.isArray(p.lessons)
      ? { ...p, lessons: p.lessons.flatMap((l) => (l.id !== id ? [l] : l.playerId ? [{ ...l, cancelledBy: l.yours ? 'coach' as const : 'player' as const }] : [])) } : p), undefined);
    if (was && !was.yours) { void loadLessonPage(was.coachId); void loadOpenLessons(); }
  }, [stateRef, change, loadLessonPage, loadOpenLessons]);

  return useMemo(
    () => ({ loadLessons, loadLessonPage, loadOpenLessons, saveLessonSetup, setLessonDayOff, bookLesson, holdLessonTime, cancelLesson }),
    [loadLessons, loadLessonPage, loadOpenLessons, saveLessonSetup, setLessonDayOff, bookLesson, holdLessonTime, cancelLesson],
  );
}
