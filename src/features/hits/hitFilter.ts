import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HitRequest, ID, PlayerProfile, User } from '@/data/types';
import { dayMoment } from './anytime';
import { daysAhead } from './format';

/*
 * Find a hit's filter (Dec 30, owner: "We can have a small filter button for the hits which they can filter"): how far you'll
 * go, which day and what level. Remembered on this phone, per account, so it is set once. A player had been shown a hit an
 * hour's drive away with nothing to say "not that far".
 */

export const FILTER_MILES = [5, 10, 15, 25, 50] as const;
export type FilterMiles = (typeof FILTER_MILES)[number];
export type FilterWhen = 'any' | 'today' | 'tomorrow' | 'weekend';
export type FilterLevel = 'any' | 'mine';
export interface HitFilter { miles: FilterMiles; when: FilterWhen; level: FilterLevel }

/** Before anything is picked: about what counts as near everywhere else in the app (NEAR_HIT_MILES). */
export const FIRST_FILTER: HitFilter = { miles: 15, when: 'any', level: 'any' };

export const WHEN_WORDS: Record<FilterWhen, string> = { any: 'Any day', today: 'Today', tomorrow: 'Tomorrow', weekend: 'Weekend' };

const key = (userId: ID) => `courtside-hit-filter-${userId}`;
const kept = new Map<ID, HitFilter>();
const asked = new Set<ID>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

function asFilter(raw: unknown): HitFilter {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<HitFilter>;
  return {
    miles: FILTER_MILES.find((m) => m === v.miles) ?? FIRST_FILTER.miles,
    when: v.when && v.when in WHEN_WORDS ? v.when : 'any',
    level: v.level === 'mine' ? 'mine' : 'any',
  };
}

/** The filter, and whether what this phone kept has been read yet. */
export function useHitFilter(userId: ID | null | undefined): { filter: HitFilter; read: boolean } {
  const filter = useSyncExternalStore(listen, () => (userId ? kept.get(userId) : undefined), () => undefined);
  useEffect(() => {
    if (!userId || asked.has(userId)) return;
    asked.add(userId);
    AsyncStorage.getItem(key(userId))
      .then((text) => (text ? asFilter(JSON.parse(text)) : FIRST_FILTER))
      .catch(() => FIRST_FILTER)
      // (Picked while that was on its way: what was picked stands.)
      .then((was) => { if (!kept.has(userId)) { kept.set(userId, was); tell(); } });
  }, [userId]);
  return { filter: filter ?? FIRST_FILTER, read: !userId || !!filter };
}

export function saveHitFilter(userId: ID, next: HitFilter): void {
  const clean = asFilter(next);
  kept.set(userId, clean);
  tell();
  // The day is for this visit: "Today" kept till next week would hide everything with no word of why.
  void AsyncStorage.setItem(key(userId), JSON.stringify({ ...clean, when: 'any' })).catch(() => undefined);
}

/** Whether a hit is on the day picked. The weekend: the Saturday and Sunday coming, or the one it is. */
export function fitsWhen(startsAt: string, when: FilterWhen, now = new Date()): boolean {
  if (when === 'any') return true;
  const day = dayMoment(startsAt);
  const ahead = daysAhead(day, now);
  if (when === 'today') return ahead === 0;
  if (when === 'tomorrow') return ahead === 1;
  // Till this week's Sunday, whatever today is (Sunday is 0: today).
  return (day.getDay() === 0 || day.getDay() === 6) && ahead >= 0 && ahead <= (7 - now.getDay()) % 7;
}

type Level = Pick<PlayerProfile, 'skillSystem' | 'rating'>;
/** How far apart two levels may be and still be "around" each other, on each scale. */
const AROUND: Record<string, number> = { NTRP: 0.5, UTR: 1, ITF: 1 };

/** A hit open to your level: to any level, or to a range (on your own scale) you are in. */
export function hitFitsLevel(hit: Pick<HitRequest, 'levelMin' | 'levelMax'>, poster: Level | undefined, mine: Level | undefined): boolean {
  if (hit.levelMin === undefined && hit.levelMax === undefined) return true;
  if (!mine?.rating || poster?.skillSystem !== mine.skillSystem) return false;
  return mine.rating >= (hit.levelMin ?? 0) && mine.rating <= (hit.levelMax ?? 99);
}

/** A player around your level, on the same scale. */
export function playerFitsLevel(user: Pick<User, 'profile'>, mine: Level | undefined): boolean {
  const theirs = user.profile;
  if (!mine?.rating || !theirs?.rating || theirs.skillSystem !== mine.skillSystem) return false;
  return Math.abs(theirs.rating - mine.rating) <= (AROUND[mine.skillSystem] ?? 0.5) + 1e-6;
}

/** "within 10 miles": what the count is of. */
export const withinWords = (miles: number): string => `within ${miles} miles`;
