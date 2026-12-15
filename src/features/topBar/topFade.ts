import { createContext, useContext } from 'react';
import { Platform } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { isSupabaseConfigured } from '@/lib/supabase';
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
 *  - '6' Clear fade once you scroll (Dec 15 critique, P1, and his "Show me"): '5', with the strip behind the title and
 *    the section words solid page colour, and the fade under the green line drawn only once the page has moved (it
 *    comes in over the first TOP_FADE_RAMP points). At rest nothing on the page is under the top: no washed-out faces,
 *    no grey first heading, and no words behind the title while scrolling. (At rest the strip's last few points soften
 *    into the page, so the page's wash meets it with no line; once the page moves they are solid again.)
 *
 * TOP_FADE_FOR says who gets it: 'admins' to try it, then 'everyone' (the demo, with no Supabase, always shows it).
 * Undo: set TOP_FADE to 'off' and ship an update. (TOP_BAR_LOOK, in topBarLook, is another switch: with 'slim' on, this
 * one stands down.) Only on a phone-sized screen; a computer keeps today's top.
 */
export type TopFadeVersion = 'off' | '1' | '2' | '3' | '4' | '5' | '6';
export const TOP_FADE: TopFadeVersion = '5';
export const TOP_FADE_FOR: 'admins' | 'everyone' = 'admins';

const VERSIONS: readonly TopFadeVersion[] = ['off', '1', '2', '3', '4', '5', '6'];
/**
 * The version drawn. The demo website only (no Supabase) can be shown another with ?topfade=1 … 6 in its address, so
 * they can be pictured from one build; the real app and website always draw TOP_FADE.
 */
export const TOP_FADE_NOW: TopFadeVersion = (() => {
  if (Platform.OS !== 'web' || isSupabaseConfigured || typeof window === 'undefined') return TOP_FADE;
  const asked = new URLSearchParams(window.location?.search ?? '').get('topfade') as TopFadeVersion | null;
  return asked && VERSIONS.includes(asked) ? asked : TOP_FADE;
})();

/** One stop: points from the very top of the phone (status bar included), and the page colour's opacity there. */
export interface FadeStop { y: number; a: number }
/**
 * `scrolled`: `stops` is the drawing once the page has moved under the top; with the page at rest, `rest` is drawn
 * instead. The difference (from the last of `rest`'s solid stops down) comes in over the first TOP_FADE_RAMP points
 * the page moves (TopFade's band).
 */
export interface FadeRecipe { stops: FadeStop[]; blur?: { height: number; intensity: number }; scrolled?: boolean; rest?: FadeStop[] }

/**
 * The recipes, 1:1 (~/.claude/courtside/top-bar/fade-recipes.json), drawn for an iPhone whose status bar is 62 pt and
 * whose top (title + section words + green line) ends 175 pt down. On another phone, or a page whose top is shorter,
 * TopFade keeps each stop in its place relative to the status bar's foot and the top's foot (fadeStops).
 */
export const RECIPE_STATUS = 62;
export const RECIPE_TOP = 175;
const s = (pairs: [number, number][]): FadeStop[] => pairs.map(([y, a]) => ({ y, a }));
export const TOP_FADE_RECIPES: Record<Exclude<TopFadeVersion, 'off'>, FadeRecipe> = {
  '1': { stops: s([[0, 0.96], [44, 0.96], [62, 0.85], [175, 0.85], [181, 0.762], [187, 0.425], [193, 0.088], [199, 0]]) },
  '2': { stops: s([[0, 0.96], [44, 0.96], [64, 0.7], [160, 0.7], [166, 0.694], [172, 0.659], [178, 0.586], [184, 0.478], [190, 0.35], [196, 0.222], [202, 0.114], [208, 0.041], [214, 0.006], [220, 0]]) },
  '3': { stops: s([[0, 0.96], [44, 0.96], [62, 0.88], [118, 0.82], [136, 0.66], [142, 0.654], [148, 0.622], [154, 0.552], [160, 0.45], [166, 0.33], [172, 0.21], [178, 0.108], [184, 0.038], [190, 0.006], [196, 0]]) },
  '4': {
    stops: s([[0, 0.94], [44, 0.92], [64, 0.76], [120, 0.7], [166, 0.66], [172, 0.649], [178, 0.592], [184, 0.478], [190, 0.33], [196, 0.182], [202, 0.068], [208, 0.011], [214, 0]]),
    blur: { height: 166, intensity: 28 },
  },
  '5': { stops: s([[0, 0.96], [44, 0.96], [62, 0.93], [120, 0.92], [162, 0.92], [168, 0.913], [174, 0.875], [180, 0.792], [186, 0.667], [192, 0.514], [198, 0.353], [204, 0.208], [210, 0.095], [216, 0.027], [222, 0.002], [226, 0]]) },
  // '5' with a solid top down to its foot; under it '5''s own fade from the foot down (its curve from 175 on, scaled to
  // start solid, so there is no edge where the two meet), drawn only once the page has moved. At rest the solid top
  // softens over its last 16 points (nothing of the page is there yet), so the page's wash under it shows no line.
  '6': {
    stops: s([[0, 1], [175, 1], [180, 0.92], [186, 0.775], [192, 0.597], [198, 0.41], [204, 0.242], [210, 0.11], [216, 0.031], [222, 0.002], [226, 0]]),
    rest: s([[0, 1], [159, 1], [163, 0.84], [167, 0.5], [171, 0.16], [175, 0]]),
    scrolled: true,
  },
};

/** '6' (a recipe with `scrolled`): how many points a page moves under the top before the fade under its foot is all there. */
export const TOP_FADE_RAMP = 16;
/** How much of a `scrolled` recipe's band is drawn for a page `y` points down (under the top). */
export function fadeShown(y: number): number {
  'worklet';
  return Math.max(0, Math.min(1, y / TOP_FADE_RAMP));
}
/** Whether the version drawn keeps its band for a page that has moved (TopFade's band, Screen's and the sections' scroll). */
export const TOP_FADE_SCROLLED = TOP_FADE_NOW !== 'off' && !!TOP_FADE_RECIPES[TOP_FADE_NOW].scrolled;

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

/** How tall the faded top is over a page that runs up under it (0: none, the page starts under today's top). */
export const TopFadeContext = createContext(0);
export function useTopFadeHeight(): number {
  return useContext(TopFadeContext);
}

/**
 * A `scrolled` version ('6') over a page of sections that scroll themselves (Community): how far the section on show
 * has moved under the top, in points, kept up to date by that section (PaneScroller). Null otherwise.
 */
export const TopFadeScrollContext = createContext<SharedValue<number> | null>(null);
export function useTopFadeScroll(): SharedValue<number> | null {
  return useContext(TopFadeScrollContext);
}
