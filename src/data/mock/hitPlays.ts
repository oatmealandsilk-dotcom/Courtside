import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import type { HitPlay, HitRequest, PracticeSession } from '../types';
import { DEMO_PARK } from './courts';
import { CURRENT_USER_ID } from './users';

/*
 * The demo website's own way to see hits log themselves (features/hits/plays), by its address and kept for the visit:
 * ?hits=ask "Did you hit with Mira?" opens by itself after her hit; ?hits=group the same for four; ?hits=now her hit
 * starts in ten minutes (Start the clock, and Finish hit once it runs); ?hits=on it began 75 minutes ago; ?hits=told she said you both played. Without it
 * the demo's note at the top asks, as before.
 */
const KEPT = 'courtside-demo-hits';
export function demoHitsOf(): string | null {
  if (isSupabaseConfigured || Platform.OS !== 'web') return null;
  try {
    const now = new URLSearchParams(window.location.search).get('hits');
    if (now && ['ask', 'group', 'now', 'on', 'told'].includes(now)) window.sessionStorage.setItem(KEPT, now);
    return window.sessionStorage.getItem(KEPT);
  } catch { return null; }
}
// While the address still says it (signing in moves to another page).
demoHitsOf();

const PAST = 'hit-demo-6';

export function demoHitsToo(hits: HitRequest[]): HitRequest[] {
  const kind = demoHitsOf();
  if (kind === 'group') return hits.map((h) => (h.id === PAST ? { ...h, format: 'doubles' as const, spots: 3, joinedIds: [CURRENT_USER_ID, 'u-dev', 'u-priya'] } : h));
  if (kind !== 'now' && kind !== 'on') return hits;
  const c = DEMO_PARK(1);
  // On a whole minute, as every set start is: opened in a minute's last second it read as Anytime (features/hits/anytime), and was asked about as over.
  const at = new Date(Math.floor(Date.now() / 60_000 + (kind === 'on' ? -75 : 10)) * 60_000).toISOString();
  return [...hits.filter((h) => h.id !== PAST), { id: 'hit-demo-now', authorId: 'u-mira', startsAt: at, place: { id: c.id, name: c.name ?? 'Public courts', lat: c.lat, lng: c.lng }, format: 'hit', spots: 1, createdAt: new Date(Date.now() - 86_400_000).toISOString(), joinedIds: [CURRENT_USER_ID] }];
}

/** What ?hits=told starts with: Mira's yes, and your session of it. */
export function demoToldHit(day: string): { play: HitPlay; session: PracticeSession } | null {
  if (demoHitsOf() !== 'told') return null;
  const session: PracticeSession = { id: 'ses-hit-told', userId: CURRENT_USER_ID, day, minutes: 90, kind: 'practice', opponent: 'Mira', hitId: PAST, hitAuto: true, createdAt: new Date().toISOString() };
  return { session, play: { hitId: PAST, said: 'logged', by: 'u-mira', sessionId: session.id, finished: true } };
}
