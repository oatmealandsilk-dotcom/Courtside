import type { ID, User } from '@/data/types';

/**
 * Rows by id, without walking the list (Dec 30): every name and face on a page looked its person up with `users.find(…)`,
 * so a page of 100 rows read a list of 3,000 people hundreds of times each time it was drawn. Here each list is walked
 * once, the first time anything is asked of it, and the answers are kept for as long as that very list is around: the
 * app never changes a list in place, it makes a new one, so an answer is never out of date.
 */
const kept = new WeakMap<object, Map<unknown, unknown>>();

/** The first row of the list with that id (the very row `list.find((x) => x.id === id)` gives), or nothing. Shared by everyone who asks, so only ever read. */
export interface ById<T> { get(id: ID | null | undefined): T | undefined; has(id: ID | null | undefined): boolean }

function indexOf<T extends object>(list: readonly T[], keysOf: (row: T) => (ID | null | undefined)[]): Map<unknown, unknown> {
  const map = new Map<unknown, unknown>();
  for (const row of list) for (const key of keysOf(row)) if (!map.has(key)) map.set(key, row);
  return map;
}

export function byId<T extends { id: ID }>(list: readonly T[]): ById<T> {
  let map = kept.get(list);
  if (!map) kept.set(list, map = indexOf(list, (row) => [row.id]));
  return map as unknown as ById<T>;
}

const keptFaces = new WeakMap<object, Map<unknown, unknown>>();
/** The same for a face, which is asked for by the person's id or by their avatar's seed: whoever comes first with either. */
export function byFace(users: readonly User[]): ById<User> {
  let map = keptFaces.get(users);
  if (!map) keptFaces.set(users, map = indexOf(users, (u) => [u.avatarSeed, u.id]));
  return map as unknown as ById<User>;
}

const keptCoaches = new WeakMap<object, Map<unknown, unknown>>();
/** The same for a coach, by the player they are. */
export function byPlayer<T extends { userId: ID }>(coaches: readonly T[]): ById<T> {
  let map = keptCoaches.get(coaches);
  if (!map) keptCoaches.set(coaches, map = indexOf(coaches, (c) => [c.userId]));
  return map as unknown as ById<T>;
}

const keptHandles = new WeakMap<object, Map<unknown, unknown>>();
/** The same for an @mention, by the handle in small letters. */
export function byHandle(users: readonly User[]): ById<User> {
  let map = keptHandles.get(users);
  if (!map) keptHandles.set(users, map = indexOf(users, (u) => [u.handle.toLowerCase()]));
  return map as unknown as ById<User>;
}
