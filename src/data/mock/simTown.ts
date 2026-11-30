import { PLACES } from '@/data/locations';
import { SIM_DRIVER } from '@/lib/simDriver';

/**
 * The simulator's pictures only (simDriver: a demo build bundled with EXPO_PUBLIC_SIM_DRIVER=1 and, say,
 * EXPO_PUBLIC_SIM_TOWN="Raleigh, NC"; nothing at all in a store build, an over-the-air update or the website): the demo's
 * Los Angeles moved to another big city the app knows, so the Community map can be photographed in Raleigh and Cary
 * (Nov 30, headingTweaks 1C's pictures: "Carrie if you're in Carrie, Raleigh if you're in Raleigh"). The demo player and
 * every demo player whose town is Los Angeles live there instead, and the demo's parks (and with them the friends on the
 * map, the open hits at those parks and the sessions tagged there) stand round that city's middle as they stand round
 * Los Angeles'. Where the phone itself is comes from the Simulator's location, as always. Every other build: Los Angeles.
 */
const DEMO_CITY = { name: 'Los Angeles, CA', lat: 34.05, lng: -118.24 };

const asked = SIM_DRIVER ? (process.env.EXPO_PUBLIC_SIM_TOWN ?? '').trim().toLowerCase() : '';
const town = asked ? PLACES.find((p) => p.name.toLowerCase() === asked || p.name.split(',')[0].toLowerCase() === asked) ?? null : null;

/** The town the demo's Los Angeles is moved to ("Raleigh, NC"), or null: Los Angeles, as always. */
export const SIM_TOWN: string | null = town && town.name !== DEMO_CITY.name ? town.name : null;

/** A demo profile's town: Los Angeles moved to SIM_TOWN, any other as it is. */
export const simTownOf = (location: string): string => (SIM_TOWN && location === DEMO_CITY.name ? SIM_TOWN : location);

/** A demo spot round Los Angeles, moved with it to SIM_TOWN (the same place relative to the city's middle). */
export function simMoved(lat: number, lng: number): { lat: number; lng: number } {
  if (!SIM_TOWN || !town) return { lat, lng };
  return { lat: lat + (town.lat - DEMO_CITY.lat), lng: lng + (town.lng - DEMO_CITY.lng) };
}

/**
 * The simulator's pictures only (a demo build bundled with EXPO_PUBLIC_SIM_DRIVER=1 and EXPO_PUBLIC_SIM_NO_ONE_OPEN=1;
 * nothing at all in a store build, an over-the-air update or the website): nobody in the demo open to hit and no friend
 * on the map, so Community's Open to hit shows its empty row ("No one's open near you yet") as the owner's phone did in
 * Raleigh on Nov 30 (headingTweaks OPEN_TO_HIT_POLISH's pictures). Every other build: the demo as always.
 */
export const SIM_NO_ONE_OPEN = SIM_DRIVER && process.env.EXPO_PUBLIC_SIM_NO_ONE_OPEN === '1';
