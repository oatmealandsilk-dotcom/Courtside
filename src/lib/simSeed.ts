import type { Answer, Post, Question } from '@/data/types';
import { SIM_DRIVER } from '@/lib/simDriver';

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
 * Discover's Posts; two of them are sessions (with a watch's numbers), one is a landscape clip. Bundled with
 * EXPO_PUBLIC_SIM_PREVIEWS=1 too, each has a small copy on that server (sim-clip-N-pv.mp4, lib/previewCopy).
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
      ...(process.env.EXPO_PUBLIC_SIM_PREVIEWS === '1' ? { previewUrl: `${base}/sim-clip-${n}-pv.mp4` } : null),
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
