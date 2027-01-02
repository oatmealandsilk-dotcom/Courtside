import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeInDown, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import type { SurfacePreference } from '@/data/types';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { barEdges } from '@/lib/barTint';
import { KeyboardScrollContext, useKeyboardReveal } from '@/lib/keyboardScroll';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { buttonShape, colors, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { ASK_MEASURE, AskProgress } from './AskPage';
import { cutFor } from './board/boardFiles';
import { BoardStage } from './board/BoardStage';
import { coverBox, printedName } from './board/print';
import { CREAM, DEEP } from './CourtPick';

/** The words and the keyboard leave, and the picture comes into focus. */
const FOCUS_MS = 480;
/**
 * The camera never stops dead: still drifting in, the picture goes out of focus and the next page comes up through it, as the
 * typing page was when it went (owner, Jan 1: "make sure the thing is good transition to next screen"; it used to stop and
 * be pushed off to the left). Coming back is the same the other way.
 */
const MELT = { duration: 760, easing: Easing.bezier(0.45, 0, 0.3, 1) } as const;
const MELT_BACK = { duration: 420, easing: EASE_OUT } as const;
/** How much closer the picture has come by the time it is gone. */
const DRIFT = 0.07;
/** At rest the name is looked at this long before the next question. */
const SEEN_MS = 350;
/** A tap this soon after Continue is the second of a double tap, not one to move on. */
const DOUBLE_MS = 350;

/**
 * "What's your name?" (owner, Dec 31: "Show me scoreboard", "Gotta all be super good animation coming down from the drone").
 * The name is typed over the court just picked, seen from above and a little out of focus. On Continue the camera comes down
 * to the scoreboard by its net, lands, and a card turns over to the name. The next question comes after it. A tap anywhere
 * goes on at once; a video that can't play is stood in for by its last picture.
 */
export function NamePage({ court, count, title, lead, value, onChange, ready, busy, check, rolledFor, onDone, onGoing, onBack, coming, leaving, onMoved, children }: {
  /** The court picked on the page before. */
  court: SurfacePreference;
  count: SetupCount | null;
  title: string;
  lead: string;
  value: string;
  onChange: (next: string) => void;
  ready: boolean;
  busy: boolean;
  /** Whether Continue may go on: asked before the camera goes down. */
  check: () => Promise<boolean>;
  /** The name shown on the scoreboard last time: unchanged, it isn't again. */
  rolledFor: string;
  /** On to the next question. `early`: the page still covers it while the name is looked at, so it can get ready under it. */
  onDone: (early: boolean) => void;
  /** The page has started to go. */
  onGoing: () => void;
  onBack?: () => void;
  /** The next question is under it, as it comes back over it from the left, or moves off it; then `onMoved`. */
  coming: boolean;
  leaving: boolean;
  onMoved: () => void;
  /** What else is asked here (a private account, who invited them). */
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const keyboard = useKeyboardReveal();
  const screen = useWindowDimensions();
  const [size, setSize] = useState({ width: screen.width, height: screen.height });
  // The picture keeps the page's full size while an Android keyboard makes the page shorter; a computer's window has none.
  const full = useRef(size);
  if (size.width !== full.current.width || size.height > full.current.height || (Platform.OS === 'web' && size.width > 900)) full.current = size;
  const { width, height } = full.current;
  const [rolling, setRolling] = useState(false);
  const went = useRef(false);
  const sentAt = useRef(0);
  const input = useRef<TextInput>(null);
  const cut = cutFor(court, width, height);
  const box = coverBox(cut.wide, width, height);

  // Only an empty box asks for the keyboard, once the page is in; a browser gives one only to a tap.
  const empty = useRef(!value.trim());
  useEffect(() => {
    if (Platform.OS === 'web' || !empty.current) return;
    const t = setTimeout(() => input.current?.focus(), 620);
    return () => clearTimeout(t);
  }, []);

  const words = useSharedValue(1);
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: (1 - words.value) * 10 }] }));
  const blur = useAnimatedStyle(() => ({ opacity: words.value }));
  const off = useSharedValue(coming && !still ? 1 : 0);
  const page = useAnimatedStyle(() => ({ opacity: interpolate(off.value, [0.28, 1], [1, 0], 'clamp') }));
  const drift = useAnimatedStyle(() => ({ transform: [{ scale: 1 + DRIFT * off.value }] }));
  // Out of focus again only from the card at rest: a tap on the way down just lets the next page through.
  const landed = useSharedValue(0);
  const after = useAnimatedStyle(() => ({ opacity: landed.value * interpolate(off.value, [0, 0.5], [0, 1], 'clamp') }));

  const calls = useRef({ onDone, onGoing });
  calls.current = { onDone, onGoing };
  const handed = useRef(false);
  const [going, setGoing] = useState(false);
  const moveOn = useCallback(() => {
    if (went.current) return;
    went.current = true;
    setGoing(true);
    calls.current.onGoing();
    if (!handed.current) { handed.current = true; calls.current.onDone(false); }
  }, []);
  /** The card is still: the next page comes in under it, so its map has started by the time it is seen. */
  const handOn = useCallback(() => { if (went.current || handed.current) return; handed.current = true; calls.current.onDone(true); }, []);
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (later.current) clearTimeout(later.current); }, []);

  const asking = useRef(false);
  const go = async () => {
    if (!ready || busy || rolling || asking.current) return;
    asking.current = true;
    try { if (!(await check())) return; } finally { asking.current = false; }
    Keyboard.dismiss();
    // Nothing of it to print (a name of pictures only), or seen already: straight on.
    if (!printedName(value) || value.trim() === rolledFor) { moveOn(); return; }
    sentAt.current = Date.now();
    setRolling(true);
    words.value = withTiming(0, { duration: still ? 0 : FOCUS_MS, easing: EASE_OUT });
  };
  const rested = useCallback(() => { if (went.current) return; landed.value = 1; later.current = setTimeout(moveOn, SEEN_MS); }, [moveOn, landed]);
  useEffect(() => { if (rolling && still) { const t = setTimeout(moveOn, 1200); return () => clearTimeout(t); } }, [rolling, still, moveOn]);

  const moved = useRef(onMoved);
  moved.current = onMoved;
  const back = useRef(coming);
  useEffect(() => {
    if (!(leaving && going) && !back.current) return;
    back.current = false;
    const end = () => moved.current();
    if (still) { end(); return; }
    off.value = withTiming(leaving ? 1 : 0, leaving ? MELT : MELT_BACK, (finished) => { 'worklet'; if (finished) runOnJS(end)(); });
  }, [leaving, going, still, off]);

  const [cameBack] = useState(coming);
  const rise = (i: number) => (still || cameBack ? undefined : FadeInDown.delay(80 + i * 60).duration(420).easing(EASE_OUT));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, page]} pointerEvents={going ? 'none' : 'auto'} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (w && h) setSize((s) => (s.width === w && s.height === h ? s : { width: w, height: h })); }} {...barEdges(cut.edges[0], cut.edges[1])}>
      {going ? null : <StatusBar style="light" animated />}
      <Animated.View style={[StyleSheet.absoluteFill, drift]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <BoardStage court={court} name={value} rolling={rolling} held={rolling && still} width={width} height={height} onSettled={handOn} onDone={rested} />
        {rolling ? <Animated.View style={[StyleSheet.absoluteFill, after]}><Image source={cut.after} style={{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height }} contentFit="fill" /></Animated.View> : null}
        <Animated.View style={[StyleSheet.absoluteFill, blur]}>
          <Image source={cut.blur} placeholder={{ uri: cut.soft }} placeholderContentFit="fill" style={{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height }} contentFit="fill" />
          <View style={styles.dim} />
          <LinearGradient colors={['rgba(8,12,10,0.42)', 'rgba(8,12,10,0)']} style={styles.dimTop} />
        </Animated.View>
      </Animated.View>
      {rolling ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Continue" onPress={() => { if (Date.now() - sentAt.current > DOUBLE_MS) moveOn(); }} style={StyleSheet.absoluteFill} />
      ) : null}
      <Animated.View style={[styles.fill, wordsStyle]} pointerEvents={rolling ? 'none' : 'auto'} accessibilityElementsHidden={rolling} importantForAccessibility={rolling ? 'no-hide-descendants' : 'auto'} aria-hidden={rolling}>
        <KeyboardScrollContext.Provider value={Platform.OS === 'web' ? null : keyboard.reveal}>
          <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
            <View style={[styles.bar, { paddingTop: space.header - spacing.sm }]}>
              <View style={styles.side}>
                {onBack ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={onBack} style={({ pressed }) => [styles.back, pressed && { opacity: PRESS_DIM }]}>
                    <Ionicons name="chevron-back" size={24} color={CREAM} />
                  </Pressable>
                ) : null}
              </View>
              {count ? <AskProgress count={count} onPhoto /> : null}
              <View style={styles.side} />
            </View>
            <ScrollView ref={keyboard.scroller} onScroll={keyboard.onScroll} scrollEventThrottle={16} style={styles.fill} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.column}>
                <Animated.View entering={rise(0)}>
                  <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text>
                </Animated.View>
                <Animated.View entering={rise(1)}>
                  <TextInput
                    ref={input}
                    accessibilityLabel="Name"
                    placeholder="Your name"
                    placeholderTextColor="rgba(255,253,246,0.5)"
                    selectionColor={Platform.OS === 'android' ? 'rgba(255,253,246,0.4)' : CREAM}
                    cursorColor={CREAM}
                    maxFontSizeMultiplier={TextScale.TITLE}
                    value={value}
                    onChangeText={onChange}
                    autoCapitalize="words"
                    autoCorrect={false}
                    autoComplete="name"
                    maxLength={60}
                    returnKeyType="next"
                    editable={!rolling && !busy}
                    onSubmitEditing={() => void go()}
                    style={[styles.input, { fontSize: Math.round(Math.max(26, Math.min(44, (Math.min(width, ASK_MEASURE) - spacing.xl * 2) / (Math.max(1, value.length) * 0.56)))) }]}
                  />
                </Animated.View>
                {children}
              </View>
            </ScrollView>
            <View style={[styles.foot, { paddingBottom: space.footer }]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Continue" accessibilityState={{ disabled: !ready, busy }} disabled={!ready || busy} onPress={() => void go()} style={({ pressed }) => [styles.go, !ready && styles.goQuiet, (pressed || busy) && { opacity: PRESS_DIM }]}>
                {busy ? <CourtSpinner size={22} ink={DEEP} /> : <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.goText, !ready && styles.goTextQuiet]}>Continue</Text>}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </KeyboardScrollContext.Provider>
      </Animated.View>
    </Animated.View>
  );
}

/** What else the page asks, on the theme's own ground, so it reads over the picture. */
export function NameExtras({ headed, children }: { /** Its first row has no space of its own above it. */ headed: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={[styles.extras, headed && styles.headed]}>{children}</View>;
}

const styleDefinitions = StyleSheet.create({
  root: { overflow: 'hidden', backgroundColor: '#16201B' },
  fill: { flex: 1 },
  dim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(12,16,14,0.36)' },
  dimTop: { position: 'absolute', left: 0, right: 0, top: 0, height: '46%' },
  bar: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  side: { width: 44, height: 40, justifyContent: 'center' },
  back: { width: 44, height: 40, marginLeft: -9, justifyContent: 'center' },
  scroll: { flexGrow: 1 },
  column: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg },
  title: { ...typography.display, fontSize: 30, lineHeight: 36, color: CREAM, textAlign: 'center' },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: 'rgba(255,253,246,0.86)', marginTop: spacing.xs, textAlign: 'center' },
  input: { ...font('600'), fontSize: 44, letterSpacing: -1.2, color: CREAM, textAlign: 'center', width: '100%', minHeight: 64, paddingVertical: 6, paddingHorizontal: 0, marginTop: spacing.lg, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  extras: { marginTop: spacing.xl, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, borderRadius: 16, backgroundColor: colors.bg },
  headed: { paddingTop: spacing.lg },
  foot: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  go: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.radius, backgroundColor: CREAM },
  goQuiet: { backgroundColor: 'rgba(255,253,246,0.24)' },
  goText: { ...font('600'), fontSize: 16, lineHeight: 21, color: DEEP },
  goTextQuiet: { color: 'rgba(255,253,246,0.7)' },
});
