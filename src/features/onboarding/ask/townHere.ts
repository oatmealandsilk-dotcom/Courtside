import { nearestPlace } from '@/data/locations';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { areaOf, searchCitiesRemote, type CityHit } from '@/features/places/search';
import { plain } from '@/features/search/words';
import { getPosition, isVeryRoughFix } from '@/lib/geo';

/** The town a spot is in has its middle no further than this. */
const TOWN_MILES = 20;
/** A big city the app knows stands in for a town nobody can name, this near. */
const CITY_MILES = 30;
/** How long the town's name may take before the nearest big city is said instead. */
const NAME_MS = 5000;

export type TownHere = { town: CityHit } | { problem: 'denied' | 'lost' };

const inTime = <T,>(ask: Promise<T>): Promise<T | null> => Promise.race([ask.catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), NAME_MS))]);

/**
 * "Use my location" in sign-up: the town you are in, by name, at the town's own middle. Your own spot is never kept, and
 * is rounded to about half a mile before the place names are asked. Location stays off in the app: this is one look.
 */
export async function townHere(onNear?: (near: LatLng) => void): Promise<TownHere> {
  const fix = await getPosition();
  if (!fix.ok) return { problem: fix.reason === 'denied' ? 'denied' : 'lost' };
  const near: LatLng = { lat: Math.round(fix.lat * 100) / 100, lng: Math.round(fix.lng * 100) / 100 };
  onNear?.(near);
  // A spot miles out can't tell one town from the next: only the big city it is around.
  const name = isVeryRoughFix(fix) ? null : await inTime(areaOf(near));
  if (name) {
    const same = ((await inTime(searchCitiesRemote(name, near))) ?? []).filter((p) => plain(p.name) === plain(name) && milesBetween(near, p) <= TOWN_MILES);
    if (same[0]) return { town: { name: same[0].name, lat: same[0].lat, lng: same[0].lng } };
  }
  const city = nearestPlace(near.lat, near.lng);
  return milesBetween(near, city) <= CITY_MILES ? { town: { name: city.name, lat: city.lat, lng: city.lng } } : { problem: 'lost' };
}
