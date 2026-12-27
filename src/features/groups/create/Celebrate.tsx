import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import type { GroupLook } from '@/data/types';
import { GroupTile } from '@/features/groups/GroupTile';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The moment a group is ready: its face, big, with a green tick settling
 * at its corner, then a line on who was invited. With Reduce Motion the tick is
 * simply there. `leaving` says the sheet is about to take
 * you to the group by itself (not with a screen reader on: then it waits
 * for "Go to …", so nothing is cut off mid-sentence).
 */

const TILE = 104;

export function Celebrate({ name, look, invited, leaving = true }: { name: string; look: GroupLook; invited: number; leaving?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const reduced = useReducedMotion();
  const pop = useSharedValue(reduced ? 1 : 0);
  const rise = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) { pop.value = 1; rise.value = 1; return; }
    rise.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never });
    pop.value = withDelay(180, withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never }));
  }, [reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  const tileStyle = useAnimatedStyle(() => ({ opacity: rise.value, transform: [{ scale: 0.86 + 0.14 * rise.value }] }));
  const tickStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: rise.value, transform: [{ translateY: 8 * (1 - rise.value) }] }));

  const sent = invited ? `${invited} ${invited === 1 ? 'invite' : 'invites'} sent.` : '';
  const line = leaving ? `${sent}${sent ? ' ' : ''}Taking you to the group…` : sent || 'Its feed is ready for a first post.';
  return (
    <View style={styles.wrap} accessible accessibilityRole="alert" accessibilityLabel={`${name} is ready. ${line}`}>
      <View style={styles.stage}>
        <Animated.View style={tileStyle}>
          <GroupTile name={name} look={look} size={TILE} />
          <Animated.View style={[styles.tick, tickStyle]}>
            <Ionicons name="checkmark" size={20} color={colors.brandInk} />
          </Animated.View>
        </Animated.View>
      </View>
      <Animated.View style={[styles.words, wordsStyle]}>
        <Text style={styles.title} numberOfLines={2}>{`${name} is ready`}</Text>
        <Text style={styles.line}>{line}</Text>
      </Animated.View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.lg },
  stage: { width: 240, height: 144, alignItems: 'center', justifyContent: 'center' },
  tick: {
    position: 'absolute', right: -8, bottom: -8, width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.bg,
  },
  words: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg },
  title: { ...typography.title, fontSize: 26, letterSpacing: -0.5, color: colors.text, textAlign: 'center' },
  line: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
});
