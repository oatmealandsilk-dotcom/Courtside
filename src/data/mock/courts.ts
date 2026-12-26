import type { CourtAccess } from '@/data/types';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { plain, wordStartIndex } from '@/features/search/words';
import { simMoved } from './simTown';

/**
 * Demo courts: nine made-up parks around the demo player's city (Los
 * Angeles, within about four kilometres of its centre), so the courts, their
 * pages and the map can be shown and photographed without the database or
 * the internet. Shaped like the courts table: one row per court, so a park
 * with four rows shows "4 courts". Six read as public parks; one reads as a
 * private club, to show public-looking courts listed first; one has no name,
 * the way OpenStreetMap leaves most courts. Marigold Park, Bellwood and the
 * unnamed pair say nothing about their surface, as most courts on the map
 * don't, so Marigold and Bellwood ask "What surface?" (migration 186). The ids look like the map's own
 * ("way…"), so notes, tags and hits treat them as real courts.
 */
export interface DemoCourtRow {
  id: string; name: string | null; lat: number; lng: number; lit: boolean | null; surface: string | null;
  /** Who may play there, the way the courts function sends it after migration 60. */
  access?: CourtAccess; book_url?: string | null;
}

const park = (n: number, name: string | null, lat: number, lng: number, courts: number, lit: boolean, surface: string | null, access?: { access: CourtAccess; book_url?: string }): DemoCourtRow[] => {
  // (The simulator's pictures only, EXPO_PUBLIC_SIM_TOWN: round another city's middle, as here round Los Angeles'. simTown.)
  ({ lat, lng } = simMoved(lat, lng));
  // A park's courts stand a few metres apart: the same ~250 m cell, so the map folds them into one pin with a count.
  const few = [[0, 0], [0.0003, 0.0002], [-0.0003, 0.0002], [0.0002, -0.0004], [-0.0002, -0.0004], [0.0004, 0.0005]];
  // A big club's rows of courts: five across, about 25 m apart, still in the one cell (the first stays on the spot).
  const spots = courts <= few.length ? few : Array.from({ length: courts }, (_, i) => [Math.floor(i / 5) * 0.00025, (i % 5) * 0.0003]);
  return spots.slice(0, courts).map(([dLat, dLng], i) => ({
    id: `way9${String(n).padStart(3, '0')}${String(i + 1).padStart(6, '0')}`,
    name,
    lat: Number((lat + dLat).toFixed(5)),
    lng: Number((lng + dLng).toFixed(5)),
    lit: lit || null,
    surface,
    ...access,
  }));
};

// Who may play at each: most say nothing (unknown), the way most courts on
// the map do; one park is open to all, one rec centre books by the hour (its
// link is a placeholder), the club is members only, and the unnamed pair is
// someone's own court, so the map greys both and never suggests them.
export const DEMO_COURT_ROWS: DemoCourtRow[] = [
  ...park(1, 'Alder Park', 34.0604, -118.254, 4, true, 'hard', { access: 'public' }),
  ...park(2, 'Bellwood Recreation Center', 34.0406, -118.221, 2, false, null),
  ...park(3, 'Cypress Hollow Park', 34.0736, -118.23, 6, true, 'hard'),
  ...park(4, 'Marigold Park', 34.034, -118.26, 1, false, null),
  ...park(5, 'Juniper Community Park', 34.0868, -118.245, 3, false, 'clay'),
  ...park(6, 'Larkspur Recreation Center', 34.0186, -118.233, 2, false, 'hard', { access: 'pay', book_url: 'https://example.com/book' }),
  // A big club, 20 courts (Oct 29: "I'm playing here" reaches further at a big place, lightUp atCourtMiles).
  ...park(7, 'Hillcrest Tennis Club', 34.056, -118.212, 20, false, 'clay', { access: 'members' }),
  ...park(8, null, 34.045, -118.248, 2, false, null, { access: 'private' }),
  // Named the way the map's own data often misspells a place (OpenStreetMap's "The Raleigh Raquet Club"), so the
  // map's search can be seen finding it when "Raleigh Racquet" is typed (Dec 17, its forgiving matching: fuzzy.ts).
  ...park(9, 'The Raleigh Raquet Club', 34.068, -118.272, 4, true, 'hard'),
  // Far from the demo's town (San Diego, Fresno), each with something on (DEMO_NOW): lit courts show from far out.
  ...park(10, 'Harborview Park', 32.7502, -117.1301, 4, true, 'hard'),
  ...park(11, 'Orchard Tennis Center', 36.7801, -119.7899, 6, true, 'hard'),
];

/** The first court of each demo park, the one its pin and page stand for: parks 1 and 3 hold the demo hits and posts. */
export const DEMO_PARK = (n: number) => DEMO_COURT_ROWS.find((r) => r.id.startsWith(`way9${String(n).padStart(3, '0')}`))!;

/** Demo courts within a radius of a spot, the way the courts function answers. */
export function demoCourtsNear(center: LatLng, radiusMeters: number): DemoCourtRow[] {
  const reach = radiusMeters / 1609.34;
  return DEMO_COURT_ROWS.filter((r) => milesBetween(center, r) <= reach);
}

/** Demo courts with a word in their name starting with `word` ("cyp" finds Cypress Hollow Park), the way the name search does. */
export function demoCourtsNamed(word: string): DemoCourtRow[] {
  const w = plain(word);
  if (w.length < 2) return [];
  return DEMO_COURT_ROWS.filter((r) => !!r.name && wordStartIndex(plain(r.name), w) >= 0);
}
