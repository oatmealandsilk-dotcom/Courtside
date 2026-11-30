import { useCallback, useRef, useState } from 'react';
import { type LayoutChangeEvent } from 'react-native';

import { CARD_HEIGHT } from '@/components/map/cardFit';
import { PANE_TOP } from '@/components/ui/PaneScroller';
import { useBarTop } from '@/features/navigation/barTop';

/**
 * How high the phone's bottom bar stands above the screen's bottom edge (its top), whichever bar this person has (the
 * quiet pill, the new bar or Apple's own): navigation/barTop's, where NavBar says which bar it draws.
 */
export { useBarTop };

/**
 * The iPhone's Community map (COMMUNITY_MAP_LOOK 'overlay'): how tall it is, from where it starts on Find Players
 * (under the search box) down to the section's foot, which is the screen's foot, under the floating bottom bar, the way
 * Apple Maps runs. From the page's own layout only (the section's height on the screen, where the map sits in it), never
 * from where the page happens to be scrolled or how it is moving, so a section put back half way down, or still settling
 * in as the app opens, gets the right map all the same. Undefined until both are known (the card's usual height meanwhile).
 * `onSlotLayout` goes on the view that holds the map (a direct child of the section's first column), `onPaneHeight` on
 * the section's PaneScroller.
 */
export function useTallMap(on: boolean): { height: number | undefined; onSlotLayout: (e: LayoutChangeEvent) => void; onPaneHeight: (h: number) => void } {
  // Where the map starts in the section: it moves only with the page's layout (bigger text, say).
  const [slotY, setSlotY] = useState(0);
  // The section's own height on the screen (from under the section row to the screen's foot).
  const [paneH, setPaneH] = useState(0);
  const onSlotLayout = useCallback((e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    // 0 only while it is laid aside (a search under way hides it, out of the page's flow): kept as it was.
    if (y > 0) setSlotY(y);
  }, []);
  const height = on && paneH > 0 && slotY > 0 ? Math.max(CARD_HEIGHT, paneH - PANE_TOP - slotY) : undefined;
  return { height, onSlotLayout, onPaneHeight: setPaneH };
}

/** "You're early" up (`short`): the map's least height, the card's height less Open to hit's under it. */
const HOME_MAP_MIN = 220;

/** The iPhone's first page: how far above the bottom bar's top Open to hit's last line stops. */
export const HOME_BAR_GAP = 8;

/** Community as one page with its heading (communityMapLook's DISCOVER, take C): the map's least height (design/home-discover's C). */
export const HEADING_MAP_MIN = 360;

/**
 * The iPhone's first page (HOME_LOOK 'map-feed'): how tall the map is. A tall, portrait map (Nov 28, owner, of the
 * first page with the map at the card's height: "that map should be larger, its more like a square"): on the first
 * screen it runs from under the search box down to Open to hit, which sits just above the bottom bar (its top as
 * NavBar draws it, useBarTop, and HOME_BAR_GAP); the friends' activity starts below the first screen (the map's size
 * wins, as he said before: "The map should still be large though"). Never under `least` (the card's height, CARD_HEIGHT,
 * the map's height before; HEADING_MAP_MIN on Community as one page), so a smaller phone or bigger text keeps at least
 * that and Open to hit goes on under it.
 * `rows` is Open to hit's own rows with the strip's padding, never "You're at <court>? Light it up" over them: that
 * comes and goes as the phone finds you at a court, and the map never changes height for it (it shows on the first
 * screen right under the map, pushing Open to hit down). On Community as one page the caller gives the whole strip
 * instead, the prompt with it, so the heading under it never goes behind the bar. `under` is whatever else sits under them in the page's head
 * ("You're at <court>?" when Open to hit is not there to carry it, with its gap), kept above the bar too. `heading`
 * (Community as one page, DISCOVER: Nov 29, owner, "heading is best, ship heading") is the "Friends' activity" heading's
 * room with its gap, the last thing above the bar; 0 without it. `barGap` is how far above the bar's top the last of it
 * stops (HOME_BAR_GAP; 0 under the heading, whose own padding is its gap, as in his C picture, design/home-discover).
 * With `short` ("You're early" / "Bring your friends" under them, whose button must show on the first screen, the map 2
 * review's fix) the map and the whole strip (`strip`, the prompt with it) take the card's height together, as the map
 * with Open to hit over its foot did, so that card sits where it did; taller only where that card (and the heading) too
 * fits whole above the bar. From the page's own layout only, never from where the page is scrolled and never off the
 * map's own size: `onSlotLayout` on the view that holds the map and Open to hit (a direct child of the section's first
 * column), `onPaneHeight` on the section's PaneScroller; every height it is given is measured on its own. `still` (a
 * search under way, the map laid aside) keeps where the map starts as it was. `atTop` (headingTweaks TOP_TIGHT: no
 * search box above it) says the map is the column's first part, so its place there is 0, not "laid aside"; `paneTop` is
 * the room the section's scroller leaves above its first part (PaneScroller `top`, PANE_TOP unless the page says). Undefined
 * until all of it is known (the card's usual height meanwhile).
 */
export function useHomeMap(on: boolean, { rows, strip, stripKnown, under, short, still, heading = 0, least = CARD_HEIGHT, barGap = HOME_BAR_GAP, atTop = false, paneTop = PANE_TOP }: { rows: number; strip: number; stripKnown: boolean; under: number; short: boolean; still: boolean; heading?: number; least?: number; barGap?: number; atTop?: boolean; paneTop?: number }): { height: number | undefined; onSlotLayout: (e: LayoutChangeEvent) => void; onPaneHeight: (h: number) => void } {
  const barTop = useBarTop();
  // -1 until the map's place is first known.
  const [slotY, setSlotY] = useState(-1);
  const [paneH, setPaneH] = useState(0);
  const stillRef = useRef(still);
  stillRef.current = still;
  const atTopRef = useRef(atTop);
  atTopRef.current = atTop;
  const onSlotLayout = useCallback((e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    // 0 only while it is laid aside (a search under way hides it, out of the page's flow): kept as it was. With nothing
    // above it (atTop) 0 is its place, and a search under way still keeps the last one (still).
    if ((y > 0 || (atTopRef.current && y === 0)) && !stillRef.current) setSlotY(y);
  }, []);
  const ready = on && paneH > 0 && slotY >= 0 && stripKnown;
  // From where the map starts down to just above the bar.
  const room = paneH - paneTop - slotY - barTop - barGap;
  const height = !ready ? undefined
    : short ? Math.max(HOME_MAP_MIN, CARD_HEIGHT - strip, room - strip - under - heading)
      : Math.max(least, room - rows - under - heading);
  return { height, onSlotLayout, onPaneHeight: setPaneH };
}
