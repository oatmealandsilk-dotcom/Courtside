import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeInRight, FadeOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clockText, elapsedMs, liveState, spokenClock, useLiveNow } from '@/features/activity/liveSession';
import { useApp } from '@/store/AppContext';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { colors, font } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

const IN = FadeInRight.duration(240).easing(EASE_OUT);
const OUT = FadeOutRight.duration(160);

/**
 * The way back to a hit's clock from a page with no tab bar, so no LiveBar either (a chat, the full map): a small tab at
 * the screen's right edge, under the page's own top row, with the time on it (Dec 31, Robert: "a clear button clear way
 * to go back to the timer").
 */
export function TimerTab({ lower = false }: { /** The full map: under its row of filters too. */ lower?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { liveSession: s } = useApp();
  const insets = useSafeAreaInsets();
  const state = s ? liveState(s) : 'finished';
  const now = useLiveNow(!!s && state === 'running');
  if (!s) return null;
  const ms = elapsedMs(s, now);
  return (
    <Reanimated.View entering={IN} exiting={OUT} style={[styles.place, { top: insets.top + (lower ? 116 : 66) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Back to timer, ${spokenClock(ms)}`} onPress={() => router.push('/hit-clock')} style={({ pressed }) => [styles.tab, pressed && { opacity: PRESS_DIM }]}>
        <Ionicons name={state === 'paused' ? 'pause' : 'stopwatch-outline'} size={17} color={colors.brandInk} />
        <Text maxFontSizeMultiplier={1.1} style={styles.time}>{clockText(ms)}</Text>
      </Pressable>
    </Reanimated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  place: { position: 'absolute', right: 0, zIndex: 29 },
  tab: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 14, paddingRight: 12, borderTopLeftRadius: 22, borderBottomLeftRadius: 22, backgroundColor: colors.brand, boxShadow: '0px 6px 18px rgba(0, 0, 0, 0.18)' },
  time: { ...font('700'), fontSize: 15, color: colors.brandInk, fontVariant: ['tabular-nums'] },
});
