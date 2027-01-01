import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/*
 * The first day (Dec 29, owner: "Maybe we should do smth after the tutorial where it makes them do smth to feel more
 * hooked", then: ask why they came and take them somewhere that fits). One question, right after the tutorial: "What brings
 * you to CourtSide?", four photos (his pick, "A: photos"), and each answer opens on one small real thing to do: join a hit
 * or say which days you're free, follow players, vote, keep a photo. app/day-one.tsx is the page; DayOneStarter opens it.
 *
 * It stands in for "Players near you", the last page of sign-up, which 78% of new players skipped: with this on, sign-up
 * steps past that page (app/(auth)/first-move), so it is one page shorter. The page still opens from the profile.
 *
 * Asked once per account on this device, of an account made in the last day, and never again after it has been shown.
 * Someone not known to be an adult is never shown a stranger's hit, a town, or a stranger's photos here (each path says how).
 */
export const DAY_ONE: boolean = true;

/**
 * The next hit comes first (Dec 30, owner: "let's give them an experience as well to schedule his next hit … if they somehow
 * don't join or don't [schedule] a hit, then we will tell them to ask a question or make their first post"). The first page
 * points at the +, which opens the same Create box and Schedule a hit as ever (owner: "just put it in the + button like we
 * got"); then who it is with, or a link for a friend who isn't here yet; "Not yet" leads to a question or a first post.
 * Off, the question "What brings you to CourtSide?" is asked first, as before.
 */
export const NEXT_HIT_FIRST: boolean = true;

/**
 * "Keep my tennis memories": a photo kept for its own day, seen by you alone. On since database step 292 ran (Dec 31), which
 * lets a kept photo stay on the day that was picked.
 */
export const MEMORIES_ON: boolean = true;

/** What they came for; 'look' is "Just looking around". Kept on their profile (first_move, migration 292) for the admins' count. */
export type DayOneAnswer = 'hits' | 'people' | 'talk' | 'memories' | 'look' | 'ask' | 'post';

const key = (userId: string) => `courtside-day-one:${userId}`;

export async function dayOneAsked(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key(userId))) !== null;
  } catch {
    // A phone that refuses storage would otherwise be asked on every open.
    return true;
  }
}

export async function markDayOneAsked(userId: string): Promise<void> {
  try { await AsyncStorage.setItem(key(userId), new Date().toISOString()); } catch { /* read as asked, above */ }
}

/** The first page came up here less than this long ago: the rest of that day is its own, and the Groups welcome waits. */
const FIRST_DAY_MS = 20 * 3_600_000;
export async function inFirstDay(userId: string): Promise<boolean> {
  try {
    const at = Date.parse((await AsyncStorage.getItem(key(userId))) ?? '');
    return Number.isFinite(at) && Date.now() - at < FIRST_DAY_MS;
  } catch { return false; }
}

/* Whether the question is still on its way: "Get CourtSide on your iPhone" waits for it, so the two never land together. */
let coming = false;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function setDayOneComing(on: boolean): void {
  if (coming === on) return;
  coming = on;
  listeners.forEach((fn) => fn());
}
export const isDayOneComing = (): boolean => coming;
export function useDayOneComing(): boolean {
  return useSyncExternalStore(subscribe, () => coming, () => coming);
}

/* Whether the first day's page is what comes back once a hit is scheduled: it says so itself, so Schedule a hit doesn't. */
let says = false;
export function setFirstDaySays(on: boolean): void { says = on; }
export const firstDaySays = (): boolean => says;
