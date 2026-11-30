import type { Answer, Notification, Post, Question } from '@/data/types';
import { SIM_DRIVER } from '@/lib/simDriver';
import { CURRENT_USER_ID } from '@/data/mock/users';
import { demoHits } from '@/data/mock/hits';
import { DEMO_PARK } from '@/data/mock/courts';

/*
 * The simulator's proof only (simDriver: a demo build bundled with EXPO_PUBLIC_SIM_DRIVER=1; nothing at all in a store
 * build, an over-the-air update or the website, simSeed.web.ts): one long thread with photos added to the demo, for
 * timing a long thread's open, as the demo's own threads are all short and have no pictures. Its photos are files the
 * Mac puts in the app's Documents folder (sim-photo-1.jpg ...), so they load the same way every time.
 */
const AUTHORS = ['u-tomas', 'u-june', 'u-dev', 'u-mira', 'u-nadia', 'u-leo', 'u-sam', 'u-priya', 'u-marcus', 'u-rosa', 'u-kai', 'u-ella'];
const WORDS = [
  'Short answer: it depends on how often you play and what your arm already tells you. I went through the same thing last spring and the change that helped most was the tension, not the string.',
  'Film yourself from the side. Nine times out of ten the problem shows up in the first two frames of the swing, long before contact, and you will never feel it while you are hitting.',
  'Our club did this as a drill for six weeks: one serve, one return, reset. Boring, but the returns got better faster than anything else we tried.',
  'Here is what my setup looked like after the change. Not pretty, but it worked for me and the soreness went away in about three weeks.',
  'Agree with the above. I would add: do not change two things at once, or you will never know which one helped.',
  'Coach here. The load question matters more than the technique one at 4.0. Count hours, not sessions.',
];

export function simLongThread(): { questions: Question[]; answers: Answer[] } {
  if (!SIM_DRIVER) return { questions: [], answers: [] };
  let docs = '';
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Paths } = require('expo-file-system') as typeof import('expo-file-system');
    docs = Paths.document.uri.replace(/\/?$/, '/');
  } catch { /* no photos then */ }
  const at = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  const answers: Answer[] = Array.from({ length: 24 }, (_, i) => ({
    id: `a-sim-long-${i + 1}`,
    questionId: 'q-sim-long',
    authorId: AUTHORS[i % AUTHORS.length],
    body: WORDS[i % WORDS.length],
    createdAt: at(10 - i * 0.3),
    votes: 40 - i,
    votedBy: {},
    fromCoach: i % 7 === 5,
    ...(i % 3 === 0 && docs ? { media: { kind: 'photo' as const, url: `${docs}sim-photo-${(i / 3) + 1}.jpg` } } : {}),
    ...(i % 5 === 4 ? { parentAnswerId: `a-sim-long-${i}` } : {}),
  }));
  const question: Question = {
    id: 'q-sim-long',
    authorId: 'u-mira',
    title: 'Show me your stringing setup and what changed your game the most this year',
    body: 'Long one. Post a picture of your setup if you have one. What string, what tension, how often you restring, and the one change that made the biggest difference for you this season. I will start: I dropped four pounds of tension and my elbow finally stopped complaining.',
    topic: 'gear',
    createdAt: at(12),
    tags: ['strings', 'setup'],
    votes: 64,
    votedBy: {},
    answerIds: answers.map((a) => a.id),
  };
  return { questions: [question], answers };
}

/*
 * The simulator's proof of clips moving in and playing by themselves (features/motion/moveIn; a demo build bundled with
 * EXPO_PUBLIC_SIM_DRIVER=1 and EXPO_PUBLIC_SIM_CLIPS=<a server on the Mac>, nothing anywhere else): the demo has no real
 * videos, so a few clip posts whose video and cover are files that server hands out (sim-clip-N.mp4, sim-clip-N.jpg),
 * the same every time. People the demo's player follows, so they show in Community's friends' activity as well as in
 * Discover's Posts; two of them are sessions (with a watch's numbers), one is a landscape clip.
 */
const CLIP_AUTHORS = ['u-sam', 'u-june', 'u-tomas', 'u-nadia', 'u-marcus', 'u-omar'];
export function simClips(): Post[] {
  const base = (process.env.EXPO_PUBLIC_SIM_CLIPS ?? '').replace(/\/$/, '');
  if (!SIM_DRIVER || !/^https?:\/\//.test(base)) return [];
  const at = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = (h: number) => { const d = new Date(Date.now() - h * 3600_000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  return Array.from({ length: 6 }, (_, i): Post => {
    const n = i + 1;
    const session = i < 2;
    return {
      id: `p-sim-clip-${n}`,
      authorId: CLIP_AUTHORS[i % CLIP_AUTHORS.length],
      kind: 'clip',
      createdAt: at(0.5 + i * 0.7),
      body: session ? 'Rally drill, first set of the morning.' : `Clip ${n}: a few points from today.`,
      videoUrl: `${base}/sim-clip-${n}.mp4`,
      thumbnailUrl: `${base}/sim-clip-${n}.jpg`,
      orientation: n === 4 ? 'landscape' : 'portrait',
      // With a watch's numbers, as a real session clip, so its clip handle (the stats pill) and the stats pop-up show.
      ...(session ? { session: { focus: 'Practice', minutes: 45 + i * 10, drills: [], kind: 'practice' as const, day: day(0.5 + i * 0.7), activityId: `act-sim-clip-${n}`, source: 'apple-watch' as const, maxHr: 158, avgHr: 132 } } : null),
      likedBy: [],
      commentIds: [],
      tags: [],
    };
  });
}

/*
 * The simulator's pictures of Notifications (features/notifications/look; a demo build bundled with
 * EXPO_PUBLIC_SIM_DRIVER=1, nothing anywhere else): the demo's own rows are all new, all from today and have no likes,
 * follows or comments, so a realistic spread is added under them, already seen: likes folding into one row, comments,
 * follows (one you follow back, some you don't), an open hit near you and two friends at a court, across Today, This
 * week, This month and Earlier.
 */
export function simNotifications(): Notification[] {
  if (!SIM_DRIVER) return [];
  const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  const day = 24 * 60;
  const note = (id: string, actorId: string, kind: Notification['kind'], targetId: string, targetKind: Notification['targetKind'], minutes: number, preview?: string): Notification => (
    { id: `n-sim-${id}`, userId: CURRENT_USER_ID, actorId, kind, targetId, targetKind, createdAt: ago(minutes), read: true, ...(preview ? { preview } : {}) }
  );
  const hit = demoHits.find((h) => h.id === 'hit-demo-10');
  const when = hit ? new Date(hit.startsAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '6:00 PM';
  const court = DEMO_PARK(2);
  return [
    // Today: four likes on your photo (one row), a comment on it, a follow and an open hit near you.
    note('like-1', 'u-june', 'like', 'p-demo-carousel', 'post', 38),
    note('like-2', 'u-tomas', 'like', 'p-demo-carousel', 'post', 52),
    note('like-3', 'u-nadia', 'like', 'p-demo-carousel', 'post', 66),
    note('like-4', 'u-kai', 'like', 'p-demo-carousel', 'post', 84),
    note('comment-1', 'u-mira', 'comment', 'p-demo-carousel', 'post', 61, 'That light on court 4 is unreal. Same time Saturday?'),
    note('follow-1', 'u-ella', 'follow', 'u-ella', 'profile', 95),
    ...(hit ? [note('open-hit', hit.authorId, 'map-new-hit', hit.id, 'hit-request', 74, `Tomorrow at ${when} · ${hit.place.name}`)] : []),
    // This week: two friends at one court, a reply, a follow, likes on a post with no picture, someone you follow back.
    note('court-1', 'u-nadia', 'friend-court', court.id, 'court', 2 * day + 40, court.name ?? 'Public courts'),
    note('court-2', 'u-tomas', 'friend-court', court.id, 'court', 2 * day + 55, court.name ?? 'Public courts'),
    note('reply-1', 'u-dev', 'comment-reply', 'p-demo-carousel', 'post', 3 * day, 'Same here, moving the toss in front was the whole fix for me.'),
    note('follow-2', 'u-rosa', 'follow', 'u-rosa', 'profile', 3 * day + 120),
    note('like-5', 'u-omar', 'like', 'p-demo-whoop', 'post', 4 * day),
    note('like-6', 'u-sam', 'like', 'p-demo-whoop', 'post', 4 * day + 30),
    note('follow-3', 'u-omar', 'follow', 'u-omar', 'profile', 5 * day),
    // This month: a milestone liked by several and asked about, someone new in town.
    ...['u-june', 'u-leo', 'u-priya', 'u-marcus', 'u-ella', 'u-kai', 'u-noor'].map((who, i) => note(`like-m-${i}`, who, 'like', 'p6', 'post', 12 * day + i * 45)),
    note('comment-2', 'u-leo', 'comment', 'p6', 'post', 12 * day + 20, '100 hours is serious. What changed the most?'),
    note('joined-1', 'u-bea', 'joined', 'u-bea', 'profile', 18 * day, 'Los Angeles, CA'),
    // Earlier.
    note('follow-4', 'u-jonah', 'follow', 'u-jonah', 'profile', 40 * day),
    note('accepted-1', 'u-ivy', 'follow-accepted', 'u-ivy', 'profile', 52 * day),
  ];
}

/**
 * Real faces for the same pictures: a demo build bundled with EXPO_PUBLIC_SIM_DRIVER=1 and EXPO_PUBLIC_SIM_FACES=<a
 * server on the Mac> gives six of the demo's people a photo from it (sim-face-1.jpg ... sim-face-6.jpg), so the page is
 * seen with photos as well as initials. Nothing anywhere else.
 */
const FACE_PEOPLE = ['u-mira', 'u-june', 'u-tomas', 'u-ella', 'u-sam', 'u-priya'];
export function simFaceFor(id: string): string | undefined {
  const base = (process.env.EXPO_PUBLIC_SIM_FACES ?? '').replace(/\/$/, '');
  if (!SIM_DRIVER || !/^https?:\/\//.test(base)) return undefined;
  const n = FACE_PEOPLE.indexOf(id);
  return n < 0 ? undefined : `${base}/sim-face-${n + 1}.jpg`;
}
