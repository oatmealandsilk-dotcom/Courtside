import type { HitRequest } from '@/data/types';
import { dayMoment } from './anytime';
import { daysAhead } from './format';

/**
 * A list of hits day by day (Dec 28, owner: "all the hits tomorrow will be grouped into like tomorrow and then there's
 * gonna be the next day"): the days in order, each card saying its own day (Jan 1). Inside a day the order they came in
 * is kept (yours first, full ones last: features/hits/order).
 */
export function byDay<T>(items: T[], hitOf: (item: T) => HitRequest, now = new Date()): T[] {
  const days = new Map<number, T[]>();
  for (const item of items) {
    const ahead = daysAhead(dayMoment(hitOf(item).startsAt), now);
    const day = days.get(ahead);
    if (day) day.push(item); else days.set(ahead, [item]);
  }
  return [...days.keys()].sort((a, b) => a - b).flatMap((d) => days.get(d)!);
}
