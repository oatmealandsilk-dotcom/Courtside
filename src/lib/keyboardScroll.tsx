import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { Dimensions, Keyboard, Platform, TextInput, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

/** Something that can be measured on screen — a TextInput, a View. */
export interface Measurable {
  measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void;
  measureLayout?: (relativeTo: never, onSuccess: (x: number, y: number, width: number, height: number) => void, onFail?: () => void) => void;
  scrollIntoView?: (options?: unknown) => void;
}

/**
 * "Bring this box above the keyboard." A scrolling page provides it; a text
 * box calls it when it gains focus. Without this, iOS only pads the page for
 * the keyboard and leaves the box you tapped sitting under it.
 */
export const KeyboardScrollContext = createContext<((node: Measurable | null, room?: RevealRoom) => void) | null>(null);

/**
 * Room asked for under a box as a list opens beneath it (LocationField's
 * towns): the page lifts the box far enough for `want()` points under it as
 * well, never so far that the box's own top goes above the page's top (under
 * its header), and tells `got` how much room there is then between the box
 * and the keyboard, for the list to fit itself into (and scroll inside). The
 * box being typed in always stays in sight (Nov 29, owner: "When I tap the box
 * I should be able to see what I'm typing"); before, the whole box-and-list
 * was lifted above the keys, which on a short phone or at a large Text Size
 * put the box under the header (Nov 30 review).
 */
export interface RevealRoom {
  want: () => number;
  got: (room: number) => void;
}

export function useRevealOnFocus() {
  const reveal = useContext(KeyboardScrollContext);
  return (node: Measurable | null, room?: RevealRoom) => {
    if (!node) return;
    if (Platform.OS === 'web') {
      // The browser can do this itself once the keyboard (or nothing) is up.
      const show = () => node.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      setTimeout(show, 80);
      // Again once the fold it opens in has all its height: the last box on a page had no room to scroll to before, and
      // its foot was left under the tab bar. Already in the middle, this moves nothing.
      setTimeout(show, 380);
      return;
    }
    if (reveal) reveal(node, room);
    // Asked for above any page's scroller (a page whose own body draws its Screen: the thread's reply
    // box, a post's minutes box), it finds none in the context: the scroller holding the box does it.
    else revealInPageHolding(node, room);
  };
}

/** The keyboard's height once it is up, or 0 if it is not — read at call time. */
let keyboardHeight = 0;
/** Android: where the keyboard's top edge is, in the window's points (0 when down or unknown). */
let keyboardTop = 0;
/** An iPhone: the keys have said they are coming up and are not up yet (Android never says so ahead). */
let keyboardComing = false;
if (Platform.OS !== 'web') {
  Keyboard.addListener('keyboardWillShow', () => { keyboardComing = true; });
  Keyboard.addListener('keyboardWillHide', () => { keyboardComing = false; });
  Keyboard.addListener('keyboardDidShow', (e) => { keyboardComing = false; keyboardHeight = e.endCoordinates.height; keyboardTop = e.endCoordinates.screenY; });
  Keyboard.addListener('keyboardDidHide', () => { keyboardComing = false; keyboardHeight = 0; keyboardTop = 0; });
}
export const currentKeyboardHeight = () => keyboardHeight;

/**
 * How far down the window you can still see past the keyboard, in the same
 * points a box's measureInWindow gives. On an iPhone, the window's height
 * less the keyboard's. Android draws the app edge to edge, under the
 * navigation bar and the keyboard, and the height it gives for the keyboard
 * leaves out the navigation bar beneath it; so there it is the keyboard's
 * top edge (or, should a phone not say, the screen less the keyboard and the
 * bar). Read at call time.
 */
export function visibleAboveKeyboard(): number {
  if (Platform.OS === 'android' && keyboardHeight > 0) {
    if (keyboardTop > 0) return keyboardTop;
    return Dimensions.get('screen').height - keyboardHeight - (initialWindowMetrics?.insets.bottom ?? 0);
  }
  return Dimensions.get('window').height - keyboardHeight;
}

/** Runs `work` once the keyboard has finished rising, or straight away if it is already up. */
export function afterKeyboard(work: () => void) {
  if (Platform.OS === 'web' || keyboardHeight > 0) { setTimeout(work, 30); return; }
  let waiting = true;
  const stop = () => { waiting = false; shown.remove(); clearTimeout(late); clearTimeout(cap); };
  // Android says the keys are up as they start to rise, and the room made for
  // them (keyboardRoom) grows with them: the page is scrolled once it is there.
  const shown = Keyboard.addListener('keyboardDidShow', () => { stop(); setTimeout(work, Platform.OS === 'android' ? 320 : 30); });
  // A hardware keyboard shows nothing; do not wait forever. Only then, though: keys an
  // iPhone has said are on their way are waited for, however long they take (before, the
  // work also ran here as they rose, measured against no keyboard at all).
  const late = setTimeout(() => { if (waiting && !keyboardComing) work(); }, 600);
  // Keys that never arrive (the box let go as they rose) leave nothing waiting.
  const cap = setTimeout(stop, 2500);
}

/** A page's own scroller, as a text box's reveal needs it: React Native's ScrollView, as its ref hands it over. */
export interface RevealScroller {
  scrollTo: (options: { x?: number; y?: number; animated?: boolean }) => void;
  measureInWindow?: Measurable['measureInWindow'];
  getInnerViewRef?: () => unknown;
}

/** The air kept between a box being typed in and the keyboard's top edge. */
const KEYBOARD_AIR = 24;
/** With room asked for under it (RevealRoom): the air kept between the box's top and the page's top. */
const TOP_AIR = 12;

/**
 * How far up to scroll a page so a box (its top `y` and height `h` on screen)
 * ends at or above `limit` (the keys' top edge less the air), and, with `room`,
 * up to `room.want()` points more, short of lifting the box's top above
 * `top + TOP_AIR` (`top`: the page's top on screen). Where the box alone does
 * not fit, its bottom wins, as always. Tells `room.got` the room left under the
 * box once scrolled. At or under 0: no scroll.
 */
function liftFor(y: number, h: number, limit: number, top: number, room?: RevealRoom): number {
  const clear = y + h - limit;
  if (!room) return clear;
  const up = Math.max(clear, Math.min(clear + Math.max(0, room.want()), y - (top + TOP_AIR)));
  room.got(Math.max(0, limit - (y + h - Math.max(0, up))));
  return up;
}

/**
 * The room under a box once the page's scroll has landed (RevealRoom): told
 * again then, as measured, in case the page could not scroll as far as it was
 * asked (its end reached).
 */
function roomOnceLanded(node: Measurable, limit: () => number, room?: RevealRoom) {
  if (!room) return;
  setTimeout(() => node.measureInWindow?.((_x, y, _w, h) => room.got(Math.max(0, limit() - (y + h)))), 420);
}

/**
 * Scrolls `scroller` just far enough that `node` ends KEYBOARD_AIR points
 * above the keyboard's top edge; nothing if it already does. Where the page
 * is is measured at the same moment as the box (the scroller's top on screen
 * less its content's top on screen), so the scroll lands right however the
 * page got where it is (Nov 29, owner: "When I tap the box I should be able
 * to see what I'm typing"). Pages used to add the box's overflow to a place
 * they kept at the last lift of a finger, less the pull strip (56 points):
 * it missed the scroll an iPhone makes itself as the keys come up (the
 * scrollers' automatic keyboard insets, which bring only the line with the
 * cursor to the keys' edge) and the strip, so a reply's reply box ended
 * under the keys. `fallback` gives where the page is for a scroller that
 * cannot be measured.
 */
export function clearOfKeyboard(scroller: RevealScroller | null, node: Measurable | null, fallback?: () => number, room?: RevealRoom) {
  if (!scroller || !node?.measureInWindow) return;
  const content = scroller.getInnerViewRef?.() as Measurable | null | undefined;
  const scrollBy = (at: number, bottom = Infinity, top = initialWindowMetrics?.insets.top ?? 0) => {
    // The keys' top edge, or the scroller's own bottom if that is higher: a sheet's form ends
    // above its keyboard, over its Post button that rides up on the keys.
    const limit = () => Math.min(visibleAboveKeyboard(), bottom) - KEYBOARD_AIR;
    node.measureInWindow?.((_x, y, _w, h) => {
      const overflow = liftFor(y, h, limit(), top, room);
      if (overflow > 0.5) scroller.scrollTo({ y: at + overflow, animated: true });
      roomOnceLanded(node, limit, room);
    });
  };
  if (scroller.measureInWindow && content?.measureInWindow) {
    scroller.measureInWindow((_sx, top, _sw, height) => content.measureInWindow?.((_cx, contentTop) => scrollBy(top - contentTop, top + height, top)));
  } else if (fallback) scrollBy(fallback());
}

/** Whoever keeps a box clear of the keyboard, told when a fold has finished opening (Fold). */
const foldWatchers = new Set<() => void>();
/**
 * A fold has finished opening (Fold calls this): a box being typed in may have
 * been pushed down by it, or be inside it and only now at its full height in
 * the page (an opening fold's height grows on the animation thread, which a
 * page's content size does not always report frame by frame).
 */
export function foldOpened() {
  foldWatchers.forEach((watch) => watch());
}

/** Every scroller that keeps boxes clear of the keyboard (useKeyboardFollow), for revealInPageHolding. */
const pages = new Set<{ scroller: React.RefObject<RevealScroller | null>; reveal: (node: Measurable | null, room?: RevealRoom) => void }>();
/**
 * For a box whose reveal was asked for outside any page's KeyboardScrollContext:
 * the page whose scroller holds it (its content is the box's ancestor, the
 * only case in which a measure against it succeeds) reveals it. Since Sep 16
 * the thread's own reply box asked from above its page's Screen and so was
 * never brought above the keyboard at all (Nov 29).
 */
function revealInPageHolding(node: Measurable, room?: RevealRoom) {
  if (!node.measureLayout) return;
  let found = false;
  pages.forEach((page) => {
    const content = page.scroller.current?.getInnerViewRef?.();
    if (!content) return;
    node.measureLayout?.(content as never, () => {
      if (found) return;
      found = true;
      page.reveal(node, room);
    }, () => undefined);
  });
}

/** The air kept round a part brought into view (showWhole). */
const SHOW_AIR = 12;
/**
 * Scrolls the page holding `node` just far enough to show all of it, `foot` points clear of the page's end (the tab bar
 * lies over it there), and never so far that its own top goes under the page's top: a part that has just unfolded low on
 * a page would else open out of sight. Nothing if it all shows already.
 */
export function showWhole(node: Measurable | null, foot = 0) {
  if (!node) return;
  if (Platform.OS === 'web') {
    const el = node as unknown as HTMLElement;
    if (!el.scrollIntoView || !el.style) return;
    el.style.scrollMarginTop = `${SHOW_AIR}px`;
    el.style.scrollMarginBottom = `${foot + SHOW_AIR}px`;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  pages.forEach(({ scroller }) => {
    const page = scroller.current;
    const content = page?.getInnerViewRef?.() as Measurable | null | undefined;
    if (!page?.measureInWindow || !content?.measureInWindow) return;
    node.measureLayout?.(content as never, (_x, y, _w, h) => {
      page.measureInWindow?.((_sx, top, _sw, height) => content.measureInWindow?.((_cx, contentTop) => {
        const seen = Math.min(height - foot, visibleAboveKeyboard() - top) - SHOW_AIR;
        const to = Math.min(y + h - seen, y - SHOW_AIR);
        if (to > top - contentTop + 1) page.scrollTo({ y: to, animated: true });
      }));
    }, () => undefined);
  });
}

/**
 * A scrolling page's "bring the box you tapped above the keyboard", and keep
 * it there while it is typed in: Screen's, PaneScroller's and a sheet's form's
 * (useFormKeyboard). `reveal` is
 * what the page provides through KeyboardScrollContext (a box asks for it as
 * it gains focus); the page hands `contentChanged` its scroller's
 * onContentSizeChange and `letGo` the start of a drag. Once the keyboard is
 * up the box is scrolled clear of it; then, for as long as the same text box
 * keeps the keyboard and the page has not been dragged, whenever the page's
 * content changes size (the box grows a line as it is typed in, a list of
 * names opens over it, the fold it is in finishes opening) it is kept clear.
 */
export function useKeyboardFollow(scroller: React.RefObject<RevealScroller | null>, fallback?: () => number) {
  const followed = useRef<{ node: Measurable; input: unknown } | null>(null);
  const fallbackNow = useRef(fallback);
  fallbackNow.current = fallback;
  const keepClear = useCallback((node: Measurable) => clearOfKeyboard(scroller.current, node, fallbackNow.current), [scroller]);
  const reveal = useCallback((node: Measurable | null, room?: RevealRoom) => {
    if (!node?.measureInWindow || !scroller.current) return;
    followed.current = null;
    afterKeyboard(() => {
      // Followed from then on, without the room: a list growing under the box never moves the page.
      followed.current = { node, input: TextInput.State.currentlyFocusedInput() };
      if (room) clearOfKeyboard(scroller.current, node, fallbackNow.current, room);
      else keepClear(node);
    });
  }, [scroller, keepClear]);
  const contentChanged = useCallback(() => {
    const now = followed.current;
    if (!now || keyboardHeight <= 0) return;
    // The keyboard went to another box, or away: no longer this one's.
    if (!now.input || TextInput.State.currentlyFocusedInput() !== now.input) { followed.current = null; return; }
    keepClear(now.node);
  }, [keepClear]);
  const letGo = useCallback(() => { followed.current = null; }, []);
  useEffect(() => {
    const page = { scroller, reveal };
    pages.add(page);
    foldWatchers.add(contentChanged);
    return () => { pages.delete(page); foldWatchers.delete(contentChanged); };
  }, [scroller, reveal, contentChanged]);
  // Keys that change height while up (the emoji keys are taller, another language's, the word bar): the box
  // being typed in is kept clear of their new top edge too, not only of the one it was revealed against.
  // (Their first rise is the reveal's own: nothing is followed until it has run.) On Android, once the room
  // made for them has grown with them, as afterKeyboard waits.
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    let later: ReturnType<typeof setTimeout> | undefined;
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      if (!followed.current) return;
      clearTimeout(later);
      later = setTimeout(contentChanged, Platform.OS === 'android' ? 320 : 30);
    });
    return () => { sub.remove(); clearTimeout(later); };
  }, [contentChanged]);
  return { reveal, contentChanged, letGo };
}

/**
 * A sheet's own form (its ScrollView), given what a Screen gives its pages: a
 * box tapped in it is scrolled clear of the keyboard, or of the form's own
 * bottom where that is higher (a sheet's Post button rides up on the keys),
 * and kept clear while it is typed in (Nov 29: a hit's "Anything else?" sat
 * behind Post as it was typed in). Wrap the form in
 * <KeyboardScrollContext.Provider value={reveal}>, give its ScrollView
 * `ref={scroller}` and `onScrollBeginDrag={letGo}`, and call
 * `contentChanged()` from its onContentSizeChange.
 */
export function useFormKeyboard() {
  const scroller = useRef<ScrollView | null>(null);
  return { scroller, ...useKeyboardFollow(scroller) };
}

/**
 * The same "bring the box you tapped above the keyboard" that every Screen
 * gives its pages, for a page that scrolls on its own instead: sign-in and
 * the reset-password page. Wrap the page in
 * <KeyboardScrollContext.Provider value={reveal}> and hand its ScrollView
 * `ref={scroller}` and `onScroll={onScroll}`; each text box inside then asks
 * for it as it gains focus. Once the keyboard is up, the box is measured and
 * the page scrolls just far enough to clear it.
 */
export function useKeyboardReveal() {
  const scroller = useRef<ScrollView | null>(null);
  const offset = useRef(0);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = e.nativeEvent.contentOffset.y; }, []);
  const reveal = useCallback((node: Measurable | null, room?: RevealRoom) => {
    if (!node?.measureInWindow || !scroller.current) return;
    afterKeyboard(() => {
      // Room asked for under the box (RevealRoom): measured as Screen measures, the box kept under the page's top.
      if (room) { clearOfKeyboard(scroller.current, node, () => offset.current, room); return; }
      node.measureInWindow?.((_x, y, _w, h) => {
        const visibleBottom = visibleAboveKeyboard() - 24;
        const overflow = y + h - visibleBottom;
        if (overflow <= 0) return;
        scroller.current?.scrollTo({ y: offset.current + overflow, animated: true });
      });
    });
  }, []);
  return { scroller, onScroll, reveal };
}
