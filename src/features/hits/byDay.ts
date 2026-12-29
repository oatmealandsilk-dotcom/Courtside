import type { HitRequest, ID } from '@/data/types';
import { SHORT_DATE, inWords } from '@/lib/format';
import { dayMoment } from './anytime';
import { daysAhead } from './format';

/**
 * A list of hits under day headings (Dec 28, owner: "all the hits tomorrow will be grouped into like tomorrow and then
 * there's gonna be the next day ... if there's no hits and they won't appear"): the days in order, only those with a hit.
 * Inside a day the order they came in is kept (yours first, full ones last: features/hits/order). `starts` says which hits
 * open a day, and the heading over each.
 */
export function byDay<T>(items: T[], hitOf: (item: T) => HitRequest, now = new Date()): { items: T[]; starts: Map<ID, DayName> } {
  const days = new Map<number, T[]>();
  for (const item of items) {
    const ahead = daysAhead(dayMoment(hitOf(item).startsAt), now);
    const day = days.get(ahead);
    if (day) day.push(item); else days.set(ahead, [item]);
  }
  const order = [...days.keys()].sort((a, b) => a - b);
  return {
    items: order.flatMap((d) => days.get(d)!),
    starts: new Map(order.map((d) => { const first = hitOf(days.get(d)![0]); return [first.id, dayName(first.startsAt, d)]; })),
  };
}

export interface DayName { name: string; date: string }

/** "Today", "Tomorrow", "Wednesday", with its date beside it; a week or more off, the date alone goes on saying which one. */
function dayName(startsAt: string, ahead: number): DayName {
  const d = dayMoment(startsAt);
  const date = inWords(d, SHORT_DATE);
  if (ahead === -1) return { name: 'Yesterday', date };
  return { name: ahead === 0 ? 'Today' : ahead === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'long' }), date };
}
