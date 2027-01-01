import type { HitRequest } from '@/data/types';
import { dayMoment, isAnytime } from '@/features/hits/anytime';
import { clockWords } from '@/features/players/openToHit';
import { confirm } from '@/lib/confirm';

/*
 * Hits that repeat (Dec 28, owner: "we should be able to schedule reoccurring hits"). One is up at a time: after it has
 * been played the server posts the next (migration 277), the same day and time, court, game and invites. Each is an
 * ordinary hit with a chat of its own. Calling one off leaves the repeating on; Stop repeating ends it.
 */

/** Every how many days a hit comes round: every day, every week or every two. Left out: once. */
export type HitRepeat = 1 | 7 | 14;

/** One of your hits that repeats: its usual start by the clock, and where. */
export interface MyRepeat { id: string; every: HitRepeat; start: Date; place: string }

/** "Every day", "Every week", "Every 2 weeks". */
export const repeatWords = (every: HitRepeat): string => (every === 1 ? 'Every day' : every === 7 ? 'Every week' : 'Every 2 weeks');

/** "Every day at 9am", "Tuesdays at 6pm", "Every other Tuesday at 6pm", "Tuesdays, anytime". */
export function repeatTitle(start: Date, every: HitRepeat): string {
  const day = dayMoment(start).toLocaleDateString([], { weekday: 'long' });
  const days = every === 1 ? 'Every day' : every === 7 ? `${day}s` : `Every other ${day}`;
  return isAnytime(start) ? `${days}, anytime` : `${days} at ${clockWords(start)}`;
}

/** This phone's time zone, so a repeating hit keeps its time by the clock when the clocks change. */
export function phoneZone(): string | null {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; }
}

/**
 * "Call off this hit?" With one that repeats, the question says what happens to the rest, and can end them too.
 * `deleting`: asked from the page where you edit it, in Delete's words (Dec 31, owner: "You can also delete a hit when you
 * edit it"); it is the same calling off, and whoever is in gets the same note. `then` runs as the hit goes.
 */
export function confirmCallOff(hit: HitRequest, total: number, actions: { cancelHit: (id: string) => Promise<void>; stopRepeating: (id: string) => Promise<boolean> }, { deleting = false, then }: { deleting?: boolean; then?: () => void } = {}) {
  const message = total ? `It comes off Open hits, and ${total === 1 ? 'the player who’s in gets' : `the ${total} players who are in get`} a note.` : 'It comes off Open hits.';
  const title = deleting ? 'Delete this hit?' : 'Call off this hit?';
  const callOff = () => { const gone = actions.cancelHit(hit.id); then?.(); return gone; };
  if (!hit.repeats) {
    confirm({ title, message, confirmLabel: deleting ? 'Delete' : 'Call it off', destructive: true, onConfirm: callOff });
    return;
  }
  confirm({
    title, message: `${message} It repeats, so the next one still goes up unless you stop it.`,
    confirmLabel: deleting ? 'Delete just this one' : 'Call off just this one', destructive: true, onConfirm: callOff,
    // Stopped first: if that doesn't go through, a note says so and nothing is called off.
    also: { label: deleting ? 'Delete and stop repeating' : 'Call off and stop repeating', destructive: true, onPress: async () => { if (await actions.stopRepeating(hit.id)) await callOff(); } },
  });
}

/** "Stop repeating?" The one that is up stays up. */
export function confirmStopRepeating(id: string, stop: (id: string) => Promise<boolean>, then?: () => void) {
  confirm({ title: 'Stop repeating?', message: 'A hit already up stays on. No more go up after it.', confirmLabel: 'Stop repeating', onConfirm: async () => { if (await stop(id)) then?.(); } });
}
