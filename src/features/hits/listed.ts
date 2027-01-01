import type { HitRequest, ID, LastSeen, User } from '@/data/types';
import { milesBetween } from '@/features/players/geo';
import { regionsAgree } from '@/features/places/search';
import { placeFor, type LatLng } from '@/features/players/positions';
import { hitArea } from './flexible';
import { hitListOrder, leadsList } from './order';
import { NEAR_HIT_MILES, hitSpot } from './visible';

/**
 * Which open hits are listed for you, how far each is, and in what order. One list for both places that show them as
 * cards, Community's Open hits and the map's Open hits chip (MapChrome's HitsSheet), so the two always agree (Dec 14:
 * the chip had left out the hits with no court on them, "Court flexible" and a place only typed).
 */

/**
 * "Further away" stops here (Oct 5): a player in Boise was offered a hit in Raleigh, about 2,000 miles off. Beyond it a
 * hit is still a flag on the full map, for anyone who goes looking there. (Not yours, one you joined or a friend's: those
 * are listed wherever they are.)
 */
const FURTHER_MILES = 100;

/** A hit and how far it is: no miles for a place that was only typed. */
export interface ListedHit { hit: HitRequest; miles: number | undefined }

export interface ListedFrom {
  /** Where every distance is measured from (mapModel's measureFrom). Null: nowhere to measure from. */
  from: LatLng | null;
  users: User[];
  lastSeen: Record<ID, LastSeen>;
  me: ID | null;
  /** Your profile's town, as `location` says it ("Raleigh, NC"). */
  myTown: string | undefined;
  followingIds: ID[];
  /** How far around a town counts as in it (mapModel's IN_TOWN_MILES, handed in so the two files never import each other). */
  townMiles: number;
  /** How far counts as near: NEAR_HIT_MILES unless said (Find a hit's own "How far you'll go"). */
  nearMiles?: number;
}

/**
 * Near first (within 25 km, the reach of hit matches), in the order they came in (soonest first): everything that close is
 * near, so today's game beats next week's a mile closer. A flexible hit (no court yet) is measured to its rough area the
 * same way. A place only typed has no spot, so it follows by time when its poster is near (their shared spot, else their
 * profile's town within `townMiles` of you, else the same town on their profile; yours always); a typed place from another
 * town waits under `further`. Nowhere to measure from: only the ones to keep, never a list from every city with no distances.
 */
export function nearAndFurther(seen: HitRequest[], { from, users, lastSeen, me, myTown, followingIds, townMiles, nearMiles = NEAR_HIT_MILES }: ListedFrom): { near: ListedHit[]; further: ListedHit[] } {
  // Yours, one you joined, or one by someone you follow: kept wherever it is.
  const keep = (hit: HitRequest) => hit.authorId === me || hit.joinedIds.includes(me ?? '') || followingIds.includes(hit.authorId);
  if (!from) return { near: seen.filter(keep).map((hit) => ({ hit, miles: undefined })), further: [] };
  const town0 = (myTown ?? '').split(',')[0].trim().toLowerCase();
  const sameTown = (u: User) => !!town0 && (u.location ?? '').toLowerCase().startsWith(town0) && regionsAgree(myTown ?? '', u.location ?? '', true);
  const near: ListedHit[] = [];
  const typed: ListedHit[] = [];
  const far: ListedHit[] = [];
  const farTyped: ListedHit[] = [];
  const usersById = new Map(users.map((u) => [u.id, u]));
  for (const hit of seen) {
    const spot = hitSpot(hit) ?? hitArea(hit);
    if (!spot) {
      const last = lastSeen[hit.authorId];
      const author = usersById.get(hit.authorId);
      // Their profile's town as a spot (picked from the search, or a city the app knows by name): a town, never where they are.
      const known = author && !author.cityAt && author.location?.trim() ? placeFor(author.location) : undefined;
      const town = author?.cityAt ?? (known ? { lat: known.lat, lng: known.lng } : null);
      // Nothing to tell by (no shared spot, no city on either profile): kept with the near ones, as before.
      const local = hit.authorId === me
        || (last ? milesBetween(from, last) <= nearMiles
          : town ? milesBetween(from, town) <= townMiles
            : !author || !town0 || !author.location?.trim() || sameTown(author));
      // Known to be in another part of the country: not "further away", just elsewhere (unless it is one to keep).
      const away = last ? milesBetween(from, last) : town ? milesBetween(from, town) : undefined;
      if (!local && away !== undefined && away > FURTHER_MILES && !keep(hit)) continue;
      (local ? typed : farTyped).push({ hit, miles: undefined });
      continue;
    }
    const miles = milesBetween(from, spot);
    // Yours, one you joined, or a friend's stays, wherever it is.
    if (miles > FURTHER_MILES && !keep(hit)) continue;
    (miles <= nearMiles ? near : far).push({ hit, miles });
  }
  return { near: [...near, ...typed], further: [...far, ...farTyped] };
}

/**
 * The order they are shown in (Oct 7, audit items 18 and 19): the hits you posted or are in first, wherever they are (one
 * far off no longer waits folded under "Further away"), then the ones with a spot, then the full ones. Only the order.
 */
export function inListOrder({ near, further }: { near: ListedHit[]; further: ListedHit[] }, me: ID | null): { listed: ListedHit[]; further: ListedHit[] } {
  const hitOf = (item: ListedHit) => item.hit;
  return {
    listed: hitListOrder([...near, ...further.filter((x) => leadsList(x.hit, me))], hitOf, me),
    further: hitListOrder(further.filter((x) => !leadsList(x.hit, me)), hitOf, me),
  };
}
