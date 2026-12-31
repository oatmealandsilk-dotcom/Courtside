import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import { nearestPlace } from '@/data/locations';
import type { CourtRing, HitRequest, ID, LastSeen, TaggedCourt, User } from '@/data/types';
import { useLitCourts } from '@/features/places/litCourts';
import { useHitsClock } from '@/features/hits/useHitsClock';
import { NEAR_HIT_MILES, canSeeHitAt, hitSpot, openHits } from '@/features/hits/visible';
import { inListOrder, nearAndFurther, type ListedHit } from '@/features/hits/listed';
import { sameCourt } from '@/features/places/court';
import { looksPublic } from '@/features/places/courtName';
import { townNameAt } from '@/features/places/search';
import { placeZoom, type FoundPlace } from '@/features/places/geocode';
import { usePlaceCourts } from '@/features/places/usePlaceCourts';
import { usePlaceSearch } from '@/features/places/usePlaceSearch';
import { useCourtSearch } from '@/features/places/useCourtSearch';
import { fuzzyAny, fuzzyMatch } from '@/features/search/fuzzy';
import { courtRows, fetchCourts, isClosedCourt, peekCourts, peekSavedCourts, type Court, type CourtRow } from '@/features/players/courts';
import { milesBetween, spotMilesKey } from '@/features/players/geo';
import { homeFor, homeIsKnown, homeIsStandIn, isRoughSpot, positionFor, wideView, type LatLng, type ViewBounds } from '@/features/players/positions';
import { useMyCity } from '@/features/players/useMyCity';
import { keptTownMiddle, knownTownMiddle, lookUpTownMiddle } from '@/features/players/townMiddle';
import { CARD_REACH_MILES } from '@/features/community/headingTweaks';
import { townLabel, useTownPlayers, type TownPlayer } from '@/features/players/nearMe';
import { useApp } from '@/store/AppContext';
import { levelsClose } from '@/lib/badges';
import { useFindable } from '@/features/people/findable';
import { friendUp, friendUpEnds, friendUpOver } from '@/features/players/friendUp';
import { useOpenClock } from '@/features/players/useOpenClock';
import { isOpenToHit, laterUntil } from '@/features/players/openToHit';
import { mapPeopleOn } from '@/features/players/mapPeople';
import { holds, sought } from '@/features/search/words';
import { show as showToast } from '@/lib/toast';

/** The map's chips. 'hits' (Open hits) changes nobody on the map: it opens the open hits as cards (MapChrome's HitsSheet). */
export type MapFilter = 'all' | 'hits' | 'following' | 'open' | 'near' | 'level' | 'coaches';
/**
 * A player set down on the map, with how far that is from you, and when
 * they were last there. `rough`: the pin is only about a kilometre out, so
 * distances to it are never said finer than that; `court`: the court they
 * were at, when the server put them on it (migration 63); `mutual`: a
 * friend who follows each other with you (migration 98), on the map at
 * any distance.
 */
export interface Placed { user: User; at: LatLng; miles: number; seenAt?: string; seenCity?: string; rough: boolean; court?: { id: string; name: string }; mutual?: boolean; /** Up to hit now: their ring is on, or a friend who tapped Up to hit. Their pin wears the green ring. */ up?: boolean; /** Until when, when known. */ upUntil?: string; /** Playing at `court` until then, as they chose ("here till 6:30pm", migration 204). */ hereUntil?: string; /** Where you are isn't known (positions homeIsStandIn): `miles` is from a stand-in, and never said. */ unmeasured?: boolean }
/**
 * A row in the full map's players list: a friend checked in (Placed: on the
 * map, with how far), or, under Near me, a player whose own profile town is
 * yours (TownPlayer: by the town only, never on the map, never a distance).
 */
export type Listed = Placed | TownPlayer;
/** Whether a player in the list, or on the map, is up to hit: the one test for the green ring, the words and the filter. */
export const listedUp = (p: Listed): boolean => !!p.up || isOpenToHit(p.user);
/** A player's `up` and until when: their own ring, or a friend's Up to hit, whichever lasts longer. */
function upOf(user: User, seen: LastSeen | undefined, followingIds: ID[]): { up?: boolean; upUntil?: string } {
  const ring = isOpenToHit(user) ? user.openToHitUntil : undefined;
  const friend = friendUp(seen, followingIds);
  if (!ring && !friend) return {};
  return { up: true, upUntil: laterUntil(ring, friend && seen ? friendUpEnds(seen) : undefined) };
}
/** An open hit with a spot, for a flag on the map. */
export interface PlacedHit { hit: HitRequest; at: { id?: string; name: string; lat: number; lng: number } }

/** The still card's court dots: enough to say "there are courts here", not every one. */
const CARD_COURTS = 15;
/** The still card's hit flags: the soonest few; the line under the city counts the rest. */
const CARD_FLAGS = 3;
/**
 * Courts load for where the map comes to rest only this close in (a city or
 * nearer), and court pins show only this close in too (pinList): zoomed out
 * on a country, a few dozen pins would say nothing, every pan there would
 * ask again, and the map says "Zoom in to see all courts" instead.
 */
export const COURTS_MIN_ZOOM = 10;

/** Inside this many miles someone counts as in your town. */
export const IN_TOWN_MILES = 30;
/** The Open hits chip's cards while it is off: none worked out. */
const NO_LISTED: { near: number; rows: ListedHit[] } = { near: 0, rows: [] };

/**
 * How close to a big city's middle you must be for the card to be that city (Oct 30, owner: "it shouldn't always show
 * Raleigh. Raleigh is by default but it should show the city you're in if your location is on"). It was IN_TOWN_MILES
 * (30): anywhere from Durham to Wake Forest read "Raleigh", centred on Raleigh, often with you off the card. Now only
 * inside the city itself (7 miles, most of a big city's own streets); further out, the town you are in (its name from
 * the map search, centred on you), as it always was far from any big city the app knows.
 */
export const CARD_CITY_MILES = 7;

/**
 * headingTweaks 1B: with Location on and no town named for this fix yet, the town the card showed last time (its middle,
 * kept on this phone) is taken as the town you are in while you are this close to that middle, so the card opens on it
 * at once; the map search's answer then confirms it, or moves the card to the town it names.
 */
const TOWN_HINT_MILES = 15;

/**
 * The still card's centre with Location on (Oct 3): the big city you are
 * in, else where you are. It only frames the picture (and the city its
 * players are counted in): no distance is ever measured from it. That is
 * measureFrom's job.
 */
export function liveCentre(fix: LatLng): LatLng {
  const place = nearestPlace(fix.lat, fix.lng);
  return milesBetween(fix, place) <= CARD_CITY_MILES ? { lat: place.lat, lng: place.lng } : fix;
}

/**
 * headingTweaks 1C: a town's middle, or the spot `reach` miles from you on the way to it when it is further (straight
 * along the map, near enough at a town's size), so you are always on the card however far out in the town you are.
 */
export function withinReach(you: LatLng, middle: LatLng, reach: number): LatLng {
  const d = milesBetween(you, middle);
  // (A hair over: a centre worked out this way last time, and kept, counts as within.)
  if (d <= reach + 1e-6) return middle;
  const k = reach / d;
  return { lat: you.lat + (middle.lat - you.lat) * k, lng: you.lng + (middle.lng - you.lng) * k };
}

/**
 * headingTweaks 1C (review, Nov 30): the card's centre is worked out from the square you are in (REACH_GRID, about 1.4 by
 * 1.1 miles), never from your exact spot: the centre is kept on this phone (the card's hint, its picture's name) and its
 * box asks the server for court rings, so it must not give your spot away (from a town's public middle and a centre
 * exactly CARD_REACH_MILES from you, your spot could be worked back); and it stays the same from one opening to the next
 * (a fix wanders 10 to 50 m), so the card's picture from last time still fits.
 */
const REACH_GRID = 0.02;
/** The furthest your spot is from its square's middle (half the square's diagonal, a little over), in miles. */
const REACH_GRID_MILES = 1;
/**
 * The latitude CARD_REACH_MILES is said at (Raleigh's). Further north a mile is more of the card (the map's own
 * projection: at Seattle's 47.6°N, 7 miles is 177pt, past the least card's edge), so the reach there is shorter, the
 * same points on the card; never longer than CARD_REACH_MILES further south.
 */
const REACH_LAT = 36;
const RAD = Math.PI / 180;

/**
 * headingTweaks 1C: the card's centre for a town's middle, within reach of you (withinReach), from your square: the
 * town's middle when that is within reach, else the spot on the way to it, at most CARD_REACH_MILES (at Raleigh's
 * latitude, the same points further north) from anywhere in your square.
 */
export function cardReach(you: LatLng, middle: LatLng): LatLng {
  const square = { lat: Math.round(you.lat / REACH_GRID) * REACH_GRID, lng: Math.round(you.lng / REACH_GRID) * REACH_GRID };
  const reach = CARD_REACH_MILES * Math.min(1, Math.cos(square.lat * RAD) / Math.cos(REACH_LAT * RAD)) - REACH_GRID_MILES;
  const at = withinReach(square, middle, Math.max(0, reach));
  return at === middle ? middle : { lat: Math.round(at.lat * 1e6) / 1e6, lng: Math.round(at.lng * 1e6) / 1e6 };
}

/** headingTweaks 1C: after a fix you asked for lands on the card you see, its town's answers follow it at once for this long. */
const ASKED_MS = 15_000;

type LivePlace = { at: LatLng; name: string; exact?: boolean } | null;
const placeSig = (v: LivePlace) => (v ? `${v.at.lat},${v.at.lng}|${v.name}|${v.exact ? 1 : 0}` : '');

/**
 * headingTweaks 1C (review, Nov 30): the Community card's town and centre held still while the card is seen, as cardHold
 * holds a new fix (Oct 22, owner: "The map blips in"). The town's name (the map search) and, for a town the app does not
 * know, its middle (looked up by name) answer a second or two after the fix, often once the card is on screen: East
 * Cary, last time's card "Raleigh", would jump 8 miles to Cary as you watched, its name, its line under it and its name
 * block changing too. Now such a late answer reaches the card only while nobody can see it (before it has drawn,
 * under the opening curtain, scrolled or slid away, the app in the background), where NearbyMap's cover-and-jump moves
 * it unseen; seen, it waits, checked a few times a second. A new fix (which cardHold only lets through when the card
 * may move) comes with its own at once, and so do its answers for a while after one you asked for (Location switched on,
 * or asked for from the card) landed in view: that move is yours to see. `seen` unset: nothing held (every other card).
 */
function useHeldLive(next: LivePlace, fix: string, seen: (() => boolean) | undefined): LivePlace {
  const kept = useRef(next);
  const keptFix = useRef(fix);
  const askedUntil = useRef(0);
  const nextNow = useRef(next);
  nextNow.current = next;
  const seenNow = useRef(seen);
  seenNow.current = seen;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  if (!seen) {
    kept.current = next;
    keptFix.current = fix;
  } else if (keptFix.current !== fix) {
    if (seen()) askedUntil.current = Date.now() + ASKED_MS;
    keptFix.current = fix;
    kept.current = next;
  } else if (placeSig(kept.current) !== placeSig(next) && (Date.now() < askedUntil.current || !seen())) {
    kept.current = next;
  }
  const waiting = !!seen && placeSig(kept.current) !== placeSig(next);
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(() => {
      const s = seenNow.current;
      if (s && s()) return;
      kept.current = nextNow.current;
      redraw();
    }, 400);
    return () => clearInterval(t);
  }, [waiting]);
  return kept.current;
}

/**
 * Where every "x mi" on Find Players is measured from, and what counts as a
 * hit or court "near you": where you are, else the city on your profile.
 * Never the card's centre: from Cary, a hit 1.6 miles away read "12 mi"
 * when it was measured from Raleigh's (Oct 5). `you` is this phone's fix
 * while Location is on, else your own last shared spot (another device's,
 * or the one the map still has while this phone's fix is on its way): the
 * same "where you are" that Near you, Who's up today and the full map's
 * cards measure from. Location off drops your shared spot, so then it is
 * your profile's city.
 */
export function measureFrom(you: LatLng | null | undefined, profileCity: LatLng | null): LatLng | null {
  return you ?? profileCity ?? null;
}
/** The players list (the full map's "All N players") holds people only this close (about 50 miles), unless you searched for someone or somewhere, or picked Following. */
const TRAY_MILES = 50;

/** The box court rings are asked for around a spot: about 10 miles each way, a town and its edges. */
export const ringBox = (at: LatLng) => ({ minLat: at.lat - 0.15, maxLat: at.lat + 0.15, minLng: at.lng - 0.2, maxLng: at.lng + 0.2 });

/** Court lists joined, in order, each court once (the first list's copy). */
function withCourts(...lists: Court[][]): Court[] {
  const seen = new Set<string>();
  const out: Court[] = [];
  for (const list of lists) for (const c of list) if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
  return out;
}

/** A ring as a court pin, for a court with one that the courts layer has not loaded (or with the layer off). */
const ringCourt = (r: CourtRing): Court => ({ id: r.courtId, name: r.name ?? 'Tennis courts', lat: r.lat, lng: r.lng, count: 1 });

/**
 * Everything the map knows that is not the map itself: where you are, where
 * everyone else is and how far, which of them the filters and the search
 * keep, who or what is picked, the courts layer and the open hits. The two
 * map canvases (phone, browser) draw from this and hand back taps.
 *
 * `opts.onTown` (the iPhone's Community card only, headingTweaks 1B): away from a big city's middle, the card is
 * centred on the middle of the town its name says, not near you (see `live`).
 * `opts.ownTown` (with `onTown`, headingTweaks 1C): the town you are in by your street address (the map search), even
 * inside a big city's 7 miles (East Cary is Cary, not Raleigh), centred toward its middle but never more than
 * CARD_REACH_MILES from you (see `live`).
 *
 * `card` is the still map on Find Players: it shows your city's courts as
 * quiet dots and the soonest hits near you, and never loads the full court pins.
 * `focusHit` opens the map with that hit's card up; `focusPlace` (a place
 * picked in Find Players' search) opens it on that place with its courts listed.
 *
 * `opts.full` (the still card only, the check-in zoom's v5: mapGrow): the card draws what the full map draws, so it loads
 * the full map's court pins too: round the card's town and round you, the very areas (and the same kept answers) the full
 * map asks for as it opens, so it makes no call the full map would not. `opts.seed` (the full map a card grew into): the
 * courts that card was drawing, kept alongside whatever loads after, so its pins at the hand-over are the card's.
 */
/**
 * Whether a player answers the map's search: their name, handle or town with
 * what was typed anywhere in it (as always), or their name or town a slip
 * away (fuzzy.ts, Dec 17: "Jonh" still finds John).
 */
function personAnswers(typed: string, u: User): boolean {
  // As every other box reads it: "@mira" is the username mira (typed with its @ it found nobody here, sweep Dec 29).
  const q = sought(typed);
  if (!q) return true;
  return holds(u.name, q) || holds(u.handle, q) || holds(u.location, q) || fuzzyAny(typed, [u.name, u.location]);
}

/** Whether what is typed names this player: their handle, or their name, from two letters (a town alone does not). */
function namedBy(typed: string, u: User): boolean {
  const t = typed.trim();
  const h = t.replace(/^@/, '').toLowerCase();
  return h.length >= 2 && (u.handle.toLowerCase().startsWith(h) || (!t.startsWith('@') && fuzzyMatch(typed, u.name) !== null));
}

export function useMapModel(me: User, players: User[], fix?: LatLng | null, focus?: TaggedCourt | null, card = false, focusHit?: string | null, focusUser?: string | null, focusSpot?: LatLng | null, locationOn = false, focusPlace?: FoundPlace | null, cardHint?: { lat: number; lng: number; name: string } | null, opts?: { full?: boolean; seed?: Court[] | null; onTown?: boolean; ownTown?: boolean; seen?: () => boolean; savedFirst?: boolean; townOnly?: boolean; onUserGone?: (id: string) => void }) {
  const full = card && !!opts?.full;
  // headingTweaks MAP_ALIVE: the card's full courts from the ones kept on this phone (courts.ts) until the fresh answer comes,
  // as its count of places does, so its lit courts can be asked for (and drawn with the card) sooner on a cold start.
  const savedFirst = full && !!opts?.savedFirst;
  // headingTweaks MAP_ALIVE without the check-in zoom: only the courts round the card's town (the very list, and call, the
  // card's count of places already makes), never also round you and your rings: the card shows the town, so it asks nothing new.
  const townOnly = full && !!opts?.townOnly;
  const onTown = card && !!opts?.onTown;
  const ownTown = onTown && !!opts?.ownTown;
  const { lastSeen, actions, hitRequests, users, followingIds, followEdges, currentUserId, blockedIds, mutedIds, courtRings, seeing, detectedCoords } = useApp();
  const { findable } = useFindable();
  // One stable function (it never changes), so asking for rings never repeats because something else did.
  const { loadCourtRings } = actions;
  // Your profile's city (and a typed town looked up by name, so nobody from a
  // smaller town lands in the wrong city, or off the map).
  const { city: profileCity, pending: profilePending, town } = useMyCity(me);
  // Where you really are comes first (Oct 2): with location on and a fix,
  // the still card is the town you are standing in, named after the nearest
  // place we know, or "you" when none is close. Location off: the city you
  // picked on your profile, as before.
  const fixLat = locationOn ? fix?.lat : undefined;
  const fixLng = locationOn ? fix?.lng : undefined;
  // The town's real name from the map search ("Wake Forest", Oct 3), not
  // the nearest big city the app happens to know; until it answers (or
  // offline), the nearest known city when one is close.
  const [townName, setTownName] = useState<{ key: string; name: string | null } | null>(null);
  const townKey = fixLat === undefined || fixLng === undefined ? '' : `${fixLat.toFixed(2)},${fixLng.toFixed(2)}`;
  useEffect(() => {
    if (!townKey || fixLat === undefined || fixLng === undefined) return undefined;
    let on = true;
    void townNameAt({ lat: fixLat, lng: fixLng }).then((name) => { if (on) setTownName({ key: townKey, name }); });
    return () => { on = false; };
  }, [townKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const looked = townName && townName.key === townKey ? townName.name : null;
  // headingTweaks 1B (opts.onTown; Nov 30, owner: "Raleigh should be in the middle on the map"): the middle of the town
  // the map search named, for a town that is not one of the big cities the app knows (those need no asking): looked up
  // once by name, near the fix. Until it answers (or with no answer), the card stays centred near you, as today.
  const [townMid, setTownMid] = useState<{ key: string; at: LatLng | null } | null>(null);
  useEffect(() => {
    if (!onTown || !looked || fixLat === undefined || fixLng === undefined) return undefined;
    const near = { lat: fixLat, lng: fixLng };
    if (knownTownMiddle(looked, near) || keptTownMiddle(looked, near) !== undefined) return undefined;
    let on = true;
    const key = `${looked}@${townKey}`;
    void lookUpTownMiddle(looked, near).then((at) => { if (on) setTownMid({ key, at }); });
    return () => { on = false; };
  }, [onTown, looked, townKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // In a big city the app knows, the card is that city, centred on its middle
  // (Oct 3, owner's call). Outside one (CARD_CITY_MILES, Oct 30: it was 30 miles,
  // so Durham read "Raleigh"), it is the town you are in, centred on you.
  const liveNext = useMemo<LivePlace>(() => {
    if (fixLat === undefined || fixLng === undefined) return null;
    const at = { lat: fixLat, lng: fixLng };
    // headingTweaks 1B/1C: the middle of a named town (a big city the app knows, else the one looked up near you, else
    // one looked up before), or last time's card while that is the same town; none found: null.
    const near = onTown && cardHint && cardHint.name !== 'you' && milesBetween(at, cardHint) <= TOWN_HINT_MILES ? cardHint : null;
    const middleOf = (named: string): LatLng | null => {
      const looking = `${named}@${fixLat.toFixed(2)},${fixLng.toFixed(2)}`;
      // (Last time's town, while the map search's answer is that same town and its middle is still being looked up.)
      return knownTownMiddle(named, at)
        ?? (townMid?.key === looking ? townMid.at : null)
        ?? keptTownMiddle(named, at)
        ?? (near && near.name === named ? { lat: near.lat, lng: near.lng } : null);
    };
    // headingTweaks 1C (Nov 30, owner: "if you're in Carrie, it's Carrie if you're in Raleigh Raleigh"): the town your
    // street address is in (the map search's answer; until it comes, last time's town while you are close to it), before
    // the big-city rule below, so East Cary is Cary and Glendale is Glendale, not the big city next door. Centred on the
    // town's middle, pulled toward you when that is further than CARD_REACH_MILES, so you are always on the map (north
    // Raleigh, 10 miles out: 7 miles from you toward downtown), worked out from your square, never your spot (cardReach).
    // No name yet (the very first open) or no middle found: as today.
    if (ownTown) {
      const named = looked ?? near?.name ?? null;
      const mid = named && named !== 'you' ? middleOf(named) : null;
      if (named && mid) return { at: cardReach(at, mid), name: named };
    }
    const centre = liveCentre(at);
    if (centre !== at) return { at: centre, name: nearestPlace(fixLat, fixLng).name.split(',')[0] };
    // The town you are in: centred near you, not on you (to a 0.05° square, a few km: you are always well inside the card),
    // so once its name is known it is kept like a city's (the card opens on it next time instead of on your profile's city
    // and then holding there while seen). Until then, nothing of it is kept (exact).
    const town = { lat: Math.round(fixLat * 20) / 20, lng: Math.round(fixLng * 20) / 20 };
    // The same town as last time: its name at once, while the map search is asked again.
    const name = looked ?? (cardHint && Math.abs(cardHint.lat - town.lat) < 1e-6 && Math.abs(cardHint.lng - town.lng) < 1e-6 ? cardHint.name : null);
    // headingTweaks 1B: centred on the middle of the town the name says (a big city the app knows, else the one looked up),
    // the same zoom; with no name yet, last time's town while you are close to its middle (TOWN_HINT_MILES), centred on it.
    // Nothing found: near you, as today.
    if (onTown) {
      const named = looked ?? near?.name ?? name;
      if (named && named !== 'you') {
        const mid = middleOf(named);
        if (mid) return { at: mid, name: named };
      }
    }
    return name ? { at: town, name } : { at: town, name: 'you', exact: true };
  }, [fixLat, fixLng, looked, cardHint?.lat, cardHint?.lng, cardHint?.name, onTown, ownTown, townMid]); // eslint-disable-line react-hooks/exhaustive-deps
  // headingTweaks 1C (`opts.seen`, the iPhone's Community card): a town's late answer waits while the card is seen (useHeldLive).
  const live = useHeldLive(liveNext, `${fixLat},${fixLng}`, onTown ? opts?.seen : undefined);
  // The still card only: with Location on and no fix yet this time, the town it showed last time
  // (cardShot's hint, kept on this phone), so it opens where it will most likely stay instead of on
  // your profile's city and then moving. Only the card's centre and name: never your pin or your spot.
  const hinted = card && !live && locationOn && cardHint ? cardHint : null;
  const hintLat = hinted?.lat;
  const hintLng = hinted?.lng;
  const hintAt = useMemo(() => (hintLat !== undefined && hintLng !== undefined ? { lat: hintLat, lng: hintLng } : null), [hintLat, hintLng]);
  const city = live ? live.at : hintAt ?? profileCity;
  const cityPending = live || hinted ? false : profilePending;
  // The card is centred on your own spot (far from any town the app knows), not a town's centre: nothing about
  // where it is may be kept on the device (cardShot keeps pictures and the last centre only for a town).
  const cityExact = !!live?.exact;
  const cityName = live ? live.name : hinted ? hinted.name : me.location.trim() ? me.location.split(',')[0] : 'you';
  // Without a fix here (a computer that was never asked), your own last spot
  // from the phone is the next best thing to where you are.
  const mine = lastSeen[me.id];
  const where = useMemo(() => fix ?? (mine ? { lat: mine.lat, lng: mine.lng } : null), [fix, mine]);
  const home = useMemo(() => homeFor(me, where, town), [me, where, town]);
  const homeKnown = useMemo(() => homeIsKnown(me, where, town), [me, where, town]);
  /** `home`, for every "x mi" and for the courts called near: null when it only stands in for a town that isn't known (homeIsStandIn). */
  const measured = useMemo(() => (homeIsStandIn(me, where, town) ? null : home), [me, where, town, home]);
  /** Your town close up, or zoomed out on your part of the world when it doesn't know it. */
  const homeView = useMemo(() => (homeKnown ? { center: home, zoom: null as number | null } : wideView()), [homeKnown, home]);
  // Open hits with a spot, for flags: the same filters as Find Players (called
  // off, past, blocked, muted, the teen rule). A place only typed has no spot.
  // Worked out again as each one ends, so a map left open lets it go: it lit "Hit 6pm" long after (sweep Dec 29).
  const hitsClock = useHitsClock(hitRequests);
  const seenHits = useMemo(() => {
    const usersById = new Map(users.map((u) => [u.id, u]));
    return openHits(hitRequests, { blockedIds, mutedIds }).filter((h) => canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing }));
  }, [hitRequests, users, blockedIds, mutedIds, followingIds, currentUserId, seeing, hitsClock]); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = useMemo<PlacedHit[]>(() => seenHits.flatMap((hit) => { const at = hitSpot(hit); return at ? [{ hit, at }] : []; }), [seenHits]);
  // Opened on a hit (?hit=…): where it is, once the hits are in. Only a hit
  // you may see: one you may not (a minor's, a blocked player's, one called
  // off) opens the map on your town, the same as an id that does not exist.
  const hitAt = useMemo(() => {
    if (!focusHit) return null;
    const placed = hits.find((h) => h.hit.id === focusHit);
    return placed ? { lat: placed.at.lat, lng: placed.at.lng } : null;
  }, [focusHit, hits]);
  const hitLat = hitAt?.lat;
  const hitLng = hitAt?.lng;
  /** Where the map opens: a tagged court or a hit when one was tapped, a spot an alert named, a place searched for, else your town. */
  // Street level, close enough for the court names to show.
  const spotLat = focusSpot?.lat;
  const spotLng = focusSpot?.lng;
  const start = useMemo(() => (focus ? { center: { lat: focus.lat, lng: focus.lng }, zoom: 15 as number | null }
    : hitLat !== undefined && hitLng !== undefined ? { center: { lat: hitLat, lng: hitLng }, zoom: 14 as number | null }
      : spotLat !== undefined && spotLng !== undefined ? { center: { lat: spotLat, lng: spotLng }, zoom: 13 as number | null }
        : focusPlace ? { center: { lat: focusPlace.lat, lng: focusPlace.lng }, zoom: placeZoom(focusPlace, COURTS_MIN_ZOOM) as number | null }
          : homeView), [focus, hitLat, hitLng, spotLat, spotLng, focusPlace, homeView]);
  // Each opening fetches where people were last seen round you, so the map is never a day old.
  // Opened on a player: whether who is on the map has really come in since (focusUser, below).
  const [peopleIn, setPeopleIn] = useState(false);
  const notePeople = useCallback((ok: boolean) => { if (ok && focusUser) setPeopleIn(true); }, [focusUser]);
  useEffect(() => { void actions.loadLastSeen().then(notePeople, () => undefined); }, [actions.loadLastSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  // The full map also asks for who is in view as it comes to rest (migration
  // 63 answers for one part of the map at a time): the view and half of it
  // again all round, at most 2° each way, and only once the view has left
  // the part last asked for. Since migration 98 the server sends only
  // players near you from it, whatever part is asked for, and your friends
  // who follow each other with you in every answer, wherever they are: so
  // friends stay on the map at every zoom, and zooming out never shows
  // strangers further away.
  const lastArea = useRef<ViewBounds | null>(null);
  // Where the map is looking, to a tenth of a degree: the place search leans
  // toward it ("Springfield" here before one across the country), and a
  // rough area is all it is ever told (places/geocode roughBias).
  const [viewArea, setViewArea] = useState<LatLng | null>(null);
  // Lit courts wherever the map looks, at any zoom (litCourts).
  const { courts: litCourts, look: loadLitIn } = useLitCourts(!card);
  const loadPlayersIn = useCallback((b: ViewBounds) => {
    if (card) return;
    loadLitIn(b);
    const midLatNow = Math.round(((b.minLat + b.maxLat) / 2) * 10) / 10;
    const midLngNow = Math.round(((b.minLng + b.maxLng) / 2) * 10) / 10;
    setViewArea((was) => (was && was.lat === midLatNow && was.lng === midLngNow ? was : { lat: midLatNow, lng: midLngNow }));
    const last = lastArea.current;
    if (last && b.minLat >= last.minLat && b.maxLat <= last.maxLat && b.minLng >= last.minLng && b.maxLng <= last.maxLng) return;
    const midLat = (b.minLat + b.maxLat) / 2;
    const midLng = (b.minLng + b.maxLng) / 2;
    const hLat = Math.min(1, Math.max(0.01, b.maxLat - b.minLat));
    const hLng = Math.min(1, Math.max(0.01, b.maxLng - b.minLng));
    const area = { minLat: midLat - hLat, maxLat: midLat + hLat, minLng: midLng - hLng, maxLng: midLng + hLng };
    lastArea.current = area;
    // An answer that failed (or was overtaken) lets the next small pan here ask again.
    void actions.loadLastSeen(area).catch(() => false).then((ok) => { notePeople(ok); if (!ok && lastArea.current === area) lastArea.current = null; });
  }, [card, loadLitIn, actions.loadLastSeen, notePeople]); // eslint-disable-line react-hooks/exhaustive-deps
  // A friend whose Up to hit has ended is no longer placed, from that moment.
  const seenNow = useOpenClock(useMemo(() => Object.values(lastSeen).map((row) => friendUpEnds(row)), [lastSeen]));
  // People on the map off (mapPeople, Dec 6, Apple 5.1.2(i)): nobody is placed, so no pin, face, "+N", card friend,
  // tray row by distance or player card is ever made from a spot; lastSeen still feeds Open to hit (a list, not a map).
  const ranked = useMemo<Placed[]>(
    () => (!mapPeopleOn ? [] : players
      .flatMap((user) => {
        const seen = lastSeen[user.id];
        const at = positionFor(user, seen);
        if (!at || (seen && friendUpOver(seen))) return [];
        const court = seen?.place === 'court' && seen.courtId ? { id: seen.courtId, name: seen.courtName || 'Tennis courts' } : undefined;
        // Miles to the spot they shared, not to the nudged pin, so a player
        // reads the same distance here as under Near you on Community.
        const miles = seen ? milesBetween(home, { lat: seen.lat, lng: seen.lng }) : milesBetween(home, at);
        return [{ user, at, miles, seenAt: seen?.seenAt, seenCity: seen?.city, rough: isRoughSpot(seen), court, mutual: !!seen?.mutual, ...upOf(user, seen, followingIds), ...(court && seen?.hereUntil ? { hereUntil: seen.hereUntil } : {}), ...(measured ? {} : { unmeasured: true }) }];
      })
      // In the order the distances read: a rough "~1 mi" never after "1.1 mi".
      .sort((a, b) => spotMilesKey(a.miles, a.rough) - spotMilesKey(b.miles, b.rough) || a.miles - b.miles)),
    [players, home, measured, lastSeen, followingIds, seenNow], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const inTown = useMemo(() => ranked.filter((p) => p.miles <= IN_TOWN_MILES), [ranked]);

  const [filter, setFilter] = useState<MapFilter>('all');
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const following = new Set(followingIds);
    return ranked.filter((p) => {
      if (filter === 'following' && !following.has(p.user.id)) return false;
      if (filter === 'open' && !listedUp(p)) return false;
      if (filter === 'near' && p.miles > IN_TOWN_MILES) return false;
      if (filter === 'coaches' && !p.user.isCoach) return false;
      if (filter === 'level' && !levelsClose(me.profile, p.user.profile)) return false;
      if (q && !personAnswers(query, p.user)) return false;
      return true;
    });
  }, [ranked, filter, query, me.profile, followingIds]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => ranked.find((p) => p.user.id === selectedId) ?? null, [ranked, selectedId]);
  const [selectedHitId, setSelectedHitId] = useState<string | null>(null);
  // One card at a time: picking a player, a court or a hit puts the others' cards away.
  const select = useCallback((id: string | null) => { setSelectedId(id); if (id) { setSelectedCourtId(null); setSelectedHitId(null); } }, []);

  // The courts layer is on from the start: the courts are what the map is for
  // (the Courts chip still turns them off). Only the full map loads them.
  const [courtsOn, setCourtsOn] = useState(true);
  // A full map a card grew into starts with that card's courts, and keeps them (seed).
  const seed = useRef<Court[] | null>(!card && opts?.seed?.length ? opts.seed : null);
  const [courts, setCourts] = useState<Court[]>(() => seed.current ?? []);
  /**
   * Where the courts were last loaded round (the map's resting place, or the card's own spot): the lit and gold courts are
   * asked for the courts nearest here (lightUp nearestKey), not the middle of everything loaded. Dec 20, owner: "Courts
   * aren't glowing even though I hit on them yesterday": with a town's list or rings added in, that middle sat miles from
   * the courts on screen, so the 50 asked about could leave them out. Null: the middle of the list, as before.
   */
  const [courtsAt, setCourtsAt] = useState<LatLng | null>(null);
  const [courtsLoading, setCourtsLoading] = useState(false);
  // How many times the courts have come back (or failed to), so a tagged court waits for the first.
  const [courtsLoads, setCourtsLoads] = useState(0);
  const [selectedCourtId, setSelectedCourtId] = useState<string | null>(null);
  // Court rings: courts played on this week. They show with the courts layer
  // off too, and a ring the layer has not loaded brings its own pin; a ring
  // only ever sits on a real court, matched by id or by standing on it.
  const ringFor = useCallback((c: { id: string; lat: number; lng: number }) => courtRings.some((r) => sameCourt({ id: r.courtId, lat: r.lat, lng: r.lng }, c)), [courtRings]);
  // A place picked from the search (a city, a neighbourhood, an address, a
  // park): the map goes there and its courts are listed, best first
  // (usePlaceCourts). It only moves the map: who the map shows you is the
  // server's to say, wherever it is looking.
  const [place, setPlace] = useState<FoundPlace | null>(focusPlace ?? null);
  const placeCourts = usePlaceCourts(card ? null : place);
  // Every court in that list has its pin, even one further out than the
  // courts loaded around where the map came to rest.
  const listed = useMemo<Court[]>(
    () => placeCourts.rows.map((r) => r.c).filter((c) => !courts.some((x) => sameCourt(x, c))),
    [placeCourts.rows, courts],
  );
  const pins = useMemo<Court[]>(() => {
    const near = listed.length ? [...courts, ...listed] : courts;
    // Lit courts from anywhere the map has looked (litCourts), each once: a court loaded with its area keeps its own fuller copy.
    const have = new Set(near.map((c) => c.id));
    const further = courtsOn ? litCourts.filter((c) => !have.has(c.id)) : [];
    const all = further.length ? [...near, ...further] : near;
    const extra = courtRings.filter((r) => !all.some((c) => sameCourt(c, { id: r.courtId, lat: r.lat, lng: r.lng }))).map(ringCourt);
    if (courtsOn) return [...all, ...extra];
    return [...all.filter((c) => ringFor(c)), ...extra];
  }, [courts, listed, litCourts, courtRings, courtsOn, ringFor]);
  const ringed = useMemo(() => new Set(pins.filter((c) => ringFor(c)).map((c) => c.id)), [pins, ringFor]);
  const selectedCourt = useMemo(() => pins.find((c) => c.id === selectedCourtId) ?? null, [pins, selectedCourtId]);
  const selectCourt = useCallback((id: string | null) => { setSelectedCourtId(id); if (id) { setSelectedId(null); setSelectedHitId(null); } }, []);
  // Read inside a load that finishes later: what is picked then, and the list it was picked from.
  const pickedCourt = useRef<string | null>(null);
  pickedCourt.current = selectedCourtId;
  const courtsNow = useRef<Court[]>(courts);
  courtsNow.current = courts;
  // Rings for where the map came to rest, whether or not the courts layer is on.
  const lastRingCentre = useRef<LatLng | null>(null);
  const loadRings = useCallback((centre: LatLng, zoom?: number) => {
    if (zoom !== undefined && zoom < COURTS_MIN_ZOOM) return;
    const last = lastRingCentre.current;
    if (last && milesBetween(last, centre) < 3) return;
    lastRingCentre.current = centre;
    // An answer that failed lets the next small move here ask again.
    void loadCourtRings(ringBox(centre)).catch(() => false).then((ok) => { if (!ok && lastRingCentre.current === centre) lastRingCentre.current = null; });
  }, [loadCourtRings]);
  const lastCentre = useRef<LatLng | null>(null);
  // Each area asked for gets the next number: only the newest one's answer counts, so a slow one never replaces the courts where the map is now.
  const courtsSeq = useRef(0);
  // Where a failed ask was last said: a small move there asks again without saying it again.
  const failedAt = useRef<LatLng | null>(null);
  /** Courts around a spot. `zoom` is given for a move of the map: too far out, it does not ask. */
  const loadCourts = useCallback(async (centre: LatLng, zoom?: number) => {
    if (zoom !== undefined && zoom < COURTS_MIN_ZOOM) return;
    // Only a real move re-asks; a nudge of a few streets does not.
    const last = lastCentre.current;
    if (last && milesBetween(last, centre) < 2) return;
    lastCentre.current = centre;
    const seq = ++courtsSeq.current;
    setCourtsLoading(true);
    try {
      let list = await fetchCourts(centre);
      if (seq !== courtsSeq.current) return;
      failedAt.current = null;
      // The court whose card is up stays up when the courts around it reload:
      // the same park under the new area's id (a name search and an area can
      // file one park under different ids), or else the old court kept in front.
      const pickedId = pickedCourt.current;
      if (pickedId && !list.some((c) => c.id === pickedId)) {
        const was = courtsNow.current.find((c) => c.id === pickedId);
        const same = was ? list.find((c) => sameCourt(c, was)) : undefined;
        if (same) setSelectedCourtId(same.id);
        else if (was) list = [was, ...list];
      }
      setCourts(seed.current ? withCourts(seed.current, list) : list);
      // With the courts it came with, so the glow asks once, for the new place.
      setCourtsAt(centre);
    } catch {
      if (seq !== courtsSeq.current) return;
      lastCentre.current = null;
      if (failedAt.current && milesBetween(failedAt.current, centre) < 2) return;
      failedAt.current = centre;
      showToast({ title: 'Couldn’t load courts', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
    } finally {
      if (seq === courtsSeq.current) { setCourtsLoading(false); setCourtsLoads((n) => n + 1); }
    }
  }, []);
  // The still card never loads the full pins (it would load them around your
  // live spot as well as the city, and draw both), and a map that only knows
  // a guessed city never loads courts there.
  useEffect(() => {
    if (card) return;
    const at = focus ?? hitAt ?? focusSpot ?? focusPlace ?? (homeKnown ? home : null);
    if (!at) return;
    loadRings(at);
    if (courtsOn) void loadCourts(at);
    // Lit courts for the country round it too, so they are there as the map is zoomed out.
    // (From a rough square, to a tenth of a degree: never your exact spot.)
    const [lat, lng] = [Math.round(at.lat * 10) / 10, Math.round(at.lng * 10) / 10];
    loadLitIn({ minLat: lat - 2, maxLat: lat + 2, minLng: lng - 2.5, maxLng: lng + 2.5 });
  }, [loadLitIn, courtsOn, card, focus, hitAt, focusSpot, focusPlace, homeKnown, home, loadCourts, loadRings]);
  // The tagged court's card comes up as soon as the courts around it are in. It is
  // the same court if it is the same id or stands within a few hundred feet of it;
  // if the courts list has nothing there, the tag itself stands in for it.
  const focused = useRef(false);
  useEffect(() => {
    if (!focus || focused.current || courtsLoading || !courtsLoads) return;
    focused.current = true;
    const match = courts.find((c) => c.id === focus.id) ?? courts.find((c) => milesBetween(c, focus) < 0.15);
    if (match) { setSelectedCourtId(match.id); return; }
    setCourts((list) => [{ id: focus.id, name: focus.name, lat: focus.lat, lng: focus.lng, count: 1 }, ...list]);
    setSelectedCourtId(focus.id);
  }, [focus, courts, courtsLoading, courtsLoads]);
  const toggleCourts = useCallback(() => { setCourtsOn((on) => { if (on) setSelectedCourtId(null); return !on; }); }, []);
  // The full map's first courts are still on their way (asked for, not back yet): the players pill waits for them
  // rather than saying "Tap a court to see what's on" just before "3 courts nearby".
  const courtsComing = !card && courtsOn && courtsLoads === 0 && !!(focus ?? hitAt ?? focusSpot ?? focusPlace ?? (homeKnown ? home : null));

  // Courts by name in the map's search: the ones loaded here at once, further
  // ones from our own database a beat later. The still card has no search.
  const courtResults = useCourtSearch(card ? '' : query, home, courts, 6, { typos: true, anywhere: !measured });
  /** A court picked from the search: shown (courts on, added if this area did not have it) with its card up, and the box cleared. */
  const pickCourt = useCallback((c: Court) => {
    setCourtsOn(true);
    setCourts((list) => (list.some((x) => x.id === c.id) ? list : [c, ...list]));
    setSelectedCourtId(c.id);
    setSelectedId(null);
    setSelectedHitId(null);
    setQuery('');
  }, []);
  // Places as you type (a city, a neighbourhood, an address, a park), leaning
  // toward where the map is looking. The still card has no search.
  const placeSearch = usePlaceSearch(card ? '' : query, viewArea ?? home, 5, { typos: true });
  /** A place picked from the search: the map goes there (the canvases fly to `place`), its courts list, and the box clears. */
  const pickPlace = useCallback((p: FoundPlace) => {
    setPlace(p);
    setCourtsOn(true);
    setSelectedId(null);
    setSelectedCourtId(null);
    setSelectedHitId(null);
    setQuery('');
  }, []);
  /** The place's list closed: the map stays where it is (bare again, or the players list if that was open). */
  const clearPlace = useCallback(() => setPlace(null), []);
  // The full map's players list (its "All N players" pill): the people around you. In a town where nobody
  // shares yet it never lists players 2,000 miles away as "around" it; it
  // names the nearest courts instead. A search lists everyone it finds.
  // Near me (Oct 27, owner: "Near me should show people that have their location set in the area, like the
  // city"): the friends checked in nearby first, with how far (their pins, as before), then everyone the
  // server lists in your profile's town (nearMe, migration 190), most recently active first, by their town
  // only. Those are never pins: the map stays friends only (Apple 5.1.2(i)).
  // Following and My level list people the same way (Oct 28, owner: "It's not people that want to hit. It's just
  // people. So it should function like the near me tab"): whoever is up to hit first, on the map with how far, then
  // the rest by their town only. Following: everyone you follow, friends who follow you back first. My level: Near
  // me's own list (the same server rules: strangers only adults, and only to adults; teens only to friends), kept to
  // players within half a level of yours.
  const townList = useTownPlayers(!card);
  const followRows = useMemo<TownPlayer[]>(() => {
    if (card || filter !== 'following') return [];
    const byId = new Map(users.map((u) => [u.id, u]));
    const followsMe = new Set(followEdges.filter((e) => e.followingId === currentUserId).map((e) => e.followerId));
    return followingIds
      .flatMap((id) => {
        const user = byId.get(id);
        if (!findable(user)) return [];
        // Their town as their own profile card already shows it to anyone (PlayerCard): never a spot, never a distance.
        return [{ user, town: townLabel(user.location), mutual: followsMe.has(id) }];
      })
      .sort((a, b) => Number(b.mutual) - Number(a.mutual) || Number(isOpenToHit(b.user)) - Number(isOpenToHit(a.user)) || a.user.name.localeCompare(b.user.name))
      .map(({ user, town }) => ({ user, town }));
  }, [card, filter, users, followEdges, currentUserId, followingIds, findable]);
  // Up to hit: friends near you who tapped it, as Community's own row lists them (useUpToday). By their town only, so they
  // are here too where the app draws nobody on the map (mapPeople); where it does, their pin's own row comes first.
  const friendsUp = useMemo<TownPlayer[]>(() => {
    if (card || filter !== 'open') return [];
    return players.flatMap((user) => {
      const seen = lastSeen[user.id];
      if (!seen || user.id === me.id || !findable(user) || !friendUp(seen, followingIds) || milesBetween(home, seen) > IN_TOWN_MILES) return [];
      return [{ user, town: townLabel(user.location), up: true }];
    });
  }, [card, filter, players, lastSeen, me.id, findable, followingIds, home]);
  // A name typed: the people you follow whom it names and who are not on the map, after those who are, by their town and
  // said plainly not to be up to hit (sweep Dec 29: "No players named “cora”" for a friend who just wasn't up).
  const followNamed = useMemo<TownPlayer[]>(() => {
    if (card || !query.trim() || (filter !== 'all' && filter !== 'hits')) return [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return followingIds.flatMap((id) => {
      const user = byId.get(id);
      if (!findable(user) || !namedBy(query, user)) return [];
      return [{ user, town: townLabel(user.location), ...(isOpenToHit(user) || friendUp(lastSeen[id], followingIds) ? { up: true } : { notUp: true }) }];
    }).sort((a, b) => a.user.name.localeCompare(b.user.name));
  }, [card, query, filter, users, followingIds, findable, lastSeen]);
  const tray = useMemo<Listed[]>(() => {
    const around = query.trim() || filter === 'following' ? shown : shown.filter((p) => p.miles <= TRAY_MILES);
    // Coaches and Open to hit too (Oct 28, owner: "The near me my level coaches etc. should be the same sideways icons
    // like following currently is"): Near me's own town list (its server rules), kept to coaches, or to the open to hit.
    const people = filter === 'near' ? townList
      : filter === 'level' ? townList.filter((t) => levelsClose(me.profile, t.user.profile))
        : filter === 'following' ? followRows
          : filter === 'coaches' ? townList.filter((t) => t.user.isCoach)
            : filter === 'open' ? [...friendsUp, ...townList.filter((t) => isOpenToHit(t.user))]
              : query.trim() ? followNamed : null;
    if (!people) return around;
    const q = query.trim();
    const listed = new Set(around.map((p) => p.user.id));
    // (Someone in two of the lists, a friend up who is also in your town, is one row.)
    const rest = people.filter((t) => {
      if (listed.has(t.user.id) || (q && !personAnswers(query, t.user))) return false;
      listed.add(t.user.id);
      return true;
    });
    return [...around, ...rest];
  }, [shown, query, filter, townList, followRows, friendsUp, followNamed, me.profile]);
  // The players the search's list names (Dec 17): those the search keeps whose name or handle answers it (a town alone
  // only narrows the pins and the players list), a few at most, so typing a friend's name finds them under the bar.
  const searchPeople = useMemo<Listed[]>(() => tray.filter((p) => namedBy(query, p.user)).slice(0, 3), [tray, query]);
  /** The town Near me lists: the one on your profile ("Raleigh"), or none. */
  const nearTown = townLabel(me.location);

  const selectedHit = useMemo(() => hits.find((h) => h.hit.id === selectedHitId) ?? null, [hits, selectedHitId]);
  const selectHit = useCallback((id: string | null) => { setSelectedHitId(id); if (id) { setSelectedId(null); setSelectedCourtId(null); } }, []);
  // Opened on a player (?user=…, an alert that someone you follow is up for a hit): their card, once their pin is in.
  const userFocused = useRef(false);
  useEffect(() => {
    if (!focusUser || userFocused.current || !ranked.some((p) => p.user.id === focusUser)) return;
    userFocused.current = true;
    select(focusUser);
  }, [focusUser, ranked, select]);
  // They are not on it (an alert from days ago, or they have stopped since): the page is told, once the map's people are in,
  // so it can show them another way. The map opened on your town and said nothing about them (sweep Dec 29). Not when you
  // have picked or typed something here meanwhile, nor while someone who is on it is still being loaded.
  const onUserGone = opts?.onUserGone;
  const elsewhere = !!(selectedId || selectedCourtId || selectedHitId || query.trim());
  useEffect(() => {
    if (!focusUser || !onUserGone || !peopleIn || userFocused.current || ranked.some((p) => p.user.id === focusUser)) return;
    const seen = lastSeen[focusUser];
    if (seen && !friendUpOver(seen) && !players.some((p) => p.id === focusUser)) return;
    userFocused.current = true;
    if (!elsewhere) onUserGone(focusUser);
  }, [focusUser, onUserGone, peopleIn, ranked, lastSeen, players, elsewhere]);
  // Opened on a hit (?hit=…): its card comes up once it is in.
  const hitFocused = useRef(false);
  useEffect(() => {
    if (!focusHit || hitFocused.current || !hits.some((h) => h.hit.id === focusHit)) return;
    hitFocused.current = true;
    selectHit(focusHit);
  }, [focusHit, hits, selectHit]);

  // Your pin: only where you last shared your location (or where the phone says you are now). Up to hit with a phone that
  // only knows about where you are: where friends see it, somewhere in that area, and at no court (sweep Dec 30).
  const meRough = !!mine && isRoughSpot(mine) && (!where || !!detectedCoords?.rough);
  const mePos = useMemo(() => (meRough ? positionFor(me, mine) : where), [meRough, me, mine, where]);

  // The still card in Find Players shows the town you are in when location is
  // on (see `live`), else the city on your profile. Never a guess. No city, no map.
  const inCity = useMemo(() => (city ? ranked.filter((p) => milesBetween(city, p.at) <= IN_TOWN_MILES) : []), [city, ranked]);
  // Its courts, as dots, around the card's centre. Knowing no more than
  // your profile's city, that is the same area (and the same cached answer)
  // as Courts near you under it; otherwise Courts near you loads around
  // you instead, since its distances are how far from you.
  const [cardCourtList, setCardCourtList] = useState<Court[]>(() => (card && city ? peekCourts(city) ?? [] : []));
  const cityLat = city?.lat;
  const cityLng = city?.lng;
  useEffect(() => {
    if (!card || cityLat === undefined || cityLng === undefined) return undefined;
    const at = { lat: cityLat, lng: cityLng };
    let on = true;
    let fresh = false;
    const kept = peekCourts(at);
    if (kept) setCardCourtList(kept);
    // The courts kept from the last open (courts.ts), until the fresh answer comes.
    else void peekSavedCourts(at).then((got) => { if (on && !fresh && got) setCardCourtList(got); });
    fetchCourts(at).then((list) => { fresh = true; if (on) setCardCourtList(list); }).catch(() => undefined);
    return () => { on = false; };
  }, [card, cityLat, cityLng]);
  const cardCourts = useMemo(() => (card && city ? cardCourtList.slice(0, CARD_COURTS) : []), [card, city, cardCourtList]);
  // The card drawing the full map's pins (opts.full): the full map's courts round its town and round you (the one the full
  // map loads as it opens), kept answers first, then fresh ones; and the rings round you too.
  const homeLat = homeKnown ? home.lat : undefined;
  const homeLng = homeKnown ? home.lng : undefined;
  useEffect(() => {
    if (!full || cityLat === undefined || cityLng === undefined) return undefined;
    const spots: LatLng[] = [{ lat: cityLat, lng: cityLng }];
    if (!townOnly && homeLat !== undefined && homeLng !== undefined && (homeLat.toFixed(2) !== cityLat.toFixed(2) || homeLng.toFixed(2) !== cityLng.toFixed(2))) spots.push({ lat: homeLat, lng: homeLng });
    let on = true;
    let fresh = false;
    const kept = spots.map((at) => peekCourts(at));
    if (kept.every(Boolean)) setCourts(withCourts(...(kept as Court[][])));
    else if (savedFirst) void Promise.all(spots.map((at, i) => kept[i] ?? peekSavedCourts(at))).then((got) => { if (on && !fresh && got.every(Boolean)) setCourts(withCourts(...(got as Court[][]))); });
    void Promise.all(spots.map((at) => fetchCourts(at).catch(() => peekCourts(at) ?? []))).then((lists) => { fresh = true; if (on) setCourts(withCourts(...lists)); });
    if (spots[1]) void loadCourtRings(ringBox(spots[1])).catch(() => undefined);
    // The card shows your own spot when it knows it, else the town: its courts are asked about round there.
    setCourtsAt(spots[spots.length - 1]);
    return () => { on = false; };
  }, [full, savedFirst, townOnly, cityLat, cityLng, homeLat, homeLng, loadCourtRings]);
  // The still card's rings: the city's courts played on this week.
  useEffect(() => {
    if (!card || cityLat === undefined || cityLng === undefined) return;
    void loadCourtRings(ringBox({ lat: cityLat, lng: cityLng })).catch(() => undefined);
  }, [card, cityLat, cityLng, loadCourtRings]);
  const cardRinged = useMemo(() => new Set(cardCourts.filter((c) => ringFor(c)).map((c) => c.id)), [cardCourts, ringFor]);
  /**
   * With nobody sharing nearby, the players list names the nearest few places anyone
   * may play in town: named ones only (three unnamed "Tennis courts" rows
   * tell nobody anything), those whose names read as public (a park, a rec
   * centre, a school) first, then the rest, nearest first within each. Only
   * a town with no named court at all lists unnamed ones, told apart by how far.
   * None while where you are isn't known: nothing is near a stand-in (`measured`).
   */
  const nearestCourts = useMemo<CourtRow[]>(() => {
    if (!measured) return [];
    const rows = courtRows(courts.filter((c) => !isClosedCourt(c)), measured).filter((r) => r.miles <= IN_TOWN_MILES);
    const named = rows.filter((r) => r.c.name !== 'Tennis courts');
    const pool = named.length ? named : rows;
    return [...pool.filter((r) => looksPublic(r.c.name)), ...pool.filter((r) => !looksPublic(r.c.name))].slice(0, 3);
  }, [courts, measured]);
  // The hits near you: measured from the same spot as the Open hits list
  // under the card (measureFrom: where you are, else your profile's city;
  // never the card's centre), so "2 open hits nearby" agrees with the list.
  // Only while you are in the card's town, though: a card that shows your
  // profile's Raleigh while your phone last shared from Los Angeles counts
  // Raleigh's, never "2 open hits nearby" under a city with none. Flags for
  // the soonest few only; a busy city's dozen would pile up over the card and its name.
  const mineLat = mine?.lat;
  const mineLng = mine?.lng;
  const nearYou = useMemo(() => measureFrom(
    fixLat !== undefined && fixLng !== undefined ? { lat: fixLat, lng: fixLng } : mineLat !== undefined && mineLng !== undefined ? { lat: mineLat, lng: mineLng } : null,
    profileCity,
  ), [fixLat, fixLng, mineLat, mineLng, profileCity]);
  // The Open hits chip's cards (HitsSheet): the very hits Community lists under Open hits, in its order, measured from the
  // same spot (features/hits/listed), the ones with no court on them (Court flexible, a place only typed) included. Only
  // the full map has the chip, and only while it is on is the list worked out.
  const hitsAsked = !card && filter === 'hits';
  const listHits = useMemo(() => {
    if (!hitsAsked) return NO_LISTED;
    const found = nearAndFurther(seenHits, { from: nearYou, users, lastSeen, me: currentUserId, myTown: me.location, followingIds, townMiles: IN_TOWN_MILES });
    const { listed, further } = inListOrder(found, currentUserId);
    return { near: found.near.length, rows: [...listed, ...further] };
  }, [hitsAsked, seenHits, nearYou, users, lastSeen, currentUserId, me.location, followingIds]);
  // Counting from where you are (not a far-off card town): then Find Players hands the card
  // its list's own count instead (hitCount), which has the hits at places only typed too.
  const cardFrom = nearYou && city && milesBetween(nearYou, city) > IN_TOWN_MILES ? city : nearYou;
  const cardFromYou = !!nearYou && cardFrom === nearYou;
  const cardHits = useMemo(() => (cardFrom ? hits.filter((h) => milesBetween(cardFrom, h.at) <= NEAR_HIT_MILES) : []), [cardFrom, hits]);
  const cardFlags = useMemo(() => cardHits.slice(0, CARD_FLAGS), [cardHits]);
  return {
    home, homeKnown, measured, homeView, mePos, meRough, city, cityName, cityPending, cityExact, inCity, start, ranked, inTown, filter, setFilter, query, setQuery, shown, tray, nearTown, selected, select, loadPlayersIn,
    place, pickPlace, clearPlace, placeSearch, placeRows: placeCourts.rows, placeLoading: placeCourts.loading, placeFailed: placeCourts.failed, retryPlace: placeCourts.retry,
    courtsOn, toggleCourts, courts: card && !full ? [] : pins, courtPool: courts, courtsAt, ringed, ringFor, courtsLoading, loadCourts, loadRings, selectedCourt, selectCourt,
    cardCourts, cardRinged, cardHits, cardFlags, cardFromYou, courtResults, searchPeople, pickCourt, hits, listHits, selectedHit, selectHit, nearestCourts, courtsComing,
  };
}

export type MapModel = ReturnType<typeof useMapModel>;
