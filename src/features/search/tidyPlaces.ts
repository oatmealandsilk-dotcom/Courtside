import type { FoundPlace } from '@/features/places/geocode';
import { milesBetween } from '@/features/players/geo';
import type { LatLng } from '@/features/players/positions';
import { fuzzyMatch } from '@/features/search/fuzzy';
import { plain } from '@/features/search/words';

/** A park or a street further off than this is listed only once enough of its name is typed. */
const FAR_MILES = 60;
const FAR_LETTERS = 5;

/**
 * The places worth listing for what is typed now. The world's map answers anything with something: "Jjk" brought a school
 * in Virginia, a hamlet in Pennsylvania and a road in Missouri (Jan 1, owner: "Has to be better"). So every word typed has
 * to be in the place's name or its town (a slip allowed), and a single park, school or street far from you waits for five
 * letters and no slip. Cities and towns are listed from anywhere.
 */
export function tidyPlaces(typed: string, places: FoundPlace[], near: LatLng | null): FoundPlace[] {
  const letters = plain(typed).replace(/\s/g, '').length;
  return places.filter((p) => {
    const hit = fuzzyMatch(typed, `${p.title} ${p.sub}`);
    if (!hit) return false;
    if (p.kind === 'area' || !near || milesBetween(near, p) <= FAR_MILES) return true;
    return letters >= FAR_LETTERS && hit.tier < 2;
  });
}
