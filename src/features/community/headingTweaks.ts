import { Platform } from 'react-native';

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
 *        'C'   (round 2, Nov 30, owner: "it should've looked like how the old map looked with a display of a city on the
 *              middle if you're in Carrie, it's Carrie if you're in Raleigh Raleigh") the town you're in, its name big in
 *              the middle of the map as the old map had it (before Nov 28): the town in large letters, under it a green
 *              "3 friends around" (or "N places to play nearby"), then a grey "7 open hits nearby"; no small label top
 *              left, no weather. Cary if you're in Cary, Raleigh if you're in Raleigh: the town your street address is in
 *              (the map search), never the big city next door (today East Cary reads "Raleigh"), the map centred on
 *              that town's middle, but never more than CARD_REACH_MILES from you, so you are always on the map
 *              (north Raleigh, 10 miles out: the map sits 3 miles north of downtown, downtown just under the word).
 *              Open to hit's line under the map names that same town, so the screen never names two: players who all
 *              chose Raleigh, under a map that says Cary, are "5 players free near Cary". A friends' pin under the name
 *              block moves the block up or down just clear of it (as little as it takes, never over Up to hit).
 *   2  "too many circle looking" above the bar (the bar itself unchanged):
 *        'A'   the "Friends' activity" row without its three faces: the words, the newest line, the chevron.
 *        'B'   A, and Open to hit (still under the map) shows your own face and at most FEWER_FACES more, then a
 *              "+N more" pill that opens the whole row as today (the row no longer runs off the screen's edge).
 *        'C'   (round 2, Nov 30, owner: "I didn't like how it had the bar and then immediately like the who played today
 *              thing right under it, which makes it seem like there's just a bunch of stuff going on") no "Friends'
 *              activity" row at all: under Open to hit the activity itself starts (the first one's face, name and
 *              numbers where the row was, its picture going on under the glass bar), with no empty band (as 3A). The
 *              map keeps exactly today's size: it still leaves the row's room (an unseen copy of it is measured).
 *        'D'   C, and that first activity laid out picture first (only it; every other card as today): its picture
 *              right under Open to hit, then the face, name, title and numbers under the picture, so on the first screen
 *              what shows above the bar is the picture itself, never a face and words cut by the bar.
 *   3  "too much gap before the photos activity start showing":
 *        'A'   no empty band under the "Friends' activity" row: the activity starts right under it (at rest the first
 *              activity simply sits under the glass bar, as on any page). Today the page keeps the bar's height empty
 *              there, so the activity starts at the screen's foot, under the bar, at rest. On the first screen the top
 *              of the first activity (a face, a cut line of words) then shows beside and through the glass bar.
 *        'B'   A, and the map HEADING_PEEK shorter (its least height too), so on the first screen the first activity's
 *              face and name sit whole above the bar rather than half under it (on a 6.3" iPhone the map is 349pt, not 429).
 *        'C'   (round 2, Nov 30, owner: "remove before the activity starts to push the activity with the pictures up
 *              first") A, and the activity with a picture first: the newest session with a photo or clip moves up above
 *              the "who played" rows ("Trishiv played yesterday", "Griffin and Trishiv played on Wednesday") and your own
 *              sessions without one, which follow it in their usual order. Nothing else moves; which session leads is
 *              kept once the posts are in (a later page never moves anything under your thumb), and found again on a pull.
 *   4  "ppl u may know should be shown at least under the first activity with photo":
 *        'A'   People you may know comes after the first activity with a photo or clip (never above every picture):
 *              after the 2nd item as today, or under the first picture when that comes later. With no picture in the
 *              activity loaded when it is first placed, today's place; once placed it stays put (a later page never
 *              moves it under your thumb).
 *        'B'   (round 2, Nov 30, owner: "do whatever Instagram kind would do") where Instagram puts "Suggested for you":
 *              never first, one row a few posts in (A's place: after the 2nd item, never above the first picture), and
 *              right under the first item for someone who follows fewer than FEW_FOLLOWS people (Instagram leans on
 *              suggestions for a barely-following account: Meta's "Suggested accounts" page, Mar 2025), even before
 *              any picture is in. Once, not repeated: Meta does not say how often Instagram's comes back, and our list
 *              is one short row of people, so a second copy would show the same faces. Who is suggested (the teen rules
 *              with it) is exactly today's.
 *
 * The iPhone's Community only (DISCOVER): the website and every other page are exactly as they are whatever these say.
 * Going live is setting a line here and shipping an over-the-air update (no database change, no new native code).
 */
export type MapTweak = 'today' | 'A' | 'B' | 'AB' | 'C';
export type TwoWay = 'today' | 'A' | 'B';
export type ThreeWay = 'today' | 'A' | 'B' | 'C';
export type FourWay = 'today' | 'A' | 'B' | 'C' | 'D';

export const HEADING_TWEAK_MAP = 'today' as MapTweak;
export const HEADING_TWEAK_FACES = 'today' as FourWay;
export const HEADING_TWEAK_GAP = 'today' as ThreeWay;
export const HEADING_TWEAK_PYMK = 'today' as TwoWay;

/** 2B: Open to hit's faces after your own before its "+N more". */
export const FEWER_FACES = 3;
/** 3B: how much shorter the map is, so the first activity's face and name show whole above the bar on the first screen. */
export const HEADING_PEEK = 80;
/** 1C: the farthest the map's middle may be from you, so you are always on it (the map is about 9 miles each side of its middle). */
export const CARD_REACH_MILES = 7;
/** 4B: following fewer people than this, People you may know comes right under the first item (Instagram's habit). */
export const FEW_FOLLOWS = 3;

/**
 * The picture bundles only: a demo build (no Supabase) can set EXPO_PUBLIC_HEADING_TWEAKS, e.g. "1A,2A,3A,4A",
 * "1B", "2B", "1AB,2B,3B,4A", "1C,2C,3C,4B", "1C,2D,3C,4B" or "today" (every switch 'today'); a switch it does not name keeps its line
 * above. The live app always follows the lines above.
 */
function preview(): Map<string, string> | null {
  if (isSupabaseConfigured) return null;
  const built = process.env.EXPO_PUBLIC_HEADING_TWEAKS;
  if (!built) return null;
  const out = new Map<string, string>();
  for (const part of built.split(',')) {
    const m = part.trim().toUpperCase().match(/^([1-4])(AB|A|B|C|D|TODAY)$/);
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

const MAP = pick<MapTweak>('1', HEADING_TWEAK_MAP, ['today', 'A', 'B', 'AB', 'C']);

/** 1A: the town label in the top middle of the Community map. */
export const LABEL_MIDDLE = DISCOVER && (MAP === 'A' || MAP === 'AB');
/** 1B (and 1C): the Community map centred on the town its name says. */
export const MAP_ON_TOWN = DISCOVER && (MAP === 'B' || MAP === 'AB' || MAP === 'C');
/**
 * 1C: the town you're in, its name big in the middle like the old map: Cary if you're in Cary, Raleigh if you're in
 * Raleigh (the map centred toward that town's middle, never more than CARD_REACH_MILES from you).
 */
export const MAP_OLD_MIDDLE = DISCOVER && MAP === 'C';
const FACES = DISCOVER ? pick<FourWay>('2', HEADING_TWEAK_FACES, ['today', 'A', 'B', 'C', 'D']) : 'today';
const GAP = DISCOVER ? pick<ThreeWay>('3', HEADING_TWEAK_GAP, ['today', 'A', 'B', 'C']) : 'today';
/** 2A (and 2B): the "Friends' activity" row without its faces. */
export const HEADING_NO_FACES = FACES === 'A' || FACES === 'B';
/** 2B: Open to hit under the map with at most FEWER_FACES faces after yours, then "+N more". */
export const HEADING_FEWER_FACES = FACES === 'B';
/** 2C (and 2D): no "Friends' activity" row: the activity starts right under Open to hit, the map its size today. */
export const HEADING_NONE = FACES === 'C' || FACES === 'D';
/** 2D: that first activity laid out picture first, so its picture is what shows above the bar on the first screen. */
export const LEAD_PICTURE_FIRST = FACES === 'D';
/** 3A (and 3B, 3C): no empty band between the "Friends' activity" row and the first activity. */
export const HEADING_NO_GAP = GAP === 'A' || GAP === 'B' || GAP === 'C';
/** 3B: the map HEADING_PEEK shorter, the first activity's face and name above the bar on the first screen. */
export const HEADING_PEEK_ON = GAP === 'B';
/** 3C: the newest activity with a photo or clip first, above the "who played" rows. */
export const PICTURES_FIRST = GAP === 'C';
const PYMK = DISCOVER ? pick<TwoWay>('4', HEADING_TWEAK_PYMK, ['today', 'A', 'B']) : 'today';
/** 4A (and 4B): People you may know under the first activity with a photo or clip. */
export const PYMK_AFTER_PICTURE = PYMK === 'A' || PYMK === 'B';
/** 4B: Instagram's place: as 4A, and right under the first item for someone following fewer than FEW_FOLLOWS. */
export const PYMK_INSTAGRAM = PYMK === 'B';

/*
 * The Community map card alive (Nov 30, owner, of the iPhone's Community card: "The preview of the map on the community
 * page should also show stuff and make it seem active like the courts. Maybe you know, icons of your friends or like the
 * lit of courts basically like how it was before except now it's just like a bigger screen to the edge"). "How it was
 * before": Oct 28's card (v5), which drew the full map's own pins (lit courts with friends' faces on their corner, "4 here",
 * friends up to hit) until it was taken off because the town's name had left the middle. Here the town's name stays where
 * 1C puts it (it moves just clear of what is on the map) and the card draws, at its own zoom and size, the same kinds of
 * things that make the full map feel alive. Pictures first: one switch, 'today' here, so this commit changes nothing anyone sees.
 *
 *   'today'  the card as it is: friends who tapped Up to hit only, as plain faces gathered into "+N".
 *   'A'      like the full map at the card's zoom: lit courts as the full map draws them zoomed out (the tile, its light,
 *            "4 here" / "Playing now" / "Busy", friends' faces on its corner, anyone else only as a plain grey disc and
 *            "+5"), courts with an open hit ("Hit 6pm", its "+2"), open hits elsewhere as their green flag ("Sat 9am", no
 *            face), and friends up to hit as the full map shows them (face, first name; the "+N" splits where they have
 *            room). Quiet courts stay off, as the full map hides them this far out. Two lit courts move at most (the
 *            liveliest; the full map lets six), the rest glow, still.
 *   'B'      calmer: only lit courts (the CALM_LIT liveliest) and friends, as A draws them. No hit courts, no flags.
 *   'C'      A, and a quiet day too: courts played this week (their green ring) or today (the soft warm glow), as the
 *            full map draws them from a city in, so a town with nobody up and nothing lit still shows where people play.
 *
 * For every look: never you (your own pin, or "You're here" on a court, stays on the full map), never anyone the full
 * map would not show you right now (the same server answers: map_players for friends, court_right_now's counts for
 * everyone else, the open hits you may see), nothing on top of another (a court whose tile or words would land on
 * another's is left to the full map), and nothing new while the card is in view: a change waits until it is out of view
 * (another tab, scrolled away), and the card's first showing waits up to ALIVE_WAIT_MS for the courts' answers so they
 * are drawn with it. The iPhone's Community card only: the website and Android exactly as they are.
 */
export type AliveLook = 'today' | 'A' | 'B' | 'C';
export const MAP_ALIVE_LOOK = 'today' as AliveLook;
/** 'B': at most this many lit courts on the card (Oct 27's light-up had four on the card). */
export const CALM_LIT = 4;
/** At most this many lit courts move on the card (the liveliest); the rest wear the same light, still. The full map: six. */
export const CARD_LIVE = 2;
/** The card's first showing waits at most this long for the courts' answers (the cover stays meanwhile). */
export const ALIVE_WAIT_MS = 650;

/**
 * The picture bundles only: a demo build (no Supabase) can set EXPO_PUBLIC_MAP_ALIVE to "A", "B", "C" or "today",
 * alongside EXPO_PUBLIC_HEADING_TWEAKS (e.g. "1C"). The live app always follows MAP_ALIVE_LOOK above.
 */
function alivePreview(): AliveLook | null {
  if (isSupabaseConfigured) return null;
  const built = (process.env.EXPO_PUBLIC_MAP_ALIVE ?? '').trim();
  const v = built.toLowerCase() === 'today' ? 'today' : built.toUpperCase();
  return v === 'today' || v === 'A' || v === 'B' || v === 'C' ? v : null;
}

/** The card alive's look here: the iPhone's Community card only (never Android, never the website). */
export const MAP_ALIVE: AliveLook = DISCOVER && Platform.OS === 'ios' ? alivePreview() ?? MAP_ALIVE_LOOK : 'today';
