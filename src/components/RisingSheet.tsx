import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, Modal, PanResponder, Platform, Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { HeightGlide } from '@/components/ui/HeightGlide';
import { SwipeArea } from '@/features/navigation/swipePress';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { useStandsAside } from '@/lib/modalOpen';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, spacing } from '@/theme';
import { corner } from '@/theme/look';
import { useTheme } from '@/theme/ThemeProvider';
import { SHEET_CLOSE_CURVE, SHEET_CLOSE_MS, SHEET_DIM_IN_MS, SHEET_DIM_OUT_MS, SHEET_SPRING } from '@/theme/motion';

const CLOSE_EASE = Easing.bezier(...SHEET_CLOSE_CURVE);
/** How far down from its top edge a finger can take hold of it: the grabber and the title under it. */
const HOLD_ZONE = 72;
/** Let go past this far down, or this fast (points a millisecond), it closes; else it settles back (as the post menu). */
const PULL_CLOSE = 72;
const PULL_FLICK = 0.5;
/** The narrowest window it is a card on, not a sheet, and the card's own motion (DragSheet's web twin). */
const CARD_FROM_W = 700;
const CARD_IN = { duration: 240, easing: Easing.bezier(0.22, 0.61, 0.36, 1) };
const CARD_OUT = { duration: 150, easing: Easing.in(Easing.ease) };

/** On a computer these are cards in the middle of the window, as every other sheet is there. */
function useSheetIsCard(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= CARD_FROM_W && isDesktopBrowser();
}

/** The short bar at a sheet's top that says it can be pulled down; a card on a computer has none. */
export function SheetGrabber({ style }: Pick<ViewProps, 'style'>) {
  return useSheetIsCard() ? null : <View style={style} />;
}

/**
 * The one motion every small "•••" sheet shares (Oct 22 sweep, item 10): a
 * player's profile menu, a group's and a coach's menu, Messages' hold menu
 * and its Mute durations. The page behind dims in while the sheet rises from
 * the bottom on the sheet spring, and on close the sheet drops away on a quick
 * ease-in as the dim lifts — the same numbers as every other sheet
 * (theme/motion). They used to fade in where they sat.
 *
 * The Modal stays up until the sheet has left, so a close is seen, not cut.
 * When the sheet's rows change while it is open (the hold menu turning into
 * Mute's durations), its top edge glides to the new height.
 *
 * Its grabber does what it says: pulled down from its top (`pullWhole`: from anywhere on it, for a menu with nothing in it
 * that scrolls; a phone only) it follows the finger, and let go it closes or settles back.
 *
 * On a computer it is a card in the middle that fades and settles in, with no grabber (`SheetGrabber`), as DragSheet's
 * dialogs and a post's menu are there: a sheet cut off by the window's foot belongs to a phone.
 *
 * With Reduce Motion the sheet only fades. Nothing here is glass.
 */
export function RisingSheet(props: RisingSheetProps) {
  // Nothing of it is made until it first opens, then it stays (Dec 30): a page holds up to five of these, and each one,
  // shut, was still built in the tap that opened the page.
  const [opened, setOpened] = useState(props.visible);
  if (props.visible && !opened) setOpened(true);
  return opened || props.visible ? <Sheet {...props} /> : null;
}

interface RisingSheetProps {
  visible: boolean;
  /** Android's Back. */
  onClose: () => void;
  /** A tap on the dimmed page (defaults to onClose). */
  onBackdropPress?: () => void;
  /** What a screen reader calls the dimmed page. */
  closeLabel?: string;
  /** The card's own look (colour, corners, padding). */
  sheetStyle?: StyleProp<ViewStyle>;
  /** Pulled down from anywhere on it, not only from its top: nothing in it scrolls. */
  pullWhole?: boolean;
  /** It holds something half made (times picked, a reward chosen): a tapped alert doesn't put it away (lib/modalOpen). */
  stays?: boolean;
  children: React.ReactNode;
}

function Sheet({ visible, onClose, onBackdropPress, closeLabel = 'Close', sheetStyle, pullWhole = false, stays = false, children }: RisingSheetProps) {
  useTheme();
  const reduce = useReducedMotion();
  const card = useSheetIsCard();
  const [mounted, setMounted] = useState(visible);
  // Up and still: the sheet's and the dim's resting look is then said by plain styles as well
  // (AT_REST below), so an iPhone that drops the settled animation values (Reanimated keeps the
  // first frame's, off screen and clear) can never send an open sheet away on a later re-render.
  const [up, setUp] = useState(false);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  // What it showed while up, shown as it drops away (sweep Dec 15): what a tapped row changes (its own words, the rows
  // a menu opens on again) no longer changes the sheet, or glides its height, on its way out.
  const lastShown = useRef(children);
  if (visible) lastShown.current = children;
  // (A close that landed just as it was opened again leaves it up.)
  const gone = useCallback(() => { if (visibleRef.current) return; setMounted(false); setUp(false); }, []);
  const rise = useSharedValue(0);
  const dim = useSharedValue(0);
  const height = useSharedValue(Dimensions.get('window').height);
  // How far a finger has pulled it down from where it sits.
  const pull = useSharedValue(0);
  const tall = useRef(0);
  const sheetEl = useRef<unknown>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useStandsAside(visible && !stays, onClose);
  const letGo = (dy: number, vy: number) => {
    const back = () => { pull.value = withSpring(0, { ...SHEET_SPRING, overshootClamping: true }); };
    if (dy > PULL_CLOSE || (dy > 0 && vy > PULL_FLICK)) {
      closeRef.current();
      // A page that keeps it open (something still saving): back up, never left hanging half down.
      setTimeout(() => { if (visibleRef.current) back(); }, 120);
    } else back();
  };
  const whole = useRef(pullWhole);
  whole.current = pullWhole && Platform.OS !== 'web';
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => visibleRef.current && g.dy > 6 && g.dy > Math.abs(g.dx) * 1.4 && (whole.current || g.y0 - (Dimensions.get('window').height - tall.current) < HOLD_ZONE),
    onPanResponderMove: (_, g) => { pull.value = Math.max(0, g.dy); },
    onPanResponderRelease: (_, g) => { swallowClick(); letGo(g.dy, g.vy); },
    onPanResponderTerminate: () => letGo(0, 0),
  })).current;
  useEffect(() => {
    if (visible) {
      setMounted(true);
      pull.value = 0;
      dim.value = withTiming(1, { duration: SHEET_DIM_IN_MS });
      const done = (finished?: boolean) => { 'worklet'; if (finished) runOnJS(setUp)(true); };
      rise.value = reduce ? withTiming(1, { duration: SHEET_DIM_IN_MS }, done) : card ? withTiming(1, CARD_IN, done) : withSpring(1, SHEET_SPRING, done);
      return;
    }
    // Gone once it has left, and only then not at rest: the draw that starts a close keeps the plain
    // resting look (the close's own values win over it as they run), so it never blinks to the first
    // frame's look (off screen, clear) for a moment before dropping away.
    dim.value = withTiming(0, { duration: SHEET_DIM_OUT_MS });
    rise.value = withTiming(0, card ? CARD_OUT : { duration: SHEET_CLOSE_MS, easing: CLOSE_EASE }, (finished) => {
      if (finished) runOnJS(gone)();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduce, rise, dim, pull, gone]);
  // Pulled down, the page behind brightens with it.
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.value * (1 - Math.min(1, pull.value / Math.max(1, height.value))) }));
  // Phones only: Reanimated's settled-value handling is native-only, and in a browser a resting style
  // dropped on close would be written for a frame before the close animation's first.
  const atRest = up && Platform.OS !== 'web';
  const sheetMotion = useAnimatedStyle(() => (reduce
    ? { opacity: rise.value, transform: [{ translateY: pull.value }] }
    : card ? { opacity: rise.value, transform: [{ translateY: (1 - rise.value) * 10 }, { scale: 0.97 + rise.value * 0.03 }] }
    // Never above where it rests: the spring's faint settle would lift its bottom edge off the screen's.
    : { transform: [{ translateY: Math.max(0, (1 - rise.value) * (height.value + 24)) + pull.value }] }));
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}><SwipeArea on={false}>
      {/* A sheet opened from a tab presses at once: the tab's swipe press wait stops at the sheet (swipePress). */}
      <View style={[styles.page, card && styles.pageCard]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, dimStyle, atRest && DIM_AT_REST]} />
        {/* The dimmed page is its own surface beside the sheet, not around it: a
            button may not hold the sheet's buttons in a browser. */}
        <Pressable accessibilityLabel={closeLabel} onPress={onBackdropPress ?? onClose} style={StyleSheet.absoluteFill}
          // On a computer the keyboard starts on the card, not on the dimmed page (a ring round the whole window); Escape closes it.
          {...(card ? { tabIndex: -1 as const, onFocus: () => toCard(sheetEl.current) } : null)} />
        <Animated.View
          ref={sheetEl as never}
          pointerEvents={visible ? 'auto' : 'none'}
          onLayout={(e) => { height.value = e.nativeEvent.layout.height; tall.current = e.nativeEvent.layout.height; }}
          {...(card ? null : pan.panHandlers)}
          style={[styles.sheet, sheetStyle, card && styles.card, card && CARD_CORNERS(), sheetMotion, atRest && (reduce ? FADE_AT_REST : SHEET_AT_REST)]}
        >
          <HeightGlide duration={220}>{visible ? children : lastShown.current}</HeightGlide>
          {/* The grabber's own strip, for a mouse: it shows it can be held, and dragging it selects no words. */}
          {Platform.OS === 'web' && !card ? <View style={[styles.strip, HOLD]} /> : null}
        </Animated.View>
      </View>
    </SwipeArea></Modal>
  );
}

/** The focus, put on the card itself (it draws no ring): the next Tab is its first row. */
function toCard(el: unknown) {
  const box = el as HTMLElement | null;
  if (!box) return;
  box.tabIndex = -1;
  box.style.outline = 'none';
  box.focus({ preventScroll: true });
}

/** Where the sheet and the dim rest once up: placed after the animated styles, so they win at rest. */
const DIM_AT_REST = { opacity: 1 } as const;
const SHEET_AT_REST = { transform: [{ translateY: 0 }] };
const FADE_AT_REST = { opacity: 1 } as const;

/** Each look's own corner, as DragSheet's dialog. */
const CARD_CORNERS = (): ViewStyle => ({ borderRadius: corner(22), borderTopLeftRadius: corner(22), borderTopRightRadius: corner(22) });

const HOLD = { cursor: 'grab', userSelect: 'none', touchAction: 'none' } as unknown as ViewStyle;

/** A browser ends a mouse's drag with a click on whatever is under it: a row the sheet was pulled down by is not picked. */
function swallowClick() {
  if (Platform.OS !== 'web') return;
  const stop = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener('click', stop, true);
  setTimeout(() => window.removeEventListener('click', stop, true), 60);
}

const styles = StyleSheet.create({
  // Round the grabber alone: across the whole top it lay over the upper third of Invite players' ×, which took no tap there.
  strip: { position: 'absolute', top: 0, alignSelf: 'center', width: 140, height: 24 },
  page: { flex: 1, justifyContent: 'flex-end' },
  pageCard: { justifyContent: 'center' },
  card: { paddingTop: spacing.lg, paddingBottom: spacing.md, maxHeight: '80%', overflow: 'hidden', boxShadow: '0 24px 60px rgba(0,0,0,0.28), 0 4px 14px rgba(0,0,0,0.12)' },
  sheet: { maxWidth: 520, width: '100%', alignSelf: 'center' },
});
