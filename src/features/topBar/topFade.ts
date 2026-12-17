import { createContext, useContext } from 'react';
import { Platform } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useResponsive } from '@/lib/useResponsive';
import { useApp } from '@/store/AppContext';
import { TOP_BAR_SLIM } from './topBarLook';

/**
 * The top's edge (owner, Dec 14: "the top does not change"). The title, bell, messages, search and the section words
 * stay exactly where and how they are today and never move or shrink; only the edge where the posts scroll under the
 * top changes, from today's solid bar with a hard edge to a see-through fade. The page runs up under the top (it still
 * starts below it at rest, so nothing at rest moves) and one gradient of the page's own colour sits over it.
 *
 * The five versions he was shown (~/Desktop/CourtSide-Looks-Dec14/top-fade-5.png), drawn from the recipes in
 * TOP_FADE_RECIPES below:
 *  - 'off': today's look, exactly (solid top, hard edge).
 *  - '1' Light veil: today's bar made 85% solid, with a short 24 pt fade where the hard edge was.
 *  - '2' Long soft fade: a lighter bar (70%) that melts into the posts over a long 60 pt.
 *  - '3' Almost clear: only a glow behind the words, strongest behind the title, gone under Posts.
 *  - '4' Soft blur: one light blur behind the top, a gentle fade below it.
 *  - '5' Clear fade: almost solid behind the words, then a long slow fade from the green line down.
 *
 * And one that is not a recipe. Dec 15, the owner, sending a Strava screenshot (a quality bar only, never a look to
 * copy): "basically full screen with the fade taking up very Mina space". Shown the four tops side by side
 * (~/Desktop/CourtSide-Top-Dec15/top-options.png: today's '5', A Floating, B slim, C see-through), he picked: "A".
 *  - '7' Floating (his "A"): the title (and the Feed's section words) are part of the page and scroll away with it; only
 *    the page's own buttons stay, each in a 44 pt round of glass on the title's line, over a thin frost behind the clock
 *    that is gone by just under them. The Feed's words come back onto that line after a short scroll up. Drawn by
 *    Screen (its float layer) and FloatTop, not by TopFade.
 *  - '7b' Floating, even frost (Dec 16, his "There blur is not very well" and "It's kinda like choppy", on '7'): the
 *    same top (page to the top, round glass buttons, gone just under them), with the frost made the way an iPhone can
 *    draw it evenly. '7' stacked eleven thin blurs of falling strength; an iPhone cannot feather a blur's edge without a
 *    new app build, so each band's edge showed as a step (map lines sharp, then blurred, in strips), the half-faded title
 *    under the weak bands showed as a grey smear, and eleven live blurs cost every frame of a scroll. '7b' has no blur:
 *    one smooth fall of the page's own colour, nearly solid behind the clock, to nothing just under the round buttons
 *    (FloatTop, EvenFrost); the title is gone before it reaches it. The round buttons keep their glass.
 * Set to '7b' for admins (his phone first); everyone else keeps today's top until he says otherwise.
 *
 * TOP_FADE_FOR says who gets it: 'admins' to try it, then 'everyone' (the demo, with no Supabase, always shows it).
 * Undo: set TOP_FADE back to '7' (the first floating frost), '5' (admins' top before his "A") or 'off', and ship an update. (TOP_BAR_LOOK, in
 * topBarLook, is another switch: with 'slim' on, this one stands down.) Only on a phone-sized screen; a computer keeps
 * today's top.
 */
export type TopFadeVersion = 'off' | '1' | '2' | '3' | '4' | '5' | '7' | '7b';
export const TOP_FADE: TopFadeVersion = '7b';
export const TOP_FADE_FOR: 'admins' | 'everyone' = 'admins';

const VERSIONS: readonly TopFadeVersion[] = ['off', '1', '2', '3', '4', '5', '7', '7b'];
/** Whether a version is the floating top ('7', or '7b' with the even frost): drawn by Screen's float layer. */
export function isFloatVersion(v: TopFadeVersion): v is '7' | '7b' {
  return v === '7' || v === '7b';
}
/**
 * The version drawn. The demo website only (no Supabase) can be shown another with ?topfade=1 … 5 or 7 in its address
 * (7b too), so each can be pictured from one build; the real app and website always draw TOP_FADE.
 */
export const TOP_FADE_NOW: TopFadeVersion = (() => {
  if (Platform.OS !== 'web' || isSupabaseConfigured || typeof window === 'undefined') return TOP_FADE;
  const asked = new URLSearchParams(window.location?.search ?? '').get('topfade') as TopFadeVersion | null;
  return asked && VERSIONS.includes(asked) ? asked : TOP_FADE;
})();

/** One stop: points from the very top of the phone (status bar included), and the page colour's opacity there. */
export interface FadeStop { y: number; a: number }
export interface FadeRecipe { stops: FadeStop[]; blur?: { height: number; intensity: number } }

/**
 * The recipes, 1:1 (~/.claude/courtside/top-bar/fade-recipes.json), drawn for an iPhone whose status bar is 62 pt and
 * whose top (title + section words + green line) ends 175 pt down. On another phone, or a page whose top is shorter,
 * TopFade keeps each stop in its place relative to the status bar's foot and the top's foot (fadeStops).
 */
export const RECIPE_STATUS = 62;
export const RECIPE_TOP = 175;
const s = (pairs: [number, number][]): FadeStop[] => pairs.map(([y, a]) => ({ y, a }));
/** The versions drawn from a recipe (TopFade): all but 'off' and the floating ones ('7', '7b': Screen's own float layer). */
export type RecipeVersion = Exclude<TopFadeVersion, 'off' | '7' | '7b'>;
export const TOP_FADE_RECIPES: Record<RecipeVersion, FadeRecipe> = {
  '1': { stops: s([[0, 0.96], [44, 0.96], [62, 0.85], [175, 0.85], [181, 0.762], [187, 0.425], [193, 0.088], [199, 0]]) },
  '2': { stops: s([[0, 0.96], [44, 0.96], [64, 0.7], [160, 0.7], [166, 0.694], [172, 0.659], [178, 0.586], [184, 0.478], [190, 0.35], [196, 0.222], [202, 0.114], [208, 0.041], [214, 0.006], [220, 0]]) },
  '3': { stops: s([[0, 0.96], [44, 0.96], [62, 0.88], [118, 0.82], [136, 0.66], [142, 0.654], [148, 0.622], [154, 0.552], [160, 0.45], [166, 0.33], [172, 0.21], [178, 0.108], [184, 0.038], [190, 0.006], [196, 0]]) },
  '4': {
    stops: s([[0, 0.94], [44, 0.92], [64, 0.76], [120, 0.7], [166, 0.66], [172, 0.649], [178, 0.592], [184, 0.478], [190, 0.33], [196, 0.182], [202, 0.068], [208, 0.011], [214, 0]]),
    blur: { height: 166, intensity: 28 },
  },
  '5': { stops: s([[0, 0.96], [44, 0.96], [62, 0.93], [120, 0.92], [162, 0.92], [168, 0.913], [174, 0.875], [180, 0.792], [186, 0.667], [192, 0.514], [198, 0.353], [204, 0.208], [210, 0.095], [216, 0.027], [222, 0.002], [226, 0]]) },
};

/** A recipe's y on this phone: the status bar's part scaled to its height, the top's part to the top's, the fade under it as drawn. */
export function fadeY(y: number, status: number, top: number): number {
  if (y <= RECIPE_STATUS) return RECIPE_STATUS > 0 ? (y * status) / RECIPE_STATUS : 0;
  if (y <= RECIPE_TOP) return status + ((y - RECIPE_STATUS) * (top - status)) / (RECIPE_TOP - RECIPE_STATUS);
  return top + (y - RECIPE_TOP);
}

/** Whether this account gets the faded top (any phone-sized page still checks its own width). */
export function useTopFadeOn(): boolean {
  const { currentUser } = useApp();
  if (TOP_FADE_NOW === 'off' || TOP_BAR_SLIM) return false;
  const reach = TOP_FADE_FOR as 'admins' | 'everyone';
  return reach === 'everyone' || !isSupabaseConfigured || !!currentUser?.isAdmin;
}

/**
 * Whether this account gets the floating top ('7') on this screen: one of the four tabs on a phone-sized screen (the
 * page itself still checks it is not bled or slim). Its buttons are then the round glass ones.
 */
export function useFloatTopOn(): boolean {
  const on = useTopFadeOn();
  const { isPhone } = useResponsive();
  return on && isFloatVersion(TOP_FADE_NOW) && isPhone;
}

/**
 * What a tab's scrollers tell the floating top ('7', Screen's): how far down the page (or the section on show) is, pull
 * strip left out. A page of sections (PaneScroller) writes it from the section on show; null everywhere else.
 * `under`: the foot of the round buttons, points from the top of the phone; `room`: where the page's own first point sits
 * at rest, under the top (a row of the page that stays once it reaches the buttons, Profile's sections, needs both).
 */
export interface FloatTop { y: SharedValue<number>; under: number; room: number }
export const FloatTopContext = createContext<FloatTop | null>(null);
export function useFloatTop(): FloatTop | null {
  return useContext(FloatTopContext);
}

/**
 * What a row drawn over the floating top needs (Discover's section words): the title's line (the round buttons' middle),
 * the round buttons' width, where the page's own row starts under the title, and the status bar's height (all points
 * from the top of the phone).
 */
export interface FloatRow { rowMid: number; rightW: number; belowY: number; status: number }
export const FloatRowContext = createContext<FloatRow | null>(null);
export function useFloatRow(): FloatRow | null {
  return useContext(FloatRowContext);
}

/** How tall the faded top is over a page that runs up under it (0: none, the page starts under today's top). */
export const TopFadeContext = createContext(0);
export function useTopFadeHeight(): number {
  return useContext(TopFadeContext);
}
