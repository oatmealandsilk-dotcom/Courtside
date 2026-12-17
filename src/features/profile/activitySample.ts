import type { Post, SessionDetail } from '@/data/types';
import { DEMO_DRAWN_PHOTOS } from '@/data/mock/feed';
import { CURRENT_USER_ID } from '@/data/mock/users';
import { localDay } from '@/features/practice/stats';

/**
 * The run of sessions the Activity looks are pictured with (features/profile/activityLook, demo website only, with
 * ?activitysample=1): twelve sessions over two weeks and a bit, the way an owner's real Activity reads, mostly practices
 * logged by a watch with no photo, some with one, a few matches, a gym session. The same twelve in every look.
 */

/** One more drawn photo (the demo ships no pictures): the court under its lights at night. */
const svg = (w: number, h: number, body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;
const UNDER_THE_LIGHTS = svg(800, 1000, `
<rect width="800" height="1000" fill="#18222B"/>
<circle cx="120" cy="120" r="70" fill="#F7E9B0" opacity="0.25"/><circle cx="120" cy="120" r="22" fill="#FFF6D8"/>
<circle cx="680" cy="150" r="70" fill="#F7E9B0" opacity="0.25"/><circle cx="680" cy="150" r="22" fill="#FFF6D8"/>
<rect x="0" y="460" width="800" height="540" fill="#2E5A7A"/>
<path d="M230 500 L570 500 L720 1000 L80 1000 Z" fill="#35698E"/>
<g stroke="#E8EEF2" stroke-width="5" fill="none" opacity="0.85"><path d="M230 500 L570 500 L720 1000 L80 1000 Z"/><path d="M205 640 L595 640"/><path d="M400 640 L400 880"/><path d="M128 880 L672 880"/></g>
<rect x="160" y="700" width="480" height="9" fill="#0E1418"/><rect x="160" y="662" width="480" height="6" fill="#E8EEF2"/>
<circle cx="300" cy="810" r="9" fill="#E3EF5A"/>`);

/** That many days ago, at that hour on your clock. */
const at = (days: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d;
};

type Spec = { days: number; hour: number; session: Omit<SessionDetail, 'drills' | 'day' | 'sessionId' | 'focus'> & { focus?: string }; photo?: string; body?: string; autoLogged?: boolean };

const SPECS: Spec[] = [
  { days: 0, hour: 7, photo: DEMO_DRAWN_PHOTOS.morning, body: 'Serves before work. Finally tossing in front.', session: { kind: 'practice', minutes: 64, avgHr: 128 } },
  { days: 1, hour: 17, autoLogged: true, session: { kind: 'practice', minutes: 177, avgHr: 131, kcal: 1120, source: 'whoop' } },
  { days: 2, hour: 18, photo: DEMO_DRAWN_PHOTOS.dusk, body: 'League night. Down a break in the second and came back.', session: { kind: 'match', won: true, minutes: 94, sets: [[6, 3], [7, 5]], avgHr: 146 } },
  { days: 3, hour: 16, autoLogged: true, session: { kind: 'practice', minutes: 109, avgHr: 124, source: 'whoop' } },
  { days: 4, hour: 12, autoLogged: true, session: { kind: 'fitness', workout: 'strength', minutes: 52, kcal: 310, source: 'apple-watch' } },
  { days: 6, hour: 9, photo: DEMO_DRAWN_PHOTOS.balls, body: 'A whole basket of backhands down the line.', session: { kind: 'drills', minutes: 75 } },
  { days: 7, hour: 17, autoLogged: true, session: { kind: 'practice', minutes: 93, avgHr: 127, source: 'whoop' } },
  { days: 8, hour: 19, autoLogged: true, session: { kind: 'match', won: false, minutes: 124, sets: [[4, 6], [6, 3], [8, 10]], avgHr: 151, source: 'whoop' } },
  { days: 10, hour: 8, autoLogged: true, session: { kind: 'practice', minutes: 38, source: 'apple-watch' } },
  { days: 11, hour: 20, photo: UNDER_THE_LIGHTS, body: 'Hit under the lights with June.', session: { kind: 'practice', minutes: 124, avgHr: 133 } },
  { days: 13, hour: 10, autoLogged: true, session: { kind: 'match', won: true, minutes: 72, sets: [[6, 2], [6, 4]], avgHr: 142, source: 'whoop' } },
  { days: 15, hour: 15, photo: DEMO_DRAWN_PHOTOS.above, body: 'Doubles with the Saturday crew.', session: { kind: 'practice', minutes: 101 } },
];

const FOCUS: Record<string, string> = { practice: 'Practice', drills: 'Drills', fitness: 'Strength training' };

/** The twelve, newest first, as your own posts. */
export function activitySample(): Post[] {
  return SPECS.map((spec, i) => {
    const when = at(spec.days, spec.hour);
    const s = spec.session;
    const focus = s.kind === 'match' ? `Match · ${s.won ? 'Won' : 'Lost'}` : FOCUS[s.kind ?? 'practice'] ?? 'Practice';
    const session: SessionDetail = { ...s, focus, drills: [], day: localDay(when), sessionId: `ses-sample-${i}` };
    return {
      id: `p-sample-${i}`,
      authorId: CURRENT_USER_ID,
      kind: 'note',
      createdAt: when.toISOString(),
      body: spec.body ?? '',
      session,
      ...(spec.photo ? { imageUrl: spec.photo, thumbnailUrl: spec.photo } : {}),
      ...(spec.autoLogged ? { autoLogged: true } : {}),
      likedBy: [],
      commentIds: [],
      tags: [],
    };
  });
}
