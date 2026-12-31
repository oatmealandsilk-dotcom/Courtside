import { Platform } from 'react-native';

import { weekStart } from '@/features/commit/week';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Post } from '../types';
import { BALLS_BY_THE_NET, COURT_FROM_ABOVE, MORNING_COURT } from './feed';
import { CURRENT_USER_ID } from './users';

/*
 * The demo group's last week (features/groupWeek): a few photos on three of its days, drawn courts. ?week=1 in the demo's
 * address also puts its card at the top of the Feed for that visit, whatever day it is; ?week=photos, for filming it, takes
 * the pictures from /demo-week, which the one filming hands out. Never with a server.
 */
const KEPT = 'courtside-demo-week';
function asked(): string | null {
  if (isSupabaseConfigured || Platform.OS !== 'web') return null;
  try {
    const now = new URLSearchParams(window.location.search).get('week');
    if (now === '1' || now === 'photos') window.sessionStorage.setItem(KEPT, now);
    return window.sessionStorage.getItem(KEPT);
  } catch { return null; }
}
// While the address still says it (signing in moves to another page).
asked();
export const demoWeekCard = () => !!asked();

export function demoWeekPosts(): Post[] {
  const real = asked() === 'photos';
  const at = (day: number, hour: number, minute: number) => { const d = weekStart(); d.setDate(d.getDate() - 7 + day); d.setHours(hour, minute, 0, 0); return d.toISOString(); };
  const file = (name: string) => `${window.location.origin}/demo-week/${name}.jpg`;
  const post = (n: number, authorId: string, when: string, body: string, files: string[], drawn: string[]): Post => {
    const pictures = real ? files.map(file) : drawn;
    return { id: `p-group-week-${n}`, authorId, kind: 'note', createdAt: when, body, imageUrl: pictures[0], thumbnailUrl: pictures[0], ...(pictures.length > 1 ? { imageUrls: pictures } : null), likedBy: [], commentIds: [], tags: [], groupId: 'g-wakefield' };
  };
  return [
    post(1, 'u-mira', at(1, 18, 10), 'Dev fixed his serve', ['13'], [MORNING_COURT]),
    post(2, 'u-dev', at(1, 18, 45), 'June got to this one', ['14'], [BALLS_BY_THE_NET]),
    post(3, 'u-june', at(3, 19, 30), 'Thursday night doubles', ['22', '21'], [COURT_FROM_ABOVE, COURT_FROM_ABOVE]),
    post(4, 'u-dev', at(5, 9, 5), 'All four of us', ['06', '02'], [COURT_FROM_ABOVE, COURT_FROM_ABOVE]),
    post(5, CURRENT_USER_ID, at(5, 11, 20), 'Same time next week', ['20', '03'], [MORNING_COURT, COURT_FROM_ABOVE]),
  ];
}
