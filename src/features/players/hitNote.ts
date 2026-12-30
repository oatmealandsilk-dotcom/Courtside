import type { ID, LastSeen, User } from '@/data/types';
import { notKnownAdult } from '@/features/players/age';
import { liveCheckIn } from '@/features/players/checkIn';
import { isOpenToHit } from '@/features/players/openToHit';
import { cutWords } from '@/lib/cutWords';

/** The longest note (migration 270 keeps the same): short enough to read whole beside a face. */
export const HIT_NOTE_MAX = 40;

/** A note as the server keeps it: one line, trimmed. Empty means none. */
export const cleanHitNote = (words: string | null | undefined) => cutWords((words ?? '').replace(/\s+/g, ' ').trim(), HIT_NOTE_MAX).trim();

/** How saving one went: 'blocked' when its words break the rules. */
export type HitNoteSaved = 'saved' | 'blocked' | 'not-up' | 'failed';

/** Up to hit right now, by your ring or by the button on the map: a note lasts exactly as long. */
export const youAreUp = (me: User | null | undefined, lastSeen: Record<ID, LastSeen>) => !!me && (isOpenToHit(me) || !!liveCheckIn(lastSeen, me.id, Date.now()));

/**
 * Who a note written now would reach. Players in your town only when your ring is on (they see that ring); up by the
 * button on the map alone, it is for friends, and stays so even if your ring goes on later.
 */
export function hitNoteAudience(me: User): string {
  const town = notKnownAdult(me) || !isOpenToHit(me) ? '' : me.location.split(',')[0].trim();
  return town ? `Players in ${town} can read it while you’re up.` : 'Friends who follow you back can read it while you’re up.';
}
