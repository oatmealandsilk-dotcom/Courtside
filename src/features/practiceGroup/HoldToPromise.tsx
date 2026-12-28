import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { Easing, ZoomIn, cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TextAction } from '@/components/plain/Plain';
import * as haptics from '@/lib/haptics';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/** How long it is held. */
const HOLD_MS = 1500;
/** A tick under the finger this often while it fills. */
const TICK_MS = 250;
/** How long "Promise made" stays before the page moves on. */
const DONE_MS = 1600;
const SIZE = 136;
const CORE = 76;

/**
 * Hold to make the week's promise (Dec 25, owner: "For the weekly commit thing make it like latent where you hold to
 * keep promise"): the promise in words, and a circle that fills while a finger (or Space, or the mouse) stays on it.
 * Let go early and it empties. A screen reader's double tap does it at once, and after one short press a plain button
 * comes up under it, for anyone who can't hold.
 */
export function HoldToPromise({ words, label, kept, onPromise, onFinished }: {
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
  const [short, setShort] = useState(false);
  const fill = useSharedValue(0);
  const press = useSharedValue(1);
  const timers = useRef<{ full?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setInterval>; end?: ReturnType<typeof setTimeout> }>({});
  const busy = useRef(false);
  // Refs, not state: a quick tap lifts before the page has drawn again.
  const holding = useRef(false);
  const downAt = useRef(0);
  const alive = useRef(true);
  const stop = () => { clearTimeout(timers.current.full); clearInterval(timers.current.tick); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); clearTimeout(timers.current.end); }; }, []);

  const empty = () => { cancelAnimation(fill); fill.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.quad) }); };
  const make = async () => {
    if (busy.current) return;
    busy.current = true;
    holding.current = false;
    stop();
    setState('saving');
    fill.value = withTiming(1, { duration: 120 });
    const ok = await onPromise();
    if (!alive.current) return;
    if (!ok) { busy.current = false; setState('idle'); empty(); return; }
    haptics.reward();
    setState('made');
    press.value = withSpring(1.06, { damping: 30, stiffness: 220, mass: 1 });
    timers.current.end = setTimeout(onFinished, DONE_MS);
  };
  const down = () => {
    if (busy.current) return;
    stop();
    haptics.tap();
    holding.current = true;
    downAt.current = Date.now();
    setState('holding');
    press.value = withTiming(0.95, { duration: 160 });
    fill.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear });
    timers.current.tick = setInterval(haptics.tick, TICK_MS);
    timers.current.full = setTimeout(() => { void make(); }, HOLD_MS);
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
  const core = useAnimatedStyle(() => ({ transform: [{ scale: (CORE + (SIZE - CORE) * fill.value) / SIZE }] }));
  const made = state === 'made';

  return (
    <View style={styles.block}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.words}>{words}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: state === 'saving', disabled: made }}
        accessibilityActions={[{ name: 'activate', label }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') void make(); }}
        onPressIn={down}
        onPressOut={up}
        // A browser's screen reader sends a press with no finger down first: that is its double tap.
        onPress={() => { if (Date.now() - downAt.current > HOLD_MS) void make(); }}
        // A long press of its own, so a phone's browser never takes the hold for one of its own.
        onLongPress={() => undefined}
        style={WEB_HOLD}
        {...(Platform.OS === 'web' ? { onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() } : null)}
      >
        <Animated.View style={[styles.circle, circle]}>
          <Animated.View style={[styles.core, core]} />
          {made
            ? <Animated.View entering={ZoomIn.duration(260)}><Ionicons name="checkmark" size={52} color={colors.brandInk} /></Animated.View>
            : <Ionicons name="flame" size={36} color={colors.brandInk} />}
        </Animated.View>
      </Pressable>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.hint, made && styles.hintMade]}>
        {made ? kept : state === 'saving' ? 'Saving…' : state === 'holding' ? 'Keep holding…' : 'Hold to promise'}
      </Text>
      {short && state === 'idle' ? <TextAction small tone="muted" label="Can’t hold? Promise with a tap" onPress={() => { void make(); }} /> : null}
    </View>
  );
}

/** The browser's own answers to a held finger (selecting words, the callout, a scroll that ends the hold) stay out of it. */
const WEB_HOLD = Platform.OS === 'web' ? ({ userSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none', cursor: 'pointer' } as unknown as ViewStyle) : undefined;

const styleDefinitions = StyleSheet.create({
  block: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  words: { ...typography.display, fontSize: 24, lineHeight: 30, color: colors.text, textAlign: 'center' },
  circle: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  core: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.brand },
  hint: { ...typography.bodyStrong, color: colors.textMuted, textAlign: 'center' },
  hintMade: { color: colors.brand },
});
