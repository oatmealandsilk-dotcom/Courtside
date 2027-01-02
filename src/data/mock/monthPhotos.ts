import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import type { Post } from '../types';
import { BALLS_BY_THE_NET, COURT_FROM_ABOVE, MORNING_COURT } from './feed';
import { CURRENT_USER_ID } from './users';

/*
 * The demo player's own photos, for looking at the streak's flame (/streak) and the month's mark (/month): ?monthphotos=3 or
 * =6 in the address posts that many today, =before six at the end of last month (so today is not played yet). With a p at
 * the end (=6p), real photos from /demo-year, which the one filming hands out. Kept for that visit. Never with a server.
 */
const KEPT = 'courtside-demo-month';
function asked(): RegExpExecArray | null {
  if (isSupabaseConfigured || Platform.OS !== 'web') return null;
  try {
    const now = new URLSearchParams(window.location.search).get('monthphotos');
    if (now) window.sessionStorage.setItem(KEPT, now);
    return /^(\d|before)(p?)$/.exec(window.sessionStorage.getItem(KEPT) ?? '');
  } catch { return null; }
}
// While the address still says it (signing in moves to another page).
asked();

/** ?streak=34: the demo's player has posted that many days running, up to yesterday, to see the flame's colors. */
function demoDays(): Post[] {
  if (isSupabaseConfigured || Platform.OS !== 'web') return [];
  const n = Math.min(400, Number(new URLSearchParams(window.location.search).get('streak')) || 0);
  const now = new Date();
  return Array.from({ length: n }, (_, i): Post => ({ id: `p-run-${i}`, authorId: CURRENT_USER_ID, kind: 'note', createdAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1 - i, 12).toISOString(), body: '', likedBy: [], commentIds: [], tags: [] }));
}

/** ?flame=1, 2 or 3: the ways the flame could come up after a hit, for picking one (Jan 1). */
export function flameLook(): 1 | 2 | 3 {
  if (isSupabaseConfigured || Platform.OS !== 'web') return 1;
  try {
    const now = new URLSearchParams(window.location.search).get('flame');
    if (now) window.sessionStorage.setItem('courtside-demo-flame', now);
    const n = Number(window.sessionStorage.getItem('courtside-demo-flame'));
    return n === 2 || n === 3 ? n : 1;
  } catch { return 1; }
}
flameLook();

/** Those, in place of the demo player's own posts, whose times move through the day. */
export function demoMonthPhotos(was: Post[]): Post[] {
  const said = asked();
  if (!said) return [...demoDays(), ...was];
  const before = said[1] === 'before';
  const now = new Date();
  const drawn = [MORNING_COURT, COURT_FROM_ABOVE, BALLS_BY_THE_NET];
  return [...demoDays(), ...Array.from({ length: before ? 6 : Number(said[1]) }, (_, i): Post => {
    const at = before ? new Date(now.getFullYear(), now.getMonth(), -i, 12) : new Date(now.getTime() - i * 1000);
    const uri = said[2] ? `${window.location.origin}/demo-year/${i + 1}.jpg` : drawn[i % 3];
    return { id: `p-month-${i}`, authorId: CURRENT_USER_ID, kind: 'note', createdAt: at.toISOString(), body: '', imageUrl: uri, thumbnailUrl: uri, likedBy: [], commentIds: [], tags: [] };
  }), ...was.filter((p) => p.authorId !== CURRENT_USER_ID)];
}
