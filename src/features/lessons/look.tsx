import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtGlow, glowInks } from '@/components/tennis/CourtGlow';
import { PickBox, PickWords } from '@/components/PickEase';
import { Press } from '@/components/Press';
import { mixHex } from '@/features/activity/zones';
import * as haptics from '@/lib/haptics';
import { LAYOUT, useResponsive } from '@/lib/useResponsive';
import { buttonShape, colors, font, pageIsDark, spacing, typography, withAlpha } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, oneLine } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * The coach pages' look, "Your week" (Dec 30, 2026, owner's pick of three): the Tennis profile card's own. The green and
 * peach glow behind the one thing that matters now, its figure large in green, three numbers under it, then the days as
 * bars. What can be picked is pale green; what is picked is green. One full green button to a page.
 */

/** What can be picked, and a small button's ground: the court's pale tint. */
export const paleGreen = () => (pageIsDark() ? colors.brandDim : mixHex(colors.bg, colors.brandDim, 0.8));
/** A bar still open: a shade deeper, so it stands on the white page. */
export const softGreen = () => mixHex(colors.brandDim, colors.brand, pageIsDark() ? 0.3 : 0.12);

/** The top of a page, on the glow from one edge of the screen to the other. Its words are green (glowInks). */
export function Band({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  // First thing on the page: the page cuts off whatever would rise past its top, so the glow starts right there.
  return <View style={[styles.band, style]}><CourtGlow above={0} />{children}</View>;
}

/** A face on the glow: a thin rim of the page around it, or a pale one without a photo melts into the peach. */
export function GlowFace({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View aria-hidden style={styles.face}>{children}</View>;
}

/** "Next lesson", and at its right "in 20 min". */
export function BandHead({ title, right }: { title: string; right?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.bandHead}>
      <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.bandTitle}>{title}</Text>
      {right ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.bandRight, { color: glowInks().words }]}>{right}</Text> : null}
    </View>
  );
}

/** The band's one large figure, and a word after it on the same line: "4:00pm today", "2 of 3 done". */
export function BigFigure({ figure, after, struck = false }: { figure: string; after?: string; struck?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Text maxFontSizeMultiplier={1.3} style={[styles.big, struck && styles.struck]}>{figure}{after ? <Text style={[styles.after, { color: glowInks().words }]}>{` ${after}`}</Text> : null}</Text>
  );
}

/** Up to three numbers in even thirds under a hairline, each with its words, as on the Tennis profile card. */
export function Figures({ items, rule = true }: { items: { figure: string; unit?: string; label: string; spoken?: string }[]; rule?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const words = glowInks().words;
  return (
    <View style={[styles.figures, rule && styles.figuresRule, rule && { borderTopColor: withAlpha(colors.brand, 0.18) }]}>
      {items.map((i) => (
        <View key={i.label} accessible accessibilityLabel={i.spoken ?? `${i.figure}${i.unit ? ` ${i.unit}` : ''} ${i.label}`} style={styles.figureCell}>
          <Text {...oneLine(1.25)} style={styles.figure}>{i.figure}{i.unit ? <Text style={styles.unit}>{` ${i.unit}`}</Text> : null}</Text>
          <Text {...oneLine(1.3)} style={[styles.figureLabel, { color: words }]}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** A part's heading in the page's own ink, and what stands at its right. */
export function Title({ children, right, style }: { children: string; right?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.titleRow, style]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.title}>{children}</Text>
      {right}
    </View>
  );
}

/** ‹ › beside a row of days: the week before and the week after. */
export function WeekArrows({ back, on, what = 'week' }: { back?: () => void; on?: () => void; what?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const arrow = (dir: 'back' | 'forward', go?: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={dir === 'back' ? `The ${what} before` : `The ${what} after`} accessibilityState={{ disabled: !go }} disabled={!go} hitSlop={{ top: 6, bottom: 6 }}
      onPress={() => { haptics.untap(); go?.(); }} style={({ pressed }) => [styles.arrow, pressed && styles.dim]}>
      <Ionicons name={`chevron-${dir}`} size={18} color={go ? colors.brand : colors.borderStrong} />
    </Pressable>
  );
  return <View style={styles.arrows}>{arrow('back', back)}{arrow('forward', on)}</View>;
}

export interface BarDay {
  key: string;
  /** Under the bar: "W", or "Wed" over "30". */
  top: string;
  date?: string;
  /** Said by a screen reader. */
  a11y: string;
  /** Solid at the foot of the bar, and pale on top of it. */
  full: number;
  open: number;
  /** Said inside the bar. */
  count?: string;
  today?: boolean;
  disabled?: boolean;
}

/** How tall a full day's bar is. */
const BAR_H = 84;

/** Seven days as bars; a tap picks one. `fill`: the picked day turns green whole (a day to book); otherwise its name is underlined. */
export function DayBars({ days, picked, onPick, fill = false, label }: { days: BarDay[]; picked: string | null; onPick: (key: string) => void; fill?: boolean; label: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const most = Math.max(3, ...days.map((d) => d.full + d.open));
  const soft = softGreen();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.bars}>
      {days.map((d) => {
        const on = d.key === picked;
        const all = d.full + d.open;
        // Tall enough for the count inside it.
        const height = all ? Math.max(d.count ? 34 : 14, Math.round((all / most) * BAR_H)) : 3;
        return (
          <Pressable key={d.key} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !!d.disabled }} aria-checked={on} accessibilityLabel={d.a11y} disabled={d.disabled}
            onPress={() => { if (!on) { haptics.untap(); onPick(d.key); } }} style={({ pressed }) => [styles.barCol, pressed && styles.dim]}>
            <View style={styles.barTrack}>
              {all ? (
                <PickBox style={[styles.bar, { height, backgroundColor: fill && on ? colors.brand : soft }]}>
                  {d.count ? <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.count, fill && on && styles.countOn]}>{d.count}</PickWords> : null}
                  {d.full && !fill ? <View style={[styles.barFull, { height: `${Math.round((d.full / all) * 100)}%` }]} /> : null}
                </PickBox>
              ) : <View style={[styles.bar, styles.barNone]} />}
            </View>
            <View style={styles.barName}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.dayTop, d.today && styles.dayToday, on && styles.dayOn]}>{d.top}</Text>
              {d.date ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayTop, on && styles.dayOn]}>{d.date}</Text> : null}
              {fill ? null : <PickBox style={[styles.mark, on && styles.markOn]} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One of a few answers side by side: pale green, or green with white words once picked. */
export function Tile({ words, line, on = false, onPress, a11y, radio = true, basis = 96, third = false }: { words: string; line?: string; on?: boolean; onPress: () => void; a11y?: string; radio?: boolean; basis?: number | `${number}%`; /** Three to a row and all one size, a last one alone too. */ third?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole={radio ? 'radio' : 'button'} accessibilityState={radio ? { checked: on } : undefined} aria-checked={radio ? on : undefined} accessibilityLabel={a11y ?? [words, line].filter(Boolean).join(', ')}
      onPress={onPress} style={[styles.tileHit, { flexBasis: basis }, third && styles.tileThird]}>
      {({ pressed }) => (
        <PickBox style={[styles.tile, { backgroundColor: on ? colors.brand : paleGreen() }, pressed && !on && styles.dim]}>
          <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.tileWords, on && styles.tileOn]}>{words}</PickWords>
          {line ? <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.tileLine, { color: on ? colors.brandInk : glowInks().words }]}>{line}</PickWords> : null}
        </PickBox>
      )}
    </Pressable>
  );
}

/** Tiles in a row that share its width. */
export function Tiles({ children, label }: { children: React.ReactNode; label: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.tiles}>{children}</View>;
}

/** A small green word on pale green: a row's own button ("Share"). */
export function SoftButton({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press dip reach={false} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} hitSlop={buttonShape.smallSlop} style={[styles.soft, { backgroundColor: paleGreen() }]}>
      <Text {...oneLine(TextScale.CARD)} style={styles.softWord}>{label}</Text>
    </Press>
  );
}

/** What stays at the foot of a page under its Screen: what is picked and the one button. A keyboard covers it. */
export function FootBar({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { isPhone } = useResponsive();
  return (
    <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={[styles.footIn, isPhone ? null : styles.footColumn]}>{children}</View>
    </View>
  );
}

/** A row that opens something: its name, a line under it, an arrow; or, in the arrow's place, `right`. */
export function WayRow({ title, line, onPress, right, last = false, spoken }: { title: string; line?: string; onPress: () => void; right?: React.ReactNode; last?: boolean; spoken?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press accessibilityRole="link" accessibilityLabel={spoken ?? (line ? `${title}. ${line.replace(/\n/g, '. ')}` : title)} onPress={onPress} style={[styles.way, last && styles.wayLast]}>
      <View style={styles.wayWords}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.wayTitle}>{title}</Text>
        {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.wayLine}>{line}</Text> : null}
      </View>
      {right ?? <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />}
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  band: { paddingTop: 16, paddingBottom: 18 },
  face: { padding: 2, borderRadius: 999, backgroundColor: colors.bg },
  bandHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  bandTitle: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.brand, flexShrink: 1 },
  bandRight: { ...font('400'), fontSize: 14, lineHeight: 20 },
  big: { ...font('600'), fontSize: 42, lineHeight: 48, letterSpacing: -1.5, color: colors.brand, fontVariant: ['tabular-nums'], marginTop: 4 },
  after: { ...font('500'), fontSize: 17, letterSpacing: -0.2 },
  struck: { textDecorationLine: 'line-through' },
  figures: { flexDirection: 'row', gap: spacing.sm, marginTop: 16 },
  figuresRule: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  figureCell: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'space-between' },
  figure: { ...font('500'), fontSize: 20, lineHeight: 24, letterSpacing: -0.8, color: colors.brand, fontVariant: ['tabular-nums'] },
  unit: { ...font('500'), fontSize: 13, letterSpacing: 0 },
  figureLabel: { ...font('400'), fontSize: 12, lineHeight: 16 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.md, minHeight: 32, marginTop: 22 },
  title: { ...typography.heading, lineHeight: 22, color: colors.text, flexShrink: 1 },
  arrows: { flexDirection: 'row', marginRight: -8 },
  arrow: { width: 38, height: 32, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', gap: 8, marginTop: 12 },
  barCol: { flex: 1, minWidth: 0 },
  barTrack: { height: BAR_H, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 6, overflow: 'hidden' },
  barFull: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.brand },
  barNone: { height: 3, backgroundColor: colors.border },
  count: { ...font('600'), fontSize: 14, lineHeight: 18, textAlign: 'center', marginTop: 8, color: colors.brand },
  countOn: { color: colors.brandInk },
  barName: { alignItems: 'center', paddingTop: 6, minHeight: 32 },
  dayTop: { ...font('400'), fontSize: 13, lineHeight: 17, color: colors.textMuted },
  dayToday: { ...font('600'), color: colors.brand },
  dayOn: { ...font('700'), color: colors.text },
  mark: { width: 16, height: 3, borderRadius: 1.5, marginTop: 4, backgroundColor: 'transparent' },
  markOn: { backgroundColor: colors.brand },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', margin: -4, marginTop: 0 },
  tileHit: { flexGrow: 1, padding: 4 },
  tileThird: { flexGrow: 0, flexShrink: 0, width: '33.33%' },
  tile: { flexGrow: 1, minHeight: 48, borderRadius: corner(12), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 7 },
  tileWords: { ...font('600'), fontSize: 15, lineHeight: 19, letterSpacing: -0.2, color: colors.brand, textAlign: 'center', fontVariant: ['tabular-nums'] },
  tileOn: { color: colors.brandInk },
  tileLine: { ...font('400'), fontSize: 13, lineHeight: 17, textAlign: 'center' },
  soft: { height: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  softWord: { ...font('600'), fontSize: 14, lineHeight: 18, letterSpacing: -0.1, color: colors.brand },
  foot: { paddingTop: spacing.md, paddingHorizontal: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg },
  footIn: { gap: spacing.sm },
  footColumn: { width: '100%', maxWidth: LAYOUT.soloColumn - spacing.lg * 2, alignSelf: 'center' },
  way: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  wayLast: { borderBottomWidth: 0 },
  wayWords: { flex: 1, minWidth: 0, gap: 1 },
  wayTitle: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  wayLine: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
