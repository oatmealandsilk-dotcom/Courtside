import type { LatLng } from '@/features/players/positions';
import { onlyRoughNow } from '@/lib/geo';

/** Straight-line distance between two spots, in miles. */
export function milesBetween(a: LatLng, b: LatLng): number {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * "0.4 mi", "12 mi", "1,300 mi" — the way a phone says it. `rough`: only a rough area to go by (what the device's last
 * answer was, unless told). Nobody can be placed at a court by one, so it is "~1 mi" up close and whole miles after that,
 * on every row alike: said on the nearest rows only, "~1 mi" stood above "0.5 mi" (sweep Dec 30).
 */
export function formatMiles(miles: number, rough = onlyRoughNow()): string {
  if (rough && miles < 1.5) return '~1 mi';
  if (miles < 0.15) return 'right here';
  if (miles < 9.95) return `${rough ? Math.round(miles) : miles.toFixed(1)} mi`;
  return `${Math.round(miles).toLocaleString()} mi`;
}

/** "0.4 mi away", or just "right here" up close (never "right here away"). */
export function awayWords(miles: number): string {
  return miles < 0.15 && !onlyRoughNow() ? 'right here' : `${formatMiles(miles)} away`;
}

/**
 * How far someone is, as finely as their pin allows. A rough pin (about a
 * kilometre out: map_players' 'approx', and every spot before migration
 * 63) is never said closer than "~1 mi", nor to a tenth of a mile.
 */
export function formatSpotMiles(miles: number, rough: boolean): string {
  return rough ? formatMiles(miles, true) : formatMiles(miles);
}

/**
 * The distance as formatSpotMiles says it, as a number, so a list can be
 * put in the order it reads ("~1 mi" never before "0.8 mi").
 */
export function spotMilesKey(miles: number, rough: boolean): number {
  if (rough) return miles < 1.5 ? 1 : Math.round(miles);
  if (miles < 0.15) return 0;
  return miles < 10 ? Math.round(miles * 10) / 10 : Math.round(miles);
}
