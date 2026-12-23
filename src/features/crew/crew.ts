import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { useEffect, useState } from 'react';

import type { ID } from '@/data/types';
import { previousWeekKey, weekKey } from '@/features/commit/week';

/*
 * Your crew (Dec 23, owner: "the only way they can get in is if they refer to other people and start a group with
 * them too … Let's experiment with that for now, not final", and "don't push the thing live yet … but build it
 * out"). A crew is one of your feed groups (migration 67: it already has an invite link anyone can open, a join
 * page, members and admins, and it is open to teens) with a promise on top: each person picks how many times they
 * will play this week, and the crew's streak goes on only when everyone hits their number by Sunday night. Miss it
 * and it starts again at 0. The idea is Latent's (trylatent.co: friends, a study group's week, nudges), carried
 * to tennis.
 *
 * EXPERIMENT. Nothing here reaches the server yet: which group is your crew and your weekly number are kept on
 * this phone, and other people's counts come from the demo (or, on a real account, read as "not counted yet")
 * until migration 265 (supabase/migrations/20261223000265_crews.sql) is run, which needs the owner's OK.
 */

/** Show "Start your crew" in sign-up, after People you may know. */
export const CREW_STEP = false;

/** How many other people have to be in your crew before the app opens up, when the lock is on. */
export const CREW_MIN_OTHERS = 2;

/**
 * The lock: the rest of the app waits until your crew has CREW_MIN_OTHERS people besides you.
 * - 'off': never locked.
 * - 'web': only on the website (Apple's rules 3.1.1 and 3.2.2(vi) would very likely refuse it in the iPhone app).
 * - 'all': everywhere. For trying it in the simulator only; never ship it to the App Store.
 * 'off' for now: only ?crewlock=1 in the address turns it on, for that visit (crewLockForced), so it can be tried
 * without catching anyone (or the auto-tester). Switch to 'web' to try it on the website for real.
 */
export const CREW_LOCK: 'off' | 'web' | 'all' = 'off';

/** ?crewlock=1 on the website: the lock on, whatever CREW_LOCK says (to look at it in the demo). */
function crewLockForced(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try { return new URLSearchParams(window.location.search).get('crewlock') === '1' || sessionStorage.getItem('courtside-crewlock') === '1'; } catch { return false; }
}

/** Remembers ?crewlock=1 for the rest of this visit, so it survives the app's own page changes. */
export function noteCrewLockParam() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try { if (new URLSearchParams(window.location.search).get('crewlock') === '1') sessionStorage.setItem('courtside-crewlock', '1'); } catch { /* private mode */ }
}

// Read once as the app's code loads, while the address still has it.
noteCrewLockParam();

/** Whether the crew lock applies here. */
export function crewLockOn(): boolean {
  if (crewLockForced()) return true;
  if (CREW_LOCK === 'all') return true;
  return CREW_LOCK === 'web' && Platform.OS === 'web';
}

/** The pages open while the app waits for your crew: the crew itself, inviting, chats, settings, a group's link. */
export function openWhileLocked(pathname: string): boolean {
  return ['/crew', '/invite', '/settings', '/sign-in', '/birthday', '/agree', '/onboarding', '/photo', '/look', '/auto-log', '/first-move', '/crew-start', '/guidelines', '/privacy', '/terms', '/help', '/accounts', '/account'].includes(pathname)
    || pathname.startsWith('/messages') || pathname.startsWith('/g/') || pathname.startsWith('/user/') || pathname.startsWith('/group-invite');
}

/* ------------------------------ Saved on the phone ------------------------------ */

/** Your crew as this phone remembers it. */
export interface MyCrew {
  groupId: ID;
  /** Your number for each week: how many sessions you promised. */
  goal: number;
  /** When you started or joined it, so weeks before it don't count against the crew. */
  since: string;
}

/** A weekly number, kept between once and six times. */
export const GOAL_MIN = 1;
export const GOAL_MAX = 6;
export const clampGoal = (n: number) => Math.max(GOAL_MIN, Math.min(GOAL_MAX, Math.round(n) || 3));

const key = (me: ID) => `courtside-crew-${me}`;
const mine = new Map<ID, MyCrew | null>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

async function load(me: ID): Promise<MyCrew | null> {
  if (mine.has(me)) return mine.get(me) ?? null;
  try {
    const raw = await AsyncStorage.getItem(key(me));
    const got = raw ? (JSON.parse(raw) as MyCrew) : null;
    const ok = got && typeof got.groupId === 'string' ? { ...got, goal: clampGoal(got.goal) } : null;
    mine.set(me, ok);
    return ok;
  } catch {
    mine.set(me, null);
    return null;
  }
}

/** Saves which group is your crew and your number (null forgets it). */
export async function saveMyCrew(me: ID, crew: MyCrew | null) {
  mine.set(me, crew);
  tell();
  try {
    if (crew) await AsyncStorage.setItem(key(me), JSON.stringify(crew));
    else await AsyncStorage.removeItem(key(me));
  } catch { /* kept for this open */ }
}

/** Your crew as saved on this phone: undefined while it is read, then the crew or null. */
export function useMyCrewSaved(me: ID | null): MyCrew | null | undefined {
  const [got, setGot] = useState<MyCrew | null | undefined>(() => (me && mine.has(me) ? mine.get(me) ?? null : undefined));
  useEffect(() => {
    if (!me) { setGot(null); return undefined; }
    let live = true;
    const read = () => { void load(me).then((c) => { if (live) setGot(c); }); };
    read();
    listeners.add(read);
    return () => { live = false; listeners.delete(read); };
  }, [me]);
  return got;
}

/* ------------------------------ The week ------------------------------ */

/** One person's week in the crew. */
export interface CrewRow {
  id: ID;
  /** Sessions logged this week (Monday to Sunday). */
  done: number;
  /** Their number for the week. */
  goal: number;
  /** Not known: a real account before migration 265, for anyone but you. */
  unknown?: boolean;
}

/** Whether a row has hit its number. */
export const hit = (r: CrewRow) => !r.unknown && r.done >= r.goal;

/**
 * The crew's streak: weeks in a row, ending last week, in which everyone hit their number, plus this week once
 * everyone has. A week before the crew started doesn't count either way. `weeks` maps a week's Monday
 * ("2026-12-21") to everyone's rows for it.
 */
export function crewStreak(weeks: Map<string, CrewRow[]>, since: string, now: Date = new Date()): { weeks: number; thisWeekDone: boolean } {
  const thisKey = weekKey(now);
  const startKey = weekKey(since);
  const allHit = (rows: CrewRow[] | undefined) => !!rows && rows.length > 1 && rows.every(hit);
  const thisWeekDone = allHit(weeks.get(thisKey));
  let n = 0;
  let k = previousWeekKey(thisKey);
  for (let i = 0; i < 104 && k >= startKey; i++) {
    if (!allHit(weeks.get(k))) break;
    n++;
    k = previousWeekKey(k);
  }
  return { weeks: n + (thisWeekDone ? 1 : 0), thisWeekDone };
}

/** "Sam and Jo are done", "3 to go", for the top of the crew's week. */
export function crewLine(rows: CrewRow[], names: (id: ID) => string, me: ID): string {
  const left = rows.filter((r) => !hit(r) && !r.unknown);
  if (!rows.length) return '';
  if (!left.length) return 'Everyone hit their number this week';
  const mineLeft = left.find((r) => r.id === me);
  const togo = left.reduce((s, r) => s + Math.max(0, r.goal - r.done), 0);
  if (mineLeft && left.length === 1) return `Just you left: ${mineLeft.goal - mineLeft.done} to go`;
  if (left.length === 1) return `Waiting on ${names(left[0].id)}`;
  return `${togo} sessions to go between ${left.length} of you`;
}
