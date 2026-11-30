import { PLACES } from '@/data/locations';
import { searchCitiesRemote } from '@/features/places/search';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';

/**
 * The middle of a town the map search named for a spot (townNameAt: "Raleigh", "Wake Forest"), for the iPhone's
 * Community card centred on the town its label names (headingTweaks 1B). Only a town this close to the spot counts:
 * the same name further off is another town.
 */
const TOWN_REACH_MILES = 30;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A big city the app knows by that name, near the spot (no asking anyone): Raleigh's own middle for north Raleigh. */
export function knownTownMiddle(name: string, near: LatLng): LatLng | null {
  const place = PLACES.find((p) => same(p.name.split(',')[0], name) && milesBetween(near, p) <= TOWN_REACH_MILES);
  return place ? { lat: place.lat, lng: place.lng } : null;
}

/** Towns already looked up, by name and the spot's rough area (null: looked up, not found). */
const looked = new Map<string, LatLng | null>();
const asking = new Map<string, Promise<LatLng | null>>();
const keyOf = (name: string, near: LatLng) => `${name.trim().toLowerCase()}@${near.lat.toFixed(1)},${near.lng.toFixed(1)}`;

/** A town looked up before (undefined: not yet asked). */
export function keptTownMiddle(name: string, near: LatLng): LatLng | null | undefined {
  return looked.get(keyOf(name, near));
}

/**
 * Any other town's middle from the same open map search the profile's city uses (searchCitiesRemote, leaning toward
 * the spot): the first town by that name within reach. Null when there is none, or no answer (offline): the card then
 * stays centred near you, as today.
 */
export function lookUpTownMiddle(name: string, near: LatLng): Promise<LatLng | null> {
  const key = keyOf(name, near);
  if (looked.has(key)) return Promise.resolve(looked.get(key) ?? null);
  const pending = asking.get(key);
  if (pending) return pending;
  const ask = searchCitiesRemote(name, near)
    .then((hits) => {
      const hit = hits.find((h) => same(h.name.split(',')[0], name) && milesBetween(near, h) <= TOWN_REACH_MILES);
      const at = hit ? { lat: hit.lat, lng: hit.lng } : null;
      looked.set(key, at);
      return at;
    })
    // Offline: nothing kept, so the next card asks again.
    .catch(() => null)
    .finally(() => asking.delete(key));
  asking.set(key, ask);
  return ask;
}
