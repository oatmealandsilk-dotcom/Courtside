import { Platform } from 'react-native';

import { localDay } from '@/features/practice/stats';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Post, PracticeSession, SessionTag } from '../types';
import { COURT_FROM_ABOVE } from './feed';
import { CURRENT_USER_ID } from './users';

/*
 * The demo's own year, for looking at Your year in tennis (/wrapped): ?fullyear=1 in the address gives the demo's player a
 * year of sessions, =photos with a real photo (from /demo-year, which the one filming hands out), =one a single day, =none
 * an empty year. Kept for that visit. Never with a server.
 */
const KEPT = 'courtside-demo-year';
function asked(): string | null {
  if (isSupabaseConfigured || Platform.OS !== 'web') return null;
  try {
    const now = new URLSearchParams(window.location.search).get('fullyear');
    if (now && ['1', 'photos', 'one', 'none'].includes(now)) window.sessionStorage.setItem(KEPT, now);
    return window.sessionStorage.getItem(KEPT);
  } catch { return null; }
}
// While the address still says it (signing in moves to another page).
asked();

/** Your own Instants and hits stay out of that year too. */
export const demoYearOn = () => !!asked();

export function demoYear(was: { sessions: PracticeSession[]; sessionTags: SessionTag[]; posts: Post[] }): typeof was {
  const kind = asked();
  if (!kind) return was;
  const posts = was.posts.filter((p) => p.authorId !== CURRENT_USER_ID && !p.taggedUserIds?.includes(CURRENT_USER_ID));
  if (kind === 'none') return { sessions: [], sessionTags: [], posts };
  const today = new Date();
  const year = today.getMonth() ? today.getFullYear() : today.getFullYear() - 1;
  const noon = (m: number, d: number) => new Date(year, m, d, 12).toISOString();
  if (kind === 'one') return { sessions: [{ id: 'ses-year-one', userId: CURRENT_USER_ID, day: localDay(new Date(year, 10, 14, 12)), minutes: 60, kind: 'practice', createdAt: noon(10, 14) }], sessionTags: [], posts };
  let s = 11;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const often = [0.2, 0.24, 0.36, 0.4, 0.44, 0.42, 0.5, 0.4, 0.36, 0.36, 0.24, 0.26];
  const sessions: PracticeSession[] = [];
  const sessionTags: SessionTag[] = [];
  for (const d = new Date(year, 0, 1, 12); d.getFullYear() === year && d <= today; d.setDate(d.getDate() + 1)) {
    const july = d.getMonth() === 6 ? d.getDate() : 0;
    let on = rnd() < often[d.getMonth()];
    if (july >= 6 && july <= 14) on = true;
    if (july === 5 || july === 15) on = false;
    const minutes = [60, 75, 90, 90, 120][Math.floor(rnd() * 5)];
    const pick = rnd();
    const match = rnd() < 0.2;
    if (!on) continue;
    const day = localDay(d);
    const id = `ses-year-${day}`;
    const createdAt = d.toISOString();
    const won = pick * 10 % 1 < 0.6;
    sessions.push({ id, userId: CURRENT_USER_ID, day, minutes, kind: match ? 'match' : 'practice', ...(match ? { won } : null), createdAt });
    const who = pick < 0.3 ? 'u-mira' : pick < 0.5 ? 'u-dev' : pick < 0.63 ? 'u-june' : null;
    if (who) sessionTags.push({ id: `stag-year-${day}`, sessionId: id, taggerId: CURRENT_USER_ID, taggedId: who, role: 'partner', status: 'accepted', createdAt, respondedAt: createdAt, kind: 'practice', day, minutes });
  }
  const photo = kind === 'photos' ? `${window.location.origin}/demo-year/best.jpg` : COURT_FROM_ABOVE;
  const best: Post = { id: 'p-year-best', authorId: CURRENT_USER_ID, kind: 'note', createdAt: noon(6, 14), body: 'Nine days straight', imageUrl: photo, thumbnailUrl: photo, likedBy: ['u-mira', 'u-dev', 'u-june', 'u-sam', 'u-leo', 'u-nadia', 'u-tomas'], commentIds: [], tags: [] };
  return { sessions, sessionTags, posts: [best, ...posts] };
}
