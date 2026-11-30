import type { LatLng } from '@/features/players/positions';

/** The still card shows the whole metro (Oct 3): wide enough that nearby players are on it, so the courts spread out. One step wider on Oct 6 (owner: "zoom out a bit"), about 10 miles round the city instead of 5. */
export const CARD_ZOOM = 9.7;
/** The card's height on the Find Players tab (the same on the phone and in a browser). 342 then 362 on Oct 24: the room the tighter tabs, a slimmer search box and less space between parts gave back (owner: "we want map to be larger, search bar can be smaller and cut space"). 400 on Oct 25 (owner: "Map could still be bigger, maybe push stuff down a bit more"): Open to hit and the rest move down by as much. */
export const CARD_HEIGHT = 406; // +6 on Oct 25: the room the header gave back (it sits 6 higher).
/** A face whose middle is closer to the card's edge than this is mostly cut off: not counted as on the card. */
const EDGE = 8;

/** Web Mercator, as the map draws it: where a spot sits on a 512-wide world at zoom 0. */
function project({ lat, lng }: LatLng): { x: number; y: number } {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * 512, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 512 };
}

/**
 * Whether a player's pin is on the still card: the card stays where it always
 * was (your city in the middle at CARD_ZOOM), and its "N players around"
 * counts only the faces you can see on it (Oct 6, owner: "Raleigh · 8 players
 * around" over a map with no one on it, because the count reached 30 miles
 * and the card shows about 5; moving the card to take everyone in was undone
 * the same day: "the map is still not centered").
 */
export function onCard(center: LatLng, spot: LatLng, width: number, height = CARD_HEIGHT): boolean {
  if (width <= 0) return false;
  const c = project(center);
  const p = project(spot);
  const scale = 2 ** CARD_ZOOM;
  const dx = Math.abs(p.x - c.x) * scale;
  const dy = Math.abs(p.y - c.y) * scale;
  return dx <= width / 2 - EDGE && dy <= height / 2 - EDGE;
}

/**
 * Where a spot sits on the still card, in points from the card's middle (x right, y down), at CARD_ZOOM: where the card
 * alive (headingTweaks MAP_ALIVE, mapAlive) places its courts, flags and friends round the town's name in the middle.
 */
export function cardOffset(center: LatLng, spot: LatLng): { x: number; y: number } {
  const c = project(center);
  const p = project(spot);
  const scale = 2 ** CARD_ZOOM;
  return { x: (p.x - c.x) * scale, y: (p.y - c.y) * scale };
}

/**
 * The still card's centre moved south by this many points at CARD_ZOOM, so the city itself lands that much above the
 * card's middle: the middle of what shows when the card's lower part is covered (the iPhone's Community map,
 * COMMUNITY_MAP_LOOK 'overlay': Open to hit lies over the map's foot, the bar under it).
 */
export function liftedCenter(center: LatLng, points: number): LatLng {
  if (!points) return center;
  const y = project(center).y + points / 2 ** CARD_ZOOM;
  const n = Math.PI * (1 - (2 * y) / 512);
  return { lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI, lng: center.lng };
}
