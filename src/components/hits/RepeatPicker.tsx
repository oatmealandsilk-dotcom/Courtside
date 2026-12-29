import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Collapse } from '@/components/ui/Collapse';
import { confirmStopRepeating, repeatTitle, repeatWords, type HitRepeat, type MyRepeat } from '@/features/hits/repeat';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

const CHOICES: (HitRepeat | null)[] = [null, 1, 7, 14];

/** Under the day and time in Schedule a hit: once, every day, every week or every two weeks. Repeating, one line says how it works. Then the ones you have going, each
 * with Stop: the one place that has them all, also between two hits or after one was called off. */
export function RepeatPicker({ value, onChange }: { value: HitRepeat | null; onChange: (v: HitRepeat | null) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [mine, setMine] = useState<MyRepeat[]>([]);
  const load = actions.myRepeats;
  useEffect(() => { let on = true; void load().then((l) => { if (on) setMine(l); }).catch(() => undefined); return () => { on = false; }; }, [load]);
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
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>After each hit, the next one goes up for you, with the same invites, until you stop it or nobody joins {value === 1 ? 'seven' : 'four'} in a row.{value === 1 ? ' Only the first one alerts the people you invite.' : ''}</Text>
      </Collapse>
      {mine.length ? (
        <View style={styles.mine}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>Repeating now</Text>
          {mine.map((m) => (
            <View key={m.id} style={styles.row}>
              <View style={styles.rowWords}>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.text, styles.textOn]}>{repeatTitle(m.start, m.every)}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.rowPlace}>{m.place}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Stop repeating ${repeatTitle(m.start, m.every)}`} hitSlop={10} style={({ pressed }) => [styles.stop, pressed && styles.dim]}
                onPress={() => confirmStopRepeating(m.id, actions.stopRepeat, () => setMine((l) => l.filter((x) => x.id !== m.id)))}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.text, styles.textOn]}>Stop</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// The pills are the Game line's own (HitForm1).
const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  label: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text, paddingHorizontal: spacing.xs },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Two by two, so "Every 2 weeks" is never cut short.
  pill: { flexGrow: 1, flexBasis: '40%', minHeight: 44, paddingHorizontal: 12, borderRadius: radius.chip, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  pillEdge: { borderColor: colors.border },
  chosen: { backgroundColor: colors.brandDim, borderColor: colors.brand },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  text: { ...font('500'), fontSize: 15, color: colors.textMuted },
  textOn: { ...font('600'), color: colors.text },
  mine: { gap: spacing.xs, paddingTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingHorizontal: spacing.xs },
  rowWords: { flex: 1, minWidth: 0 },
  rowPlace: { ...typography.small, color: colors.textMuted },
  stop: { minHeight: 44, justifyContent: 'center' },
  dim: { opacity: PRESS_DIM },
  hint: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingHorizontal: spacing.xs },
});
