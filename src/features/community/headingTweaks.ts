import { Platform } from 'react-native';

import { DISCOVER } from '@/features/community/communityMapLook';
import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * Community "C · Heading" tweaks (Nov 30, owner, of the live page on his own iPhone, Raleigh: "First up Raleigh should
 * be in the middle on the map. The bottom is too many circle looking shits the bar is fine, too much gap before the
 * photos activity start showing, also, ppl u may know should be shown at least under the first activity with photo").
 * Each ask has its own switch, shown to him as pictures first (~/Desktop/CourtSide-Heading-Tweaks-2).
 *
 * LIVE (Nov 30, the owner's pick, iPhone Community only): MAP 'C', FACES 'D', GAP 'C', PYMK 'B', the bottom row of
 * all-new.png and the third phone ("New, picture first") of 2-first-screen.png. Why, in his words that morning:
 *   1C  "it should've looked like how the old map looked with a display of a city on the middle if you're in Carrie,
 *       it's Carrie if you're in Raleigh Raleigh": the town you're in, its name big in the middle like the old map.
 *   2D  "I didn't like how it had the bar and then immediately like the who played today thing right under it, which
 *       makes it seem like there's just a bunch of stuff going on", then on board 2: "New picture first": no "Friends'
 *       activity" row, and the first activity laid out picture first.
 *   3C  "You should really remove before the activity starts to push the activity with the pictures up first": no empty
 *       band, the newest activity with a picture first.
 *   4B  "do whatever Instagram kind would do": People you may know once, where Instagram puts it.
 * Going back is setting a line to 'today' (or another letter) and shipping an over-the-air update.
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
 *              chose Raleigh, under a map that says Cary, are "5 players free near Cary". The name block sits exactly
 *              in the middle, as on the old map: it is the top layer, so friends' pins sit under the words (Nov 30,
 *              owner: "The map city needs to centered its too low right now").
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
 *              kept from the first time it shows (the phone's copy from last time too: a newer picture landing a moment
 *              later goes under it, as Instagram holds new posts), so a later page never moves anything under your thumb,
 *              and found again on a pull, or when it goes (muted, deleted, pushed down). Your own session posted since
 *              stays above it, so after posting you land on yours.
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

// Live since Nov 30 (the owner's pick, see above). 'today' on any line puts that part back as it was.
export const HEADING_TWEAK_MAP = 'C' as MapTweak;
export const HEADING_TWEAK_FACES = 'D' as FourWay;
export const HEADING_TWEAK_GAP = 'C' as ThreeWay;
export const HEADING_TWEAK_PYMK = 'B' as TwoWay;

/**
 * 8  Open to hit's foot, made calm (Nov 30 ~5:30pm, owner, circling the map's foot and Open to hit on his iPhone in
 *    Raleigh: "This part looks a little bit rough. Can you fix that?"; then "Run/impeccable through"). What read rough:
 *    four grounds stacked in about 130pt (the map's grey, Open to hit's white, a 12pt gap under it, the activity's 6pt grey
 *    band, then a sliver of photo), so the white read as a boxed panel between two greys; Open to hit's room uneven (8
 *    above its title, about 16 under its names before that gap); and the empty line ("No one's open near you yet") set
 *    nearly as strong as "I'm free" beside it.
 *      'on'    one ground from the map's edge straight into the first photo: 12 above the title (16 to its letters), the
 *              faces 4 under it as before, 12 under them (16 to the photo from their names' letters), then the first
 *              activity flush, with no grey band above it (the band, the gap and today's 2 made 20: 12 of it is Open to
 *              hit's own room, the other 4 the map's, and the first photo by the bar stays exactly where it was); the
 *              empty line at regular weight ("I'm free" the one strong word), the hint under
 *              it muted as before, both on the face's middle, its room growing with larger text. While "You're early" or
 *              "Bring your friends" sits under Open to hit, that part of the page is exactly as today.
 *      'today' as it was.
 *    Going back is setting it to 'today' and shipping an over-the-air update. iPhone Community only (DISCOVER).
 */
export const OPEN_TO_HIT_POLISH = 'on' as 'today' | 'on';
/**
 * 9  The top of Community cut down for the map (Nov 30 ~5:40pm, owner: "Also, we can probably cut some space on the top
 *    to make them map even larger"; then, of the first try, which took the search box away for the magnifier, ~8:20pm:
 *    "I actually think the search bar is fine maybe just give some space more to the map").
 *      'on'    the search box under the title exactly as it was (its look, its place, what it finds; the magnifier still
 *              opens the Search page), the room around it tightened: under the title 12, not 16 + 10, all of it in the
 *              header (scrolled, the page is cut 12 under the title; the title's letters about 20 over the box, as an
 *              iPhone search under a large title), and the map 8 under the box, not 12 (an iPhone search bar's own
 *              inset; a search's results keep their 12). Every point saved (18) goes to the map's height: Open to hit
 *              and the first photo by the bar stay where they were. The title itself stays at the same height as on
 *              every other tab.
 *      'today' the room as before (16 under the title, 10 over the box, 12 over the map).
 *    Going back is setting it to 'today' and shipping an over-the-air update. iPhone Community only (DISCOVER).
 */
export const TOP_TIGHT = 'on' as 'today' | 'on';

/** 2B: Open to hit's faces after your own before its "+N more". */
export const FEWER_FACES = 3;
/** 3B: how much shorter the map is, so the first activity's face and name show whole above the bar on the first screen. */
export const HEADING_PEEK = 80;
/** 1C: the farthest the map's middle may be from you, so you are always on it (the map is about 9 miles each side of its middle). */
export const CARD_REACH_MILES = 7;
/** 4B: following fewer people than this, People you may know comes right under the first item (Instagram's habit). */
export const FEW_FOLLOWS = 3;

/**
 * 5  The week's activities without a picture as one drop-down (Nov 30, owner, of Community's activity on his iPhone: "And
 *    if there are significantly more activities without pictures in there are with pictures. Maybe we can even bundle up
 *    in two weeks like Robert and Griffin logged 20 activities this week and I'll be dropped off menu instead of each day.
 *    That way people can see more pictures of you wanted to look more like Strava and Hevy were when you look down and
 *    scroll. It's a bunch of pictures."; then, of A "always by week" and B "only weeks where the ones without a picture
 *    clearly outnumber those with": "Do b and then ship"):
 *      'B'   in a week (Monday to Sunday, the app's own weeks, by the day it was logged on this phone's clock) where the
 *            activities with no photo or clip (friends' and your own) clearly outnumber those with one, at least
 *            WEEK_MORE_TIMES as many and at least WEEK_LEAST of them, every one of that week's activities without a picture
 *            folds into ONE drop-down row: the first faces, "You, Griffin and 3 others", under it "logged 20 activities this
 *            week" (then "last week", then "Nov 9 – 15"), and a chevron. It sits where that week's first such row was; the
 *            week's pictures stay one by one in their order. A tap opens that week's sessions in place, the rows the day rows
 *            open today (a face, "Griffin · Evening practice", "Sat · 48m on court · 126 bpm"; a tap opens the stats), five,
 *            then "Show all 20". Every other week is exactly as today ("Tomás and Nadia played today", your own rows).
 *            Which weeks fold, and where each drop-down sits, is decided when the page first shows and kept until a pull,
 *            so a later page only adds to a drop-down (its count changes in place, its height never) and never moves
 *            anything under your thumb; an open one holds its list until it is closed or the page pulled. Your own
 *            session logged since the page opened stays on its own row on top until a pull, as with 3C. Only people you
 *            follow and you are ever named (the people the "who played" rows name today).
 *      'today' the day rows as before.
 * The iPhone's Community only (DISCOVER): the Feed tab, Discover and the website keep their day rows whatever this says.
 */
export type WeekBundle = 'today' | 'B';
export const WEEK_BUNDLE_LOOK = 'B' as WeekBundle;
/** 5B: "clearly outnumber" ("significantly more"): at least this many times as many without a picture as with one… */
export const WEEK_MORE_TIMES = 2;
/** …and at least this many of them (three quiet rows are not worth hiding). */
export const WEEK_LEAST = 4;

/**
 * 6  Near you on Community (Nov 30, owner: "You can also remove near me for players on the community tab"): the "Near you"
 *    players (friends up to hit within 30 miles, then players in your town) among the iPhone Community's activity.
 *      'off'   not shown there; Open hits, the courts, the city board and New on CourtSide keep their places. The full
 *              map's Near me chip and the website are exactly as they are.
 *      'today' shown after the 17th item, as before.
 */
export type NearYouSection = 'today' | 'off';
export const NEAR_YOU_SECTION = 'off' as NearYouSection;

/**
 * 7  One thing between photos (Nov 30, owner, of Community's activity: "it should not be too many things between photos
 *    two things between photos and I feel like that might be a lot too. What do you think?", then of the answer (at most
 *    one; the sessions without a picture bundled; the extras one at a time, every few photos): "Just do what you think
 *    looks best"; that morning's aim: "people can see more pictures ... look more like Strava and Hevy ... It's a bunch
 *    of pictures"):
 *      'one'   between two activities with a photo or clip there is at most ONE other row:
 *               - the rows without a picture that would sit together there ("Tomás played today", your own sessions
 *                 without one, a week's drop-down) are ONE drop-down, in the week drop-down's look: their faces, "Tomás,
 *                 Nadia and June" over "logged 4 activities this week" ("today", "on Tuesday", "last week", "Nov 9 – 15",
 *                 "since Nov 23"), a chevron; a tap opens their sessions in place, newest first, five then "Show all".
 *                 One row on its own stays as it is (a day row, your own row, a week's drop-down);
 *               - People you may know keeps its 4B spot (after the 2nd row, the rows as drawn, never above the first
 *                 photo; right under the first row for someone following fewer than FEW_FOLLOWS), and that place counts
 *                 as taken; Open hits, the courts, the city board and New on CourtSide each take a place where there is
 *                 nothing between two photos, one every SPACE_EVERY photos (the 4th, 7th, 10th, 13th place) in today's
 *                 order, never two places in a row; a place holding a drop-down or a row is skipped (the next free one);
 *               - past the last photo loaded: its rows as ONE drop-down, then, while more pages may come, only the next
 *                 extra in order (the others wait for a free place a later page brings, so they never pile up between
 *                 two photos); once the list has ended (or stopped asking), whatever has not found a place, in order.
 *              Your own sessions logged since the page opened keep their own rows on top (what you just logged is what you
 *              land on). Where each part sits is kept once you have had it on screen (or scrolled past it), until a pull: a
 *              later page only adds under, a drop-down you opened stays as you opened it, a row you have seen stays a
 *              row, and People you may know put away (Not now) leaves its place empty rather than pulling the next one up.
 *      'today' as before (the drop-downs and rows wherever they fall, the extras after the 5th, 9th, 13th and 21st item).
 * The iPhone's Community only (DISCOVER): the Feed tab, Discover and the website are exactly as they are.
 */
export type PhotoSpacing = 'today' | 'one';
export const PHOTO_SPACING = 'one' as PhotoSpacing;
/** 7 'one': the extras' rhythm, one about every this many photos. */
export const SPACE_EVERY = 3;

/**
 * The picture bundles only: a demo build (no Supabase) can set EXPO_PUBLIC_HEADING_TWEAKS, e.g. "1A,2A,3A,4A",
 * "1B", "2B", "1AB,2B,3B,4A", "1C,2C,3C,4B", "1C,2D,3C,4B", "5TODAY,6TODAY", "7TODAY" or "today" (every switch 'today'); "8today" /
 * "8on" is OPEN_TO_HIT_POLISH and "9today" / "9on" TOP_TIGHT (so "8today,9today" is Community's first screen before both).
 * A switch it does not name keeps its line above. The live app always follows the lines above.
 */
function preview(): Map<string, string> | null {
  if (isSupabaseConfigured) return null;
  const built = process.env.EXPO_PUBLIC_HEADING_TWEAKS;
  if (!built) return null;
  const out = new Map<string, string>();
  for (const part of built.split(',')) {
    const m = part.trim().toUpperCase().match(/^([1-9])(AB|A|B|C|D|OFF|ON|ONE|TODAY)$/);
    if (m) out.set(m[1], m[2] === 'TODAY' ? 'today' : m[2] === 'OFF' ? 'off' : m[2] === 'ON' ? 'on' : m[2] === 'ONE' ? 'one' : m[2]);
    else if (part.trim().toLowerCase() === 'today') for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) out.set(k, 'today');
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
const WEEK = DISCOVER ? pick<WeekBundle>('5', WEEK_BUNDLE_LOOK, ['today', 'B']) : 'today';
/** 5B: a week whose activities without a picture clearly outnumber those with one folds them into one drop-down. */
export const WEEK_BUNDLE = WEEK === 'B';
const NEAR = DISCOVER ? pick<NearYouSection>('6', NEAR_YOU_SECTION, ['today', 'off']) : 'today';
/** 6 'off': no Near you players among the iPhone Community's activity. */
export const NEAR_YOU_OFF = NEAR === 'off';
const SPACING = DISCOVER ? pick<PhotoSpacing>('7', PHOTO_SPACING, ['today', 'one']) : 'today';
/** 7 'one': at most one row between two photos (the rows without a picture there as one drop-down, the extras spaced out). */
export const ONE_BETWEEN_PHOTOS = SPACING === 'one';
/** 8 (OPEN_TO_HIT_POLISH) 'on': Open to hit's foot as one calm ground from the map's edge straight into the first photo. */
export const OPEN_TO_HIT_CALM = DISCOVER && pick<'today' | 'on'>('8', OPEN_TO_HIT_POLISH, ['today', 'on']) === 'on';
/** 9 (TOP_TIGHT) 'on': the room under the title and between the search box and the map tightened, for the map. */
export const TOP_TIGHT_ON = DISCOVER && pick<'today' | 'on'>('9', TOP_TIGHT, ['today', 'on']) === 'on';

/*
 * The Community map card alive (Nov 30, owner, of the iPhone's Community card: "The preview of the map on the community
 * page should also show stuff and make it seem active like the courts. Maybe you know, icons of your friends or like the
 * lit of courts basically like how it was before except now it's just like a bigger screen to the edge"). "How it was
 * before": Oct 28's card (v5), which drew the full map's own pins (lit courts with friends' faces on their corner, "4 here",
 * friends up to hit) until it was taken off because the town's name had left the middle. Here the town's name stays
 * exactly in the middle of the map, as 1C puts it (it never steps up or down for pins or courts): it is the top layer with
 * its halo, so a lit court or a friend may sit under its words, while courts with an open hit, flags and quiet courts are
 * never placed under it (mapAlive NAME_ROOM). The card draws, at its own zoom and size, the same kinds of things that make
 * the full map feel alive.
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
// Nov 30 ~7pm, owner, of the boards (busy town, quiet town): "A+ quiet courts but on all the pictures u sent they are
// all not centered, the Raleigh on the scren": C (A and the quiet courts), the town's name exactly in the middle.
export const MAP_ALIVE_LOOK = 'C' as AliveLook;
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

/**
 * The friends' activity's order as the iPhone's Community has it (3C the newest picture first, 5B a week's photo-less
 * sessions as one drop-down, 7 'one' at most one row between two pictures), for the website's Community too
 * (communityMapLook's WEB_COMMUNITY_ACTIVITY, Dec 17), where DISCOVER is off and the flags above are 'today': there the
 * lines above, as the iPhone ships them. On the iPhone, exactly the flags above. (2D, the first card picture first, is
 * not here: it is for the card right under Open to hit, which the website's first card is not.)
 */
export const ACTIVITY_ORDER = DISCOVER
  ? { picturesFirst: PICTURES_FIRST, weekly: WEEK_BUNDLE, spaced: ONE_BETWEEN_PHOTOS }
  : { picturesFirst: HEADING_TWEAK_GAP === 'C', weekly: WEEK_BUNDLE_LOOK === 'B', spaced: PHOTO_SPACING === 'one' };
