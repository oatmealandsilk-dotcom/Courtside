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
const HOME_BAR_GAP = 8;

/**
 * The iPhone's first page (HOME_LOOK 'map-feed'): how tall the map is. A tall, portrait map (Nov 28, owner, of the
 * first page with the map at the card's height: "that map should be larger, its more like a square"): on the first
 * screen it runs from under the search box down to Open to hit, which sits just above the bottom bar (its top as
 * NavBar draws it, useBarTop, and HOME_BAR_GAP); the friends' activity starts below the first screen (the map's size
 * wins, as he said before: "The map should still be large though"). Never under the card's height (CARD_HEIGHT, the
 * map's height before), so a smaller phone or bigger text keeps at least that and Open to hit goes on under it.
 * `rows` is Open to hit's own rows with the strip's padding, never "You're at <court>? Light it up" over them: that
 * comes and goes as the phone finds you at a court, and the map never changes height for it (it shows on the first
 * screen right under the map, pushing Open to hit down). `under` is whatever else sits under them in the page's head
 * ("You're at <court>?" when Open to hit is not there to carry it, with its gap), kept above the bar too.
 * With `short` ("You're early" / "Bring your friends" under them, whose button must show on the first screen, the map 2
 * review's fix) the map and the whole strip (`strip`, the prompt with it) take the card's height together, as the map
 * with Open to hit over its foot did, so that card sits where it did; taller only where that card too fits whole
 * above the bar. From the page's own layout only, never from where the page is scrolled and never off the map's own
 * size: `onSlotLayout` on the view that holds the map and Open to hit (a direct child of the section's first column),
 * `onPaneHeight` on the section's PaneScroller; every height it is given is measured on its own. `still` (a search
 * under way, the map laid aside) keeps where the map starts as it was. Undefined until all of it is known (the card's
 * usual height meanwhile).
 */
export function useHomeMap(on: boolean, { rows, strip, stripKnown, under, short, still }: { rows: number; strip: number; stripKnown: boolean; under: number; short: boolean; still: boolean }): { height: number | undefined; onSlotLayout: (e: LayoutChangeEvent) => void; onPaneHeight: (h: number) => void } {
  const barTop = useBarTop();
  const [slotY, setSlotY] = useState(0);
  const [paneH, setPaneH] = useState(0);
  const stillRef = useRef(still);
  stillRef.current = still;
  const onSlotLayout = useCallback((e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    // 0 only while it is laid aside (a search under way hides it, out of the page's flow): kept as it was.
    if (y > 0 && !stillRef.current) setSlotY(y);
  }, []);
  const ready = on && paneH > 0 && slotY > 0 && stripKnown;
  // From where the map starts down to just above the bar.
  const room = paneH - PANE_TOP - slotY - barTop - HOME_BAR_GAP;
  const height = !ready ? undefined
    : short ? Math.max(HOME_MAP_MIN, CARD_HEIGHT - strip, room - strip - under)
      : Math.max(CARD_HEIGHT, room - rows - under);
  return { height, onSlotLayout, onPaneHeight: setPaneH };
}

/** Community as one page (DISCOVER): the least of the map that shows above the sheet at its middle rest. */
const SHEET_MAP_LEAST = 180;
/** And the least the sheet rises from its middle rest to the full one (a small phone with a tall middle). */
const SHEET_RISE_LEAST = 120;

/**
 * Where the sheet rests, as the page's scroll offsets (PaneScroller's `sheet`): `low` its handle and one line above
 * the bar (the page's top: 0), `mid` the default on open (Open to hit's faces and the first activity's header above the
 * bar), `full` the sheet up to the page's top (the friends' activity, scrolling on past it).
 */
export interface SheetRests { low: number; mid: number; full: number }

/**
 * Community as ONE page (communityMapLook's APP_LAYOUT 'discover', Nov 28, owner: "Discover tab and full screen map"):
 * the map runs from under the search box down to the screen's foot, under the bottom bar, and a solid sheet rests over
 * its foot the way Apple Maps' does. From the page's own layout only, never from where it is scrolled, as useHomeMap:
 * `onSlotLayout` on the view that holds the map, `onPaneHeight` on the page's PaneScroller.
 *  - `lowH`: the sheet's height above the bar's top at its low rest (its handle and one line), measured.
 *  - `midH`: at its middle rest (the handle, Open to hit, what sits under it, and the first activity's header), measured;
 *    never so tall that less than SHEET_MAP_LEAST of the map shows above it.
 * `still` (a search under way, the map laid aside) keeps where the map starts as it was. Null rests until all of it is
 * known (the map at the card's height meanwhile). `cover`: how much of the map's foot the sheet and the bar cover at the
 * middle rest as it really is (the middle height after its limit), for centring the map in what shows; 0 until known.
 */
export function useSheetMap(on: boolean, { lowH, midH, still }: { lowH: number; midH: number; still: boolean }): { height: number | undefined; rests: SheetRests | null; cover: number; barTop: number; onSlotLayout: (e: LayoutChangeEvent) => void; onPaneHeight: (h: number) => void } {
  const barTop = useBarTop();
  const [slotY, setSlotY] = useState(0);
  const [paneH, setPaneH] = useState(0);
  const stillRef = useRef(still);
  stillRef.current = still;
  const onSlotLayout = useCallback((e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    // 0 only while it is laid aside (a search under way hides it, out of the page's flow): kept as it was.
    if (y > 0 && !stillRef.current) setSlotY(y);
  }, []);
  const ready = on && paneH > 0 && slotY > 0 && lowH > 0 && midH > 0;
  // From where the map starts down to the page's foot, which is the screen's, under the bar.
  const height = ready ? Math.max(CARD_HEIGHT, paneH - PANE_TOP - slotY) : undefined;
  let rests: SheetRests | null = null;
  if (ready && height !== undefined) {
    // The sheet's top at its low rest sits lowH above the bar's top; fully up, at the page's top.
    const full = Math.max(0, Math.round(paneH - barTop - lowH));
    const mapTop = PANE_TOP + slotY;
    const midMost = Math.min(paneH - barTop - mapTop - SHEET_MAP_LEAST, paneH - barTop - SHEET_RISE_LEAST);
    const mid = Math.max(0, Math.min(Math.round(Math.min(midH, midMost) - lowH), full));
    rests = { low: 0, mid, full };
  }
  // At the middle rest the sheet stands lowH + mid above the bar's top.
  const cover = rests ? barTop + lowH + rests.mid : 0;
  return { height, rests, cover, barTop, onSlotLayout, onPaneHeight: setPaneH };
}
