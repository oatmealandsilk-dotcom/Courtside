import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SurfacePreference } from '@/data/types';
import { surfaceSlot } from '@/features/players/tennisProfile';
import { colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

const SURFACES: { value: SurfacePreference; label: string }[] = [
  { value: 'hard', label: 'Hard' },
  { value: 'clay', label: 'Clay' },
  { value: 'grass', label: 'Grass' },
  { value: 'indoor', label: 'Indoor' },
];

/** The four surfaces as four little courts from above; a tap paints the big one. */
export function SurfacePicks({ value, onChange }: { value: SurfacePreference | undefined; onChange: (next: SurfacePreference) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.surfaces} accessibilityRole="radiogroup" aria-label="Surface">
      {SURFACES.map((s) => {
        const on = value === s.value;
        return (
          <Pressable key={s.value} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on} accessibilityLabel={s.label} onPress={() => onChange(s.value)} style={({ pressed }) => [styles.surface, pressed && { opacity: PRESS_DIM }]}>
            <View style={[styles.ring, on && styles.ringOn]}>
              <View style={[styles.court, { backgroundColor: s.value === 'indoor' ? colors.surfaceOther : colors[surfaceSlot(s.value)] }]}>
                <View style={styles.lines}>
                  <View style={styles.box} />
                  <View style={styles.net} />
                  <View style={styles.box} />
                </View>
              </View>
            </View>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.name, on && styles.nameOn]}>{s.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The levels as steps, low to high: one tap on the one that sounds like you, its words under them. The exact number stays below. */
export function LevelSteps({ levels, value, system, onChange }: { levels: { label: string; value: number }[]; value: number | null; system: string; onChange: (next: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = value === null ? -1 : levels.findIndex((l, i) => value <= l.value || i === levels.length - 1);
  return (
    <View style={styles.levels}>
      <View style={styles.steps} accessibilityRole="radiogroup" aria-label="Your level">
        {levels.map((l, i) => (
          <Pressable key={l.label} accessibilityRole="radio" accessibilityState={{ checked: i === at, selected: i === at }} aria-checked={i === at} accessibilityLabel={`${l.label}, ${system} ${l.value.toFixed(1)}`} onPress={() => onChange(l.value)} style={({ pressed }) => [styles.step, pressed && { opacity: PRESS_DIM }]}>
            <View style={[styles.bar, { height: 18 + i * 7 }, i <= at && styles.barOn]} />
          </Pressable>
        ))}
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityLiveRegion="polite" style={[styles.said, at < 0 && styles.saidNot]}>{at < 0 ? 'Tap a step, or type your rating' : levels[at].label}</Text>
    </View>
  );
}

const line = 'rgba(255, 255, 255, 0.85)';
const styleDefinitions = StyleSheet.create({
  surfaces: { flexDirection: 'row', gap: spacing.sm },
  surface: { flex: 1, alignItems: 'center', gap: spacing.sm },
  ring: { alignSelf: 'stretch', padding: 3, borderWidth: 2, borderColor: 'transparent', borderRadius: radius.md + 4 },
  ringOn: { borderColor: colors.brand },
  court: { height: 112, borderRadius: radius.md, padding: 11 },
  lines: { flex: 1, borderWidth: 1.5, borderColor: line, alignItems: 'center', justifyContent: 'space-between' },
  box: { width: 1.5, height: '27%', marginVertical: '22%', backgroundColor: line },
  net: { position: 'absolute', left: -5, right: -5, top: '50%', height: 2, marginTop: -1, backgroundColor: line },
  name: { ...font('500'), fontSize: 14, color: colors.textMuted },
  nameOn: { ...font('600'), color: colors.text },
  levels: { gap: spacing.sm },
  steps: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  step: { flex: 1, height: 72, justifyContent: 'flex-end' },
  bar: { borderRadius: 5, backgroundColor: colors.border },
  barOn: { backgroundColor: colors.brand },
  said: { ...typography.heading, color: colors.text },
  saidNot: { ...font('400'), fontSize: 15, color: colors.textMuted },
});
