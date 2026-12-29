import type { ID, LastSeen } from '../types';
import { DEMO_PARK } from './courts';
import { checkInEnds } from '@/features/players/checkIn';
import { endOfToday } from '@/features/players/openToHit';
import { SIM_LIFE, SIM_NO_ONE_OPEN, simMoved, simTownOf } from './simTown';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
/** When a check-in made `ago` minutes back for `long` minutes ends ("here till 6:30pm", migration 204). */
const hereTill = (ago: number, long: number) => new Date(Date.now() + (long - ago) * 60_000).toISOString();

/** On a demo court, the way map_players (migration 63) snaps someone there: the court's own spot, with its name. */
const atPark = (n: number, name: string) => {
  const c = DEMO_PARK(n);
  return { lat: c.lat, lng: c.lng, place: 'court' as const, courtId: c.id, courtName: name };
};

/** The city their spots are in (the simulator's pictures may move the demo's Los Angeles: simTown). */
const SEEN_CITY = simTownOf('Los Angeles, CA').split(',')[0];

/**
 * The demo player's friends on the map, as map_players (migration 189)
 * would show them: only friends who follow each other with you, only while
 * their Check in lasts (until 10pm), never a stranger. Sam and Marcus said
 * "I'm playing here" at Alder Park, so they show on the court itself (Sam up
 * for a hit today); Omar at Bellwood, on his own (one friend: a warm court). Everyone
 * else in the demo is a stranger to you, so their spots never reach the
 * phone: they show only through a court they chose (an open hit, a count of
 * who is playing). Never a row for Ella, the teen. (The simulator's pictures only, SIM_NO_ONE_OPEN: none at all.)
 */
const DEMO_SEEN: LastSeen[] = [
  { userId: 'u-sam', ...atPark(1, 'Alder Park'), city: SEEN_CITY, seenAt: minutesAgo(12), openUntil: endOfToday(), mutual: true, hereUntil: hereTill(12, 90) },
  { userId: 'u-omar', ...atPark(2, 'Bellwood Recreation Center'), city: SEEN_CITY, seenAt: minutesAgo(48), mutual: true },
  { userId: 'u-marcus', ...atPark(1, 'Alder Park'), city: SEEN_CITY, seenAt: minutesAgo(25), mutual: true, hereUntil: hereTill(25, 120) },
];
const until = checkInEnds().toISOString();
/** The simulator's pictures of the card alive only (simTown SIM_LIFE): 'busy', Omar up to hit on his own, at no court; 'quiet', nobody. */
const SIM_SEEN: LastSeen[] | null = SIM_LIFE === 'quiet' ? []
  : SIM_LIFE === 'busy' ? DEMO_SEEN.map((r) => (r.userId === 'u-omar' ? { userId: 'u-omar', ...simMoved(34.0708, -118.2077), place: 'exact' as const, city: SEEN_CITY, seenAt: minutesAgo(9), openUntil: endOfToday(), mutual: true } : r))
    : null;
/** What some of them wrote by their face while up to hit (migration 270). */
export const demoHitNotes: Record<ID, string> = SIM_NO_ONE_OPEN ? {} : { 'u-sam': 'After 6, anyone 3.5?', 'u-noor': 'Need one more for doubles' };
export const demoLastSeen: Record<ID, LastSeen> = Object.fromEntries((SIM_SEEN ?? DEMO_SEEN).filter(() => !SIM_NO_ONE_OPEN).map((r) => [r.userId, { ...r, until }]));
