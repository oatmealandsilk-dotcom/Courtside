import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActionSheetIOS, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { endHold, noteOpened } from '@/lib/oneTap';
import { useModalOpenWhile } from '@/lib/modalOpen';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';

import { isDesktopBrowser } from '@/lib/browserDevice';
import { useHoldTour } from '@/features/tour/tourHold';
import { alsoChoices, setConfirmHost, type ConfirmOptions } from '@/lib/confirm';
import { closedByBrowserBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, radius, spacing, typography } from '@/theme';
import { SwipeArea } from '@/features/navigation/swipePress';
import { POP_FROM_SCALE, POP_IN, POP_OUT, POP_SETTLE_MS, POP_SPRING } from '@/components/popMotion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InkButton, PlainActions, TextAction, plainDialog, plainFoot, plainSheet, plainSheetBox, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { choiceSheet } from '@/features/noBoxes/choiceSheet';

/** No boxes (features/noBoxes): a sheet from the foot on a phone, a plain letter on a computer. */
const PLAIN = noBoxes(2);
/** How a pop-up with more than one answer is drawn (features/noBoxes/choiceSheet: today, A stacked, B card, C Apple's). */
const CHOICES = choiceSheet();
/** More than one answer: the action and at least one `also`. The session flows' own questions (look 'today') never change. */
const many = (q: ConfirmOptions) => q.look !== 'today' && alsoChoices(q).length > 0;
/**
 * C: on an iPhone, Apple's own choice sheet instead of anything drawn here. Not for a question with its own onCancel:
 * Apple reports a tap outside its sheet as Cancel, and onCancel must run only when Cancel's own row is tapped (such
 * a question keeps A).
 */
const appleSheet = (q: ConfirmOptions) => CHOICES === 'C' && Platform.OS === 'ios' && many(q) && !q.onCancel;
/** A (and C where Apple's sheet is not used: the website, Android): the answers stacked full width. */
const stacked = (q: ConfirmOptions) => (CHOICES === 'A' || CHOICES === 'C') && many(q);
/** B: the centred card from before the no-boxes look. */
const carded = (q: ConfirmOptions) => CHOICES === 'B' && many(q);
/** How far the sheet travels as it rises (its own height is unknown before it draws; this is past any question's). */
const RISE_FROM = 360;

// The pop-up card's motion, shared with the first "Let friends see you're up to hit?" (popMotion).
// Timed by hand, so Reduce Motion is honoured here (fade only) rather than by skipping the fade too.
const FROM_SCALE = POP_FROM_SCALE;
const SPRING = POP_SPRING;
const IN = POP_IN;
const OUT = POP_OUT;
/**
 * A touch that begins this soon after the card comes up is the second half
 * of a double tap on whatever asked, not an answer, so it is ignored (the
 * phone's own alert does the same while it appears). 300 ms is Android's
 * double-tap window. Escape, Android's back and the screen reader's escape
 * still cancel at once.
 */
const SETTLE_MS = POP_SETTLE_MS;
/** C: the same question asked again this soon after Apple's sheet was asked for is a double tap, asked once. */
const APPLE_TWICE_MS = 1000;
/**
 * How long an invisible cover stays where the card was once it has gone: the second tap of a double tap on an answer
 * lands on it, not on the bottom bar or the page the card was over (Dec 15 sweep). Nothing is drawn.
 */
const CATCH_MS = 300;
/** The host's own way to put the cover up (catchSecondTap). */
let startCatch: ((ms: number) => void) | null = null;
/** Whether a question is up now. */
let isAsking: (() => boolean) | null = null;

/**
 * A menu's row was tapped and its sheet is leaving (MenuSheet): the same invisible cover takes the second tap of a double
 * tap until `leavingMs` (the sheet's own way out) plus CATCH_MS have gone by. A question the row asks shows at once, in
 * the cover's place.
 */
export function catchSecondTap(leavingMs = 0) {
  // A browser still building the next page can hear that tap once the cover has gone, so it is kept by its own time too.
  // (Not when the row has asked a question: that card lets a second tap go itself, and a quick answer to it counts.)
  if (Platform.OS === 'web' && !isAsking?.()) noteOpened(leavingMs + CATCH_MS);
  startCatch?.(leavingMs + CATCH_MS);
}
const TITLE_ID = 'courtside-confirm-title';
const MESSAGE_ID = 'courtside-confirm-message';

const sameQuestion = (a: ConfirmOptions, b: ConfirmOptions) =>
  a.title === b.title && a.message === b.message && a.confirmLabel === b.confirmLabel
  && alsoChoices(a).map((c) => c.label).join('\n') === alsoChoices(b).map((c) => c.label).join('\n');

/** Which row was tapped: Cancel, the action, or one of the other answers (`also`, by its place in the list). */
type Answer = 'cancel' | 'yes' | number;

/**
 * Every "are you sure?" in the app (`confirm` in src/lib/confirm.ts), drawn
 * once by the root layout: the app's own card, the way Instagram and TikTok
 * ask, instead of the phone's grey system alert.
 *
 * A rounded card in the middle of a dimmed screen: the question in bold, one
 * muted line, then two full-width rows on hairlines, the action's own word on
 * top (red when it deletes or cuts someone off) and Cancel under it. A
 * question with a second answer (`also`) has it on a row of its own between
 * the two. It
 * springs in from a touch smaller with a light tap of the phone (a warning
 * beat when it is red), and fades away when answered; with Reduce Motion on it
 * only fades. A tap on the dimmed screen, Android's back, Escape or the
 * VoiceOver escape gesture is Cancel.
 *
 * It has to sit above everything, sheets and menus included. On an iPhone the
 * pages that slide up (a post's menu, comments, Send to) are the phone's own
 * layers, which a plain view or even a pop-up of React Native's cannot cover,
 * so the card is put straight on the phone's window (FullWindowOverlay). On
 * Android and in a browser a pop-up layer is drawn over whatever is already
 * open, so that is what it uses.
 */
export function ConfirmHost() {
  const styles = useThemedStyles(styleDefinitions);
  // Apple's sheet (C) follows the app's own light or dark, not the phone's.
  const { dark } = useTheme();
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const reduce = useReducedMotion();
  const reduceRef = useRef(reduce);
  reduceRef.current = reduce;
  // What the card says. Kept while it fades out, so the words do not vanish on the way.
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  // The tutorial never starts under a question; it waits until the card has gone.
  useHoldTour(request !== null);
  // Android draws the card in a Modal: the message banner stands aside meanwhile (see modalOpen).
  useModalOpenWhile(request !== null);
  // The question still waiting for an answer: null once answered, even mid-fade.
  const live = useRef<ConfirmOptions | null>(null);
  // Anything asked while a card was up waits its turn.
  const line = useRef<ConfirmOptions[]>([]);
  const shown = useSharedValue(0);
  const scale = useSharedValue(1);
  const titleRef = useRef<Text>(null);
  const cancelRef = useRef<View>(null);

  // C: the question now in Apple's own sheet, and when it was asked. Kept apart from `live` and the line on purpose:
  // iOS can take its sheet away without a word (the screen under it closed mid-way, or the sheet refused while a page
  // was still moving), and a question waiting on that word would hold every later one back until a restart.
  const inApple = useRef<ConfirmOptions | null>(null);
  const appleAt = useRef(0);

  // When the current card came up, and when the touch now on it began (0: none yet).
  const openedAt = useRef(0);
  const touchAt = useRef(0);

  // The invisible cover after an answer (CATCH_MS): up, and until when. Never while a question is up, which takes taps itself.
  const [catching, setCatching] = useState(false);
  const catchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopCatching = () => {
    if (catchTimer.current) clearTimeout(catchTimer.current);
    catchTimer.current = null;
    setCatching(false);
  };
  const catchFor = (ms: number) => {
    if (live.current || inApple.current) return;
    if (catchTimer.current) clearTimeout(catchTimer.current);
    setCatching(true);
    catchTimer.current = setTimeout(() => { catchTimer.current = null; setCatching(false); }, ms);
  };

  const present = (next: ConfirmOptions) => {
    live.current = next;
    openedAt.current = Date.now();
    touchAt.current = 0; // a touch begun on the card before this question is not an answer to it
    if (Platform.OS === 'web') endHold();
    setRequest(next);
  };

  useEffect(() => {
    setConfirmHost({
      show: (next) => {
        if (appleSheet(next)) {
          // A double tap asks the same thing twice; it is asked once. Only within a moment: a sheet iOS dropped
          // silently must not keep the same question from being asked again later.
          if (inApple.current && sameQuestion(inApple.current, next) && Date.now() - appleAt.current < APPLE_TWICE_MS) return;
          askApple(next);
          return;
        }
        const asking = live.current;
        if (!asking) { present(next); return; }
        // A double tap asks the same thing twice; it is asked once.
        if (sameQuestion(asking, next) || line.current.some((q) => sameQuestion(q, next))) return;
        line.current.push(next);
      },
      // The screen that asked has gone: its question leaves unanswered, as Cancel would leave it.
      withdraw: (request) => {
        if (inApple.current === request) {
          inApple.current = null; // its answer, if one still comes, is ignored
          ActionSheetIOS.dismissActionSheet();
          return;
        }
        line.current = line.current.filter((q) => q !== request);
        if (live.current !== request) return;
        answer('cancel');
      },
    });
    startCatch = catchFor;
    isAsking = () => !!live.current;
    return () => {
      setConfirmHost(null);
      startCatch = null;
      isAsking = null;
      if (catchTimer.current) clearTimeout(catchTimer.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The card is gone from view: the next question in line, or nothing (but the cover, for a moment).
  const gone = () => {
    if (live.current) return; // a new question came in while this one faded; it is on screen now
    const next = line.current.shift();
    if (next) present(next);
    else { setRequest(null); catchFor(CATCH_MS); }
  };

  /** `own`: the safe answer's own row was tapped (its onCancel runs then, never on a tap outside or Escape). */
  const answer = (choice: Answer, own = false) => {
    const asked = live.current;
    if (!asked) return; // already answered: a second tap, or Escape heard twice
    live.current = null;
    shown.value = withTiming(0, OUT, (done) => { if (done) runOnJS(gone)(); });
    // The action runs as the card leaves, the way Instagram's delete does.
    if (choice === 'yes') void asked.onConfirm();
    else if (typeof choice === 'number') void alsoChoices(asked)[choice]?.onPress();
    else if (own) asked.onCancel?.();
  };

  // A tap on a button or the dimmed screen counts only if it began once the card had settled (SETTLE_MS).
  const touchBegan = () => { touchAt.current = Date.now(); };
  const tapped = (choice: Answer, own = false) => {
    // No touch began (TalkBack's double tap goes straight to the press): judged by now instead.
    const began = touchAt.current || Date.now();
    touchAt.current = 0;
    if (began - openedAt.current < SETTLE_MS) return;
    if (!armed.current) return;
    answer(choice, own);
  };

  // In a browser, lifting the finger from the long press that asked (a held session row's Remove?)
  // lands a click on whatever the card put under it, well after it settled: only a new touch, click
  // or key counts, as in ChatSheet. Escape still cancels at once.
  const armed = useRef(Platform.OS !== 'web');
  useEffect(() => {
    if (Platform.OS !== 'web' || !request) return undefined;
    armed.current = false;
    const arm = () => { armed.current = true; };
    // A click with no press behind it (detail 0) comes from a screen reader or the keyboard, never a lifted finger.
    const armClick = (e: MouseEvent) => { if (e.detail === 0) armed.current = true; };
    window.addEventListener('pointerdown', arm, true);
    window.addEventListener('keydown', arm, true);
    window.addEventListener('click', armClick, true);
    return () => {
      window.removeEventListener('pointerdown', arm, true);
      window.removeEventListener('keydown', arm, true);
      window.removeEventListener('click', armClick, true);
    };
  }, [request]);

  /**
   * C: Apple's own choice sheet (iPhone). The words as the title and the line under it, then the action, each other
   * answer in order (red where it deletes) and Cancel last. The answer runs once the sheet has gone, as on the card.
   * A tap outside the sheet is Cancel. The app is iPhone-only (supportsTablet false): an iPad runs it in the phone's
   * mode, where the sheet is the phone's and needs no anchor (React Native would centre it, arrowless).
   * It is shown at once and never waits in the line or holds it (see inApple).
   */
  const askApple = (q: ConfirmOptions) => {
    const choices = alsoChoices(q);
    const cancelAt = choices.length + 1;
    const red = [q.destructive, ...choices.map((c) => c.destructive)].flatMap((d, at) => (d ? [at] : []));
    // The cover would sit over Apple's sheet: it goes, and is not put up again while the sheet is asking (catchFor).
    stopCatching();
    inApple.current = q;
    appleAt.current = Date.now();
    // The phone's keyboard would stay up under the sheet.
    Keyboard.dismiss();
    haptics.asking(!!q.destructive);
    ActionSheetIOS.showActionSheetWithOptions({
      title: q.title,
      message: q.message,
      options: [q.confirmLabel, ...choices.map((c) => c.label), q.cancelLabel ?? 'Cancel'],
      cancelButtonIndex: cancelAt,
      destructiveButtonIndex: red,
      userInterfaceStyle: darkRef.current ? 'dark' : 'light',
    }, (at) => {
      if (inApple.current !== q) return; // taken back meanwhile (withdraw)
      inApple.current = null;
      if (at === 0) void q.onConfirm();
      else if (at !== cancelAt) void choices[at - 1]?.onPress();
      // Cancel, or a tap outside the sheet (Apple reports both as Cancel): nothing, as a tap outside the card.
    });
  };

  // Each new question: in it comes, felt as well as seen, with the focus put where it belongs.
  useEffect(() => {
    if (!request) return undefined;
    // The phone's keyboard sits above the app and would cover the card's buttons.
    if (Platform.OS !== 'web') Keyboard.dismiss();
    haptics.asking(!!request.destructive);
    // Straight from nothing it grows in; a question that follows one still fading picks up where that one is.
    if (shown.value < 0.05) scale.value = reduceRef.current ? 1 : FROM_SCALE;
    shown.value = withTiming(1, IN);
    scale.value = reduceRef.current ? 1 : withSpring(1, SPRING);
    // A keyboard in a browser starts on Cancel, so a stray Enter never deletes anything.
    // A screen reader starts on the question, where a double tap does nothing.
    const t = setTimeout(() => {
      if (Platform.OS === 'web') (cancelRef.current as unknown as HTMLElement | null)?.focus?.({ preventScroll: true });
      else if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent(titleRef.current as unknown as Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0], 'focus');
    }, Platform.OS === 'web' ? 0 : 100);
    return () => clearTimeout(t);
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps

  // A keyboard on a computer: Escape is Cancel, and nothing beneath the card
  // hears a key while it is up (Escape there would also close the sheet the
  // question came from; the arrows would change tabs). Tab, Enter and Space
  // still work the card's own two buttons.
  useEffect(() => {
    if (Platform.OS !== 'web' || !request) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); answer('cancel'); return; }
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') return;
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps

  const dimStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const cardStyle = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ scale: scale.value }] }));
  // The plain sheet rises from the foot instead of growing (Reduce Motion: it only fades, as the card does).
  const sheetStyle = useAnimatedStyle(() => ({ opacity: PLAIN && !desktop ? Math.min(1, shown.value * 2) : shown.value, transform: [{ translateY: reduce || desktop ? 0 : (1 - shown.value) * RISE_FROM }] }));
  const insets = useSafeAreaInsets();

  if (!request) {
    if (!catching) return null;
    // The cover: nothing to see or read, just somewhere for a second tap to land. In the same layer the card was in.
    const cover = <View style={styles.cover} onStartShouldSetResponder={() => true} />;
    if (Platform.OS === 'ios') return <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{cover}</FullWindowOverlay>;
    return (
      <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => undefined}><SwipeArea on={false}>
        {cover}
      </SwipeArea></Modal>
    );
  }

  const web = Platform.OS === 'web';
  // In a browser it is announced as an alert dialog: the question, then the line under it.
  // The card itself can hold the focus (never by Tab) because a menu closing
  // underneath hands the focus back to the page; the browser's pop-up layer
  // then pulls it into the card, and the card passes it straight on to
  // Cancel, a beat later so that layer has finished moving it.
  const webDialog = web ? {
    role: 'alertdialog' as const, 'aria-modal': true, 'aria-labelledby': TITLE_ID, 'aria-describedby': request.message ? MESSAGE_ID : undefined,
    tabIndex: -1 as const,
    onFocus: (e: { target: unknown; currentTarget: unknown }) => {
      if (e.target === e.currentTarget) setTimeout(() => (cancelRef.current as unknown as HTMLElement | null)?.focus?.({ preventScroll: true }), 0);
    },
  } : {};
  // The session flows' own questions keep today's card (ConfirmOptions.look).
  // B: a pop-up with more than one answer keeps that card too.
  const plainLayer = PLAIN && request.look !== 'today' && !carded(request) ? (
    <View style={[styles.layer, styles.plainLayer, desktop && styles.plainLayerDesk]}>
      <View
        style={[styles.box, styles.plainBox, desktop && styles.plainBoxDesk]}
        accessibilityViewIsModal
        onAccessibilityEscape={() => answer('cancel')}
        {...webDialog}
      >
        <Animated.View style={[desktop ? styles.plainDialog : styles.plainSheet, !desktop && { paddingBottom: plainFoot(insets.bottom) }, sheetStyle]}>
          <ScrollView style={styles.scroll} bounces={false} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
            <Text ref={titleRef} nativeID={TITLE_ID} accessibilityRole="header" style={styles.plainTitle}>{request.title}</Text>
            {request.message ? <Text nativeID={MESSAGE_ID} style={styles.plainMessage}>{request.message}</Text> : null}
          </ScrollView>
          {stacked(request) ? (
            // A: one answer per row, full width: the action in ink on top, the others in order under it, Cancel last.
            // Read (keyboard, browser focus, screen reader) in today's order: Cancel, the other answers in order, the
            // action. Only the outer column is turned over, so Cancel is drawn last and the action first; the other
            // answers sit in a plain column of their own between them, so they keep their order both ways.
            <View style={styles.stack}>
              <TextAction nativeRef={cancelRef} label={request.cancelLabel ?? 'Cancel'} tone="muted" hitSlop={0} onPressIn={touchBegan} onPress={() => tapped('cancel', true)} />
              <View>
                {alsoChoices(request).map((choice, at) => (
                  <TextAction key={`${at}-${choice.label}`} label={choice.label} tone={choice.destructive ? 'danger' : 'ink'} hitSlop={0} onPressIn={touchBegan} onPress={() => tapped(at)} />
                ))}
              </View>
              <InkButton label={request.confirmLabel} tone={request.destructive ? 'danger' : 'ink'} onPressIn={touchBegan} onPress={() => tapped('yes')} style={styles.stackInk} />
            </View>
          ) : (
          /* Cancel first (the keyboard starts on it, so a stray Enter never deletes anything), then any other answer, the action last at the right. */
          <PlainActions style={styles.plainActions}>
            <TextAction nativeRef={cancelRef} label={request.cancelLabel ?? 'Cancel'} tone="muted" onPressIn={touchBegan} onPress={() => tapped('cancel', true)} />
            {alsoChoices(request).map((choice, at) => (
              <TextAction key={`${at}-${choice.label}`} label={choice.label} tone={choice.destructive ? 'danger' : 'ink'} onPressIn={touchBegan} onPress={() => tapped(at)} />
            ))}
            <InkButton label={request.confirmLabel} tone={request.destructive ? 'danger' : 'ink'} onPressIn={touchBegan} onPress={() => tapped('yes')} />
          </PlainActions>
          )}
        </Animated.View>
      </View>
      <Animated.View
        style={[styles.dim, dimStyle]}
        onStartShouldSetResponder={() => true}
        onResponderGrant={touchBegan}
        onResponderRelease={() => tapped('cancel')}
      />
    </View>
  ) : null;
  const layer = plainLayer ?? (
    <View style={styles.layer}>
      {/* The card comes first, so a keyboard Tab never lands on the dimmed screen; it is raised above it instead.
          The dialog's own box is a plain view: the browser drops focus settings from an animated one. */}
      <View
        style={[styles.box, desktop && styles.boxWide]}
        accessibilityViewIsModal
        onAccessibilityEscape={() => answer('cancel')}
        {...webDialog}
      >
        <Animated.View style={[styles.card, cardStyle]}>
          {/* Only scrolls if the phone's largest text would push the buttons off the screen. */}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.words} bounces={false} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
            <Text ref={titleRef} nativeID={TITLE_ID} accessibilityRole="header" style={styles.title}>{request.title}</Text>
            {request.message ? <Text nativeID={MESSAGE_ID} style={styles.message}>{request.message}</Text> : null}
          </ScrollView>
          {/* Cancel comes first for the keyboard and the browser's own focus, so the safe answer is
              the one already chosen; the column is turned over so the action still reads on top. */}
          <View style={styles.actions}>
            <Pressable
              ref={cancelRef}
              accessibilityRole="button"
              accessibilityLabel={request.cancelLabel ?? 'Cancel'}
              onPressIn={touchBegan}
              onPress={() => tapped('cancel', true)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <Text style={styles.cancel}>{request.cancelLabel ?? 'Cancel'}</Text>
            </Pressable>
            {/* The other answers, between the two, in a plain column of their own: drawn in order under the
                action and read in order after Cancel, as on the no-boxes sheet (B keeps today's reading order). */}
            {alsoChoices(request).length > 0 ? <View>
              {alsoChoices(request).map((choice, at) => (
                <Pressable
                  key={`${at}-${choice.label}`}
                  accessibilityRole="button"
                  accessibilityLabel={choice.label}
                  onPressIn={touchBegan}
                  onPress={() => tapped(at)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <Text style={[styles.action, choice.destructive && styles.danger]}>{choice.label}</Text>
                </Pressable>
              ))}
            </View> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={request.confirmLabel}
              onPressIn={touchBegan}
              onPress={() => tapped('yes')}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <Text style={[styles.action, request.destructive && styles.danger]}>{request.confirmLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
      {/* The dimmed screen: a tap on it is Cancel. Not a button, so neither a
          screen reader nor the Tab key ever lands on it; Cancel already says it. */}
      <Animated.View
        style={[styles.dim, dimStyle]}
        onStartShouldSetResponder={() => true}
        onResponderGrant={touchBegan}
        onResponderRelease={() => tapped('cancel')}
      />
    </View>
  );

  if (Platform.OS === 'ios') {
    return <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{layer}</FullWindowOverlay>;
  }
  return (
    // (In a browser this is Escape let go, which would answer the very question that Escape has just asked on a page with
    // something to lose: Escape pressed is heard above instead. The browser's Back comes this way too, and is Cancel.)
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => { if (Platform.OS !== 'web' || closedByBrowserBack()) answer('cancel'); }}><SwipeArea on={false}>
      {layer}
    </SwipeArea></Modal>
  );
}

// A computer's screen has the room for Instagram's wider box; a phone gets the narrower one.
const desktop = isDesktopBrowser();

const styleDefinitions = StyleSheet.create({
  layer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl, paddingVertical: spacing.xxxl },
  cover: { flex: 1 },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  box: { zIndex: 1, width: '100%', maxWidth: 300, maxHeight: '100%' },
  boxWide: { maxWidth: 400 },
  card: {
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    // The page behind is dimmed, but on a dark court the card is dark too: a faint edge keeps it a card.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
    boxShadow: '0px 10px 30px rgba(0, 0, 0, 0.2)',
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  words: { alignItems: 'center', gap: 6, paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg + 2 },
  title: { ...typography.heading, ...font('700'), color: colors.text, textAlign: 'center' },
  message: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  actions: { flexDirection: 'column-reverse' },
  row: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: { backgroundColor: colors.surfaceAlt },
  action: { ...typography.body, ...font('600'), color: colors.brand, textAlign: 'center' },
  danger: { color: colors.danger },
  cancel: { ...typography.body, color: colors.text, textAlign: 'center' },
  // No boxes: the sheet from the foot (phone) or the letter (computer); words left, answers at the right.
  plainLayer: { justifyContent: 'flex-end', alignItems: 'stretch', paddingHorizontal: 0, paddingVertical: 0, paddingTop: spacing.xxxl },
  plainLayerDesk: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.xxl },
  plainBox: { ...plainSheetBox },
  plainBoxDesk: { maxWidth: 440 },
  plainSheet: { ...plainSheet, flexShrink: 1 },
  plainDialog: { ...plainDialog, flexShrink: 1 },
  plainTitle: { ...plainText.titleLg, paddingRight: spacing.lg },
  plainMessage: { ...plainText.bodyLg },
  plainActions: { marginTop: spacing.xl },
  // A: the answers one under the other, each the sheet's full width (turned over: Cancel is first in reading order).
  stack: { flexDirection: 'column-reverse', alignItems: 'stretch', marginTop: spacing.xl },
  stackInk: { marginBottom: spacing.xs },
});
