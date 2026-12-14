import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { PixelRatio, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { colors, font } from '@/theme';
import { Figure, inkPull, seatedLine } from './Duration';
import { ZoneRows } from './ZoneRows';
import { BETTER, labelWords } from './popupLook';

/*
 * The stats pop-up's numbers as one labelled grid (Oct 8, owner: "Ok pop up
 * one then. Ship 1", the "Stats grid" look). Everything above it (what it
 * was, the time, "over your usual", who and where) and everything below it
 * (the "Only you" box, Share, Edit, Rematch, the tracker's name) is the
 * pop-up's own and stays as it was. Only what the post shares is drawn here:
 * a workout's distance, heart rate, calories, Strain (on the pop-up only when
 * the post shares it), minutes in zones 4–5, and a match's sets. A number the
 * post does not have is simply not there, and the grid closes up around it;
 * nothing is made up. The heart-rate zones' rows go under it, as before.
 */

/** A number on the pop-up, as the post shares it; `spoken` is its name in full, for a screen reader ("Average heart rate"). */
export type StatNumber = { key: string; label: string; spoken: string; value: number; unit?: string; dec?: boolean };

type Cell = { key: string; label: string; n?: StatNumber; text?: string; said: string };

/** What a screen reader says for a cell: the counting figure is hidden from it, so the cell says its name and number in one go. */
const UNIT_WORDS: Record<string, string> = { bpm: 'beats per minute', min: 'minutes', km: 'kilometers', mi: 'miles' };
const spokenNumber = (n: StatNumber) => `${n.spoken}, ${n.dec ? n.value.toFixed(1) : Math.round(n.value)}${n.unit ? ` ${UNIT_WORDS[n.unit] ?? n.unit}` : ''}`;

/**
 * 'better' (popupLook): how many go side by side. Four in one row, or two by
 * two where four do not fit (a small phone, larger text); five or six in rows
 * of three, or of two with larger text on the smallest phones.
 */
function acrossBetter(count: number, width: number): number {
  const room = Math.min(width, 420) - 2 * 20;
  const widest = 74 * (Platform.OS === 'web' ? 1 : Math.min(1.2, PixelRatio.getFontScale())); // "165 bpm"
  const fits = (n: number) => (room - (n - 1) * COLUMN_GAP) / n >= widest;
  if (count <= 3) return Math.max(1, count);
  if (count === 4) return fits(4) ? 4 : 2;
  return fits(3) ? 3 : 2;
}
const COLUMN_GAP = 10;

export function StatsGrid({ numbers, sets, zones, play }: {
  /** What the post shares, most telling first. */
  numbers: StatNumber[];
  /** "2–1": sets taken on a match's score, when there is one. */
  sets: string | null;
  zones: number[] | null;
  play: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const cells: Cell[] = [
    ...numbers.map((n) => ({ key: n.key, label: n.label, n, said: spokenNumber(n) })),
    ...(sets ? [{ key: 'sets', label: labelWords('SETS', 'Sets'), text: sets, said: `Sets, ${sets.replace('–', ' to ')}` }] : []),
  ];
  const { width } = useWindowDimensions();
  // Three across; four go two and two rather than three and one.
  const across = BETTER ? acrossBetter(cells.length, width) : cells.length === 4 ? 2 : Math.min(3, Math.max(1, cells.length));
  const rows: Cell[][] = [];
  for (let i = 0; i < cells.length; i += across) rows.push(cells.slice(i, i + across));
  return (
    <>
      {rows.length ? (
        <View style={[styles.grid, BETTER && styles.gridBetter]}>
          {rows.map((row, r) => (
            <View key={r} style={[styles.row, BETTER ? styles.rowBetter : r > 0 && styles.rowRule]}>
              {/* A short last row keeps its empty places, so every number sits in its column. */}
              {Array.from({ length: across }, (_, i) => row[i]).map((c, i) => (
                <View key={c?.key ?? `empty-${i}`} style={[styles.cell, BETTER && styles.cellBetter]} accessible={!!c} accessibilityRole={c ? 'text' : undefined} accessibilityLabel={c?.said}>
                  {c ? (
                    <>
                      <Text style={BETTER ? styles.words : styles.label} numberOfLines={1} maxFontSizeMultiplier={1.2}>{c.label}</Text>
                      {c.n ? (
                        <Figure value={c.n.value} part={c.n.dec ? 'dec1' : BETTER ? 'grouped' : 'int'} unit={c.n.unit} size={28} color={colors.text} unitColor={colors.textMuted} play={play} delay={200 + r * 60} seated={BETTER} />
                      ) : (
                        <Text style={[styles.text, BETTER && seatedLine(28, 31), BETTER && { marginLeft: inkPull(c.text ?? '', 28) }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{c.text}</Text>
                      )}
                    </>
                  ) : null}
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {zones ? (
        <>
        {BETTER && rows.length ? <View style={styles.rule} /> : null}
        <View style={[styles.zones, BETTER && styles.zonesBetter]}>
          <Text style={BETTER ? styles.words : styles.label} maxFontSizeMultiplier={1.2}>{labelWords('HEART RATE ZONES', 'Heart rate zones')}</Text>
          <ZoneRows zones={zones} play={play} quietZeros={BETTER} />
        </View>
        </>
      ) : null}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  label: { ...font('600'), fontSize: 11, letterSpacing: 0.66, color: colors.textMuted },
  // 'better' (popupLook): names in normal words, 4 from a name to its number, and lines only between the groups.
  words: { ...font('500'), fontSize: 13, lineHeight: 16, color: colors.textMuted },
  gridBetter: { marginTop: 0, gap: 16 },
  rowBetter: { paddingVertical: 0, gap: COLUMN_GAP },
  cellBetter: { gap: 4 },
  zonesBetter: { marginTop: 0 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  zones: { gap: 6, marginTop: 4 },
  grid: { marginTop: -6 },
  row: { flexDirection: 'row', gap: 14, paddingVertical: 12 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cell: { flex: 1, gap: 5, minWidth: 0 },
  text: { ...font('600'), fontSize: 28, lineHeight: 31, letterSpacing: -0.7, color: colors.text, fontVariant: ['tabular-nums'] },
});
