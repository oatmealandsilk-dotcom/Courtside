import type { Coach, ID, Lesson, LessonPage, LessonSetup, OpenLesson } from '@/data/types';
import { DEMO_PARK } from '@/data/mock/courts';
import { addDays, dayKey, freeTimes, here, momentAt, weekdayOf } from './times';
import { openOffer } from './week';

/* Private lessons without a server: the demo's coaches teach at courts near its players, and you have one booked. */

const park = (n: number) => { const c = DEMO_PARK(n); return { id: c.id, name: c.name ?? 'Public courts', lat: c.lat, lng: c.lng }; };
const PARK = park(1);

const setup = (over: Partial<LessonSetup>): LessonSetup => ({
  open: true, tz: here(), noticeHours: 12, daysOff: [], note: null,
  place: PARK,
  offers: [{ minutes: 60, price: 7000 }], hours: [], ...over,
});

export const demoSetups = (): Record<ID, LessonSetup> => ({
  'co-tomas': setup({
    hours: [1, 2, 3, 4].map((day) => ({ day, from: 15 * 60, to: 19 * 60 })).concat([{ day: 6, from: 9 * 60, to: 13 * 60 }]),
    offers: [{ minutes: 60, price: 8000, duo: 4500, group: 2500 }, { minutes: 90, price: 11000 }],
    note: 'I bring balls. Meet me at court 1.',
  }),
  'co-nadia': setup({ hours: [2, 4, 6, 7].map((day) => ({ day, from: 10 * 60, to: 14 * 60 })), offers: [{ minutes: 60, price: null }] }),
});

const lesson = (over: Partial<Lesson> & Pick<Lesson, 'id' | 'startsAt'>, minutes = 60): Lesson => ({
  coachId: 'co-tomas', coachUserId: 'u-tomas', playerId: null, heldFor: null, tz: here(), people: 1, price: 8000,
  place: PARK, forChild: false, note: null, cancelledBy: null, yours: false,
  endsAt: new Date(Date.parse(over.startsAt) + minutes * 60_000).toISOString(), ...over,
});

/** `me` in the demo: as a player one lesson with Tomás to come and one gone by; as a coach (?coaching=coach) a week of them. */
export function demoLessons(me: ID, mine: Coach | undefined): { setup: LessonSetup | null; lessons: Lesson[] } {
  const tz = here();
  const today = dayKey(new Date(), tz);
  const on = (n: number, hour: number) => momentAt(addDays(today, n), hour * 60, tz);
  if (!mine) {
    return { setup: null, lessons: [lesson({ id: 'l-past', playerId: me, startsAt: on(-2, 16) }), lesson({ id: 'l-next', playerId: me, startsAt: on(3, 8), note: 'Second serve, please.' })] };
  }
  // Approved a moment ago (?coaching=starting): nothing set yet.
  if (!mine.headline) return { setup: null, lessons: [] };
  const yours = { coachId: mine.id, coachUserId: me, yours: true, price: 6000 };
  // Teaching today, so the week always has something to show: two booked and an hour open, then a few more.
  const teach = (n: number) => weekdayOf(addDays(today, n));
  return {
    setup: setup({ noticeHours: 2, hours: [0, 2, 5].map((n) => ({ day: teach(n), from: 16 * 60, to: 19 * 60 })).concat([{ day: teach(3), from: 9 * 60, to: 12 * 60 }]).sort((a, b) => a.day - b.day), offers: [{ minutes: 60, price: 6000, duo: 3500, group: 2000 }] }),
    lessons: [
      lesson({ ...yours, id: 'l-1', playerId: 'u-dev', startsAt: on(0, 16), note: 'My backhand slice floats.' }),
      lesson({ ...yours, id: 'l-2', playerId: 'u-june', forChild: true, people: 2, price: 7000, startsAt: on(0, 17) }),
      lesson({ ...yours, id: 'l-3', heldFor: 'Karen, by text', price: null, startsAt: on(3, 9) }),
      lesson({ ...yours, id: 'l-4', playerId: 'u-mira', startsAt: on(2, 17), cancelledBy: 'player' }),
      lesson({ ...yours, id: 'l-5', playerId: 'u-priya', people: 4, price: 8000, startsAt: on(2, 16) }),
      lesson({ ...yours, id: 'l-6', playerId: 'u-mira', startsAt: on(-2, 16) }),
      lesson({ ...yours, id: 'l-7', playerId: 'u-dev', startsAt: on(-2, 17) }),
    ],
  };
}

export function demoPage(coachId: ID, s: LessonSetup | null | undefined, lessons: Lesson[]): LessonPage | null {
  if (!s?.open) return null;
  const taken = lessons.filter((l) => l.coachId === coachId);
  return { coachId, tz: s.tz, noticeHours: s.noticeHours, place: s.place, note: s.note, offers: s.offers.map((o) => ({ ...o, times: freeTimes(s, taken, o.minutes) })) };
}

export function demoOpen(coaches: Coach[], lessons: Lesson[], me: ID): OpenLesson[] {
  const all = demoSetups();
  return coaches.filter((c) => c.userId !== me).flatMap((c) => {
    const page = demoPage(c.id, all[c.id], lessons);
    const offer = page ? openOffer(page.offers) : undefined;
    return page && offer?.times.length ? [{ coachId: c.id, coachUserId: c.userId, place: page.place, tz: page.tz, minutes: offer.minutes, price: offer.price, next: offer.times.slice(0, 3) }] : [];
  }).sort((a, b) => a.next[0].localeCompare(b.next[0]));
}
