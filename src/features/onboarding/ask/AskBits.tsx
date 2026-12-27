import React, { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The one box a page asks for: what is typed in large type on a line, no frame round it. The page's question is its label. */
export function AskInput({ inputRef, wrong = false, right, onFocus, onBlur, ...rest }: TextInputProps & {
  inputRef?: React.RefObject<TextInput | null>;
  /** What is typed can't be used: the line turns red. */
  wrong?: boolean;
  /** At the end of the line (a small wheel, a mark). */
  right?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const [on, setOn] = useState(false);
  const reveal = useRevealOnFocus();
  const box = useRef<View>(null);
  return (
    <View ref={box} collapsable={false} style={[styles.line, on && styles.lineOn, wrong && styles.lineWrong]}>
      <TextInput
        ref={inputRef}
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.brand}
        maxFontSizeMultiplier={TextScale.TITLE}
        {...rest}
        onFocus={(e) => { setOn(true); reveal(box.current as unknown as Parameters<typeof reveal>[0]); onFocus?.(e); }}
        onBlur={(e) => { setOn(false); onBlur?.(e); }}
        style={styles.input}
      />
      {right}
    </View>
  );
}

/** One line of a list of answers: the name of the thing at the left, the answer at the right, on a hairline. */
export function AskRow({ label, first = false, children }: { label: string; first?: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.row, !first && styles.rowLine]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowEnd}>{children}</View>
    </View>
  );
}

/** A few answers as words, side by side: the one picked in ink with a line under it, the rest quiet. */
export function AskWords<T extends string>({ label, value, options, onChange }: { label: string; value: T | undefined; options: { value: T; label: string }[]; onChange: (next: T) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.options} accessibilityRole="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={o.label} onPress={() => onChange(o.value)} style={({ pressed }) => [styles.option, pressed && { opacity: PRESS_DIM }]}>
            <View style={[styles.optionIn, on && styles.optionOn]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.optionText, on && styles.optionTextOn]}>{o.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The levels in plain words, low to high, each with its number: one tap on the one that sounds like you. */
export function LevelList({ levels, value, system, onChange }: { levels: { label: string; value: number }[]; value: number | null; system: string; onChange: (next: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = value === null ? -1 : levels.findIndex((l, i) => value <= l.value || i === levels.length - 1);
  return (
    <View accessibilityRole="radiogroup" aria-label="Your level">
      {levels.map((l, i) => {
        const on = i === at;
        return (
          <Pressable key={l.label} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={`${l.label}, ${system} ${l.value.toFixed(1)}`} onPress={() => onChange(l.value)} style={({ pressed }) => [styles.level, i > 0 && styles.rowLine, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.levelName, on && styles.levelOn]}>{l.label}</Text>
            {on ? <Ionicons name="checkmark" size={20} color={colors.brand} /> : null}
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.levelNumber, on && styles.levelOn]}>{l.value.toFixed(1)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A short list where one is picked: a line each, a tick on the one that is on. */
export function AskPick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (next: T) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessibilityRole="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={o.label} onPress={() => onChange(o.value)} style={({ pressed }) => [styles.level, styles.pick, i > 0 && styles.rowLine, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.levelName, on && styles.levelOn]}>{o.label}</Text>
            {on ? <Ionicons name="checkmark" size={20} color={colors.brand} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The space each side of a word in AskWords, inside its tap area. */
const OPTION_PAD = 9;

const styleDefinitions = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.borderStrong },
  lineOn: { borderBottomColor: colors.text },
  lineWrong: { borderBottomColor: colors.danger },
  // The browser's own focus box off: the line going dark is the focus.
  input: { flex: 1, minWidth: 0, minHeight: 56, paddingVertical: spacing.sm, paddingHorizontal: 0, ...font('400'), fontSize: 24, letterSpacing: -0.4, color: colors.text, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', columnGap: spacing.md, minHeight: 56 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowLabel: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.text },
  // Wrapped under its label (a narrow phone, large words), it still ends at the right.
  rowEnd: { flexGrow: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.sm },
  // The last word ends on the page's own edge; only its tap area reaches past it.
  options: { flexDirection: 'row', alignItems: 'center', marginRight: -OPTION_PAD },
  option: { height: 48, justifyContent: 'center', paddingHorizontal: OPTION_PAD },
  optionIn: { paddingVertical: 3, borderBottomWidth: 1.5, borderBottomColor: 'transparent' },
  optionOn: { borderBottomColor: colors.text },
  optionText: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  optionTextOn: { ...font('600'), color: colors.text },
  level: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  pick: { minHeight: 56 },
  levelName: { ...typography.body, fontSize: 16, lineHeight: 22, flex: 1, color: colors.text },
  levelNumber: { ...typography.body, minWidth: 34, textAlign: 'right', color: colors.textMuted, fontVariant: ['tabular-nums'] },
  levelOn: { ...font('600'), color: colors.text },
});
