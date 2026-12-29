import { PRESS_DIM } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useResponsive } from '@/lib/useResponsive';
import { STAGE_EASING } from '@/features/feed/commentStage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';

import { Glass } from '@/components/ui/Glass';
import { Avatar } from '@/components/ui/Avatar';
import { SpecialTint } from '@/components/SpecialTint';
import { HitGlyph } from '@/components/HitGlyph';
import { ZoneGlyph } from '@/components/session/ZoneGlyph';
import { DrawnTick } from '@/components/session/DrawnTick';
import { RECORD_ICON } from '@/features/records/records';
import { useBelowBanner } from '@/features/messages/bannerSpace';
import { goTo } from '@/features/notifications/goTo';
import { closed, onWithdraw, useToast, type ToastClosed, type ToastMessage } from '@/lib/toast';
import { colors, font, spacing, typography, buttonShape } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { TOAST_LOOK, TOAST_LOOK_FOR, type ToastLook } from '@/theme/look';
import { TOP_ALERT_NEW } from '@/features/topAlert/topAlertLook';

const SHOW_MS = 2800;
// A toast with a button ("Undo") waits longer: long enough to read it,
// realise the tap was a mistake and reach the button.
const ACTION_MS = 5000;
// With VoiceOver or TalkBack on, getting to the button takes a few swipes.
const ACTION_SCREEN_READER_MS = 10000;
// A note that has to be read (why something was refused) waits long enough
// to read two lines slowly; a tap puts it away sooner.
const LONG_MS = 9000;
const LONG_SCREEN_READER_MS = 15000;
/**
 * Where the "How was the hit?" card sits: over the page's title row, just under the clock. In a browser it starts below
 * the faint 12px box along the page's top edge (lib/barTint), which would show on its tint as a paler band.
 */
const HIT_NOTE_GAP = 2;
const HIT_NOTE_TOP_MIN = 12;
/** Past the screen's edge by at least this much, so the card slides in from out of sight. */
const OFF_MIN = 120;
/**
 * For this long from when it starts to drop in, a tap goes to what is under it: the finger was on its way there before
 * the note could be seen. ("You're in Silver Lake sunrise" came down over Back just as it was tapped, and opened the
 * group instead: the auto-tester, Dec 14.) The auto-tester finds the note by its testID and waits this out too, as a tap
 * begun just before it lands ends on the note.
 */
const LANDS_MS = 500;
/** Where a look picked in theme/look.ts (TOAST_LOOK) waits, well out of sight, for its height before it slides in. */
const HOLD_OFF = 1000;
/** If its height never comes, it comes in anyway after this long, from the usual distance. */
const HOLD_MAX_MS = 250;
const IN = Easing.out(Easing.cubic);
const OUT = Easing.in(Easing.cubic);
/** After a flick it keeps the finger's speed and slows to a stop out of sight, never pausing to gather speed again. */
const FLUNG = Easing.out(Easing.quad);
/** One still showing when the next comes slides up out of sight this fast first: never swapped in place, never two at once. */
const MAKE_WAY_MS = 180;

/**
 * The note that appears at the top when something goes through — a post,
 * a follow, a save. Drawn the way the phone draws its own (Silent Mode,
 * AirPods): a small glass capsule, centred, as wide as its words, a plain
 * glyph beside them. Eases down, settles, lifts away on its own or with a
 * flick up. Tap it to open what it is about. Some carry a button on the
 * right ("Undo") that takes back what was just done. A long one (why
 * something was refused) wraps instead of being cut, and stays until read.
 */
export function Toast() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const incoming = useToast();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastRef = useRef<ToastMessage | null>(null);
  toastRef.current = toast;
  const y = useSharedValue(-24);
  const shown = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screenReader = useRef(false);
  // The toast up now, until it says how it closed (once): a toast that asks
  // something is only counted as asked once it has been seen.
  const live = useRef<ToastMessage | null>(null);
  const shownAt = useRef(0);
  // Which toast has come to rest (its id), and takes taps from then on (LANDS_MS).
  const [landed, setLanded] = useState<number | null>(null);
  // How wide the toasts' lane is. Wider than the banner's widest (a computer's window, an iPad), the banner sits in the
  // middle of it rather than at its left edge, where on a computer it covered a page's back arrow (Dec 15 sweep). A
  // phone's lane is narrower, and the banner still reaches a little past it on each side, as it always has. Every toast's
  // lane says its width (a browser watches only the view that first said so, so the open-to-hit note says it too). Until
  // it has (the first toast's first frames), the layout says: a phone's is the window less its margins; one with a
  // sidebar (a computer, an iPad) is always wider than the banner.
  const [lane, setLane] = useState(0);
  const measureLane = (e: LayoutChangeEvent) => setLane(Math.round(e.nativeEvent.layout.width));
  const { isPhone, width: windowWidth } = useResponsive();
  const bannerCentred = (lane || (isPhone ? windowWidth - 2 * spacing.lg : Infinity)) + 2 * spacing.sm > BANNER_MAX;
  const settle = (how: ToastClosed) => {
    const was = live.current;
    live.current = null;
    if (was) closed(was.id);
    was?.onClosed?.(how, Date.now() - shownAt.current);
  };
  // A message banner on the same strip: the toast sits just under it, never hidden behind it.
  const below = useBelowBanner(spacing.xs);
  const underBanner = useSharedValue(below);
  useEffect(() => { underBanner.value = withTiming(below, { duration: 260, easing: IN }); }, [below, underBanner]);

  // Only the phone is asked: a browser cannot tell, and always answers yes.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => { screenReader.current = on; });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', (on: boolean) => { screenReader.current = on; });
    return () => sub.remove();
  }, []);

  // How far a toast travels to be out of sight: it slides all the way off the top edge rather than
  // fading, as glass must never sit under a fade (Oct 17: the iPhone drew it see-through; Oct 21: the
  // plain toast too, "Your hit is up" with the Community title showing through it).
  const away = useSharedValue(OFF_MIN);
  // A look picked in theme/look.ts can be taller than today's capsule (the banner's words are never
  // cut, and grow with the phone's Text Size): it waits out of sight until its height is known, so it
  // slides in, and later away, from fully above the top edge, never with its foot showing. Which
  // toast is waiting (its id), and the fallback that brings it in if its height never comes.
  const waiting = useRef<number | null>(null);
  const holdMax = useRef<ReturnType<typeof setTimeout> | null>(null);
  // How tall the one showing was laid out (0 until it says), and the next one, waiting for it to make way.
  const tall = useRef(0);
  const pending = useRef<ToastMessage | null>(null);
  const lands = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimers = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (holdMax.current) { clearTimeout(holdMax.current); holdMax.current = null; }
    if (lands.current) { clearTimeout(lands.current); lands.current = null; }
  };
  // Far enough up to be out of sight, clear of a message banner as it is now: its height once known.
  const outOfSight = () => insets.top + below + (tall.current ? Math.max(OFF_MIN, Math.ceil(tall.current) + 24) : OFF_MIN);
  const arrive = () => {
    waiting.current = null;
    if (holdMax.current) { clearTimeout(holdMax.current); holdMax.current = null; }
    y.value = -away.value;
    // The question about a hit is a bigger card: a touch longer on the way in.
    y.value = withTiming(0, { duration: toastRef.current?.look ? 380 : 320, easing: IN });
    shown.value = withTiming(1, { duration: 260, easing: IN });
  };
  // Its height, when laid out (again when it changes): the way out is as far as it is tall, never less than OFF_MIN.
  const measured = (height: number) => {
    tall.current = height;
    away.value = outOfSight();
    if (waiting.current !== null && waiting.current === toastRef.current?.id) arrive();
  };
  const hide = (how: ToastClosed = 'timeout') => {
    settle(how);
    pending.current = null;
    if (timer.current) clearTimeout(timer.current);
    // Put away before it came in (still out of sight, waiting for its height): just gone.
    if (waiting.current !== null) {
      waiting.current = null;
      if (holdMax.current) { clearTimeout(holdMax.current); holdMax.current = null; }
      setToast(null);
      return;
    }
    const note = !!toastRef.current?.look;
    // Clear of a message banner as it is now, which may have come down since it arrived.
    away.value = outOfSight();
    const flung = how === 'flick';
    const ms = flung ? 220 : note ? 240 : 220;
    y.value = withTiming(-away.value, { duration: ms, easing: flung ? FLUNG : OUT });
    shown.value = withTiming(0, { duration: ms, easing: OUT }, (done) => { if (done) runOnJS(setToast)(null); });
  };

  // The next one, once the one before has slid out of sight.
  const makeWayDone = () => {
    const next = pending.current;
    pending.current = null;
    if (next && live.current?.id === next.id) present(next);
  };
  const present = (incoming: ToastMessage) => {
    clearTimers();
    tall.current = 0;
    setToast(incoming);
    const note = !!incoming.look;
    // From above the clock: far enough to start out of sight (and clear of a message banner it sits under).
    away.value = insets.top + OFF_MIN + below;
    waiting.current = null;
    y.value = -away.value;
    shown.value = 0;
    if (note || lookOf(incoming) !== 'now') {
      // A picked look: held well out of sight until it is laid out (measured), then it slides in the same way.
      waiting.current = incoming.id;
      y.value = -(away.value + HOLD_OFF);
      holdMax.current = setTimeout(() => { if (waiting.current === incoming.id) arrive(); }, HOLD_MAX_MS);
    } else {
      y.value = withTiming(0, { duration: 320, easing: IN });
      shown.value = withTiming(1, { duration: 260, easing: IN });
    }
    lands.current = setTimeout(() => setLanded(incoming.id), LANDS_MS);
    const reader = screenReader.current;
    // VoiceOver doesn't read a toast that slides in, so one that says why
    // something was refused is spoken on an iPhone (TalkBack reads it by itself).
    if (incoming.long && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(incoming.body ? `${incoming.title}. ${incoming.body}` : incoming.title);
    timer.current = setTimeout(() => hide('timeout'), incoming.holdMs ?? (incoming.long ? (reader ? LONG_SCREEN_READER_MS : LONG_MS) : incoming.action ? (reader ? ACTION_SCREEN_READER_MS : ACTION_MS) : SHOW_MS));
  };

  useEffect(() => {
    if (!incoming) return;
    // Still up when the next one comes: it may not have been seen.
    if (live.current && live.current.id !== incoming.id) settle('replaced');
    live.current = incoming;
    shownAt.current = Date.now();
    // One on show (in, or on its way out) slides up out of sight first, then this one comes in: swapped
    // in place it would cut from one to the other, the new one jumping in from where the old one stood.
    if (toastRef.current && waiting.current === null) {
      clearTimers();
      setLanded(null);
      pending.current = incoming;
      away.value = outOfSight();
      y.value = withTiming(-away.value, { duration: MAKE_WAY_MS, easing: OUT }, (done) => { if (done) runOnJS(makeWayDone)(); });
      // Taken over from a lift-away already under way, whose end would otherwise clear it before this one comes.
      shown.value = withTiming(0, { duration: MAKE_WAY_MS, easing: OUT });
      return;
    }
    pending.current = null;
    present(incoming);
  }, [incoming]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => clearTimers(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Taken back by whoever put it up, if it is still the one showing.
  const hideRef = useRef(hide);
  hideRef.current = hide;
  useEffect(() => onWithdraw((id) => { if (live.current?.id === id) hideRef.current('withdrawn'); }), []);

  // A flick up sends it away early; a drag down just resists.
  const flick = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .onUpdate((e) => { y.value = e.translationY < 0 ? e.translationY : e.translationY * 0.15; })
    .onEnd((e) => {
      if (e.translationY < -16 || e.velocityY < -400) runOnJS(hide)('flick');
      else y.value = withTiming(0, { duration: 200, easing: IN });
    });

  // Every toast is glass: it comes and goes by moving only, never by fading (no opacity on any
  // parent of a Glass, Oct 17). It slides in from the top edge and back out, growing from 97% on
  // the way; with TOP_ALERT_LOOK 'new' (features/topAlert) it only slides, at its full size.
  const slide = useAnimatedStyle(() => ({
    transform: TOP_ALERT_NEW
      ? [{ translateY: y.value + underBanner.value }]
      : [{ translateY: y.value + underBanner.value }, { scale: 0.97 + shown.value * 0.03 }],
  }));

  if (!toast) return null;
  const taps = landed === toast.id ? 'box-none' : 'none';
  if (toast.look) {
    // Over the page's title row itself.
    const place = { top: Math.max(insets.top + HIT_NOTE_GAP, HIT_NOTE_TOP_MIN) };
    const note = (
      <GestureDetector gesture={flick}>
        <Animated.View testID="note" pointerEvents={taps} onLayout={measureLane} style={[styles.wrap, place, slide]}>
          <HitNote key={toast.id} toast={toast} hide={hide} onHeight={measured} centred={bannerCentred} />
        </Animated.View>
      </GestureDetector>
    );
    if (Platform.OS === 'ios') {
      return (
        <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
          <GestureHandlerRootView pointerEvents="box-none" style={StyleSheet.absoluteFill}>{note}</GestureHandlerRootView>
        </FullWindowOverlay>
      );
    }
    return note;
  }
  const icon = toast.icon ?? 'checkmark';
  const action = toast.action;
  const open = () => {
    // A note with nowhere to go is put away by a tap, once read: a long one, and any with no button in it, a short one
    // too, so a tap meant for Back or a page's header under it ("Copied", "Unblocked") is never just swallowed until it
    // times out (Dec 15 sweep). One with Undo stays for its button.
    if (!toast.href) { if (toast.long || (!toast.action && !toast.secondary)) hide('tap'); return; }
    hide('tap');
    goTo(toast.href);
  };
  // A look picked in theme/look.ts (TOAST_LOOK), on the notes that wear it; today's capsule otherwise.
  const look = lookOf(toast);
  const card = (
    <GestureDetector gesture={flick}>
      <Animated.View testID="note" pointerEvents={taps} onLayout={measureLane} style={[styles.wrap, { top: insets.top + spacing.xs }, slide]}>
        {/* One per toast (key), so each is laid out afresh and says its height (measured) before it comes in. */}
        {look === 'banner' ? <Banner key={toast.id} toast={toast} open={open} hide={hide} onHeight={measured} centred={bannerCentred} />
          : look === 'line' ? <Line key={toast.id} toast={toast} open={open} hide={hide} onHeight={measured} /> : (
        <View style={styles.shadow}>
          <Glass behind radius={22} style={[styles.card, styles.solid]}>
            <View style={styles.row}>
              <Pressable
                accessibilityRole={toast.href ? 'link' : 'text'}
                accessibilityLiveRegion="polite"
                accessibilityLabel={toast.body ? `${toast.title}. ${toast.body}` : toast.title}
                onPress={open}
                style={[styles.info, action && styles.infoBeforeAction]}
              >
                {/* 'hit' is the app's own hit mark, as on the map and the hit cards; a session's marks sit in a brand disc. */}
                {toast.glyph ? <Disc glyph={toast.glyph} token={toast.id} /> : icon === 'hit'
                  ? <HitGlyph size={17} color={colors.text} />
                  : <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={16} color={colors.text} />}
                <View style={styles.words}>
                  {/* Cut to one line only when it is a quick note; one that has to be read wraps. */}
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title} numberOfLines={toast.long ? 3 : 1}>{toast.title}</Text>
                  {/* Beside a number and a button (the Logged note) the words have little room on a narrow phone: they wrap to a second line rather than being cut. */}
                  {toast.body ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.body} numberOfLines={toast.long ? 4 : toast.stat ? 2 : 1}>{toast.body}</Text> : null}
                </View>
              </Pressable>
              <Trailing toast={toast} hide={hide} />
            </View>
          </Glass>
        </View>
        )}
      </Animated.View>
    </GestureDetector>
  );
  if (Platform.OS === 'ios') {
    // iOS draws the pages that slide up over the app (Create, comments, Send to, a post's menu)
    // in a layer of its own, above the app's, so a toast drawn in the app's layer sat under them:
    // why a post was refused, hidden behind Create; Block after a report, under the comments'
    // dim. It goes on the window's own overlay instead, as the message banner does, there only
    // while it is up and letting every touch around it through. Gestures need a root of their own
    // there. Not a dialog: VoiceOver can still reach the page under it.
    return (
      <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
        <GestureHandlerRootView pointerEvents="box-none" style={StyleSheet.absoluteFill}>{card}</GestureHandlerRootView>
      </FullWindowOverlay>
    );
  }
  return card;
}

/** How this note is drawn: a look picked in theme/look.ts (TOAST_LOOK) on the notes it is for (TOAST_LOOK_FOR), today's capsule otherwise. */
function lookOf(toast: ToastMessage): ToastLook {
  const picked = TOAST_LOOK as ToastLook;
  if (picked === 'now') return 'now';
  if (TOAST_LOOK_FOR !== 'all' && toast.about !== TOAST_LOOK_FOR) return 'now';
  // Not one-line notes, so they keep today's: one with a number or a session's mark (Logged, Tennis
  // detected), and a long one that has to be read (why a post was refused), which as one centred
  // line would be a paragraph of several centred lines.
  if (picked === 'line' && (toast.stat || toast.glyph || toast.long)) return 'now';
  return picked;
}

type LookProps = { toast: ToastMessage; open: () => void; hide: (how?: ToastClosed) => void; onHeight: (height: number) => void };

/** The banner's widest. */
const BANNER_MAX = 440;

/**
 * Look A ('banner'): drawn as the iPhone draws a notification. A wide rounded
 * rectangle, not a capsule; the note's own mark in a soft brand-tinted disc
 * where the phone puts the app's icon (Dec 14, the picture he said yes to:
 * a link for "Link copied", a bookmark for "Saved"; a session's own mark in
 * its brand disc, if it has one); the title in semibold and the words under it
 * in regular, on as many lines as they need, never cut (it slides from as far
 * up as it is tall). The page's own solid surface with a hairline edge and a
 * small neutral shadow: no glass, no glow.
 */
function Banner({ toast, open, hide, onHeight, centred = false }: LookProps & { centred?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.bannerShadow, centred && styles.bannerCentred]} onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      <View style={styles.banner}>
        <Pressable
          accessibilityRole={toast.href ? 'link' : 'text'}
          accessibilityLiveRegion="polite"
          accessibilityLabel={toast.body ? `${toast.title}. ${toast.body}` : toast.title}
          onPress={open}
          style={[styles.bannerInfo, toast.action && styles.infoBeforeAction]}
        >
          {toast.glyph ? <Disc glyph={toast.glyph} token={toast.id} /> : (
            <View style={styles.mark}>
              {toast.icon === 'hit'
                ? <HitGlyph size={15} color={colors.brand} />
                : <Ionicons name={inDisc(toast.icon ?? 'checkmark')} size={15} color={colors.brand} />}
            </View>
          )}
          <View style={styles.bannerWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.bannerTitle}>{toast.title}</Text>
            {toast.body ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.bannerBody}>{toast.body}</Text> : null}
          </View>
        </Pressable>
        <Trailing toast={toast} hide={hide} />
      </View>
    </View>
  );
}

/** In a round disc, a glyph drawn in its own circle ("checkmark-circle-outline") loses that circle: never a ring in a ring. */
function inDisc(icon: string): keyof typeof Ionicons.glyphMap {
  const bare = icon.replace(/-circle(-outline)?$/, '$1');
  return (bare in Ionicons.glyphMap ? bare : icon) as keyof typeof Ionicons.glyphMap;
}

/**
 * Look B ('line'): one short line, centred, as Instagram's quick notes. No
 * icon; the words said short (`line`: "Up to hit till 10pm · friends can see
 * you"), or the title then the words for a note with no short version. Dark
 * with light words on every court: the page's ink on a light one, a raised
 * shade of the page on a dark one. Too long for the line, it wraps rather
 * than being cut.
 */
function Line({ toast, open, hide, onHeight }: LookProps) {
  const styles = useThemedStyles(styleDefinitions);
  const { dark } = useTheme();
  const words = toast.line ?? (toast.body ? `${toast.title} · ${toast.body}` : toast.title);
  return (
    <View style={styles.lineShadow} onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      <View style={[styles.line, dark && styles.lineOnDark]}>
        <Pressable
          accessibilityRole={toast.href ? 'link' : 'text'}
          accessibilityLiveRegion="polite"
          accessibilityLabel={toast.body ? `${toast.title}. ${toast.body}` : toast.title}
          onPress={open}
          style={[styles.lineInfo, toast.action && styles.infoBeforeAction]}
        >
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.lineWords, dark && styles.lineWordsOnDark]}>{words}</Text>
        </Pressable>
        <Trailing toast={toast} hide={hide} onLine={!dark} />
      </View>
    </View>
  );
}

/**
 * What sits to the right of the words: a number ("10 day streak") and the
 * note's buttons ("Undo"; "Keep going · Finish"). The same in every look;
 * on the one-line look ('line') the buttons take the line's own ink.
 */
function Trailing({ toast, hide, onLine = false }: { toast: ToastMessage; hide: (how?: ToastClosed) => void; onLine?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const action = toast.action;
  return (
    <>
      {toast.stat ? <Stat value={toast.stat.value} from={toast.stat.from} label={toast.stat.label} token={toast.id} /> : null}
      {/* Its own button beside the words, not part of them, so a tap on
          the words still only opens what the toast is about. A question
          with two answers has a quieter one first ("Keep going · Finish"). */}
      {action && toast.secondary ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${toast.secondary.label}: ${toast.title}`}
          hitSlop={{ top: 6, bottom: 6 }}
          onPress={() => { hide('action'); toast.secondary?.onPress(); }}
          style={({ pressed }) => [styles.secondary, pressed && styles.actionPressed]}
        >
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.secondaryLabel, onLine && styles.lineSecondaryLabel]}>{toast.secondary.label}</Text>
        </Pressable>
      ) : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${action.label}: ${toast.title}`}
          hitSlop={{ top: 6, bottom: 6, right: 6 }}
          onPress={() => { hide('action'); action.onPress(); }}
          style={({ pressed }) => [styles.action, toast.secondary && styles.actionAfterSecondary, pressed && styles.actionPressed]}
        >
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.actionLabel, onLine && styles.lineActionLabel]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

/** The hit's mark, small, on the corner of the other player's picture. */
function HitBadge() {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.hitBadge}>
      <HitGlyph size={11} color={colors.brandInk} />
    </View>
  );
}

/**
 * A thin brand line along the card's foot that runs down while the question
 * waits, so its going is expected, not sudden. Moves by sliding, never by
 * fading; still for someone who asked for less motion.
 */
function HoldLine({ ms, token }: { ms: number; token: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const left = useSharedValue(0);
  useEffect(() => {
    if (!w) return;
    left.value = 0;
    if (!reduced) left.value = withTiming(-w, { duration: ms, easing: Easing.linear });
  }, [token, w, ms, reduced, left]);
  const run = useAnimatedStyle(() => ({ transform: [{ translateX: left.value }] }));
  if (reduced) return null;
  return (
    <View style={styles.holdTrack} pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.holdRun, run]} />
    </View>
  );
}

/**
 * "How was the hit with Mira?": a question about someone, drawn as its own card rather than a quick note (Dec 29, Robert:
 * "should be better", "Maybe even make it gradient and larger"). The soft tint the special alerts wear (SpecialTint), the
 * other player's picture with the hit's mark on its corner, the question in full, where and when, and Log it beside them:
 * all in one row, his pick of three. A hit with nobody to picture shows the hit's own mark instead.
 */
function HitNote({ toast, hide, onHeight, centred }: { toast: ToastMessage; hide: (how?: ToastClosed) => void; onHeight: (height: number) => void; centred: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { person, action } = toast;
  const open = () => {
    hide('tap');
    if (toast.href) goTo(toast.href);
  };
  return (
    <View style={[styles.bannerShadow, styles.noteShadow, centred && styles.bannerCentred]} onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      <View style={styles.note}>
        <SpecialTint />
        <Pressable
          accessibilityRole={toast.href ? 'link' : 'text'}
          accessibilityLiveRegion="polite"
          accessibilityLabel={toast.body ? `${toast.title}. ${toast.body}` : toast.title}
          onPress={open}
          style={styles.noteInfo}
        >
          {person ? (
            <View>
              <Avatar name={person.name} seed={person.seed} uri={person.uri} size={48} />
              <HitBadge />
            </View>
          ) : <View style={styles.noteMark}><HitGlyph size={24} color={colors.brandInk} /></View>}
          <View style={styles.noteWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.noteTitle} numberOfLines={2}>{toast.title}</Text>
            {toast.body ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.noteBody} numberOfLines={2}>{toast.body}</Text> : null}
          </View>
        </Pressable>
        {action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${action.label}: ${toast.title}`}
            hitSlop={{ top: 12, bottom: 12, left: 6, right: 12 }}
            onPress={() => { hide('action'); action.onPress(); }}
            style={({ pressed }) => [styles.fill, pressed && styles.actionPressed]}
          >
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.fillLabel}>{action.label}</Text>
          </Pressable>
        ) : null}
        {toast.holdMs ? <HoldLine ms={toast.holdMs} token={toast.id} /> : null}
      </View>
    </View>
  );
}

/**
 * A session's mark in a brand disc: the zone bars ("Tennis detected"), a
 * tick that draws itself in from the left a moment after the toast lands
 * ("Logged"), two people ("3 others were at Alder Park today"), or a record's
 * rosette in gold ("New record!").
 */
function Disc({ glyph, token }: { glyph: NonNullable<ToastMessage['glyph']>; token: number }) {
  const styles = useThemedStyles(styleDefinitions);
  // A new record wears gold (the court's decoration colour), everything else the brand.
  return (
    <View style={[styles.disc, { backgroundColor: glyph === 'record' ? colors.sun : colors.brand }]}>
      {glyph === 'session' ? <ZoneGlyph size={15} color={colors.brandInk} />
        : glyph === 'record' ? <Ionicons name={RECORD_ICON} size={14} color={colors.brandInk} />
          : glyph === 'flyby' ? <Ionicons name="people-outline" size={15} color={colors.brandInk} />
            : <DrawnTick size={16} color={colors.brandInk} delay={250} duration={320} token={token} />}
    </View>
  );
}

/**
 * "10 / day streak" beside the words, behind a thin rule. It rolls up from
 * 9 to 10 once the toast has settled, only when what was just done made it
 * grow (`from` is the number before); a day that already counted holds still.
 */
function Stat({ value, from, label, token }: { value: number; from?: number; label: string; token: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const reduced = useReducedMotion();
  const before = from ?? value - 1;
  const grew = before < value;
  const roll = useSharedValue(reduced || !grew ? 1 : 0);
  useEffect(() => {
    if (reduced || !grew) { roll.value = 1; return; }
    roll.value = 0;
    roll.value = withDelay(600, withTiming(1, { duration: 420, easing: STAGE_EASING }));
  }, [token, reduced, grew, roll]);
  const rolling = useAnimatedStyle(() => ({ transform: [{ translateY: -26 * roll.value }] }));
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <View style={styles.statWindow}>
        <Animated.View style={rolling}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.statValue}>{Math.max(0, grew ? before : value)}</Text>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.statValue}>{value}</Text>
        </Animated.View>
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  disc: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stat: { alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, marginLeft: 4, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.borderStrong, minWidth: 64 },
  statWindow: { height: 26, overflow: 'hidden' },
  statValue: { fontSize: 24, lineHeight: 26, ...font('600'), letterSpacing: -0.5, color: colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 10, ...font('600'), color: colors.textMuted, marginTop: 1 },
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, zIndex: 50, alignItems: 'center' },
  // The shadow on a rounded layer of its own, so it follows the capsule's corners.
  shadow: { maxWidth: 340, borderRadius: 22, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  // A solid ground under the glass (Oct 21, owner: "This top shouldn't be clear"): it sits over the page's
  // big title and its bell, which showed right through it. The glass's sheen stays; the words always read.
  solid: { backgroundColor: colors.surface },
  card: { borderWidth: StyleSheet.hairlineWidth, borderColor: `${colors.borderStrong}55` },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  info: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 10, paddingHorizontal: 16, minHeight: 44 },
  // Beside a button the words stop short, and the button keeps the capsule's edge.
  infoBeforeAction: { paddingRight: spacing.xs },
  // As tall as the capsule, so the whole right end is the button.
  action: { alignSelf: 'stretch', justifyContent: 'center', paddingLeft: spacing.md, paddingRight: 16 },
  actionPressed: { opacity: PRESS_DIM },
  actionLabel: { ...typography.smallStrong, color: colors.brand, letterSpacing: -0.1 },
  // The quieter of two answers, in the words' own grey, a little apart from the brand one after it.
  secondary: { alignSelf: 'stretch', justifyContent: 'center', paddingLeft: spacing.md, paddingRight: spacing.xs },
  secondaryLabel: { ...typography.smallStrong, color: colors.textMuted, letterSpacing: -0.1 },
  actionAfterSecondary: { paddingLeft: spacing.sm },
  words: { flexShrink: 1, alignItems: 'flex-start' },
  // "How was the hit with Mira?" (HitNote).
  noteShadow: { shadowOpacity: 0.14, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  note: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, ...buttonShape.curve, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 14, gap: 12 },
  noteInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  noteMark: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  noteWords: { flex: 1 },
  noteTitle: { ...typography.bodyStrong, fontSize: 17, lineHeight: 22, color: colors.text, letterSpacing: -0.2 },
  noteBody: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: 2 },
  // Dec 22 polish: a touch smaller and further out on the corner (was 18 at -3), so it no longer sits over the
  // second initial of a 32px initials face ("MO" read as "M" and a badge).
  hitBadge: { position: 'absolute', right: -4, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  fill: { minHeight: 36, paddingHorizontal: 16, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  fillLabel: { ...typography.smallStrong, fontSize: 15, color: colors.bg, letterSpacing: -0.1 },
  holdTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, borderRadius: 1, overflow: 'hidden' },
  holdRun: { flex: 1, backgroundColor: colors.brand, opacity: 0.55 },
  // Look A, the iPhone banner: as wide as the phone's own (8 from each edge), its corner not a capsule's.
  // In a lane wider than the banner: its widest, in the lane's middle.
  bannerCentred: { alignSelf: 'center', width: BANNER_MAX, maxWidth: '100%', marginHorizontal: 0 },
  bannerShadow: { alignSelf: 'stretch', marginHorizontal: -spacing.sm, maxWidth: BANNER_MAX, borderRadius: 16, ...buttonShape.curve, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  banner: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: 16, ...buttonShape.curve, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  bannerInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingLeft: 14, paddingRight: 16 },
  // The note's mark, in a soft brand-tinted disc the size of the phone's own app icon on a notification.
  mark: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  bannerWords: { flex: 1 },
  bannerTitle: { ...typography.bodyStrong, lineHeight: 20, color: colors.text },
  bannerBody: { ...typography.body, lineHeight: 20, color: colors.text },
  // Look B, one line: short, centred, dark with light words.
  lineShadow: { maxWidth: 360, borderRadius: 12, ...buttonShape.curve, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 40, borderRadius: 12, ...buttonShape.curve, overflow: 'hidden', backgroundColor: colors.text },
  lineOnDark: { backgroundColor: colors.surfaceAlt, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  lineInfo: { flexShrink: 1, paddingVertical: 10, paddingHorizontal: 16 },
  lineWords: { fontSize: 14, lineHeight: 19, ...font('500'), letterSpacing: -0.1, color: colors.surface, textAlign: 'center' },
  lineWordsOnDark: { color: colors.text },
  lineActionLabel: { color: colors.surface, textDecorationLine: 'underline' },
  lineSecondaryLabel: { color: colors.surface, opacity: 0.75 },
  title: { ...typography.smallStrong, color: colors.text, letterSpacing: -0.1 },
  body: { ...typography.caption, fontSize: 12, letterSpacing: 0, color: colors.textMuted, marginTop: 1 },
});
