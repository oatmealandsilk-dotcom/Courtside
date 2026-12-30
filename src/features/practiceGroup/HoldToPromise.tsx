import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TextAction } from '@/components/plain/Plain';
import * as haptics from '@/lib/haptics';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { PromiseMark, finishMs } from './PromiseMark';

/** How long it is held: a second for one day, up to 2.8 for seven. The auto-tester holds longer than this. */
const holdMs = (days: number) => 700 + days * 300;
/** How long "Promise made" stays before the page moves on: its finish, and a moment to read it. */
const doneMs = (days: number) => Math.max(1600, finishMs(days) + 700);

/**
 * Hold to make the week's promise (Dec 25, owner: "For the weekly commit thing make it like latent where you hold to
 * keep promise"): the promise in words, and a circle that fills while a finger (or Space, or the mouse) stays on it.
 * It counts the days as it fills, and more days are a bigger promise: a longer hold, a firmer tap with each day, a
 * wider mark and a fuller finish (Dec 28, owner: "a seven day streak promise is greater than a one day").
 * Let go early and it empties. A screen reader's double tap does it at once, and after one short press a plain button
 * comes up under it, for anyone who can't hold.
 */
export function HoldToPromise({ days, words, label, kept, onPromise, onFinished }: {
  /** How many days it promises. */
  days: number;
  /** The promise itself: "I’ll play 4 days this week". */
  words: string;
  /** What the circle says to a screen reader: "Hold to promise 4 days". */
  label: string;
  /** Under it once it is made. */
  kept: string;
  /** Saves it; false when it didn't (it has said why), and the circle empties. */
  onPromise: () => Promise<boolean>;
  /** A moment after it is made. */
  onFinished: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const [state, setState] = useState<'idle' | 'holding' | 'saving' | 'made'>('idle');
  // The days filled so far, counted out in the circle.
  const [count, setCount] = useState(0);
  const [burst, setBurst] = useState(0);
  const [short, setShort] = useState(false);
  const fill = useSharedValue(0);
  const press = useSharedValue(1);
  const timers = useRef<{ full?: ReturnType<typeof setTimeout>; steps?: ReturnType<typeof setTimeout>[]; end?: ReturnType<typeof setTimeout> }>({});
  const busy = useRef(false);
  // Refs, not state: a quick tap lifts before the page has drawn again.
  const holding = useRef(false);
  const downAt = useRef(0);
  const alive = useRef(true);
  const stop = () => { clearTimeout(timers.current.full); timers.current.steps?.forEach(clearTimeout); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); clearTimeout(timers.current.end); }; }, []);

  const empty = () => { setCount(0); cancelAnimation(fill); fill.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.quad) }); };
  const make = async () => {
    if (busy.current) return;
    busy.current = true;
    holding.current = false;
    stop();
    setState('saving');
    fill.value = withTiming(1, { duration: 120 });
    setCount(days);
    const ok = await onPromise();
    if (!alive.current) return;
    if (!ok) { busy.current = false; setState('idle'); empty(); return; }
    haptics.promised(days);
    setState('made');
    setBurst((n) => n + 1);
    press.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) });
    timers.current.end = setTimeout(onFinished, doneMs(days));
  };
  const down = () => {
    if (busy.current) return;
    stop();
    const ms = holdMs(days);
    haptics.tap();
    holding.current = true;
    downAt.current = Date.now();
    setState('holding');
    setCount(0);
    press.value = withTiming(0.95, { duration: 160 });
    fill.value = withTiming(1, { duration: ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    // The last day is the finish itself.
    timers.current.steps = Array.from({ length: days - 1 }, (_, i) => setTimeout(() => { setCount(i + 1); haptics.promiseDay(i + 1); }, (ms * (i + 1)) / days));
    timers.current.full = setTimeout(() => { void make(); }, ms);
  };
  const up = () => {
    if (!busy.current) press.value = withTiming(1, { duration: 160 });
    if (busy.current || !holding.current) return;
    holding.current = false;
    stop();
    setState('idle');
    setShort(true);
    empty();
  };

  const circle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const made = state === 'made';

  return (
    <View style={styles.block}>
      {/* Room for two lines always: "every day" takes one where "4 days a week" takes two, and the days moved under the finger that picked them. */}
      <View style={styles.wordsRoom}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.words}>{words}</Text></View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: state === 'saving', disabled: made }}
        accessibilityActions={[{ name: 'activate', label }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') void make(); }}
        onPressIn={down}
        onPressOut={up}
        // A browser's screen reader sends a press with no finger down first: that is its double tap.
        onPress={() => { if (Date.now() - downAt.current > holdMs(days)) void make(); }}
        // A long press of its own, so a phone's browser never takes the hold for one of its own.
        onLongPress={() => undefined}
        style={WEB_HOLD}
        {...(Platform.OS === 'web' ? { onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() } : null)}
      >
        <Animated.View style={circle}>
          <PromiseMark days={days} fill={fill} burst={burst}>
            {made ? (
              <Animated.View entering={FadeIn.duration(260)} style={styles.done}>
                <Text maxFontSizeMultiplier={1} style={[styles.count, { fontSize: 30 + days * 4, lineHeight: 34 + days * 4 }]}>{days}</Text>
                <Text maxFontSizeMultiplier={1} style={styles.unit}>{days === 1 ? 'day' : 'days'}</Text>
              </Animated.View>
            ) : count > 0 ? <Text maxFontSizeMultiplier={1} style={styles.count}>{count}</Text>
              : <Ionicons name="flame" size={32} color={colors.brandInk} />}
          </PromiseMark>
        </Animated.View>
      </Pressable>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.hint, made && styles.hintMade]}>
        {made ? kept : state === 'saving' ? 'Saving…' : state === 'holding' ? 'Keep holding…' : 'Hold to promise'}
      </Text>
      {short && state === 'idle' ? <Animated.View entering={FadeIn.duration(180)}><TextAction small tone="muted" label="Can’t hold? Promise with a tap" onPress={() => { void make(); }} /></Animated.View> : null}
    </View>
  );
}

/** The browser's own answers to a held finger (selecting words, the callout, a scroll that ends the hold) stay out of it. */
const WEB_HOLD = Platform.OS === 'web' ? ({ userSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none', cursor: 'pointer' } as unknown as ViewStyle) : undefined;

const styleDefinitions = StyleSheet.create({
  block: { alignItems: 'center', gap: spacing.md, paddingBottom: spacing.sm },
  words: { ...typography.display, fontSize: 24, lineHeight: 30, color: colors.text, textAlign: 'center' },
  wordsRoom: { minHeight: 60, justifyContent: 'center' },
  done: { alignItems: 'center' },
  count: { ...typography.display, fontSize: 32, lineHeight: 38, color: colors.brandInk, fontVariant: ['tabular-nums'] },
  unit: { ...typography.smallStrong, color: colors.brandInk },
  hint: { ...typography.bodyStrong, color: colors.textMuted, textAlign: 'center' },
  hintMade: { color: colors.brand },
});
