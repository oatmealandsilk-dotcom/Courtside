import { createContext } from 'react';
import type { GestureType } from 'react-native-gesture-handler';

/**
 * The sideways swipes round a piece of a page, outermost first: the tab row's (TabsPager), a section row's
 * (SectionPager), a swipe surface's (SwipeSurface). Photos that swipe sideways themselves name them (HoldsSwipe), so
 * iPhone follows both with one finger and never shuts the photos' own scrolling out for a page swipe about to stand down.
 * Keep the value the same array for as long as the layer is mounted.
 */
export type PageSwipe = { current: GestureType | undefined };
export const PageSwipes = createContext<readonly PageSwipe[]>([]);
