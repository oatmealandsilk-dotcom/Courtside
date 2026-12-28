import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Collapse } from '@/components/ui/Collapse';
import { repeatWords, type HitRepeat } from '@/features/hits/repeat';
import { TextScale, colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_SHRINK } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

const CHOICES: (HitRepeat | null)[] = [null, 1, 2];

/** Under the day and time in Schedule a hit: once, every week or every two weeks. Repeating, one line says how it works. */
export function RepeatPicker({ value, onChange }: { value: HitRepeat | null; onChange: (v: HitRepeat | null) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const edged = useTheme().theme === 'clean';
  return (
    <View style={styles.wrap}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.label}>Repeat</Text>
      <View style={styles.pills} accessibilityRole="radiogroup" accessibilityLabel="Repeat">
        {CHOICES.map((c) => {
          const on = c === value;
          const words = c ? repeatWords(c) : 'Once';
          return (
            <Pressable key={words} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={words} onPress={() => onChange(c)}
              style={({ pressed }) => [styles.pill, edged && styles.pillEdge, on && styles.chosen, pressed && !on && styles.shrink]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1} style={[styles.text, on && styles.textOn]}>{words}</Text>
            </Pressable>
          );
        })}
      </View>
      <Collapse open={!!value}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>After each hit, the next one goes up for you, with the same invites. Stop any time.</Text>
      </Collapse>
    </View>
  );
}

// The pills are the Game line's own (HitForm1).
const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  label: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text, paddingHorizontal: spacing.xs },
  pills: { flexDirection: 'row', gap: spacing.sm },
  // Each as wide as its words ask, the rest shared out, so "Every 2 weeks" is never cut short.
  pill: { flexGrow: 1, flexShrink: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.chip, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  pillEdge: { borderColor: colors.border },
  chosen: { backgroundColor: colors.brandDim, borderColor: colors.brand },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  text: { ...font('500'), fontSize: 15, color: colors.textMuted },
  textOn: { ...font('600'), color: colors.text },
  hint: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingHorizontal: spacing.xs },
});
