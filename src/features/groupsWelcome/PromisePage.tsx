import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, ZoomIn, interpolateColor, useAnimatedStyle } from 'react-native-reanimated';

import { TextAction } from '@/components/plain/Plain';
import type { FeedGroup } from '@/data/types';
import { ASK_MEASURE, AskProgress } from '@/features/onboarding/ask/AskPage';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { DAYS_MAX, daysWords } from '@/features/practiceGroup/practiceGroup';
import { WEB_HOLD, useHold } from '@/features/practiceGroup/useHold';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const HOLD = 200;
/** The green disc at rest, and by the time the last quarter of the hold starts. */
const REST = 112;
const NEAR = 1.79;

/** The promise, held: the green grows under the finger a day at a time, then takes the whole screen. */
export function PromisePage({ count, days, week, group, crew, waiting, onPromise, onBack, onDone }: {
  count: SetupCount | null;
  days: number;
  week: 'now' | 'next';
  group: FeedGroup;
  /** First names of who it is for. */
  crew: string[];
  /** Nobody else is in the group yet. */
  waiting: boolean;
  /** Saves it: which week it starts in. Throws a sentence. */
  onPromise: () => Promise<'now' | 'next'>;
  onBack: () => void;
  onDone: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [starts, setStarts] = useState(week);
  const [middle, setMiddle] = useState<number | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const { state, count: held, short, fill, press, make, handlers } = useHold({
    days,
    onPromise: async () => {
      try { setStarts(await onPromise()); return true; } catch (e) {
        showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
        return false;
      }
    },
    onFinished: () => done.current(),
  });
  const made = state === 'made';
  const closed = made || state === 'saving';

  // Drawn at the size that covers the screen and scaled down from it, so its edge is sharp at every size.
  const full = Math.ceil(Math.hypot(width, height) * 1.25);
  const rest = REST / full;
  const flood = useAnimatedStyle(() => {
    const f = fill.value;
    const late = Math.max(0, (f - 0.75) / 0.25);
    const near = rest * (1 + Math.min(f, 0.75) * ((NEAR - 1) / 0.75));
    return { transform: [{ scale: near + (1 - near) * late * late }] };
  });
  const ink = colors.text;
  const muted = colors.textMuted;
  const over = colors.brandInk;
  const title = useAnimatedStyle(() => ({ color: interpolateColor(fill.value, [0.9, 0.96], [ink, over]) }));
  const lead = useAnimatedStyle(() => ({ color: interpolateColor(fill.value, [0.9, 0.96], [muted, over]) }));
  const top = useAnimatedStyle(() => ({ opacity: 1 - fill.value }));
  const disc = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  const words = `I’ll play ${days === DAYS_MAX ? 'every day' : daysWords(days)} ${week === 'now' ? 'this week' : 'next week'}`;
  const who = !crew.length ? 'For your group.' : crew.length > 3 ? `For ${crew[0]}, ${crew[1]} and ${crew.length - 2} more.` : `For ${crew.length === 1 ? crew[0] : `${crew.slice(0, -1).join(', ')} and ${crew[crew.length - 1]}`}.`;
  const label = `Hold to promise ${daysWords(days)}`;
  return (
    <View style={styles.root}>
      {middle === null ? null : (
        <>
          <Animated.View pointerEvents="none" style={[styles.pale, { top: middle - HOLD / 2 }, disc]} />
          <Animated.View pointerEvents="none" style={[styles.flood, { width: full, height: full, borderRadius: full / 2, left: (width - full) / 2, top: middle - full / 2 }, flood]} />
        </>
      )}
      <Animated.View pointerEvents={closed ? 'none' : 'auto'} style={[styles.bar, { paddingTop: space.header - spacing.sm }, top]}>
        <View style={styles.side}><Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} disabled={closed} onPress={onBack} style={({ pressed }) => [styles.back, pressed && { opacity: PRESS_DIM }]}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable></View>
        {count ? <AskProgress count={count} /> : null}
        <View style={styles.side} />
      </Animated.View>
      <View style={styles.words} accessibilityLiveRegion="polite">
        <Animated.Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, title]}>{made ? 'Promise made' : words}</Animated.Text>
        <Animated.Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.lead, lead]}>{made ? (waiting ? 'Your group sees it when they join.' : `${group.name} can see it.`) : who}</Animated.Text>
      </View>
      <View style={styles.middle} onLayout={(e) => setMiddle(e.nativeEvent.layout.y + e.nativeEvent.layout.height / 2)}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: state === 'saving', disabled: made }} accessibilityActions={[{ name: 'activate', label }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') void make(); }} {...handlers} style={[styles.hold, WEB_HOLD]}>
          {made ? <Animated.View key="made" entering={still ? FadeIn : ZoomIn.duration(520).easing(EASE_OUT)}><Text maxFontSizeMultiplier={1} style={styles.madeNumber}>{days}</Text></Animated.View>
            : held ? <Text maxFontSizeMultiplier={1} style={styles.number}>{held}</Text>
              : <Ionicons name="flame" size={44} color={colors.brandInk} />}
        </Pressable>
      </View>
      <View style={[styles.foot, { paddingBottom: space.bottom }]}>
        <Animated.Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.hint, title]}>
          {made ? (starts === 'now' ? 'This week counts' : 'It starts Monday') : state === 'saving' ? 'Saving…' : state === 'holding' ? 'Keep holding…' : 'Hold to keep your promise'}
        </Animated.Text>
        {short && state === 'idle' ? <Animated.View entering={FadeIn.duration(180)}><TextAction small tone="muted" label="Can’t hold? Promise with a tap" onPress={() => { void make(); }} /></Animated.View> : null}
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  pale: { position: 'absolute', left: '50%', width: HOLD, height: HOLD, marginLeft: -HOLD / 2, borderRadius: HOLD / 2, backgroundColor: colors.brandDim },
  flood: { position: 'absolute', backgroundColor: colors.brand },
  bar: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  side: { width: 44, height: 40, justifyContent: 'center' },
  back: { width: 44, height: 40, marginLeft: -9, justifyContent: 'center' },
  words: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  title: { ...typography.display, fontSize: 30, lineHeight: 36, textAlign: 'center' },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: spacing.sm },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hold: { width: HOLD, height: HOLD, borderRadius: HOLD / 2, alignItems: 'center', justifyContent: 'center' },
  number: { ...typography.display, fontSize: 64, lineHeight: 72, color: colors.brandInk, fontVariant: ['tabular-nums'] },
  madeNumber: { ...typography.display, fontSize: 128, lineHeight: 140, color: colors.brandInk, fontVariant: ['tabular-nums'] },
  foot: { minHeight: 120, alignItems: 'center', gap: spacing.sm },
  hint: { ...typography.bodyStrong, textAlign: 'center' },
});
