import { useMemo } from 'react';

import type { User } from '@/data/types';
import { useUpToday } from '@/components/UpToday';
import { byId } from '@/store/byId';
import { useApp } from '@/store/AppContext';
import { useFindable } from '@/features/people/findable';
import { notKnownAdult } from '@/features/players/age';
import { milesBetween } from '@/features/players/geo';
import { measureFrom } from '@/features/players/mapModel';
import { onTeenMap } from '@/features/players/mapPrivacy';
import { townLabel, useTownPlayers } from '@/features/players/nearMe';
import { placeFor, type LatLng } from '@/features/players/positions';
import { useMyCity } from '@/features/players/useMyCity';
import { fitsWhen, hitFitsLevel, playerFitsLevel, type HitFilter } from './hitFilter';
import { inListOrder, nearAndFurther, type ListedHit } from './listed';
import { useHitsClock } from './useHitsClock';
import { canSeeHitAt, openHits } from './visible';

/** A town may be typed or named only: within this many miles of it still reads as "there", however short the distance picked. */
const TOWN_REACH = 10;

export interface FoundPlayer { user: User; town: string; up: boolean }

/** Where you are measured from everywhere (measureFrom): this phone's spot, else the one you last shared, else your profile's town. */
function useFrom(): { from: LatLng | null; pending: boolean } {
  const { currentUser, currentUserId, lastSeen, detectedCoords, locationEnabled } = useApp();
  const { city, pending } = useMyCity(currentUser);
  const last = currentUserId ? lastSeen[currentUserId] : undefined;
  const at = measureFrom((locationEnabled ? detectedCoords : null) ?? (last ? { lat: last.lat, lng: last.lng } : null), city);
  const lat = at?.lat;
  const lng = at?.lng;
  return { from: useMemo(() => (lat === undefined || lng === undefined ? null : { lat, lng }), [lat, lng]), pending };
}

/**
 * The open hits Find a hit lists: the ones Community's Open hits would show you (the same rules, features/hits/listed and
 * visible), within the filter's own miles and on its day and at its level. Your own are left out: you are looking for one.
 */
export function useFoundHits(filter: HitFilter): { hits: ListedHit[]; further: ListedHit[]; from: LatLng | null; pending: boolean } {
  const { hitRequests, users, blockedIds, mutedIds, followingIds, currentUserId, currentUser, lastSeen, seeing } = useApp();
  const { from, pending } = useFrom();
  const clock = useHitsClock(hitRequests);
  return useMemo(() => {
    const people = byId(users);
    const mine = currentUser?.profile;
    const seen = openHits(hitRequests, { blockedIds, mutedIds }).filter((h) => h.authorId !== currentUserId
      && canSeeHitAt(h, { usersById: people, followingIds, currentUserId, seeing })
      && fitsWhen(h.startsAt, filter.when)
      && (filter.level === 'any' || h.joinedIds.includes(currentUserId ?? '') || hitFitsLevel(h, people.get(h.authorId)?.profile, mine)));
    const { near, further } = nearAndFurther(seen, { from, users, lastSeen, me: currentUserId, myTown: currentUser?.location, followingIds, townMiles: Math.max(TOWN_REACH, filter.miles), nearMiles: filter.miles });
    const listed = inListOrder({ near, further }, currentUserId);
    return { hits: listed.listed, further: listed.further, from, pending };
  }, [hitRequests, users, blockedIds, mutedIds, followingIds, currentUserId, currentUser, lastSeen, seeing, from, pending, filter, clock]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * The players it lists: those up to hit now first, then the others in your town, the same people Community and the map's
 * Near me show (the server says who: players_in_town). By their town only, never a spot or a distance, so the miles only
 * leave out a town that is farther than that, where the app knows the town.
 */
export function useFoundPlayers(filter: HitFilter, on: boolean): FoundPlayer[] {
  const { users, lastSeen, blockedIds, currentUserId, currentUser, teenMap } = useApp();
  const { from } = useFrom();
  const { city: homeAt } = useMyCity(currentUser);
  const { findable } = useFindable();
  const inTown = useTownPlayers(on);
  const upNow = useUpToday({ users, lastSeen, me: currentUserId, from, blockedIds, myTown: townLabel(currentUser?.location), myTownAt: homeAt, friendsOnly: onTeenMap(currentUser, teenMap) || (!!currentUser && notKnownAdult(currentUser)) });
  return useMemo(() => {
    const seen = new Set<string>();
    const out: FoundPlayer[] = [];
    // `measured`: a friend who is checked in, near by where they are (useUpToday): their profile's town says nothing then.
    const add = (user: User, town: string, up: boolean, measured = false) => {
      if (seen.has(user.id) || !findable(user)) return;
      seen.add(user.id);
      if (filter.level === 'mine' && !playerFitsLevel(user, currentUser?.profile)) return;
      const at = from && user.location ? placeFor(user.location) : undefined;
      if (!measured && from && at && milesBetween(from, at) > Math.max(TOWN_REACH, filter.miles)) return;
      out.push({ user, town, up });
    };
    for (const p of upNow) add(p.user, townLabel(p.user.location), true, p.miles !== undefined);
    for (const p of inTown) add(p.user, p.town, false);
    return out;
  }, [upNow, inTown, findable, from, filter, currentUser]);
}
