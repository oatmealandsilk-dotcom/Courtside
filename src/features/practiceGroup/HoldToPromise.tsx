import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TextAction } from '@/components/plain/Plain';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { PromiseMark } from './PromiseMark';
import { WEB_HOLD, useHold } from './useHold';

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
  const { state, count, burst, short, fill, press, make, handlers } = useHold({ days, onPromise, onFinished });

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
        {...handlers}
        style={WEB_HOLD}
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
