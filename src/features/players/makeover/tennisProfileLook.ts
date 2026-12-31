import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * The Tennis profile makeover (Dec 16, owner: "The tennis profile page needs a huge makover", then "Should be
 * significantly more intuitive"). Three ways to draw your own Tennis profile, each built so a first-time player gets
 * every part of it in a few seconds: plain labels, the most useful thing first, every tappable thing looking tappable,
 * and an empty part saying what to do.
 *
 *  - 'today' is the page as it is (components/tennis/month/MonthPage), nothing changed.
 *  - 'A' Your game: who you are as a player first (your level said in words, how you play, your record and last
 *    matches), then the rest open on the page instead of behind rows.
 *  - 'B' Your play: what you did lately first (this week in a sentence and a bar a day, your recent sessions in plain
 *    words), then how you are doing over the months, then the rest.
 *  - 'C' Scoreboard: one bold top with your level, record and hours as big scoreboard numbers over faint court lines,
 *    then your next tournament and last match, then the rest.
 *
 * Only your own page changes; someone else's Tennis profile stays as it is. The demo website (no Supabase) picks one
 * with ?tplook=today|A|B|C for comparison pictures. To ship a pick: set TENNIS_PROFILE_LOOK. Undo: back to 'today'.
 *
 * Dec 16, owner, of the pictures: "Your play is best. Add a little bit of the gradient though for the card. Also on here
 * [the Profile tab's Tennis profile] this needs a tiny bit of gradient too. But it does not need to be a card it can
 * just be like edge to edge of the screen". So 'B', its This week card on a soft wash, and the Profile tab's Tennis
 * profile section on a band of the same wash from edge to edge (components/tennis/makeover/SoftWash).
 * TENNIS_PROFILE_FOR says who gets it: 'admins' to try it, then 'everyone'. The demo website (no Supabase) shows it to
 * everyone. Undo: TENNIS_PROFILE_LOOK back to 'today' (the wash on the Profile tab goes with it), then an update.
 *
 * Dec 16, owner, of B: "Make the gradient again from edge to edge and make it like before". This week is no card now:
 * it sits on the same edge-to-edge band as the Profile tab's section (one band, SoftWash's WashBand, for both).
 */
export type TennisProfileLook = 'today' | 'A' | 'B' | 'C';
export const TENNIS_PROFILE_LOOK: TennisProfileLook = 'B';
export const TENNIS_PROFILE_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-tplook';
const WORDS: Record<string, TennisProfileLook> = { today: 'today', a: 'A', b: 'B', c: 'C' };

/** The demo website's own pick (?tplook=…, kept for the visit), or null. Never read with Supabase set. */
function demoAsk(): TennisProfileLook | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('tplook')?.toLowerCase();
    if (asked && WORDS[asked]) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY);
    return kept && WORDS[kept] ? WORDS[kept] : null;
  } catch {
    return null;
  }
}

const DEMO_ASK = demoAsk();
/** Whether the demo website asked for one of these looks by name (?tplook=…), to compare with your own court (court/courtLook). */
export const DEMO_LOOK = DEMO_ASK !== null;

/** The look for an account: everyone's once TENNIS_PROFILE_FOR is 'everyone', admins' until then; the demo's for all. */
export function tennisLookFor(isAdmin: boolean): TennisProfileLook {
  if (DEMO_ASK) return DEMO_ASK;
  if (!isSupabaseConfigured || (TENNIS_PROFILE_FOR as string) === 'everyone' || isAdmin) return TENNIS_PROFILE_LOOK;
  return 'today';
}

/** Which Tennis profile look your own page gets. */
export function useTennisProfileLook(): TennisProfileLook {
  const { currentUser } = useApp();
  return tennisLookFor(!!currentUser?.isAdmin);
}

/** Whether the Profile tab's Tennis profile section sits on its edge-to-edge wash (with look 'B'). */
export function useTennisProfileWash(): boolean {
  return useTennisProfileLook() === 'B';
}

/**
 * The Profile tab's Tennis profile in the old card's colours, from before Oct 24.
 *
 * Dec 18, owner, of the soft green glow on Clean: "also change these graidents cards back to how they were long time
 * ago", "Ok like the other cards are fine it's just the clean themes on that looks bad", then "Like color I mean" and
 * "I like the edge to wdge". So Clean (light, and dark: Night over Clean with Match phone, or for anyone signed out)
 * takes the old card's green: Clean's club green with its fade (a lighter green low on the left, a white light high
 * on the right) and white words.
 *
 * Dec 18, owner, later: "Make all the other themed cards go back to long ago". So Night, Melbourne, Paris, London and
 * New York take their own old card too: the court's card fill with its two corner fades (components/ui/BrandWash's
 * ShirtWash) and the card's own inks (cardLook), light words where the fill is dark.
 *
 * Where the Tennis profile is the edge-to-edge section (look 'B', admins today) the soft glow becomes that fill from
 * edge to edge, the layout as it is; where it is a card (everyone else) the card is the old card. CourtSide, other
 * players' pages and the Tennis profile page are unchanged.
 *  - 'all': Clean and the five courts above.
 *  - 'clean': Clean only (the first change, as shipped Dec 18).
 *  - 'today': the soft glow and today's cards everywhere, as before.
 * Undo: 'clean' (the other courts back to today's) or 'today' (Clean too), then an update.
 */
export const OLD_TENNIS_CARD: 'all' | 'clean' | 'today' = 'all';

/**
 * The Profile tab's Tennis profile edge to edge for everyone, on every court (Dec 18, owner, of the pictures of each
 * court's "Everyone else: card": Melbourne light blue with a blue 4.0, Paris cream with a clay 4.0, London light with a
 * purple 4.0, New York navy with yellow, Night dark green: "All of these cards are god color just make sure they are
 * all edge to edge").
 *
 * The colours are those cards' (today's card, components/session/SessionCard's boxLook, the court's own card on
 * Night): its fill and fade, its number, words and lines; Clean keeps its old green (OLD_TENNIS_CARD). Only the frame
 * goes: no rounded corner, edge, rim or shadow, and the colour runs to both edges of the screen, as the admins' Night
 * section does. Admins' section takes the card's colours where they differed (its ground, number, words and chevron).
 * Content, spacing and the tap (the whole section opens the Tennis profile, the chevron with it) stay; the words line
 * up with the page's margin.
 *  - 'everyone': the above.
 *  - 'everyone-old': the same, edge to edge for everyone, but every court in its old card (OLD_TENNIS_CARD 'all':
 *    Melbourne's solid blue, Paris's clay, London's green) instead of the cards he sent.
 *  - 'admins': as before (admins' section edge to edge, everyone else's rounded card, OLD_TENNIS_CARD as it says).
 * Undo: 'admins', then an update.
 */
export const TENNIS_CARD_EDGE: 'everyone' | 'everyone-old' | 'admins' = 'everyone';

/** Whether the Profile tab's Tennis profile is drawn edge to edge in the card's own colours (TENNIS_CARD_EDGE). */
export const tennisCardEdge = (TENNIS_CARD_EDGE as string) !== 'admins';

/**
 * Clean's edge-to-edge Tennis profile, tries in Clean's own green family (Dec 18, owner: "Try some variations for the
 * clean theme, the dark mode edges have to fade better into the screen"). The words, numbers, layout and tap as they
 * are; only the band behind them (components/tennis/PlayerCard's CardGround and cleanEdgeLook) changes:
 *  - 'today': the old card's green with its soft glow, edge to edge, straight top and bottom (as shipped Dec 18).
 *  - 'cleanA' Flat green: the same green with no glow at all, straight edges; the plainest.
 *  - 'cleanB' Deep green: a deeper, richer green with one quiet sweep of light high on the left, straight edges.
 *  - 'cleanC' Sage: a pale sage band with every word in Clean's green.
 * Also tried and dropped: today's green eased into the white page at both ends, and fading down under the numbers; a
 * deep green melting into white read as a blur, not a fade.
 * Clean only (always a light page); Night shown over Clean in the phone's dark mode is Night's own (useOldTennisCard).
 * Dec 19, owner, of the pictures: "Sage is best but make it not fade actually. Make all of them not faded." So 'cleanC'
 * for everyone, solid like every band (TENNIS_BAND_SOLID): one sage from edge to edge, top to bottom. With the bands
 * solid, 'today' and 'cleanA' are the same flat green and 'cleanB' is its deep green without the sweep.
 * The demo website (no Supabase) picks one with ?tpclean=today|a|b|c|d for comparison pictures. Undo: 'today' (the old
 * card's green), then an update.
 */
/*
 * Dec 20, owner, of the "Welcome back" mockup's opening glow (clay low on the left, Clean's green high on the right,
 * on the white page): "Second one gradient is decent ... use that gradient to put on the clean tennis profile". So
 * 'cleanD' Court glow: the white page with that glow, every word in Clean's green as on the Sage. It is the one band
 * that keeps a glow while TENNIS_BAND_SOLID is on, since the glow is the look. Undo: 'cleanC' (the Sage), then an update.
 */
/*
 * Dec 22, owner: "Current tennis profile card is bad gradient make it like the tennis profile one". So 'cleanE' Soft
 * wash: the Tennis profile page's own band (components/tennis/makeover/SoftWash's WashBand, under This week): the white
 * page under a pale mint veil eased in and out, a whisper of Clean's green high on the left, words in Clean's green.
 * No clay. Undo: 'cleanD' (the Court glow), then an update.
 */
/*
 * Dec 22, owner, of the Soft wash on the phone: "This card is the worst. All gradients like this should never exist",
 * then of the before/after picture, the Court glow on top: "This top one is good" / "When you click in the tennis profile
 * it should look like this too". So back to 'cleanD', and the Tennis profile page wears the same glow under This week
 * (makeover/PlayPage, CourtGlowBand). 'cleanF' Plain (the white page, no glow) is kept as a choice.
 */
export type CleanEdgeLook = 'today' | 'cleanA' | 'cleanB' | 'cleanC' | 'cleanD' | 'cleanE' | 'cleanF';
export const CLEAN_EDGE_LOOK: CleanEdgeLook = 'cleanD';

/**
 * The Profile tab's edge-to-edge Tennis profile drawn solid on every court (Dec 19, owner: "Make all of them not
 * faded"): the card's own fill alone (components/tennis/PlayerCard's CardGround), one colour from one edge of the
 * screen to the other and from its top to its bottom, Night's in the phone's dark mode too. No glow, no shirt corners, no soft
 * corner wash and no fade into the page; the words and numbers keep their colours. The fill is the card's own, but on
 * Melbourne, Paris and London the court's tint taken deeper (light blue, clay-cream, light green; PlayerCard's
 * TINTED_BANDS), since their near-white card surface read as almost white. Undo: false (the glows, corners and washes
 * as shipped Dec 18), then an update.
 */
export const TENNIS_BAND_SOLID: boolean = true;

/**
 * Dark pages (Night, Night over Clean in the phone's dark mode, and New York): the edge-to-edge band's top and bottom eased into
 * the page's own colour instead of ending on a straight line (Dec 18, owner, as above, then of New York: it "could
 * blend better too"). The fade reaches a little into the room above and below the band and is longest on New York's
 * navy, so no seam or colour step shows. 'fade' on; 'today' as shipped. The demo website picks with ?tpfade=1|0.
 * Dec 19, owner: "Make all of them not faded": stays 'today', every band solid (TENNIS_BAND_SOLID).
 */
export const EDGE_FADE_DARK: 'fade' | 'today' = 'today';

const CLEAN_WORDS: Record<string, CleanEdgeLook> = { today: 'today', a: 'cleanA', b: 'cleanB', c: 'cleanC', d: 'cleanD', e: 'cleanE', f: 'cleanF' };

/** A demo website's own pick from the address (?name=…, kept for the visit), or null. Never read with Supabase set. */
function demoWord(name: string): string | null {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const key = `courtside-${name}`;
    const asked = new URLSearchParams(window.location.search).get(name)?.toLowerCase();
    if (asked) window.sessionStorage.setItem(key, asked);
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

const DEMO_CLEAN = CLEAN_WORDS[demoWord('tpclean') ?? ''] ?? null;
const DEMO_FADE = demoWord('tpfade');

/** Clean's band look on a light page (CLEAN_EDGE_LOOK, or the demo's ?tpclean). */
export const cleanEdgePick = (): CleanEdgeLook => DEMO_CLEAN ?? CLEAN_EDGE_LOOK;

/** Whether a dark page's band eases into the page at its top and bottom (EDGE_FADE_DARK, or the demo's ?tpfade). */
export const edgeFadeDark = (): boolean => (DEMO_FADE === '1' || DEMO_FADE === '0' ? DEMO_FADE === '1' : (EDGE_FADE_DARK as string) === 'fade');

/** The courts that take their own old card with OLD_TENNIS_CARD 'all' (Clean has its own green, above). */
const OLD_CARD_COURTS: ReadonlySet<string> = new Set(['night', 'ao', 'roland-garros', 'wimbledon', 'us-open']);

/**
 * Which old look the Profile tab's Tennis profile wears now (OLD_TENNIS_CARD): 'green' on Clean (its band, CLEAN_EDGE_LOOK:
 * the Sage); 'card' (the court's own old card) on the courts above, unless TENNIS_CARD_EDGE 'everyone' keeps today's
 * cards there; null for today's look.
 *
 * Clean is light mode and Night is dark mode (Dec 19, owner: "Change tennis profile card to sage. Clean is light mode
 * dark mode is dark mode, there is not clean dark mode"): whenever Clean shows, the Sage, whatever the phone's
 * appearance; whenever Night shows, Night's own look, Night shown over Clean by Match phone included. Until Dec 19
 * Night over Clean kept Clean's bright green band.
 */
export function useOldTennisCard(): 'green' | 'card' | null {
  const { theme } = useTheme();
  if ((OLD_TENNIS_CARD as string) === 'today') return null;
  if (theme === 'clean') return 'green';
  const oldCourts = (OLD_TENNIS_CARD as string) === 'all' && (TENNIS_CARD_EDGE as string) !== 'everyone';
  return oldCourts && OLD_CARD_COURTS.has(theme) ? 'card' : null;
}

/** The demo website only: ?tpempty=1 draws the page for a player who has just joined, to see every empty part. */
export const DEMO_EMPTY = (() => {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try { return new URLSearchParams(window.location.search).get('tpempty') === '1'; } catch { return false; }
})();

/** A player with nothing in yet, for DEMO_EMPTY: no level, no record, no goals, nothing logged. */
export function emptied<T extends { id: string; stats: object; profile: object; achievementIds: string[] }>(user: T): T {
  return {
    ...user,
    id: `${user.id}-new`,
    achievementIds: [],
    stats: { sessionsLogged: 0, matchesPlayed: 0, matchesWon: 0, hoursOnCourt: 0, currentStreakDays: 0, longestStreakDays: 0 },
    profile: { ...user.profile, rating: 0, playStyle: undefined, handedness: undefined, backhand: undefined, preferredSurface: undefined, fitnessLevel: undefined, startedYear: undefined, yearsPlaying: undefined, goals: [], tournaments: [], gear: undefined },
  };
}
