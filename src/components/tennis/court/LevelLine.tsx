import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PlayerProfile } from '@/data/types';
import type { levelWords } from '@/features/players/makeover/facts';
import { ratingBand } from '@/features/players/ratingScales';
import { colors, font, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { Ball } from './Ball';

const BALL = 26;
/** The ends of each scale a number sits on. ITF counts down to 1, so it has no line. */
const ENDS = { UTR: [1, 16], NTRP: [1, 7] } as const;

/** Your level: the number, what it is in words, and a ball lying where it falls on its scale. */
export function LevelLine({ profile, level }: { profile: PlayerProfile; level: NonNullable<ReturnType<typeof levelWords>> }) {
  const styles = useThemedStyles(styleDefinitions);
  const system = profile.skillSystem === 'ITF' ? null : profile.skillSystem === 'UTR' ? 'UTR' : 'NTRP';
  const line = [system ? ratingBand(system, profile.rating) : level.scale, level.mark].filter(Boolean).join(' · ');
  const ends = system ? ENDS[system] : null;
  const at = ends ? Math.min(1, Math.max(0, (profile.rating - ends[0]) / (ends[1] - ends[0]))) : 0;
  return (
    <View accessible accessibilityLabel={`Your ${level.name}: ${level.figure}, ${level.scale}. ${line}`}>
      <View style={styles.row}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.figure}>{level.figure}</Text>
        <View style={styles.grow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{level.name}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
        </View>
      </View>
      {ends ? (
        <View style={styles.scale}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.end}>{ends[0]}</Text>
          <View style={styles.track}>
            {/* A mark for each whole number, green up to yours: marks and not a bar, so it is not taken for something to slide. */}
            <View style={styles.marks}>
              {Array.from({ length: ends[1] - ends[0] + 1 }, (_, i) => <View key={i} style={[styles.mark, ends[0] + i <= profile.rating && styles.reached]} />)}
            </View>
            <View style={styles.lane}><View style={[styles.ball, { left: `${at * 100}%` }]}><Ball size={BALL} /></View></View>
          </View>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.end}>{ends[1]}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  figure: { ...font('600'), fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: colors.brand, fontVariant: ['tabular-nums'] },
  name: { ...font('600'), fontSize: 16, lineHeight: 21, color: colors.text },
  line: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  scale: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  end: { ...typography.small, lineHeight: 18, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 34, justifyContent: 'center' },
  lane: { position: 'absolute', left: 0, right: BALL, top: 4 },
  // Half a ball in from each end, so it lies wholly on the line at both.
  marks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: BALL / 2 - 1 },
  mark: { width: 2, height: 10, borderRadius: 1, backgroundColor: colors.borderStrong },
  reached: { height: 14, backgroundColor: colors.brand },
  ball: { position: 'absolute', width: BALL, height: BALL },
});
