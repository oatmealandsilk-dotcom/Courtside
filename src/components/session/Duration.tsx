import React from 'react';
import { PixelRatio, Platform, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { durationParts, spokenDuration } from '@/features/activity/format';
import { font } from '@/theme';
import { CountUp, type CountPlay } from './CountUp';
import { countText, type CountPart } from './countFormat';

/**
 * How far to lift a small unit so it sits on its figure's baseline, both
 * bottom-aligned in Inter (ascent 0.969, descent 0.242 of the size, the
 * glyphs centred in each line box).
 */
const lift = (size: number, lineHeight: number, unit: number, unitLine: number) =>
  Math.max(0, Math.round((lineHeight / 2 - 0.3633 * size) - (unitLine / 2 - 0.3633 * unit)));

/**
 * `seated` (the activity pop-up's 'better' look, Dec 14): the units stand on
 * the figures' own baseline and the first figure's ink starts on the left edge.
 * A browser lines baselines up itself. On a phone the counting figure is a text
 * box, which lifts its figure by half of what its line is short of the font's
 * own (so the h and m hung 6 points under the time): seated, the box takes the
 * font's own line, so its baseline is the font's descent above its foot, and a
 * margin trims it back to the room it had. The system font's own proportions,
 * at the phone's Text Size.
 */
const FONT_LINE = 1.193;
const FONT_DESCENT = 0.241;
/** The room left of each figure, 0 to 9, in the system font's equal-width figures (a share of the size). */
const INK_FROM = [0.041, 0.121, 0.067, 0.049, 0.036, 0.068, 0.041, 0.056, 0.042, 0.049];
const grown = (maxGrow: number) => (Platform.OS === 'web' ? 1 : Math.min(maxGrow, PixelRatio.getFontScale()));
/** A seated figure's own line: the same words for a number that does not count (a clock time, "2–1"), so all of them share one baseline. */
export const seatedLine = (size: number, line: number, maxGrow = 1.2): TextStyle => (Platform.OS === 'web'
  ? { lineHeight: line }
  : { lineHeight: undefined, marginVertical: ((line - FONT_LINE * size) / 2) * grown(maxGrow) });
/** How far left to pull a seated number, so its ink lines up with the words above it. */
export const inkPull = (text: string, size: number, maxGrow = 1.2) => {
  const n = INK_FROM[Number(text.charAt(0))];
  return n === undefined ? 0 : Math.min(0, 1 - n * size * grown(maxGrow));
};
const seatedUnit = (size: number, line: number, unit: number, maxGrow: number): TextStyle => (Platform.OS === 'web'
  ? { marginBottom: 0 }
  : { lineHeight: undefined, marginBottom: ((size - unit) * FONT_DESCENT + (line - FONT_LINE * size) / 2) * grown(maxGrow) });

/**
 * A number in a picture made to share: plain words on one line. The counting
 * figure is a text box on a phone, which measured itself a hair narrow at a
 * small picture's sizes and broke "26" and "1759" onto a second line (Dec 26).
 */
function StillFigure({ value, part, style }: { value: number; part: CountPart; style: StyleProp<TextStyle> }) {
  return <Text allowFontScaling={false} numberOfLines={1} ellipsizeMode="clip" style={[styles.still, style]}>{countText(value, part)}</Text>;
}

/**
 * A session's time as the headline: big figures, small units ("1h 24m"),
 * the figures counting up when `play` turns on. Figures at weight 600 and
 * pulled tight; units 0.4 of their size, weight 500, in a quieter ink.
 * One sentence for a screen reader ("1 hour 24 minutes").
 */
export function Duration({ minutes, size, color, unitColor, play = false, delay = 0, duration = 700, style, maxGrow = 1.2, unitScale, seated = false, still = false, textStyle }: {
  minutes: number;
  size: number;
  color: string;
  unitColor: string;
  play?: CountPlay;
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  maxGrow?: number;
  /** Units as a share of the figures' size, set on their baseline ("2h 08m" read as one line); leave it off for the headline's small units. */
  unitScale?: number;
  /** Units on the figures' baseline, and the first figure's ink on the left edge (above). */
  seated?: boolean;
  /** In a picture made to share: never counts (StillFigure). */
  still?: boolean;
  /** Laid over the figures' and units' own look: the Clear share's soft shadow (SessionStamp). */
  textStyle?: TextStyle;
}) {
  const parts = durationParts(minutes);
  const unit = Math.round(size * (unitScale ?? 0.4));
  const unitLine = Math.round(unit * 1.25);
  const figure = { ...font('600'), fontSize: size, lineHeight: Math.round(size * 1.08), letterSpacing: -0.055 * size, color, ...(Platform.OS === 'web' ? { fontVariant: ['tabular-nums' as const] } : {}) };
  const unitStyle = { ...font('500'), fontSize: unit, lineHeight: unitLine, color: unitColor, marginBottom: unitScale == null ? Math.round(size * 0.1) : lift(size, Math.round(size * 1.08), unit, unitLine), marginLeft: unitScale == null ? Math.max(1, Math.round(size * 0.03)) : Math.max(2, Math.round(size * 0.1)), ...textStyle };
  // Units on the baseline ("3h 31m" in a post's stats) read as words, so each pair gets a word's space
  // before the next figure; the headline's tiny raised units keep their tight set.
  // A small one in a list's right column keeps a narrower space, so it never crowds its label.
  const line = Math.round(size * 1.08);
  const figureSeat = seated ? seatedLine(size, line, maxGrow) : null;
  const unitSeat = seated ? seatedUnit(size, line, unit, maxGrow) : null;
  const between = unitScale == null ? Math.round(size * 0.12) : size >= 17 ? Math.round(size * 0.3) : Math.round(size * 0.2);
  const part = (u: string): CountPart => (parts.length === 1 ? 'int' : u === 'h' ? 'clockHours' : 'clockMinutes2');
  const figureStyle = (i: number) => [figure, figureSeat, i > 0 ? { marginLeft: between } : null, textStyle];
  return (
    <View style={[styles.row, seated && styles.seated, seated && { marginLeft: inkPull(parts[0]?.n ?? '', size, maxGrow) }, style]} accessible accessibilityRole="text" accessibilityLabel={spokenDuration(minutes)}>
      {parts.map((p, i) => (
        <React.Fragment key={p.u}>
          {still ? <StillFigure value={Math.round(minutes)} part={part(p.u)} style={figureStyle(i)} /> : (
            <CountUp
              // Hours and minutes count as one clock rolling forward from the
              // first hour (Oct 6, owner): "2h 04m" runs 1h 00m → 1h 59m → 2h 00m
              // → 2h 04m, so there is something to watch. Under an hour it is
              // just the minutes counting up.
              value={Math.round(minutes)}
              from={parts.length === 1 ? 0 : 60}
              part={part(p.u)}
              play={play}
              delay={delay}
              duration={parts.length === 1 ? duration : Math.max(duration, 1100)}
              style={figureStyle(i)}
              maxFontSizeMultiplier={maxGrow}
            />
          )}
          <Text allowFontScaling={!still} numberOfLines={still ? 1 : undefined} style={[unitStyle, unitSeat]} maxFontSizeMultiplier={maxGrow}>{p.u}</Text>
        </React.Fragment>
      ))}
    </View>
  );
}

/** A plain figure with its small unit after it ("171 bpm"), counting up like the time. */
export function Figure({ value, unit, size, color, unitColor, play = false, delay = 0, duration = 700, part = 'int', maxGrow = 1.2, unitScale = 0.4, baseline = false, seated = false, still = false, textStyle }: {
  value: number;
  unit?: string;
  size: number;
  color: string;
  unitColor: string;
  play?: CountPlay;
  delay?: number;
  duration?: number;
  part?: 'int' | 'grouped' | 'dec1';
  maxGrow?: number;
  unitScale?: number;
  /** The unit on the figure's baseline, rather than the headline's small raised-off-the-floor unit. */
  baseline?: boolean;
  /** As Duration's. */
  seated?: boolean;
  /** As Duration's. */
  still?: boolean;
  /** Laid over the figure's and unit's own look, as Duration's. */
  textStyle?: TextStyle;
}) {
  // A floor so a unit stays readable, but never bigger than its number on a small card (Oct 4: "333 cal" on the story's corner card).
  const u = Math.round(Math.max(Math.min(10, size * 0.6), size * unitScale));
  const line = Math.round(size * 1.1);
  const uLine = Math.round(u * 1.25);
  const figureStyle: TextStyle = { ...font('600'), fontSize: size, lineHeight: line, letterSpacing: -0.04 * size, color, ...(seated ? seatedLine(size, line, maxGrow) : null), ...textStyle };
  return (
    <View style={[styles.row, seated && styles.seated, seated && { marginLeft: inkPull(countText(value, part), size, maxGrow) }]}>
      {still ? <StillFigure value={value} part={part} style={figureStyle} /> : <CountUp value={value} part={part} play={play} delay={delay} duration={duration} maxFontSizeMultiplier={maxGrow} style={figureStyle} />}
      {unit ? <Text allowFontScaling={!still} numberOfLines={still ? 1 : undefined} maxFontSizeMultiplier={maxGrow} style={{ ...font('500'), fontSize: u, lineHeight: uLine, color: unitColor, marginLeft: baseline ? Math.max(3, Math.round(size * 0.2)) : Math.max(3, Math.round(size * 0.1)), marginBottom: baseline ? lift(size, line, u, uLine) : Math.round(size * 0.1), ...(seated ? seatedUnit(size, line, u, maxGrow) : null), ...textStyle }}>{unit}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  still: { fontVariant: ['tabular-nums'], flexShrink: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  seated: Platform.OS === 'web' ? { alignItems: 'baseline' } : {},
});
