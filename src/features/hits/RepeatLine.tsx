import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SwipePressable } from '@/components/SwipePressable';
import type { HitRequest } from '@/data/types';
import { confirmStopRepeating, repeatWords } from '@/features/hits/repeat';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** "Every week" on a hit that repeats (its card and its page); on your own, Stop repeating at its end. */
export function RepeatLine({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, actions } = useApp();
  if (!hit.repeats) return null;
  return (
    <View style={styles.row}>
      <Ionicons name="repeat" size={16} color={colors.textMuted} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.words}>{repeatWords(hit.repeats)}</Text>
      {hit.authorId === currentUserId ? (
        <SwipePressable accessibilityRole="button" accessibilityLabel="Stop repeating this hit" hitSlop={12}
          onPress={(e) => { e.stopPropagation?.(); confirmStopRepeating(hit.id, actions.stopRepeating); }} style={({ pressed }) => [styles.stop, pressed && styles.dim]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.stopText}>Stop repeating</Text>
        </SwipePressable>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  words: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  stop: { marginLeft: 'auto', paddingLeft: spacing.sm },
  stopText: { ...typography.small, ...font('600'), color: colors.text },
  dim: { opacity: PRESS_DIM },
});
