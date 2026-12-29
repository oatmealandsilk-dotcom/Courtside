import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TextScale, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * One question of the Schedule a hit sheet and its answers as plain words in a row: the chosen one in ink with a line under
 * it, the others quiet. No box, pill or icon (Dec 28, owner, of the pills and grey boxes before: "seems too AI"). Every
 * answer is in view, one tap each.
 */
export function ChoiceWords<T extends string | number>({ label, a11yLabel, options, value, onChange, hint, disabled = false, scrolls = false }: {
  /** Left out where the row above already asks. */
  label?: string;
  /** What a screen reader calls the row, when there is no label. */
  a11yLabel?: string;
  options: { value: T; words: string; /** Said by a screen reader in place of the words. */ a11y?: string; disabled?: boolean }[];
  value: T; onChange: (v: T) => void;
  /** Only when there is something the answers don't already say. */
  hint?: string | null;
  disabled?: boolean;
  /** One row that scrolls sideways, for answers that can be many or long (group names). */
  scrolls?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const words = options.map((o) => {
    const on = o.value === value;
    const off = disabled || !!o.disabled;
    return (
      <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on, disabled: off }} aria-checked={on} accessibilityLabel={o.a11y ?? o.words} disabled={off}
        onPress={() => { if (!on) onChange(o.value); }} style={({ pressed }) => [styles.choice, typeof o.value === 'number' && styles.number, pressed && !on && styles.dim]}>
        <View style={[styles.under, on && styles.underOn]}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.text, on && styles.textOn, !!o.disabled && styles.textOff]}>{o.words}</Text>
        </View>
      </Pressable>
    );
  });
  return (
    <View>
      {label ? <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{label}</Text> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label ?? a11yLabel}>
        {scrolls ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.scroll}>{words}</ScrollView>
          : <View style={styles.words}>{words}</View>}
      </View>
      {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityLiveRegion="polite" style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  label: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  // Each word is 44 tall and reaches half the gap to its neighbours, so there is no dead space between two of them.
  words: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -10 },
  scroll: { marginHorizontal: -10 },
  choice: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  number: { minWidth: 44, alignItems: 'flex-start' },
  under: { paddingBottom: 2, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  underOn: { borderBottomColor: colors.text },
  text: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  textOn: { color: colors.text },
  textOff: { color: colors.textFaint },
  hint: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
