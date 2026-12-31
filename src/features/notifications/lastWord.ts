import type { Notification } from '@/data/types';

/**
 * Someone in for your hit, then out of it, then in again: only the last word counts, one row for each person and hit. A
 * server with step 296 keeps it that way itself; an older one files a row each time, and an app that is already open can
 * still hold the ones from before. "Sam is in for your hit" then stood on top of "Sam can’t make it" (sweep Dec 30).
 * Everything else stays, in its order.
 */
export function lastWords<T extends Pick<Notification, 'kind' | 'userId' | 'actorId' | 'targetId' | 'createdAt'>>(rows: T[]): T[] {
  const about = (n: T) => (n.kind === 'hit-join' || n.kind === 'hit-left' ? `${n.userId}:${n.actorId}:${n.targetId}` : null);
  const last = new Map<string, T>();
  let over = false;
  for (const n of rows) {
    const key = about(n);
    if (!key) continue;
    const was = last.get(key);
    if (was) over = true;
    if (!was || n.createdAt > was.createdAt) last.set(key, n);
  }
  return over ? rows.filter((n) => { const key = about(n); return !key || last.get(key) === n; }) : rows;
}
