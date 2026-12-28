import type { HitRequest } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { clockWords } from '@/features/players/openToHit';
import { confirm } from '@/lib/confirm';

/*
 * Hits that repeat (Dec 28, owner: "we should be able to schedule reoccurring hits"). One is up at a time: after it has
 * been played the server posts the next (migration 277), the same day and time, court, game and invites. Each is an
 * ordinary hit with a chat of its own. Calling one off leaves the repeating on; Stop repeating ends it.
 */

/** How often a hit comes round: every week, or every two. Left out: once. */
export type HitRepeat = 1 | 2;

/** "Every week", "Every 2 weeks". */
export const repeatWords = (weeks: HitRepeat): string => (weeks === 1 ? 'Every week' : 'Every 2 weeks');

/** "Tuesdays at 6pm", "Every other Tuesday at 6pm", "Tuesdays, anytime". */
export function repeatTitle(start: Date, weeks: HitRepeat): string {
  const day = dayMoment(start).toLocaleDateString([], { weekday: 'long' });
  const days = weeks === 1 ? `${day}s` : `Every other ${day}`;
  return isAnytime(start) ? `${days}, anytime` : `${days} at ${clockWords(start)}`;
}

/** This phone's time zone, so a repeating hit keeps its time by the clock when the clocks change. */
export function phoneZone(): string | null {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; }
}

/** "Call off this hit?" With one that repeats, the question says what happens to the rest, and can end them too. */
export function confirmCallOff(hit: HitRequest, total: number, actions: { cancelHit: (id: string) => Promise<void>; stopRepeating: (id: string) => Promise<boolean> }) {
  const message = total ? `It comes off Open hits, and ${total === 1 ? 'the player who’s in gets' : `the ${total} players who are in get`} a note.` : 'It comes off Open hits.';
  if (!hit.repeats) {
    confirm({ title: 'Call off this hit?', message, confirmLabel: 'Call it off', destructive: true, onConfirm: () => actions.cancelHit(hit.id) });
    return;
  }
  confirm({
    title: 'Call off this hit?', message: `${message} It repeats, so the next one still goes up unless you stop it.`,
    confirmLabel: 'Call off just this one', destructive: true, onConfirm: () => actions.cancelHit(hit.id),
    // Stopped first: if that doesn't go through, a note says so and nothing is called off.
    also: { label: 'Call off and stop repeating', destructive: true, onPress: async () => { if (await actions.stopRepeating(hit.id)) await actions.cancelHit(hit.id); } },
  });
}

/** "Stop repeating?" The one that is up stays up. */
export function confirmStopRepeating(hit: HitRequest, stop: (id: string) => Promise<boolean>) {
  confirm({ title: 'Stop repeating?', message: 'This hit stays on. No more go up after it.', confirmLabel: 'Stop repeating', onConfirm: async () => { await stop(hit.id); } });
}
