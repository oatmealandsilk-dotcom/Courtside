import { DISCOVER } from '@/features/community/communityMapLook';
import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * Community "C · Heading" tweaks (Nov 30, owner, of the live page on his own iPhone, Raleigh: "First up Raleigh should
 * be in the middle on the map. The bottom is too many circle looking shits the bar is fine, too much gap before the
 * photos activity start showing, also, ppl u may know should be shown at least under the first activity with photo").
 * Pictures first: each ask has its own switch, all 'today' here, so this commit changes nothing anyone sees.
 *
 *   1  "Raleigh should be in the middle on the map", two readings:
 *        'A'   the town label ("Raleigh", "Los Angeles · 7 open hits") sits in the top MIDDLE of the map, not top left;
 *              Up to hit stays top right. The words say the town with its count when that fits between the two side
 *              rooms (Up to hit's width on each side), the town alone when only that fits. While you're up the green
 *              "Up to hit · till 10pm" reaches past the middle on every iPhone, so the town (alone, as today) slides
 *              left with the pill as it widens, to the middle of the room left of it, and back as it narrows. Today's
 *              place, top left, only when even the town alone would not fit there (a long town name, larger text).
 *        'B'   the map opens centred on the town the label names (its middle, the same zoom). Today, with Location on
 *              and more than 7 miles from a big city's middle, the map is centred near YOU (your spot to a few km) and
 *              only named after the town the map search says you're in, so north Raleigh read "Raleigh" over Falls Lake.
 *        'AB'  both.
 *   2  "too many circle looking" above the bar (the bar itself unchanged):
 *        'A'   the "Friends' activity" row without its three faces: the words, the newest line, the chevron.
 *        'B'   A, and Open to hit (still under the map) shows your own face and at most FEWER_FACES more, then a
 *              "+N more" pill that opens the whole row as today (the row no longer runs off the screen's edge).
 *   3  "too much gap before the photos activity start showing":
 *        'A'   no empty band under the "Friends' activity" row: the activity starts right under it (at rest the first
 *              activity simply sits under the glass bar, as on any page). Today the page keeps the bar's height empty
 *              there, so the activity starts at the screen's foot, under the bar, at rest. On the first screen the top
 *              of the first activity (a face, a cut line of words) then shows beside and through the glass bar.
 *        'B'   A, and the map HEADING_PEEK shorter (its least height too), so on the first screen the first activity's
 *              face and name sit whole above the bar rather than half under it (on a 6.3" iPhone the map is 349pt, not 429).
 *   4  "ppl u may know should be shown at least under the first activity with photo":
 *        'A'   People you may know comes after the first activity with a photo or clip (never above every picture):
 *              after the 2nd item as today, or under the first picture when that comes later. With no picture in the
 *              activity loaded when it is first placed, today's place; once placed it stays put (a later page never
 *              moves it under your thumb).
 *
 * The iPhone's Community only (DISCOVER): the website and every other page are exactly as they are whatever these say.
 * Going live is setting a line here and shipping an over-the-air update (no database change, no new native code).
 */
export type MapTweak = 'today' | 'A' | 'B' | 'AB';
export type Tweak = 'today' | 'A';
export type TwoWay = 'today' | 'A' | 'B';

export const HEADING_TWEAK_MAP = 'today' as MapTweak;
export const HEADING_TWEAK_FACES = 'today' as TwoWay;
export const HEADING_TWEAK_GAP = 'today' as TwoWay;
export const HEADING_TWEAK_PYMK = 'today' as Tweak;

/** 2B: Open to hit's faces after your own before its "+N more". */
export const FEWER_FACES = 3;
/** 3B: how much shorter the map is, so the first activity's face and name show whole above the bar on the first screen. */
export const HEADING_PEEK = 80;

/**
 * The picture bundles only: a demo build (no Supabase) can set EXPO_PUBLIC_HEADING_TWEAKS, e.g. "1A,2A,3A,4A",
 * "1B", "2B", "1AB,2B,3B,4A" or "today" (every switch 'today'); a switch it does not name keeps its line above. The live
 * app always follows the lines above.
 */
function preview(): Map<string, string> | null {
  if (isSupabaseConfigured) return null;
  const built = process.env.EXPO_PUBLIC_HEADING_TWEAKS;
  if (!built) return null;
  const out = new Map<string, string>();
  for (const part of built.split(',')) {
    const m = part.trim().toUpperCase().match(/^([1-4])(AB|A|B|TODAY)$/);
    if (m) out.set(m[1], m[2] === 'TODAY' ? 'today' : m[2]);
    else if (part.trim().toLowerCase() === 'today') for (const k of ['1', '2', '3', '4']) out.set(k, 'today');
  }
  return out;
}

const asked = preview();
const pick = <T extends string>(item: string, line: T, allowed: readonly T[]): T => {
  const v = asked?.get(item) as T | undefined;
  return v && allowed.includes(v) ? v : line;
};

const MAP = pick<MapTweak>('1', HEADING_TWEAK_MAP, ['today', 'A', 'B', 'AB']);

/** 1A: the town label in the top middle of the Community map. */
export const LABEL_MIDDLE = DISCOVER && (MAP === 'A' || MAP === 'AB');
/** 1B: the Community map centred on the town its label names. */
export const MAP_ON_TOWN = DISCOVER && (MAP === 'B' || MAP === 'AB');
const FACES = DISCOVER ? pick<TwoWay>('2', HEADING_TWEAK_FACES, ['today', 'A', 'B']) : 'today';
const GAP = DISCOVER ? pick<TwoWay>('3', HEADING_TWEAK_GAP, ['today', 'A', 'B']) : 'today';
/** 2A (and 2B): the "Friends' activity" row without its faces. */
export const HEADING_NO_FACES = FACES === 'A' || FACES === 'B';
/** 2B: Open to hit under the map with at most FEWER_FACES faces after yours, then "+N more". */
export const HEADING_FEWER_FACES = FACES === 'B';
/** 3A (and 3B): no empty band between the "Friends' activity" row and the first activity. */
export const HEADING_NO_GAP = GAP === 'A' || GAP === 'B';
/** 3B: the map HEADING_PEEK shorter, the first activity's face and name above the bar on the first screen. */
export const HEADING_PEEK_ON = GAP === 'B';
/** 4A: People you may know under the first activity with a photo or clip. */
export const PYMK_AFTER_PICTURE = DISCOVER && pick<Tweak>('4', HEADING_TWEAK_PYMK, ['today', 'A']) === 'A';
