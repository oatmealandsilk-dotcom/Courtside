import { pageScrollHeld, pageScrolledAt } from '@/features/navigation/scrollQuiet';
import { remapFor, themes, useThemedStyles } from '@/theme/ThemeProvider';
import { FadeCopy, FadeSpot, FadeText, type FadeLayer, type FadeStore } from '@/theme/ThemeFade';
import React, { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Dimensions, Keyboard, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import * as haptics from '@/lib/haptics';
import { Press } from '@/components/Press';
import { PullDisc, usePullDisc } from '@/components/PullDisc';
import { NATIVE_PULL, REFRESH_NEW } from '@/features/topAlert/topAlertLook';
import { PULL_DISARM, PULL_DISC, PULL_GAP, PULL_LAND_SLACK, PULL_LINE, PULL_MIN_SPIN, PULL_RETURN, WEB_PULL_LINE, fingerFor, pullFetch, pullRowLift, pullRowOpacity, rubberBand } from '@/lib/pullRefresh';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { isPageDragging, subscribePageDragging } from '@/features/navigation/swipeLock';
import { KeyboardScrollContext, useKeyboardFollow } from '@/lib/keyboardScroll';
import { KEYBOARD_ROOM, useKeyboardRoom } from '@/lib/keyboardRoom';
import { TAB_FOR_KEY, requestScrollToTop, subscribeScrollToTop } from '@/features/navigation/scrollToTop';
import { barCompact } from '@/features/navigation/barShrink';
import { usePressV2 } from '@/features/navigation/pressV2';
import { tapPage } from '@/features/navigation/tapTiming';
import Reanimated, { type AnimatedRef, type SharedValue, cancelAnimation, runOnJS, runOnUI, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useDerivedValue, useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { LAYOUT, useResponsive } from '@/lib/useResponsive';
import { Wash } from '@/components/Wash';
import { CourtGlow, GLOW_BELOW } from '@/components/tennis/CourtGlow';
import { PAGE_WASH, PageWashContext, type PageWashFrame } from './pageWash';
import { useBarInset, useLiveBarSpace } from '@/features/navigation/barInset';
// Where each page that names itself was left (see scrollMemory).
import { scrollMemory } from './scrollMemory';
import { useBrowserTabName } from '@/lib/browserTabName';
import { TextScale, colors, oneLine, spacing, typography } from '@/theme';
import { FloatRowContext, FloatTopContext, TOP_FADE_NOW, TopFadeContext, isFloatVersion, type FloatRow, type FloatTop } from '@/features/topBar/topFade';
import { TopFade } from '@/features/topBar/TopFadeLayer';
import { FloatFrost } from '@/features/topBar/FloatTop';
import { COLLAPSE, PillGlass, ROUND, ROUND_GAP, SlimBackdrop, SlimRowContext, SlimTopContext, TodayRowHold, clamp01, ease, useWebSettle, webNode, type SlimTop } from '@/features/topBar/TopBar';


// Pull-to-refresh on the phone, the same way the Home feed does it (the
// numbers are shared, in lib/pullRefresh): a blank strip the height of the
// held gap sits above the content, and the page normally rests just past it.
// Pulling scrolls the strip into view, then the phone's own stretch takes
// over, so the page gives less than the finger; the line is part way into
// that stretch. Let go past it and the phone's own bounce lands the page on
// the strip's top, where it holds while the fetch runs, then springs back.
const IOS = Platform.OS === 'ios';
/** REFRESH_LOOK 'new' in a browser: today's pull, a plain spinner in place of the ring (see topAlertLook). */
const WEB_PLAIN_PULL = REFRESH_NEW && Platform.OS === 'web';
/** How long after a page is built its pull disc is (see discIn): past a page's slide in. */
const DISC_AFTER_MS = 600;
/** The floating top (topFade '7'): the title fades between these points of scroll as it goes in under the clock. */
const FLOAT_TITLE_FADE_BANDS = [8, 50] as const;
/**
 * '7b' (the even frost): gone sooner, by 30 points, so the title has faded out before the frost's colour over it is even
 * half strong, and long before it could reach the blur behind the clock (no grey smear of a half-faded, blurred title).
 */
const FLOAT_TITLE_FADE_EVEN = [4, 30] as const;
const FLOAT_TITLE_FADE = TOP_FADE_NOW === '7b' ? FLOAT_TITLE_FADE_EVEN : FLOAT_TITLE_FADE_BANDS;
// Roughly how far a page coasts after letting go, per point-per-millisecond of speed, at the normal slowing.
const COAST = 499;
/** The back chevron's reach past its 22pt face and padding, about 50 square for a finger (it was 30 by 26). */
const BACK_SLOP = { top: 10, bottom: 10, left: 12, right: 12 };
/** The same reach on the website, which ignores hitSlop: padding taken back by equal margins, so the chevron draws where it did. */
const BACK_WEB: ViewStyle | null = Platform.OS === 'web'
  ? {
    paddingTop: spacing.xs + BACK_SLOP.top, marginTop: -BACK_SLOP.top,
    paddingBottom: spacing.xs + BACK_SLOP.bottom, marginBottom: -BACK_SLOP.bottom,
    paddingLeft: BACK_SLOP.left, marginLeft: -BACK_SLOP.left,
    paddingRight: spacing.xs + BACK_SLOP.right, marginRight: -BACK_SLOP.right,
  }
  : null;

/**
 * The header's back arrow goes back once per double tap: a second press this soon after any page's arrow was pressed
 * (this page's while it leaves, or the one it uncovers, under the same finger) is the same tap again (Dec 15 sweep: a
 * double tap went back two pages in a browser). Only the arrow: code that goes back on purpose is never held. Past a
 * phone's own double-tap window (300 ms), short of two backs made one after the other on purpose: the auto-tester's come
 * about 410 ms apart at their quickest.
 */
const BACK_TWICE_MS = 350;

/** How tall a page's header with a way back is, near enough for a glow that runs on behind it (topGlow). */
const HEADER_ROOM = 62;

/** A browser's tab title: one line, never broken mid-word (see titleSqueeze). */
const TITLE_ONE_LINE = { whiteSpace: 'nowrap' } as object;
/** The smallest a browser draws a tab's title to fit: about the size of the bar's own names. */
const TITLE_SQUEEZE_MIN = 0.35;
let backPressedAt = 0;
const backOnce = (onBack: () => void) => () => {
  const now = Date.now();
  if (now - backPressedAt < BACK_TWICE_MS) return;
  backPressedAt = now;
  onBack();
};

/**
 * Browsers decide per touch whether a gesture is theirs to scroll with, by
 * intersecting touch-action from the finger's target up to the nearest
 * scrolling ancestor — which here is this screen's own ScrollView, not the
 * page-level swipe surface wrapped around it. Buttons allow horizontal pans,
 * so a sideways swipe that starts on one (the section tabs, say) is taken by
 * the browser and cancelled instead of reaching the swipe surface. Declaring
 * vertical-only here, beneath the scroller, keeps those swipes ours.
 */
const verticalOnlyTouch = Platform.OS === 'web' ? ({ touchAction: 'pan-y' } as unknown as ViewStyle) : null;

interface Props {
  children: ReactNode;
  title?: string;
  /** The line under the title: words, or words with a part set apart in a nested Text ("Posted. Sent to June ✓"). */
  subtitle?: ReactNode;
  scroll?: boolean;
  right?: ReactNode;
  padded?: boolean;
  onBack?: () => void;
  /** A page that came up from the bottom closes rather than goes back: an X where the back arrow would be. */
  closes?: boolean;
  compactTitle?: boolean;
  /**
   * A title that can run long (a court's name): at most this many lines, cut
   * with "…" past them, and a step smaller only when it would not fit on one
   * line at the usual size, so a short name and a long one that still fits
   * read the same size. Left out, a title takes the lines it needs.
   */
  titleLines?: number;
  /** Desktop-only right-hand column, Instagram style. Ignored below the desktop breakpoint. */
  rail?: ReactNode;
  headerWrapper?: (header: ReactNode) => ReactNode;
  /**
   * Which tab this is, for remembering scroll position: a page given one
   * opens where it was last left; a page without one opens at its top. Needed
   * because a screen drawn as a swipe preview sees the route you are leaving,
   * not its own — without this, Coaching's position would be applied to Profile.
   */
  memoryKey?: string;
  /**
   * A theme change fading on this page (the Theme page's useThemeFade): the
   * page's ground, wash, back arrow and title get a copy each in the court
   * being left, fading off the new. Left out, the page is drawn as always.
   */
  themeFade?: FadeStore;
  /** Hands the caller the scroller, for jumping to a particular child. */
  scrollRef?: React.MutableRefObject<ScrollView | null>;
  /** Kept up to date with how far down the page is, for a caller that remembers a spot per section. */
  offsetY?: SharedValue<number>;
  /**
   * The scroller again, for a caller that moves it from the animation thread
   * (Community switching sections on the frame a swipe lands).
   */
  listRef?: AnimatedRef<Reanimated.ScrollView>;
  /**
   * Set just before the caller moves the page by code (a section switch): the
   * move that follows is not a scroll, so it never tucks the tab bar, and it
   * is remembered as where the page now is.
   */
  quietScroll?: SharedValue<boolean>;
  /**
   * Pull down past the top to run this; a small "Updated" note confirms it.
   * Giving back `false` means it did not work, and then there is no note.
   */
  onRefresh?: () => Promise<boolean | void> | boolean | void;
  /** The colour wash behind the top of the page. Every page carries it; pass false to go without. */
  wash?: boolean;
  /**
   * The Court glow (CourtGlow) behind the top of the page, for a page that opens on what matters now (the coach pages):
   * how tall that part is under the header, in points. It starts at the very top, behind the header, and goes up with the
   * page, so nothing cuts it in a straight line.
   */
  topGlow?: number;
  /**
   * Whether the phone's floating tab bar shows over this page. A page that
   * AppShell hides the bar on (its phoneOnlyHide list) passes false, so no
   * room is kept for a bar that is not there. Said by the page itself rather
   * than read from the address: a tab stays drawn underneath the pages opened
   * over it, and its bottom must not move when one opens.
   */
  bar?: boolean;
  /**
   * For a page that does not scroll as a whole (scroll={false}) but holds
   * scrollers of its own (Archive's two sections): they run on down behind
   * the floating bar the way a scrolling page does, and keep clear of it at
   * the end of their own content, so no room is kept here.
   */
  scrollsInside?: boolean;
  /**
   * On a phone, the page starts at the very top of the screen, under the
   * status bar, rather than below it: for a page whose top is a picture
   * running edge to edge (a court's page, its map at the top), with its
   * own way back drawn over it. Only for a page with no title here.
   */
  bleedTop?: boolean;
  /**
   * How far below its usual spot the "Updated" note sits, for a page whose
   * top holds a switch of its own (Community's Find Players / Discussions),
   * so the note never covers it.
   */
  noteBelow?: number;
  /**
   * On a computer, the page's body is not put in the centred column here:
   * the caller lays out its own (Community, whose sections scroll across the
   * whole window, each keeping its words in the column).
   */
  unconstrained?: boolean;
  /** On a computer, the centred column's width (header and body) when it is not the usual 700 (features/feed/postWide). */
  column?: number;
  /**
   * A scrolling page whose body takes at least the whole height under the header (a page that states one thing,
   * placed by PlainPage). It still scrolls when its words outgrow the screen.
   */
  fill?: boolean;
  /**
   * A hairline under the header once the page has scrolled under it, the way iOS's own navigation bar shows its
   * edge (the profile polish, Nov 29: profilePolish). Left out, the header and the page meet as always.
   */
  scrollEdge?: boolean;
  /**
   * The room under the title, when a page asks for less than the usual (Community, headingTweaks TOP_TIGHT: its search
   * box and map closer under the title). The title itself stays where it is on every page.
   */
  headerBelow?: number;
  /**
   * One of the four tabs, with topBarLook 'slim': on a phone the page runs up to the top edge under its top, and once it
   * scrolls the title goes (into a glass pill holding the page's name, or away when the page has a row of its own,
   * `topBelow`), the buttons on the right sit in round glass, and the page blurs and fades behind them. `right` is then
   * the round buttons. Left out (or on a computer), the page is drawn as always.
   */
  slimTop?: boolean;
  /**
   * With `slimTop`: a page's own row in the top (Discover's "Posts | Discussions"), and the title leaves rather than
   * becoming a pill. `topBelow` holds its room under the title (in the top's layout); `topOver` is drawn over the whole
   * top, placed by what SlimRowContext tells it (the title's line, where `topBelow` starts).
   */
  topBelow?: ReactNode;
  topOver?: ReactNode;
  /**
   * With `slimTop`, for a page of sections: how much of the sheet that keeps the open top readable it needs (0 to 1, as
   * if the top were open), when the page works it out itself (Discover, following a swipe between sections). Left out:
   * from the section on show.
   */
  topCover?: SharedValue<number>;
  /**
   * With `slimTop`: today's buttons on the right made the title's row taller than the title (Community, Coaching), so
   * the slim row holds that height (an unseen stand-in) and the top looks exactly as today at the page's top.
   */
  slimRowHold?: boolean;
  /**
   * One of the four tabs, with topFade on (on a phone): the top stays exactly as today, but the page runs up under it
   * (still starting under it at rest) and the top's ground is the faded gradient (TopFade) instead of the page's solid
   * colour. `fadeRow` is a page's own row in the top (Discover's "Posts | Discussions"), drawn under the title in it.
   */
  fadeTop?: boolean;
  fadeRow?: ReactNode;
  /**
   * With `fadeTop` and topFade '7' (the floating top): how far down the page is, when the page works it out itself
   * (Discover, following a swipe between its sections, each with its own place). Left out: from the page's own scroller,
   * or the section on show (PaneScroller).
   */
  floatY?: SharedValue<number>;
  /** With '7': drawn over the frost (under the round buttons), placed by what FloatRowContext tells it (Discover's words). */
  floatOver?: ReactNode;
}

/**
 * The address is read out here, in a thin shell, and handed in as `routeKey`:
 * a page that names itself (memoryKey: the four tabs, which stay drawn under
 * every page opened over them) then gets the same props when only the
 * address changed, and is not drawn again each time any page opens or closes
 * (Oct 10, owner: "the buttons like the settings. msg notifications, etc
 * respond too slow"). A page that does not name itself is keyed by the
 * address, as before.
 */
export function Screen(props: Props) {
  const pathname = usePathname();
  return <ScreenBody {...props} routeKey={props.memoryKey ?? pathname} />;
}

const ScreenBody = React.memo(function ScreenBody({
  routeKey,
  children,
  title,
  subtitle,
  scroll = true,
  right,
  padded = true,
  onBack,
  closes = false,
  compactTitle = false,
  titleLines,
  rail,
  headerWrapper,
  memoryKey,
  scrollRef,
  offsetY,
  listRef,
  quietScroll,
  onRefresh,
  wash = true,
  topGlow = 0,
  bar = true,
  scrollsInside = false,
  bleedTop = false,
  noteBelow = 0,
  unconstrained = false,
  column,
  fill = false,
  themeFade,
  scrollEdge = false,
  headerBelow,
  slimTop = false,
  topBelow,
  topOver,
  topCover,
  slimRowHold = false,
  fadeTop = false,
  fadeRow,
  floatY,
  floatOver,
}: Props & { routeKey: string }) {
  // The simulator's tap timing (tapTiming): the page's first draw committed (its slide starts from here).
  useLayoutEffect(() => { tapPage(routeKey); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The floating tab bar covers this much of the bottom; a page's last line stays above it.
  const barInset = useBarInset();
  // On a computer the live session's bar floats at the page's foot (LiveBar): its room, kept as the tab bar's is on a phone.
  const liveRoom = useLiveBarSpace();
  // The website: the browser's tab is named after the page (a page with a way back; the four tabs are named by the shell).
  useBrowserTabName(onBack ? title : undefined);
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  // While a sideways page swipe is under way, this scroller stands down.
  const swiping = useSyncExternalStore(subscribePageDragging, isPageDragging, () => false);
  const key = routeKey;
  // Only a page that names itself picks up where it was left (see scrollMemory).
  const remembers = memoryKey !== undefined;
  const scroller = useRef<ScrollView | null>(null);
  // Captured once so the starting offset is set before the first paint rather
  // than scrolled to afterwards, which is what made it jump into place.
  const initial = useRef(remembers ? scrollMemory.get(key) ?? 0 : 0);
  // How far down this page is now, as of the last finger lift or coast: for a
  // text box working out how far to scroll (reveal, below).
  const here = useRef(initial.current);
  // The strip only exists on the phone, and only on pages that can refresh (and never with the phone's own pull, REFRESH_LOOK).
  const strip = Platform.OS !== 'web' && onRefresh && !NATIVE_PULL ? PULL_GAP : 0;
  const restored = useRef(initial.current === 0);
  const { isPhone, isDesktop, width: windowWidth } = useResponsive();
  // Running up under the status bar (bleedTop): the pull's disc and its note keep below it.
  const bled = bleedTop && isPhone;
  const underBar = bled ? { marginTop: insets.top } : null;
  // The slim top (topBarLook 'slim'): one of the four tabs, on a phone.
  const slim = slimTop && isPhone && !bled;
  // Where the page's content starts under it (the whole top, measured), the title's size, the round buttons' width.
  // The faded top (topFade): over the page, today's top exactly; the page's room under it is its height.
  const fade = fadeTop && isPhone && !bled && !slim;
  // The floating top (topFade '7', Dec 15): a faded top whose title is part of the page and scrolls away with it, the
  // buttons on the right staying on the title's line in round glass, over a thin frost that slides in behind the clock.
  // The page's room under the top (fadeH) and its start are exactly the faded top's.
  const float = fade && isFloatVersion(TOP_FADE_NOW);
  const [fadeH, setFadeH] = useState(() => insets.top + (fadeRow ? 113 : subtitle ? 92 : slimRowHold ? 74 : 70));
  const [topH, setTopH] = useState(() => insets.top + (topBelow ? 113 : subtitle ? 92 : 70));
  const [titleBox, setTitleBox] = useState<{ w: number; h: number } | null>(null);
  const [rightW, setRightW] = useState(ROUND);
  // Where `topBelow` starts, points from the top of the phone.
  const [belowY, setBelowY] = useState(0);
  // How far below the row's top the title's words sit at the page's top: more than none only when the row is held
  // taller than them (slimRowHold), where they are centred as today.
  const [textY, setTextY] = useState(HEADER_TOP);
  const titleDrop = textY - HEADER_TOP;
  // The slim row's line, points from the top of the phone: the round buttons and the pill are centred on it, at the
  // same height on every tab (a held title rises by titleDrop into it).
  const rowMid = insets.top + HEADER_TOP + (titleBox?.h ?? 36) / 2;
  // 0 the top as at the page's top, 1 the slim row; how far down the page (or the section on show) is.
  // (A page that scrolls as a whole starts where it was left; a page of sections hears it from the section on show.)
  const slimP = useSharedValue(slim && scroll ? clamp01(initial.current / COLLAPSE) : 0);
  const slimY = useSharedValue(slim && scroll ? initial.current : 0);
  // The sheet that keeps the open top readable: there as the page moves under it, gone once the top is slim.
  const slimCover = useDerivedValue(() => (1 - slimP.value) * (topCover ? topCover.value : clamp01(slimY.value / 8)));
  const slimCtx = React.useMemo<SlimTop | null>(() => (slim ? { height: topH, p: slimP, y: slimY } : null), [slim, topH, slimP, slimY]);
  // The floating top: how far down the page is (its own scroller's, or the section on show's: FloatTopContext), unless
  // the page says (floatY).
  const floatOwnY = useSharedValue(float && scroll ? initial.current : 0);
  const floatPageY = floatY ?? floatOwnY;
  const floatUnder = rowMid + ROUND / 2;
  const floatCtx = React.useMemo<FloatTop | null>(() => (float && !floatY ? { y: floatOwnY, under: floatUnder, room: fadeH } : null), [float, floatY, floatOwnY, floatUnder, fadeH]);
  // In a browser the top is measured before it is first painted: its height is only guessed above, and onLayout answers a
  // frame late, so the page under it moved as it opened (by 4 where the buttons make the row taller than the title).
  const topEl = useRef<unknown>(null);
  const titleBoxEl = useRef<unknown>(null);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !fade) return;
    const h = Math.round((topEl.current as HTMLElement | null)?.offsetHeight ?? 0);
    if (h > 0) setFadeH(h);
    const t = titleBoxEl.current as HTMLElement | null;
    if (t && t.offsetHeight > 0) setTitleBox((was) => was ?? { w: t.offsetWidth, h: t.offsetHeight });
  }, [fade]);
  // The page's own height. A short page must still be able to scroll past the
  // pull strip, or it rests on the strip and its disc shows for good.
  const [viewH, setViewH] = useState(0);
  // A long title (titleLines), as last measured at the usual size: which title, how wide its line, and whether it wrapped there.
  const [titleFit, setTitleFit] = useState<{ title: string; w: number; wraps: boolean } | null>(null);
  // In a browser, a tab's title (one line: no way back, no lines asked for) keeps to that line and is drawn smaller to
  // fit the room beside its buttons, as the iPhone's shrinks to fit at a large text size (Dec 15 sweep: zoomed to 150%,
  // a browser broke "Coachi/ng" and "Comm/unity" mid-word). Drawn smaller, not set smaller, so the header keeps its
  // height and nothing around it moves. At the usual size it fits, and is drawn exactly as before.
  const webOneLine = Platform.OS === 'web' && !!title && !titleLines && !onBack;
  const titleEl = useRef<Text>(null);
  const [titleSqueeze, setTitleSqueeze] = useState(1);
  useLayoutEffect(() => {
    const el = webOneLine ? (titleEl.current as unknown as HTMLElement | null) : null;
    if (!el || typeof ResizeObserver === 'undefined') { setTitleSqueeze(1); return undefined; }
    let live = true;
    const fit = () => {
      if (!live) return;
      // The words' own width on their one line, against the width the row leaves them (a scale changes neither).
      const room = el.clientWidth, words = el.scrollWidth;
      setTitleSqueeze(room > 0 && words > room + 1 ? Math.max(TITLE_SQUEEZE_MIN, room / words) : 1);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    // The title's own font can arrive after the first measure, and change the words' width.
    void document.fonts?.ready.then(fit);
    return () => { live = false; watch.disconnect(); };
  }, [webOneLine, title]);
  const titleSmall = !!titleLines && !!titleFit && titleFit.wraps && titleFit.title === title;
  // What is drawn now, for the layout callback (a browser can hand it a callback from an earlier draw).
  const titleNow = useRef({ title, small: titleSmall, fit: titleFit });
  titleNow.current = { title, small: titleSmall, fit: titleFit };
  // A tab's one-line title on the website, as last measured at its usual size: a row too narrow for the word there
  // ("Community" beside Sign up and Log in on a 320-342 px phone broke as "Commun / ity") takes the compact size, as
  // under 260 px, and stays at it for this title at this width. A phone shrinks the line itself (oneLine).
  const [webTight, setWebTight] = useState<{ title: string; w: number } | null>(null);
  const titleTight = Platform.OS === 'web' && !titleLines && !onBack && !!webTight && webTight.title === title;
  // What is drawn now, for its layout callback (as titleNow): the title, whether it is stepped down, its usual size.
  const tightNow = useRef({ title, tight: titleTight ? webTight : null, size: 30, narrow: false });
  tightNow.current = { title, tight: titleTight ? webTight : null, size: (compactTitle || !isPhone ? styles.titleCompact : styles.title).fontSize ?? 22, narrow: windowWidth < 260 || (windowWidth < 350 && !onBack && !!right) };
  // Whether the keyboard is up. An iPhone says so as the keys start to move;
  // Android only once they have, since its "will" events never fire. Two
  // kinds of page listen. One with a pull strip on an iPhone: with the keys
  // up the phone lets a page scroll past its content, so the box you type in
  // clears them, and the stop at the page's top (below) would pull every
  // let-go back inside the content, so it stands down until the keys go; a
  // fling into the strip meanwhile is still caught as it scrolls. And one
  // that does not scroll, for the room at its bottom.
  const [keysUp, setKeysUp] = useState(false);
  // On a fixed page on an iPhone, how far the keys reach up into the page:
  // truly, and as the keyboard avoider (KeyboardAvoidingView, below) works it out.
  const [keysCover, setKeysCover] = useState<{ truly: number; avoided: number } | null>(null);
  // The avoider's place in its parent: the same layout it does its own sum with.
  const avoiderFrame = useRef<{ y: number; height: number } | null>(null);
  // In a browser, where the scrolling part starts under the wash, for a bar pinned at its top to carry the wash on (pageWash).
  const washFrame = useRef<PageWashFrame>({ node: null, y: 0 });
  // Android has no need: there the keyboard's room is an empty box that follows the keys (useKeyboardRoom, below).
  const watchKeys = IOS && (!scroll || strip > 0);
  useEffect(() => {
    if (!watchKeys) return;
    setKeysUp(Keyboard.isVisible());
    const up = Keyboard.addListener(IOS ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      setKeysUp(true);
      if (!IOS || scroll) return;
      const top = e.endCoordinates.screenY;
      const f = avoiderFrame.current;
      // Some settings report keys with no position; the avoider ignores those too.
      if (!(top > 0) || !f) { setKeysCover(null); return; }
      // A fixed page runs to the bottom of the screen (a sheet is pinned
      // there), so the keys truly cover it from their top edge down. The
      // page's own place on screen can't be asked for: inside a sheet the
      // phone reports it as if the sheet started at the very top. The avoider
      // does its sum against its parent, which is where it falls short.
      setKeysCover({ truly: Math.max(0, Dimensions.get('screen').height - top), avoided: Math.max(0, f.y + f.height - top) });
    });
    const down = Keyboard.addListener(IOS ? 'keyboardWillHide' : 'keyboardDidHide', () => { setKeysUp(false); setKeysCover(null); });
    return () => { up.remove(); down.remove(); setKeysUp(false); setKeysCover(null); };
  }, [watchKeys, scroll]);
  // The room the page keeps at its bottom: the floating bar's, or on a page
  // the bar is hidden on, just the home-indicator strip's. A page that does
  // not scroll gives it up while the keys are up. On an iPhone they cover the
  // bar and the strip, and the avoider lifts the page by the keys' height, so
  // keeping the room as well left an empty band sitting on top of the keys.
  // What it keeps instead is what the avoider misses: measuring against its
  // parent, it comes up short on a page in a sheet (the location picker) by
  // the sheet's distance from the top. Keys shorter than the room (a hardware
  // keyboard's slim strip) leave the rest of it kept. Android (Oct 5) is
  // drawn edge to edge: the window does not shrink for the keys, which cover
  // the bottom of the page, so there the room stays and an empty box as tall
  // as the keys, less this room, goes under the page (keyboardRoom, below).
  // A tablet or an unfolded foldable on Android takes the wide layout, still
  // edge to edge, so it keeps clear of the navigation bar; a computer has none.
  const wideNative = !isPhone && Platform.OS !== 'web';
  const barRoom = !isPhone ? Math.max(wideNative ? insets.bottom : 0, liveRoom) : bar ? barInset : insets.bottom;
  let room = barRoom;
  if (!scroll && isPhone && IOS && keysCover) room = Math.max(keysCover.truly, barRoom) - keysCover.avoided;
  if (!scroll && scrollsInside) room = 0;
  // Android only (0 everywhere else): the keyboard's room, past what the page already keeps.
  const keyboardRoom = useKeyboardRoom(room);
  // Pull-to-refresh: the disc while it runs, then a small note that
  // slides in under the header and fades — enough to know it happened.
  const updated = useRef(new Animated.Value(0)).current;
  // In a browser there is no pull-to-refresh, so the page listens for the
  // pull itself: a trackpad or wheel pushed up past the top, or a finger
  // dragged down from the top. The finger's travel goes through the same
  // give the phone has, the disc draws round in step and closes at the line,
  // and only letting go past it refreshes.
  const refreshNowRef = useRef<() => Promise<void>>(async () => undefined);
  // One fetch at a time, but the finger is never locked out: a pull during
  // the way back simply starts the next one.
  const busy = useRef(false);
  // How open the pull is, in points (the phone's gap, or the browser's
  // pull), and the disc's moving parts. Both live on the animation thread.
  const gap = useSharedValue(0);
  const disc = usePullDisc();
  // The disc itself (its drawing and its four moving parts) is built a moment after the page, not with
  // it: nobody pulls a page that is still sliding in, and a page can only start to slide in once all of
  // it is built (Oct 25, owner: "The response times here take way way way way way tooo long"). With the
  // quicker press feel only (pressV2: admins first); everyone else gets it with the page, as before.
  const quick = usePressV2();
  const [discIn, setDiscIn] = useState(!quick);
  useEffect(() => {
    if (discIn) return undefined;
    const t = setTimeout(() => startTransition(() => setDiscIn(true)), DISC_AFTER_MS);
    return () => clearTimeout(t);
  }, [discIn]);
  // Whether this page can refresh right now: asked at the moment of each
  // pull, since a page can gain or lose it after the listeners are on.
  const canRefresh = useRef(false);
  canRefresh.current = Boolean(onRefresh);
  const webPull = useCallback((node: ScrollView | null) => {
    if (Platform.OS !== 'web' || !node) return;
    const el = ((node as unknown as { getScrollableNode?: () => unknown }).getScrollableNode?.() ?? node) as unknown as HTMLElement;
    if (!el || typeof el.addEventListener !== 'function' || (el as unknown as { __pullWired?: boolean }).__pullWired) return;
    (el as unknown as { __pullWired?: boolean }).__pullWired = true;
    let finger = 0;
    let armed = false;
    let idle: ReturnType<typeof setTimeout> | null = null;
    let touchStart: number | null = null;
    const room = () => el.clientHeight || 800;
    const follow = (amount: number) => {
      finger = Math.max(0, amount);
      gap.value = rubberBand(finger, room());
      if (!armed && gap.value >= WEB_PULL_LINE) { armed = true; disc.arm(); haptics.tap(); }
      else if (armed && gap.value < WEB_PULL_LINE - PULL_DISARM) { armed = false; disc.disarm(); }
    };
    // Picks the pull up wherever it is, even part way back.
    const pickUp = () => { cancelAnimation(gap); finger = fingerFor(gap.value, room()); if (!busy.current) disc.rest(); };
    const letGo = () => {
      if (idle) { clearTimeout(idle); idle = null; }
      if (armed) {
        armed = false;
        disc.start();
        gap.value = withSpring(PULL_GAP, PULL_RETURN);
        void refreshNowRef.current();
      } else if (gap.value > 0) gap.value = withSpring(0, PULL_RETURN);
      finger = 0;
    };
    el.addEventListener('wheel', (e: WheelEvent) => {
      if (!canRefresh.current || busy.current || el.scrollTop > 0 || (e.deltaY >= 0 && finger <= 0)) return;
      if (finger <= 0 && gap.value > 0) pickUp();
      follow(finger - e.deltaY);
      if (idle) clearTimeout(idle);
      idle = setTimeout(letGo, 220);
    }, { passive: true });
    el.addEventListener('touchstart', (e: TouchEvent) => {
      touchStart = canRefresh.current && el.scrollTop <= 0 && !busy.current ? e.touches[0].clientY : null;
      if (touchStart !== null) { pickUp(); touchStart -= finger; }
    }, { passive: true });
    el.addEventListener('touchmove', (e: TouchEvent) => { if (touchStart !== null) follow(e.touches[0].clientY - touchStart); }, { passive: true });
    const touchEnd = () => { if (touchStart === null) return; touchStart = null; letGo(); };
    el.addEventListener('touchend', touchEnd);
    el.addEventListener('touchcancel', touchEnd);
  }, [gap, disc]);
  // The listeners go on once the page has something to refresh. Not from the
  // scroller's own ref: that is handed over only once, when the page first
  // appears, and a page that could not refresh yet (Profile, for one) never
  // got them at all.
  const hasRefresh = Boolean(onRefresh);
  useEffect(() => { if (hasRefresh) webPull(scroller.current); }, [hasRefresh, webPull]);

  // The bottom bar ducks as this page scrolls — worked out here on the
  // animation thread, frame for frame with the finger, so it never steps.
  const lastY = useSharedValue(-1);
  // Where the page is, so the wash behind the top scrolls away with it.
  const scrollY = useSharedValue(0);
  // A browser pays for every frame of this on the main thread, so there the wash simply stays put.
  const washStyle = useAnimatedStyle(() => (Platform.OS === 'web' ? {} : { transform: [{ translateY: -Math.max(0, scrollY.value - strip) }] }));
  const glowStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.max(0, scrollY.value - strip) }] }));
  const list = useAnimatedRef<Reanimated.ScrollView>();
  // A finger is down; the line has been crossed; the fetch is running; a
  // move back past the strip is under way.
  const dragging = useSharedValue(false);
  const armed = useSharedValue(false);
  const holding = useSharedValue(false);
  const settling = useSharedValue(false);
  const tick = useCallback(() => haptics.tap(), []);
  const beginPull = useCallback(() => { void refreshNowRef.current(); }, []);
  // A move the scroller is asked for when a pull lets go. It waits one frame:
  // asked for in the same moment as letting go, the phone's own coasting,
  // which starts just after, would undo it.
  const settleTo = useCallback((y: number) => {
    'worklet';
    if (settling.value) return;
    settling.value = true;
    requestAnimationFrame(() => { scrollTo(list, 0, y, true); });
  }, [list, settling]);
  // The way back after a refresh is driven frame by frame on the animation
  // thread: a spring from wherever the page is, which a finger can catch.
  const glide = useSharedValue(0);
  const gliding = useSharedValue(false);
  useAnimatedReaction(() => glide.value, (v, prev) => { if (gliding.value && v !== prev) scrollTo(list, 0, v, false); }, []);
  const remember = useCallback((y: number) => {
    const at = Math.max(0, y - strip);
    here.current = at;
    if (remembers) scrollMemory.set(key, at);
  }, [key, strip, remembers]);
  // The disc rides in the middle of the open gap, fading in as it opens and out as it closes.
  const rowStyle = useAnimatedStyle(() => ({ opacity: pullRowOpacity(gap.value), transform: [{ translateY: pullRowLift(gap.value) }] }));
  // In a browser the page itself does not move: the disc comes down over the
  // top of it instead, as far as the held gap, and fades in on the way.
  const webDiscStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (gap.value - 8) / 24)), transform: [{ translateY: -40 + 46 * Math.min(1, gap.value / PULL_GAP) }] }));
  // ...and the page steps down by the gap as it opens, so the disc turns in its own room above the page (as on the
  // iPhone), never over the page's first words (the search box on Community). `top`, not a transform: no layer or
  // stacking change for a page that is not being pulled.
  const webPageStyle = useAnimatedStyle(() => ({ top: gap.value }));
  // REFRESH_LOOK 'new' in a browser: the plain spinner is there (and turning) only while the pull is open.
  const [webPullOpen, setWebPullOpen] = useState(false);
  useAnimatedReaction(() => WEB_PLAIN_PULL && gap.value > 0.5, (open, was) => { if (open !== was) runOnJS(setWebPullOpen)(open); }, []);
  // Back past the strip once the fetch is done — unless the page has been
  // scrolled away from it meanwhile, in which case it stays where it was put.
  const finish = useCallback(() => {
    'worklet';
    holding.value = false;
    // A finger already on the page keeps it; letting go settles it like any pull.
    if (dragging.value) { disc.rest(); return; }
    const y = scrollY.value;
    if (y < strip - 1) {
      gliding.value = true;
      glide.value = y;
      glide.value = withSpring(strip, PULL_RETURN, (done) => {
        gliding.value = false;
        // The spring's last step lands after it stops driving the scroller, so that step is made here.
        if (done) { scrollTo(list, 0, strip, false); disc.rest(); runOnJS(remember)(strip); }
      });
    } else disc.rest();
  }, [strip, scrollY, holding, dragging, gliding, glide, list, disc, remember]);
  // The way back is always the current one: a page can stop offering a
  // refresh while one runs, and its strip goes with it.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  // A text box asks for this when it gains focus: once the keyboard is up,
  // the box is measured and the page scrolled just enough to clear the
  // keyboard, and kept clear while it is typed in (useKeyboardFollow). Where
  // the page is is measured too; `here` (strip left out) only if it cannot be.
  const { reveal, contentChanged: keyboardContentChanged, letGo: keyboardLetGo } = useKeyboardFollow(scroller, () => strip + here.current);
  const onScrollAnimated = useAnimatedScrollHandler({
    onScroll: (event) => {
      const y = event.contentOffset.y;
      // (A glide's last slow crawl, under a point a frame, is as good as still.)
      if (Math.abs(y - scrollY.value) >= 1) pageScrolledAt.value = Date.now();
      scrollY.value = y;
      if (offsetY) offsetY.value = y;
      if (slim && scroll) { slimY.value = y - strip; slimP.value = clamp01((y - strip) / COLLAPSE); }
      if (float && scroll) floatOwnY.value = y - strip;
      if (strip > 0) {
        gap.value = strip - y;
        // The line counts only under a finger: a fling or a bounce never ticks.
        // Crossing it closes the disc's ring and ticks in the same moment.
        if (dragging.value && !holding.value) {
          if (!armed.value && gap.value >= PULL_LINE) { armed.value = true; disc.arm(); runOnJS(tick)(); }
          else if (armed.value && gap.value < PULL_LINE - PULL_DISARM) { armed.value = false; disc.disarm(); }
        }
        // Heading for the top on its own (a tap on the clock), the page stops
        // at its top rather than in the strip.
        if (!dragging.value && !holding.value && !gliding.value && y < strip - 2 && lastY.value >= 0 && y < lastY.value) settleTo(strip);
        if (y >= strip - 0.5) settling.value = false;
      }
      // The first report is just where the page already sat (a tab switch
      // restoring its place): nothing to react to.
      if (lastY.value < 0) { lastY.value = y; return; }
      // A move made by code (a section switch) is not a scroll: the bar stays as it is.
      if (quietScroll?.value) { quietScroll.value = false; lastY.value = y; runOnJS(remember)(y); return; }
      const dy = y - lastY.value;
      lastY.value = y;
      // Only a real move counts, in either direction; the bar carries on from wherever it is.
      if (Math.abs(dy) > 0.3 && y >= strip) barCompact.value = Math.max(0, Math.min(1, barCompact.value + dy / 150));
    },
    onBeginDrag: () => {
      dragging.value = true;
      pageScrollHeld.value = true;
      settling.value = false;
      // The page taken by the finger: a box being typed in is no longer kept clear of the keys.
      runOnJS(keyboardLetGo)();
      // A finger on the page while it springs back catches it where it is.
      if (gliding.value) { cancelAnimation(glide); gliding.value = false; }
      if (!holding.value) { armed.value = false; disc.rest(); }
    },
    onEndDrag: (event) => {
      dragging.value = false;
      pageScrollHeld.value = false;
      pageScrolledAt.value = Date.now();
      const y = event.contentOffset.y;
      // Where the page was left is kept once the finger lifts and once the
      // glide ends, not on every frame: a message across to the app's logic
      // 120 times a second, only to be overwritten, was stealing time from the scroll.
      runOnJS(remember)(y);
      if (strip <= 0) return;
      // Where the phone says it will stop, the stop at the page's top
      // included; without that (Android), a guess from its speed.
      const goal = event.targetContentOffset?.y ?? y + (IOS ? event.velocity?.y ?? 0 : 0) * COAST;
      if (armed.value && !holding.value) {
        // Let go past the line: it refreshes, and the disc starts turning.
        armed.value = false;
        holding.value = true;
        disc.start();
        runOnJS(beginPull)();
        // Let go still moving down (the usual, even with the lift of a finger
        // in it), the phone's own bounce lands the page on the strip's top:
        // that is left alone. Heading anywhere else (a flick back up), it is
        // sent there.
        if (goal > PULL_LAND_SLACK) settleTo(0);
      } else if (y < strip && goal < strip - 0.5) {
        // Short of the line it goes back past the strip. While a fetch runs it
        // goes back to the held gap instead, which the bounce mostly does itself.
        if (!holding.value) settleTo(strip);
        else if (goal > PULL_LAND_SLACK) settleTo(0);
      }
    },
    // Each frame of the spring back reports as a scroll that has come to rest; only the real end of a move counts.
    onMomentumEnd: (event) => { settling.value = false; if (!gliding.value) runOnJS(remember)(event.contentOffset.y); },
  });

  const refreshNow = useCallback(async () => {
    if (busy.current) return;
    // Nothing to fetch after all (the page stopped offering it mid-pull): straight back.
    if (!onRefresh) {
      if (Platform.OS !== 'web') runOnUI(finishRef.current)();
      else gap.value = withSpring(0, PULL_RETURN, (done) => { if (done) disc.rest(); });
      return;
    }
    busy.current = true;
    const began = Date.now();
    // A fetch that fails, or hangs past a few seconds, gets no note.
    const ok = (await pullFetch(onRefresh)) !== false;
    // A quick fetch still shows the disc turning for a moment, so the pull reads as having done something.
    // (Not with REFRESH_LOOK 'new': the spinner turns exactly as long as the fetch, as the phone's own does.)
    const left = REFRESH_NEW ? 0 : PULL_MIN_SPIN - (Date.now() - began);
    if (left > 0) await new Promise<void>((resolve) => setTimeout(resolve, left));
    busy.current = false;
    if (Platform.OS !== 'web') runOnUI(finishRef.current)();
    else gap.value = withSpring(0, PULL_RETURN, (done) => { if (done) disc.rest(); });
    // The note says it worked, so it only shows when it did. It comes in once
    // the page is most of the way back and the disc has gone, not on top of it.
    // REFRESH_LOOK 'new' has none: the page's new rows are the answer.
    if (!ok || REFRESH_NEW) return;
    updated.setValue(0);
    Animated.sequence([
      Animated.delay(180),
      // Settles in without a wobble (Oct 20 sweep: calm, like the rest of the app since Oct 4's "smoother").
      Animated.spring(updated, { toValue: 1, useNativeDriver: true, damping: 36, stiffness: 320, overshootClamping: true }),
      Animated.delay(900),
      Animated.timing(updated, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [onRefresh, updated, gap, disc]);
  refreshNowRef.current = refreshNow;

  // The phone's own pull (REFRESH_LOOK 'new'): its spinner turns for exactly as long as the fetch, and a fetch that
  // hangs past a few seconds lets it go (pullFetch). One at a time. A bled page (bleedTop) keeps it below the clock.
  const [nativeSpinning, setNativeSpinning] = useState(false);
  const refreshWork = useRef(onRefresh);
  refreshWork.current = onRefresh;
  const nativeRefresh = useCallback(async () => {
    const work = refreshWork.current;
    if (!work || busy.current) return;
    busy.current = true;
    setNativeSpinning(true);
    try { await pullFetch(work); } finally { busy.current = false; setNativeSpinning(false); }
  }, []);
  const nativeControl = NATIVE_PULL && onRefresh
    ? <RefreshControl refreshing={nativeSpinning} onRefresh={() => { void nativeRefresh(); }} tintColor={colors.textFaint} colors={[colors.brand]} progressBackgroundColor={colors.surface} progressViewOffset={bled ? insets.top : slim ? topH : float ? fadeH : undefined} />
    : undefined;

  // "Top" is just under the pull-to-refresh strip: landing on the strip by a
  // tap rather than a pull would show the spinner with nothing to dismiss it.
  useEffect(() => subscribeScrollToTop((tab, instant, below = 0) => {
    if (TAB_FOR_KEY[key] !== tab && key !== tab) return;
    scroller.current?.scrollTo({ y: strip + below, animated: !instant });
    if (!instant) return;
    here.current = below;
    if (remembers) scrollMemory.set(key, below);
  }), [key, strip, remembers]);

  // Under the header, over the top of the page: a small note once a pull has fetched.
  const updatedNote = onRefresh && !REFRESH_NEW ? (
    <Animated.View pointerEvents="none" style={[styles.updated, underBar, noteBelow || slim ? { top: 8 + noteBelow + (slim ? topH : 0) } : null, { opacity: updated, transform: [{ translateY: updated.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }, { scale: updated.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
      <Ionicons name="checkmark-circle" size={14} color={colors.brand} />
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.updatedText}>Updated</Text>
    </Animated.View>
  ) : null;

  const showRail = Boolean(rail) && isDesktop;
  // Centred column, like Instagram's 935px container.
  const columnWidth = showRail ? LAYOUT.feedColumn : column ?? LAYOUT.soloColumn;
  const containerWidth = showRail ? columnWidth + LAYOUT.rail + spacing.xxl : columnWidth;

  // On a computer the page sits in a centred column. A page that does not
  // scroll (the map) fills the column's height; before, the column was only
  // as tall as its content, and a map that fills its space had none, so it
  // drew nothing at all.
  const constrain = (node: ReactNode, fill = false) =>
    isPhone ? node : <View style={[styles.constrain, fill && styles.flex, { maxWidth: containerWidth }]}>{node}</View>;

  const titleProps: { numberOfLines?: number; maxFontSizeMultiplier?: number; adjustsFontSizeToFit?: boolean; minimumFontScale?: number } = titleLines
    ? { numberOfLines: titleLines, maxFontSizeMultiplier: TextScale.TITLE }
    : onBack ? { maxFontSizeMultiplier: TextScale.TITLE } : oneLine(TextScale.TITLE);
  const titleText = (
    <Text
      ref={titleEl}
      // Read out as the page's heading, on a phone and in a browser: the first thing a screen reader looks for on a page.
      accessibilityRole="header"
      // A browser this narrow (a phone at 200% zoom, under ~260 CSS px) has no way to shrink the title to one line, and
      // broke "Community" mid-word: the title steps down there, and a step further under 200. Wider windows unchanged.
      style={[compactTitle || !isPhone ? styles.titleCompact : styles.title, titleSmall ? styles.titleCapped : null, titleTight ? styles.titleCompact : null,
        Platform.OS === 'web' && windowWidth < 260 ? (windowWidth < 200 || titleSmall ? styles.titleCapped : styles.titleCompact)
          // A tab's title beside its three buttons on the smallest phones (320 wide): the bell sat over "Community".
          : Platform.OS === 'web' && windowWidth < 350 && !onBack && right ? styles.titleCompact : null,
        webOneLine ? TITLE_ONE_LINE : null, titleSqueeze < 1 ? { transform: [{ scale: titleSqueeze }], transformOrigin: 'left center' } : null]}
      // A tab's short fixed title (no way back): one line that shrinks a little rather than breaking a
      // word ("Communit / y") at a large phone text size. A pushed page's title (a way back, often from
      // data) wraps at word boundaries as before, capped; a page that asks for lines (titleLines) keeps them.
      {...titleProps}
      onLayout={titleLines ? (e) => {
        const now = titleNow.current;
        if (!now.title) return;
        const w = Math.round(e.nativeEvent.layout.width);
        // Stepped down: only a new width (a turned phone, a wider window) measures it again.
        if (now.small) { if (now.fit && w !== now.fit.w) setTitleFit(null); return; }
        const size = (compactTitle || !isPhone ? styles.titleCompact : styles.title).fontSize ?? 22;
        const wraps = e.nativeEvent.layout.height > size * 1.8;
        const t = now.title;
        setTitleFit((prev) => (prev && prev.title === t && prev.w === w && prev.wraps === wraps ? prev : { title: t, w, wraps }));
      } : Platform.OS === 'web' && !onBack ? (e) => {
        const now = tightNow.current;
        if (!now.title) return;
        const w = Math.round(e.nativeEvent.layout.width);
        // Stepped down: only a new width (a turned phone, a wider window) measures it again.
        if (now.tight) { if (w !== now.tight.w) setWebTight(null); return; }
        // (Under 260 it is stepped down already, above.)
        if (now.narrow) return;
        if (e.nativeEvent.layout.height > now.size * 1.8) { const t = now.title; setWebTight({ title: t, w }); }
      } : undefined}
    >{title}</Text>
  );

  const header =
    title || onBack ? (
      constrain(
        <View style={[styles.header, !isPhone && styles.headerWide, headerBelow !== undefined ? { paddingBottom: headerBelow } : null]}>
          {onBack ? (
            <Press reach={false}
              onPress={backOnce(onBack)}
              // Dims the moment it is touched (Oct 11, owner: "the back button in top left corner" felt slow):
              // the answer comes before the page under it is ready, the way iPhone's own back button does, and it eases back (Press).
              style={[styles.back, BACK_WEB]}
              hitSlop={BACK_SLOP}
              accessibilityRole="button"
              accessibilityLabel={closes ? 'Close' : 'Go back'}
            >
              {themeFade ? (
                <View>
                  <Ionicons name={closes ? 'close' : 'chevron-back'} size={22} color={colors.text} />
                  <FadeSpot store={themeFade} render={(layers) => layers.map((layer) => <ChevronCopy key={layer.key} closes={closes} op={layer.op} color={themes[layer.theme].text} />)} />
                </View>
              ) : <Ionicons name={closes ? 'close' : 'chevron-back'} size={22} color={colors.text} />}
            </Press>
          ) : null}
          <View style={styles.headerText}>
            {/* Measured at the usual size: more than one line there, and it steps down, staying down for this
                title at this width (stepped down, it is not measured again unless the width changes). */}
            {themeFade ? (
              <View>
                {titleText}
                {title ? <FadeSpot store={themeFade} render={(layers) => layers.map((layer) => {
                  const sheet = remapFor(layer.theme, styleDefinitions);
                  return (
                    <FadeText
                      key={layer.key}
                      op={layer.op}
                      testID="theme-fade-title"
                      style={compactTitle || !isPhone || titleTight ? sheet.titleCompact : sheet.title}
                      extra={titleSmall ? sheet.titleCapped : undefined}
                      text={title}
                      numberOfLines={titleProps.numberOfLines}
                      maxFontSizeMultiplier={titleProps.maxFontSizeMultiplier}
                      fit={titleProps.adjustsFontSizeToFit}
                    />
                  );
                })} /> : null}
              </View>
            ) : titleText}
            {subtitle ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>,
      )
    ) : null;

  // ---- The slim top (topBarLook 'slim'), over the page. ----
  // A page's name shrinks into its pill; a page with a row of its own (Discover) lets the title go with the page.
  const named = !topBelow;
  const titleSize = (compactTitle || titleTight ? styles.titleCompact : styles.title).fontSize ?? 30;
  const titleScale = SLIM_NAME_SIZE / titleSize;
  const titleW = titleBox?.w ?? 0;
  const pillW = Math.round(titleW * titleScale + 2 * SLIM_NAME_PAD);
  const titleMorph = useAnimatedStyle(() => {
    const v = slimP.value;
    if (!named) return { opacity: clamp01(1 - v / 0.62), transform: [{ translateY: -COLLAPSE * v }] };
    const g = ease(v);
    const k = 1 + (titleScale - 1) * g;
    // Scaled about its middle: its left edge is put where the pill's words start.
    return { transform: [{ translateX: SLIM_NAME_PAD * g - (titleW / 2) * (1 - k) }, { translateY: -titleDrop * g }, { scale: k }] };
  });
  // The line under the name (Profile's @handle) is gone early and rises only half as fast, so it never runs into the
  // name as that shrinks (Dec 14 check: at .3 it had reached the bottom of "Profile").
  const subtitleMorph = useAnimatedStyle(() => ({ opacity: 1 - ease(slimP.value / 0.2), transform: [{ translateY: -COLLAPSE * 0.5 * slimP.value }] }));
  // The pill answers a tap (back to the top) once it is there.
  const [slimmed, setSlimmed] = useState(false);
  useAnimatedReaction(() => slim && slimP.value > 0.6, (now, was) => { if (now !== was) runOnJS(setSlimmed)(now); }, [slim]);
  const slimRow = React.useMemo(() => ({ p: slimP, rowMid, rightW, height: topH, belowY }), [slimP, rowMid, rightW, topH, belowY]);
  useWebSettle(() => (slim && scroll ? webNode(scroller.current) : null), slim && scroll, strip);
  const slimLayer = slim ? (
    <View pointerEvents="box-none" style={styles.slimLayer}>
      <SlimBackdrop p={slimP} cover={slimCover} rowMid={rowMid} height={topH} />
      {named && titleW > 0 ? <PillGlass p={slimP} left={spacing.lg} top={rowMid - ROUND / 2} width={pillW} /> : null}
      <SlimRowContext.Provider value={slimRow}>
        <View pointerEvents="box-none" style={{ paddingTop: insets.top }} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0) setTopH(h); }}>
          <View pointerEvents="box-none" style={[styles.header, headerBelow !== undefined ? { paddingBottom: headerBelow } : null]}>
            {/* (The words answer a touch as today's do: a drag that starts on them is not the page's.) */}
            <View pointerEvents="box-none" style={styles.headerText} onLayout={(e) => { const y = Math.round(e.nativeEvent.layout.y * 2) / 2; if (y !== textY) setTextY(y); }}>
              <Reanimated.View style={[styles.slimTitle, titleMorph]} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setTitleBox((was) => (was && was.w === w && was.h === h ? was : { w, h })); }}>{titleText}</Reanimated.View>
              {subtitle ? <Reanimated.Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.subtitle, subtitleMorph]}>{subtitle}</Reanimated.Text> : null}
            </View>
            {slimRowHold ? <TodayRowHold /> : null}
          </View>
          {topBelow ? <View pointerEvents="box-none" onLayout={(e) => { const y = Math.round(e.nativeEvent.layout.y); if (y !== belowY) setBelowY(y); }}>{topBelow}</View> : null}
        </View>
        {topOver}
      </SlimRowContext.Provider>
      {named && slimmed && title ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}, back to the top`} onPress={() => requestScrollToTop(TAB_FOR_KEY[key] ?? key)} style={[styles.slimPillTap, { top: rowMid - ROUND / 2, width: pillW }]} />
      ) : null}
      {right ? (
        <View pointerEvents="box-none" style={[styles.slimRight, { top: rowMid - ROUND / 2 }]} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== rightW) setRightW(w); }}>{right}</View>
      ) : null}
    </View>
  ) : null;

  // ---- The floating top (topFade '7'), over the page. ----
  // The title moves up with the page, 1:1 (never down: a pull leaves it where it is, the spinner showing under it), and
  // the frost slides in over it; the buttons never move. Going in under the clock it fades as well (plain words: there is
  // no glass in it), so it dissolves into the frost rather than sitting there as a big blurred word.
  const floatTitleMove = useAnimatedStyle(() => {
    const y = Math.max(0, floatPageY.value);
    return { opacity: 1 - clamp01((y - FLOAT_TITLE_FADE[0]) / (FLOAT_TITLE_FADE[1] - FLOAT_TITLE_FADE[0])), transform: [{ translateY: -Math.min(y, fadeH + 80) }] };
  });
  const floatRow = React.useMemo<FloatRow>(() => ({ rowMid, rightW, belowY, status: insets.top }), [rowMid, rightW, belowY, insets.top]);
  const floatLayer = float ? (
    <>
      {/* The title, its line under it (Profile's @handle) and the room of a row of the page's own (fadeRow): part of the
          page, so it takes no touch; a screen reader still reads the title. */}
      <Reanimated.View ref={topEl as never} testID="float-title" pointerEvents="none" style={[styles.slimLayer, floatTitleMove]} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== fadeH) setFadeH(h); }}>
        <View style={{ paddingTop: insets.top }}>
          <View style={[styles.header, headerBelow !== undefined ? { paddingBottom: headerBelow } : null]}>
            {/* At the row's top, not the middle of a row held taller than it (slimRowHold): the buttons are centred on the
                title from there (rowMid), and on a 320 wide phone its smaller title sat 7 lower than them. */}
            <View style={[styles.headerText, styles.headerTextTop]}>
              <View ref={titleBoxEl as never} style={styles.slimTitle} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setTitleBox((was) => (was && was.w === w && was.h === h ? was : { w, h })); }}>{titleText}</View>
              {subtitle ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            {/* Where the buttons are (they float over this, in their rounds), so a long title keeps clear of them; and
                today's height of the row where today's buttons made it taller than the title (slimRowHold). */}
            <View style={{ width: rightW, alignItems: 'flex-end' }}>{slimRowHold ? <TodayRowHold /> : null}</View>
          </View>
          {fadeRow ? <View onLayout={(e) => { const y = Math.round(e.nativeEvent.layout.y); if (y !== belowY) setBelowY(y); }}>{fadeRow}</View> : null}
        </View>
      </Reanimated.View>
      <FloatFrost status={insets.top} lineBottom={rowMid + ROUND / 2} titleTop={insets.top + HEADER_TOP} y={floatPageY} />
      {floatOver ? <FloatRowContext.Provider value={floatRow}>{floatOver}</FloatRowContext.Provider> : null}
      {right ? (
        <View pointerEvents="box-none" style={[styles.slimRight, { top: rowMid - ROUND / 2 }]} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== rightW) setRightW(w); }}>{right}</View>
      ) : null}
    </>
  ) : null;

  const main = (
    <View style={[padded && styles.padded, { paddingBottom: (scroll && !fill ? spacing.xxxl : 0) + room, flex: showRail || !scroll ? 1 : undefined, flexGrow: fill ? 1 : undefined }]}>
      {children}
    </View>
  );

  const body = (unconstrained ? (node: ReactNode) => node : constrain)(
    showRail ? (
      <View style={styles.withRail}>
        <View style={[styles.column, { maxWidth: columnWidth }]}>{main}</View>
        <View style={[styles.rail, { width: LAYOUT.rail }]}>{rail}</View>
      </View>
    ) : (
      main
    ),
    !scroll || fill,
  );

  // The browser's pull: the disc in the gap it opens. Under a title row that stands above the page it is drawn with the
  // page, so it starts below the title and never turns beside it; under a floating top it is laid over everything.
  const webDisc = onRefresh && Platform.OS === 'web' ? (
    <Reanimated.View pointerEvents="none" style={[styles.webRefresh, underBar, slim ? { top: topH + 10 } : fade ? { top: fadeH + 10 } : null, webDiscStyle]}>
      {/* REFRESH_LOOK 'new': a plain small spinner in the ring's place (a browser has no pull of its own). */}
      {WEB_PLAIN_PULL ? (webPullOpen ? <ActivityIndicator size="small" color={colors.textFaint} /> : null)
        : discIn ? <PullDisc gap={gap} disc={disc} line={WEB_PULL_LINE} /> : null}
    </Reanimated.View>
  ) : null;

  return (
    <KeyboardScrollContext.Provider value={scroll ? reveal : null}>
    <PageWashContext.Provider value={wash && scroll && Platform.OS === 'web' ? washFrame : null}>
    <SlimTopContext.Provider value={slimCtx}>
    <TopFadeContext.Provider value={fade ? fadeH : 0}>
    <FloatTopContext.Provider value={floatCtx}>
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: bled || slim || fade ? 0 : isPhone ? insets.top : wideNative ? Math.max(insets.top, spacing.sm) : spacing.sm }]}
      // A scrolling page moves the box itself; a fixed page lifts everything.
      behavior={Platform.OS === 'ios' && !scroll ? 'padding' : undefined}
      // A page whose sections scroll themselves (scrollsInside) has them clear the keys, the way a scrolling page does.
      enabled={Platform.OS === 'ios' && !scroll && !scrollsInside}
      onLayout={(e) => { avoiderFrame.current = e.nativeEvent.layout; }}
    >
      {wash ? <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, washStyle]}><Wash height={PAGE_WASH.height} strength={PAGE_WASH.strength} /></Reanimated.View> : null}
      {topGlow ? (
        <Reanimated.View pointerEvents="none" style={[styles.topGlow, { height: insets.top + HEADER_ROOM + topGlow + GLOW_BELOW }, glowStyle]}>
          <View style={[styles.topGlowIn, isPhone ? null : { maxWidth: containerWidth }]}><CourtGlow bleed={0} above={0} below={0} /></View>
        </Reanimated.View>
      ) : null}
      {themeFade ? <FadeSpot store={themeFade} render={(layers) => layers.map((layer) => <PageCopy key={layer.key} op={layer.op} theme={layer.theme} washStyle={wash ? washStyle : null} />)} /> : null}
      {slim || fade ? null : headerWrapper ? headerWrapper(header) : header}
      {scroll ? (
        <View
          style={styles.flex}
          ref={Platform.OS === 'web' ? (node) => { washFrame.current.node = node; } : undefined}
          onLayout={Platform.OS === 'web' ? (e) => { washFrame.current.y = e.nativeEvent.layout.y; } : undefined}
        >
        <Reanimated.ScrollView
          ref={(node: unknown) => { list(node as never); listRef?.(node as never); scroller.current = node as unknown as ScrollView | null; if (scrollRef) scrollRef.current = node as unknown as ScrollView | null; }}
          style={[styles.flex, onRefresh && Platform.OS === 'web' ? webPageStyle : null]}
          // (The slim top: room enough to scroll its whole change even on a short page.)
          contentContainerStyle={[styles.scrollContent, verticalOnlyTouch, slim && viewH > 0 ? { minHeight: viewH + strip + COLLAPSE } : strip > 0 && viewH > 0 ? { minHeight: viewH + strip } : null]}
          onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== viewH) setViewH(h); }}
          scrollEnabled={!swiping}
          directionalLockEnabled
          keyboardShouldPersistTaps="handled"
          // Keeps whatever box you are typing in above the keyboard (on Android, the keyboard's room at the end does).
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          // Android has no keyboard that follows the finger down: a drag on the page puts it away.
          keyboardDismissMode={Platform.OS === 'android' ? 'on-drag' : 'interactive'}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          // A fling up the page stops exactly at its top, never coasting on
          // into the pull strip; below that the page scrolls freely.
          // (The slim top: a page let go part way through its change goes on to the nearer end.)
          snapToOffsets={slim && !keysUp ? [strip, strip + COLLAPSE] : strip > 0 && !keysUp ? [strip] : undefined}
          snapToStart={false}
          snapToEnd={false}
          // Set before the first paint, so there is no visible jump. Web ignores
          // this, which is what the fallback below is for.
          contentOffset={{ x: 0, y: strip + initial.current }}
          onScroll={onScrollAnimated}
          refreshControl={nativeControl}
          onContentSizeChange={(_width, height) => {
            // A box being typed in that grew, or was pushed down: kept clear of the keyboard.
            keyboardContentChanged();
            // A page that was too short to rest below the pull strip (so the
            // strip and its disc showed) settles below it once it is tall enough.
            // Never under a finger or while the gap is held.
            if (strip > 0 && !busy.current && !holding.value && !dragging.value && !gliding.value && scrollY.value < strip - 1 && viewH > 0 && height >= viewH + strip - 1) {
              scroller.current?.scrollTo({ y: strip, animated: false });
            }
            if (restored.current) return;
            // Wait until the content is tall enough to hold the position,
            // otherwise the scroll clamps to the bottom of a half-built page.
            if (height > initial.current) {
              restored.current = true;
              scroller.current?.scrollTo({ y: strip + initial.current, animated: false });
            }
          }}
        >
          {strip > 0 ? <View pointerEvents="none" style={{ height: strip }} /> : null}
          {/* The slim top's room: the page starts where it did under today's top. */}
          {slim ? <View pointerEvents="none" style={{ height: topH }} /> : null}
          {/* The faded top's room: the page starts where it did under today's top. */}
          {fade ? <View pointerEvents="none" style={{ height: fadeH }} /> : null}
          {body}
          {KEYBOARD_ROOM ? <Reanimated.View pointerEvents="none" style={keyboardRoom} /> : null}
        </Reanimated.ScrollView>
        {/* In front of the page, in the gap the pull opens: the disc, which draws round as you
            pull, closes at the line and turns while it fetches. In front, so it is never seen
            through the page or hidden by it; it only ever shows inside the gap. */}
        {strip > 0 ? (
          <Reanimated.View pointerEvents="none" style={[styles.pullRow, underBar, slim ? { top: topH } : fade ? { top: fadeH } : null, rowStyle]}>
            {discIn ? <PullDisc gap={gap} disc={disc} line={PULL_LINE} /> : null}
          </Reanimated.View>
        ) : null}
        {slim || fade ? null : webDisc}
        {updatedNote}
        {scrollEdge && !slim && !fade ? <ScrollEdge y={scrollY} top={strip} style={styles.edge} /> : null}
        </View>
      ) : (
        <View style={styles.flex}>
          {body}
          {/* Sections that scroll themselves keep the keyboard's room at their own ends (PaneScroller). */}
          {KEYBOARD_ROOM && !scrollsInside ? <Reanimated.View pointerEvents="none" style={keyboardRoom} /> : null}
          {updatedNote}
        </View>
      )}
      {slimLayer}
      {floatLayer}
      {fade && !float ? (
        <View ref={topEl as never} pointerEvents="box-none" style={styles.slimLayer} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== fadeH) setFadeH(h); }}>
          <TopFade status={insets.top} top={fadeH} />
          <View pointerEvents="box-none" style={{ paddingTop: insets.top }}>
            {headerWrapper ? headerWrapper(header) : header}
            {fadeRow}
          </View>
        </View>
      ) : null}
      {slim || fade ? webDisc : null}
    </KeyboardAvoidingView>
    </FloatTopContext.Provider>
    </TopFadeContext.Provider>
    </SlimTopContext.Provider>
    </PageWashContext.Provider>
    </KeyboardScrollContext.Provider>
  );
});

/**
 * The page itself in the court being left: its ground, with its wash where the
 * live one is (moving with it as the page scrolls), as one layer over the live
 * ground and wash, so the whole page blends straight from the old look to the
 * new with no seam where the wash ends (ThemeFade).
 */
const PageCopy = React.memo(function PageCopy({ op, theme, washStyle }: { op: SharedValue<number>; theme: FadeLayer['theme']; washStyle: object | null }) {
  const bg = themes[theme].bg;
  return (
    <FadeCopy op={op} style={[StyleSheet.absoluteFill, { backgroundColor: bg }]} testID="theme-fade-bg">
      {washStyle ? (
        <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, washStyle]}>
          <Wash theme={theme} fade={bg} height={PAGE_WASH.height} strength={PAGE_WASH.strength} />
        </Reanimated.View>
      ) : null}
    </FadeCopy>
  );
});

/** The back arrow in the court being left, over the live one (ThemeFade). */
const ChevronCopy = React.memo(function ChevronCopy({ op, color, closes }: { op: SharedValue<number>; color: string; closes: boolean }) {
  return (
    <FadeCopy op={op} style={StyleSheet.absoluteFill}>
      <Ionicons name={closes ? 'close' : 'chevron-back'} size={22} color={color} />
    </FadeCopy>
  );
});

/**
 * The header's edge (scrollEdge): none at the page's top, in full once the page has moved 8 points under it. A lone
 * hairline, nothing drawn over or under it; only a page that asks for it pays for following the scroll.
 */
function ScrollEdge({ y, top, style }: { y: SharedValue<number>; top: number; style: ViewStyle }) {
  const shown = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, (y.value - top) / 8)) }));
  return <Reanimated.View pointerEvents="none" style={[style, shown]} />;
}

/** Above a tab's title (Oct 25, owner: "a tiny tiny bit higher"): the slim top centres its row on the title's line from it. */
const HEADER_TOP = spacing.xl - 6;
/** The slim top's pill: the page's name at this size, this far in from the pill's ends. */
const SLIM_NAME_SIZE = 16.5;
const SLIM_NAME_PAD = 16;

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  // The slim top (topBarLook 'slim'): over the page, from the very top of the phone.
  slimLayer: { position: 'absolute', top: 0, left: 0, right: 0 },
  slimTitle: { alignSelf: 'flex-start' },
  slimRight: { position: 'absolute', right: spacing.lg, height: ROUND, flexDirection: 'row', alignItems: 'center', gap: ROUND_GAP },
  slimPillTap: { position: 'absolute', left: spacing.lg, height: ROUND, borderRadius: ROUND / 2 },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  pullRow: { position: 'absolute', top: 0, left: 0, right: 0, height: PULL_DISC, alignItems: 'center', justifyContent: 'center' },
  edge: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  webRefresh: { position: 'absolute', alignSelf: 'center', top: 10, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  updated: { position: 'absolute', alignSelf: 'center', top: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  updatedText: { ...typography.smallStrong, color: colors.text },
  constrain: { width: '100%', alignSelf: 'center' },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  topGlowIn: { flex: 1, width: '100%' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    // A touch higher (Oct 25, owner: "The top here should be a tiny tiny bit higher, which will also let the map be
    // bigger. And on coaching and profile tab"): 6 off the top on every big-title page, the same on each tab.
    paddingTop: HEADER_TOP,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  headerWide: { paddingTop: spacing.xxl, paddingBottom: spacing.xl },
  headerText: { flex: 1, gap: 4 },
  headerTextTop: { alignSelf: 'flex-start' },
  title: { ...typography.display, color: colors.text },
  titleCompact: { ...typography.title, color: colors.text },
  // A long name that would wrap at the usual size: a step down, the same tight tracking, held to its lines.
  titleCapped: { fontSize: 18, lineHeight: 23, letterSpacing: -0.2 },
  // Its own room set side by side, so the website's bigger tap area keeps it (BACK_WEB).
  back: { paddingRight: spacing.xs, paddingTop: spacing.xs, paddingBottom: spacing.xs },
  subtitle: { ...typography.small, color: colors.textMuted },
  padded: { paddingHorizontal: spacing.lg },
  withRail: { flexDirection: 'row', gap: spacing.xxl, alignItems: 'flex-start' },
  column: { flex: 1 },
  rail: { paddingTop: spacing.lg, paddingRight: spacing.lg },
});
