import React from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { LINE_MS, type LineState } from '@/components/hits/HitForm1';
import { useFormInk } from '@/components/hits/formTone';
import { Collapse } from '@/components/ui/Collapse';
import type { FoldTogether } from '@/components/ui/Fold';
import { useShowOpened } from '@/components/ui/useShowOpened';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The lines of a coach's sheets (a practice, their hours, a lesson), under the headline Line of HitForm1. Schedule a hit had
 * them too until its court became the form (Dec 30).
 */

/**
 * One plain line under the headline: what it is in bold, its answer in grey at the end. A tap unfolds what it holds; with
 * nothing to unfold (Players needed), its answer is the control itself.
 */
export function Row({ label, value, control, state = 'rest', together, onToggle, onLayout, children }: {
  label: string; value?: string; control?: React.ReactNode;
  state?: LineState; together?: FoldTogether; onToggle?: () => void; onLayout?: (e: LayoutChangeEvent) => void; children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const open = state === 'open';
  const box = useShowOpened(open, LINE_MS);
  const words = <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.rowLabel}>{label}</Text>;
  if (!onToggle) return <View onLayout={onLayout} style={[styles.rowWrap, styles.row]}>{words}{control}</View>;
  return (
    <View ref={box} collapsable={false} onLayout={onLayout} style={styles.rowWrap}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${label}: ${value ?? ''}`} accessibilityHint={open ? 'Folds it away' : 'Opens the choices'}
        onPress={onToggle} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
        {words}
        <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={open ? 1 : 2} style={styles.rowValue}>{value}</Text>
      </Pressable>
      <Collapse open={open} duration={LINE_MS} closeDuration={LINE_MS} together={together}>
        <View style={styles.rowPanel}>{children}</View>
      </Collapse>
    </View>
  );
}

/** A line whose answers are a few words: they unfold under it, and picking one folds them back. */
export function PickRow<T extends string>({ label, options, value, onChange, onToggle, ...line }: {
  label: string; options: { value: T; words: string; /** Said by a screen reader in place of the words. */ a11y?: string }[]; value: T; onChange: (v: T) => void;
  state: LineState; together?: FoldTogether; onToggle: () => void; onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const tone = useFormInk();
  return (
    <Row label={label} value={options.find((o) => o.value === value)?.words ?? 'Choose'} onToggle={onToggle} {...line}>
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={o.a11y ?? o.words}
              onPress={() => { if (!on) onChange(o.value); onToggle(); }} style={({ pressed }) => [styles.option, pressed && styles.dim]}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.optionText, on && styles.optionOn]}>{o.words}</Text>
              {on ? <Ionicons name="checkmark" size={20} color={tone.fill} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Row>
  );
}

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  rowWrap: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.lg, minHeight: 54 },
  rowLabel: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, flexShrink: 0 },
  rowValue: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
  rowPanel: { paddingBottom: spacing.md },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  optionText: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted },
  optionOn: { ...font('500'), color: colors.text },
});
