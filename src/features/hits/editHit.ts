import type { HitRequest, ID } from '@/data/types';
import { dayMoment, isAnytime } from './anytime';
import { joinedCount } from './audience';
import { daysAhead } from './format';

/** What the poster can change on a hit already up (migration 276). Only what is there is changed; `null` takes a level, a name or a note off. */
export interface HitChanges {
  startsAt?: string;
  place?: HitRequest['place'];
  format?: HitRequest['format'];
  spots?: number;
  level?: { min: number; max: number } | null;
  title?: string | null;
  note?: string | null;
}

/** Your own hit, still on and not started: it can be changed. */
export const canEditHit = (hit: HitRequest, me: ID | null | undefined, now = Date.now()): boolean =>
  !!me && hit.authorId === me && !hit.cancelled && Date.parse(hit.startsAt) > now;

/** The hit as it is with these changes. */
export function withChanges(hit: HitRequest, c: HitChanges): HitRequest {
  return {
    ...hit,
    ...(c.startsAt ? { startsAt: c.startsAt } : {}),
    ...(c.place ? { place: c.place } : {}),
    ...(c.format ? { format: c.format } : {}),
    ...(c.spots ? { spots: Math.max(c.spots, joinedCount(hit)) } : {}),
    ...(c.level !== undefined ? { levelMin: c.level?.min, levelMax: c.level?.max } : {}),
    ...(c.title !== undefined ? { title: c.title || undefined } : {}),
    ...(c.note !== undefined ? { note: c.note || undefined } : {}),
  };
}

/** Whether the players in it are told: only when the time, the court or the game changes (the server's rule). */
export const tellsPlayers = (c: HitChanges): boolean => !!(c.startsAt || c.place || c.format);

/** "now tomorrow at 6:00 PM · Alder Park": the line in the hit's chat, as the server words it (the demo writes its own). */
export function changedWords(hit: HitRequest, formatChanged: boolean, now = new Date()): string {
  const d = dayMoment(hit.startsAt);
  const days = daysAhead(d, now);
  const day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : d.toLocaleDateString('en-US', days < 7 ? { weekday: 'long' } : { weekday: 'long', month: 'short', day: 'numeric' });
  const time = isAnytime(hit.startsAt) ? 'anytime' : `at ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  const game = !formatChanged ? '' : hit.format === 'hit' ? 'just hitting, ' : `${hit.format}, `;
  return `now ${game}${day} ${time} · ${hit.place.name}`;
}
