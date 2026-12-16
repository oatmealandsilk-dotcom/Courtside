import { createContext, useContext } from 'react';
import { Platform } from 'react-native';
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
 *
 * And one that is not a fade of today's top but a top that gets out of the way (Dec 15, owner, of his screenshot of
 * another app's home: "basically full screen with the fade taking up very [minimal] space and feeling integrated into
 * the app"), drawn by ShrinkTop.tsx:
 *  - '8' Slim line: at the top of a page, today's top exactly, with nothing under it (no band, no hairline, no veil).
 *    As the page scrolls, the title shrinks into one slim line right under the clock and the buttons rise into it
 *    with it, point for point with the finger; Feed's words follow, smaller, just under it. Only once the page runs
 *    under the slim line does a short frost in the page's own colour come in behind it, gone 20 points below it.
 *
 * TOP_FADE_FOR says who gets it: 'admins' to try it, then 'everyone' (the demo, with no Supabase, always shows it).
 * Undo: set TOP_FADE to 'off' and ship an update. (TOP_BAR_LOOK, in topBarLook, is another switch: with 'slim' on, this
 * one stands down.) Only on a phone-sized screen; a computer keeps today's top.
 */
export type TopFadeVersion = 'off' | '1' | '2' | '3' | '4' | '5' | '8';
export const TOP_FADE: TopFadeVersion = '5';
export const TOP_FADE_FOR: 'admins' | 'everyone' = 'admins';

const VERSIONS: readonly TopFadeVersion[] = ['off', '1', '2', '3', '4', '5', '8'];
/**
 * The version drawn. The demo website only (no Supabase) can be shown another with ?topfade=1 … 5 (or 8) in its address,
 * so they can be pictured from one build; the real app and website always draw TOP_FADE.
 */
export const TOP_FADE_NOW: TopFadeVersion = (() => {
  if (Platform.OS !== 'web' || isSupabaseConfigured || typeof window === 'undefined') return TOP_FADE;
  const asked = new URLSearchParams(window.location?.search ?? '').get('topfade') as TopFadeVersion | null;
  return asked && VERSIONS.includes(asked) ? asked : TOP_FADE;
})();

/** '8': the slim line (ShrinkTop), drawn by Screen in place of the fade. */
export const TOP_SHRINK = TOP_FADE_NOW === '8';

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
/** The versions that are a fade of today's top (one gradient over it), each with its recipe. */
export type FadeRecipeVersion = '1' | '2' | '3' | '4' | '5';
export const TOP_FADE_RECIPES: Record<FadeRecipeVersion, FadeRecipe> = {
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

/** How tall the faded top is over a page that runs up under it (0: none, the page starts under today's top). */
export const TopFadeContext = createContext(0);
export function useTopFadeHeight(): number {
  return useContext(TopFadeContext);
}
