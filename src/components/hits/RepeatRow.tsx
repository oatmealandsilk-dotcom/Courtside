import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Collapse } from '@/components/ui/Collapse';
import type { FoldTogether, FoldTrack } from '@/components/ui/Fold';
import { confirmStopRepeating, repeatTitle, type HitRepeat, type MyRepeat } from '@/features/hits/repeat';
import { dayMoment } from '@/features/hits/anytime';
import { useApp } from '@/store/AppContext';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { LINE_MS, Options } from './HitForm1';

type Choice = 'never' | '1' | '7' | '14';
/** "Every day", "Every Tuesday", "Every other Tuesday": the day the hit is on, so nobody has to work it out. */
const optionsFor = (start: Date): { value: Choice; words: string }[] => {
  const day = dayMoment(start).toLocaleDateString([], { weekday: 'long' });
  return [{ value: 'never', words: 'Never' }, { value: '1', words: 'Every day' }, { value: '7', words: `Every ${day}` }, { value: '14', words: `Every other ${day}` }];
};

/** The answer at its shortest, for beside Level and Who can join. */
export const repeatShort = (v: HitRepeat | null) => (v === null ? 'Never' : v === 1 ? 'Daily' : v === 7 ? 'Weekly' : '2 weeks');
/** The answer in whole words ("Every Tuesday"). */
export const repeatWords = (v: HitRepeat | null, start: Date) => optionsFor(start).find((o) => o.value === (v ? `${v}` : 'never'))!.words;

/**
 * Schedule a hit's Repeat: never, every day, every week or every two weeks. With one picked, a line says how it works. Open,
 * it also has the ones you have going, each with Stop: the one place that has them all, also between two hits or after one
 * was called off.
 */
export function RepeatPanel({ value, start, onChange, open, together, tracks, onDone }: {
  value: HitRepeat | null; /** When the first one starts. */ start: Date; onChange: (v: HitRepeat | null) => void;
  open: boolean; together?: FoldTogether; /** Its three folds', in order. */ tracks?: [FoldTrack, FoldTrack, FoldTrack]; onDone: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [mine, setMine] = useState<MyRepeat[]>([]);
  const load = actions.myRepeats;
  useEffect(() => { let on = true; void load().then((l) => { if (on) setMine(l); }).catch(() => undefined); return () => { on = false; }; }, [load]);
  return (
    <View>
      <Collapse open={open} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={tracks?.[0]}>
        <Options label="Repeat" options={optionsFor(start)} value={value ? (`${value}` as Choice) : 'never'} onChange={(v) => onChange(v === 'never' ? null : (Number(v) as HitRepeat))} onDone={onDone} />
      </Collapse>
      <Collapse open={!!value} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={tracks?.[1]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hint}>After each hit, the next one goes up for you, with the same invites, until you stop it or nobody joins {value === 1 ? 'seven' : 'four'} in a row.{value === 1 ? ' Only the first one alerts the people you invite.' : ''}</Text>
      </Collapse>
      <Collapse open={open && mine.length > 0} duration={LINE_MS} closeDuration={LINE_MS} together={together} track={tracks?.[2]}>
        <View style={styles.mine}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>Repeating now</Text>
          {mine.map((m) => (
            <View key={m.id} style={styles.row}>
              <View style={styles.words}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={styles.name}>{repeatTitle(m.start, m.every)}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.meta}>{m.place}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Stop repeating ${repeatTitle(m.start, m.every)}`} hitSlop={10} style={({ pressed }) => [styles.stop, pressed && styles.dim]}
                onPress={() => confirmStopRepeating(m.id, actions.stopRepeat, () => setMine((l) => l.filter((x) => x.id !== m.id)))}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name}>Stop</Text>
              </Pressable>
            </View>
          ))}
        </View>
      </Collapse>
    </View>
  );
}

// The words are the sheet's own (HitForm1).
const styleDefinitions = StyleSheet.create({
  hint: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingBottom: spacing.md },
  mine: { gap: spacing.xs, paddingBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  words: { flex: 1, minWidth: 0 },
  name: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  meta: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  stop: { minHeight: 44, justifyContent: 'center' },
  dim: { opacity: PRESS_DIM },
});
