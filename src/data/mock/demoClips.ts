import { Platform } from 'react-native';

import { localDay } from '@/features/practice/stats';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Post } from '../types';

/*
 * A few clips with real video in the demo, for the auto-tester and for filming how clips play by themselves
 * (features/feed/postVideos): the demo website with ?clips=1 (read as the app opens, kept for that browser tab), whose
 * files the tester's own server hands out from scripts/smoke-clips. The demo has no video of its own otherwise, and
 * without ?clips=1 nothing here is used. Never with a server.
 *
 *   1  trimmed (its file's first second is cut), with a picked cover; a session, so the Feed's Activities has it too
 *   2  whole, with a picked cover
 *   3  whole, its cover its own first frame (as most clips, and every older one)
 *   4  not a clip but a carousel: a video, a photo, another video
 */
const KEPT = 'courtside-demo-clips';
function asked(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web') return false;
  try {
    if (new URLSearchParams(window.location.search).get('clips') === '1') window.sessionStorage.setItem(KEPT, '1');
    return window.sessionStorage.getItem(KEPT) === '1';
  } catch { return false; }
}
// While the address still says it (signing in moves to another page).
asked();

export function demoClips(): Post[] {
  if (!asked()) return [];
  // (A whole address: a post whose files only this browser could reach is left out of the feeds.)
  const files = `${window.location.origin}/demo-clips`;
  const clip = (n: number, authorId: string, file: 'a' | 'b', more: Partial<Post>): Post => ({
    id: `p-demo-clip-${n}`,
    authorId,
    kind: 'clip',
    createdAt: new Date(Date.now() - n * 60_000).toISOString(),
    body: `Demo clip ${n}.`,
    mediaLabel: `Demo clip ${n}`,
    videoUrl: `${files}/${file}.webm?n=${n}`,
    orientation: 'portrait',
    likedBy: ['u-mira', 'u-dev', 'u-june', 'u-sam'].filter((id) => id !== authorId),
    commentIds: [],
    tags: [],
    ...more,
  });
  return [
    clip(1, 'u-sam', 'a', { session: { focus: 'Practice', minutes: 45, drills: [], kind: 'practice', day: localDay(new Date()) }, trimStart: 1, trimEnd: 3.6, thumbnailUrl: `${files}/a-cover.jpg`, firstFrameUrl: `${files}/a-first.jpg` }),
    clip(2, 'u-june', 'b', { thumbnailUrl: `${files}/b-cover.jpg`, firstFrameUrl: `${files}/b-first.jpg` }),
    clip(3, 'u-sam', 'b', { thumbnailUrl: `${files}/b-first.jpg` }),
    { ...clip(4, 'u-june', 'a', {}), id: 'p-demo-carousel', kind: 'note', body: 'Demo carousel.', mediaLabel: 'Demo carousel', videoUrl: undefined, orientation: undefined,
      imageUrl: `${files}/a-first.jpg?n=4`, imageUrls: [`${files}/a-first.jpg?n=4`, `${files}/a-cover.jpg?n=4`, `${files}/b-first.jpg?n=4`], slideVideos: [`${files}/a.webm?n=4`, '', `${files}/b.webm?n=4`] },
  ];
}
