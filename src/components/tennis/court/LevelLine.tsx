import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PlayerProfile } from '@/data/types';
import type { levelWords } from '@/features/players/makeover/facts';
import { ratingHidden } from '@/features/players/ratingProof';
import { ratingBand } from '@/features/players/ratingScales';
import { colors, font, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { Ball } from './Ball';

const BALL = 26;
/** The ends of each scale a number sits on. ITF counts down to 1, so it has no line. */
const ENDS = { UTR: [1, 16], NTRP: [1, 7] } as const;

/** A level: the number, what it is in words, and a ball lying where it falls on its scale. Someone else's says how it is to yours (`beside`), a ring where you are. */
export function LevelLine({ profile, level, beside, mine: mineOwn = false }: { mine?: boolean; profile: PlayerProfile; level: NonNullable<ReturnType<typeof levelWords>>; beside?: PlayerProfile }) {
  const styles = useThemedStyles(styleDefinitions);
  const system = profile.skillSystem === 'ITF' ? null : profile.skillSystem === 'UTR' ? 'UTR' : 'NTRP';
  const ends = system ? ENDS[system] : null;
  const place = (rating: number) => (ends ? Math.min(1, Math.max(0, (rating - ends[0]) / (ends[1] - ends[0]))) : 0);
  const at = place(profile.rating);
  // Yours only on the same scale, and only a number that shows: one waiting for its check has none.
  const mine = ends && beside && beside.skillSystem === profile.skillSystem && beside.rating > 0 && !beside.ratingClaim && !ratingHidden(beside) ? beside.rating : null;
  const gap = mine === null ? 0 : Math.round((profile.rating - mine) * 10) / 10;
  const versus = mine === null ? '' : !gap ? 'Same level as you' : `${Math.abs(gap).toFixed(1)} ${gap > 0 ? 'above' : 'below'} you`;
  const line = [system ? ratingBand(system, profile.rating) : level.scale, level.mark, versus].filter(Boolean).join(' · ');
  // Too close to the ball to be seen beside it: the words alone say it.
  const ring = mine !== null && Math.abs(place(mine) - at) > 0.07 ? place(mine) : null;
  return (
    <View accessible accessibilityLabel={`${mineOwn ? 'Your ' : ''}${level.name}: ${[level.figure, ends ? level.scale : '', line].filter(Boolean).join('. ')}`}>
      <View style={styles.row}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.figure}>{level.figure}</Text>
        <View style={styles.grow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{level.name}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
        </View>
      </View>
      {ends ? (
        <View style={[styles.scale, ring !== null && styles.scaleYou]}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.end}>{ends[0]}</Text>
          <View style={styles.track}>
            {/* A mark for each whole number, green up to yours: marks and not a bar, so it is not taken for something to slide. */}
            <View style={styles.marks}>
              {Array.from({ length: ends[1] - ends[0] + 1 }, (_, i) => <View key={i} style={[styles.mark, ends[0] + i <= profile.rating && styles.reached]} />)}
            </View>
            {ring !== null ? <View style={styles.lane}><View style={[styles.you, { left: `${ring * 100}%` }]}><View style={styles.ring} /><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.youWord}>You</Text></View></View> : null}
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
  scaleYou: { marginBottom: 14 },
  end: { ...typography.small, lineHeight: 18, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 34, justifyContent: 'center' },
  lane: { position: 'absolute', left: 0, right: BALL, top: 4 },
  // Half a ball in from each end, so it lies wholly on the line at both.
  marks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: BALL / 2 - 1 },
  mark: { width: 2, height: 10, borderRadius: 1, backgroundColor: colors.borderStrong },
  reached: { height: 14, backgroundColor: colors.brand },
  you: { position: 'absolute', width: BALL, top: 5, alignItems: 'center' },
  ring: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.text, backgroundColor: colors.bg },
  youWord: { fontSize: 12, lineHeight: 16, marginTop: 5, width: 34, textAlign: 'center', color: colors.textMuted },
  ball: { position: 'absolute', width: BALL, height: BALL },
});
