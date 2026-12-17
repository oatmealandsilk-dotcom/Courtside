import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, FadeInLeft, FadeInRight, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { Avatar } from '@/components/ui';
import type { HitRequest } from '@/data/types';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, readsOn, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { corner } from '@/theme/look';
import { surfaceTint } from '@/components/place/SurfaceTag';
import { surfaceAdjective, surfaceLabel, type SurfaceKind } from '@/features/places/courtSurface';

/*
 * The parts of the hit sheet's step look (HIT_FORM_LOOK 'D', app/hit-request/new.tsx): one question a screen,
 * Which court? → What time? → What game?, then the hit as players will see it with the rarer choices under it.
 * Only how it is drawn lives here; every choice, rule and the post stay in the sheet.
 *
 * Drawn flat: on this sheet only the one button at the foot is filled in ink, and nothing casts a shadow.
 * A choice made takes the quick step's own mark (the court card's "Schedule a hit here"): the brand's pale
 * tint and a ring in the brand. Rows sit on hairlines; nothing is boxed but the hit itself, which is drawn
 * as its card in Open hits is.
 */

export type HitStep = 'where' | 'when' | 'game' | 'review';
export const STEPS: HitStep[] = ['where', 'when', 'game', 'review'];

/** How long a step's change takes: quick, as a step in a task should be. */
const STEP_MS = 240;
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * The sheet's top: Back (from the second step on), the title in the middle, Close; under them three short
 * bars, one a step, filled as you go. The title never moves when Back comes or goes.
 */
export function StepHeader({ title, step, onBack, onClose }: { title: string; step: HitStep; onBack?: () => void; onClose: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = STEPS.indexOf(step);
  return (
    <View style={styles.header}>
      <View style={styles.nav}>
        <View style={styles.side}>
          {onBack ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={4} onPress={onBack} style={({ pressed }) => [styles.navButton, pressed && styles.dim]}>
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </Pressable>
          ) : null}
        </View>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.navTitle} numberOfLines={1} accessibilityRole="header">{title}</Text>
        <View style={[styles.side, styles.sideEnd]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={4} onPress={onClose} style={({ pressed }) => [styles.navButton, pressed && styles.dim]}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>
      <View style={styles.bars} accessible accessibilityRole="progressbar" accessibilityLabel={at < 3 ? `Step ${at + 1} of 3` : 'Ready to schedule'} accessibilityValue={{ min: 0, max: 3, now: Math.min(3, at + 1) }}>
        {[0, 1, 2].map((i) => <Bar key={i} on={i <= at} />)}
      </View>
    </View>
  );
}

/** One step's bar: its fill grows across from the left as the step is reached (a transform, never a fade). */
function Bar({ on }: { on: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const fill = useSharedValue(on ? 1 : 0);
  useEffect(() => { fill.value = withTiming(on ? 1 : 0, { duration: 320, easing: EASE_OUT, reduceMotion: ReduceMotion.System }); }, [on, fill]);
  const grown = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barFill, grown]} />
    </View>
  );
}

/** The step's question, the loudest words on the screen, and under it what is already picked. */
export function StepHeading({ title, line }: { title: string; line?: string | null }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.heading}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.headingText} accessibilityRole="header">{title}</Text>
      {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headingLine} numberOfLines={2}>{line}</Text> : null}
    </View>
  );
}

/**
 * The step's body, coming in a short way from the side it comes from (from the right going on, the left going
 * back). Only the step's own words and choices move: the sheet, its top and its button stay still. The first step
 * comes up with the sheet, with no movement of its own; with Reduce Motion on, a step simply appears.
 */
export function StepBody({ step, dir, animate, children }: { step: HitStep; dir: 1 | -1; animate: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const entering = animate ? (dir > 0 ? FadeInRight : FadeInLeft).duration(STEP_MS).easing(EASE_OUT).reduceMotion(ReduceMotion.System) : undefined;
  return <Animated.View key={step} entering={entering} style={styles.body}>{children}</Animated.View>;
}

/** The week ahead in one row: the day's short name over its date, every day in reach at once. */
export function DayStrip({ days, value, onChange }: { days: { value: number; top: string; main: string; a11y: string }[]; value: number; onChange: (v: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.days} accessibilityRole="radiogroup" accessibilityLabel="Day">
      {days.map((d) => {
        const on = d.value === value;
        return (
          <Pressable key={d.value} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={d.a11y} onPress={() => onChange(d.value)}
            style={({ pressed }) => [styles.day, on && styles.chosen, pressed && !on && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayTop, on && styles.dayTopOn]} numberOfLines={1}>{d.top}</Text>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.dayMain}>{d.main}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The day and time picked, said in words, with the half-past switch beside it. */
export function TimeAnswer({ words, half, onHalf }: { words: string; half: boolean; onHalf: (half: boolean) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.answerRow}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.answer} accessibilityLiveRegion="polite" numberOfLines={2}>{words}</Text>
      <Segments small label="Minutes past the hour" value={half ? 'half' : 'hour'} onChange={(v) => onHalf(v === 'half')}
        options={[{ value: 'hour', label: ':00', a11y: 'On the hour' }, { value: 'half', label: ':30', a11y: 'Half past' }]} />
    </View>
  );
}

/** The day's start times, four to a row, morning at the top and evening at the foot, all in sight. */
export function TimeGrid({ options, value, onChange }: { options: { value: number; label: string }[]; value: number; onChange: (v: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const rows: ({ value: number; label: string } | null)[][] = [];
  for (let i = 0; i < options.length; i += 4) {
    const row: ({ value: number; label: string } | null)[] = options.slice(i, i + 4);
    while (row.length < 4) row.push(null);
    rows.push(row);
  }
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Start time">
      {rows.map((row, r) => (
        <View key={r} style={styles.gridRow}>
          {row.map((o, i) => (o ? (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: o.value === value, checked: o.value === value }} accessibilityLabel={o.label} onPress={() => onChange(o.value)}
              style={({ pressed }) => [styles.cell, o.value === value && styles.chosen, pressed && o.value !== value && styles.shrink]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.cellText, o.value === value && styles.cellTextOn]} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          ) : <View key={`gap${i}`} style={styles.cellGap} />))}
        </View>
      ))}
    </View>
  );
}

const GAME_LINE: Record<HitRequest['format'], string> = {
  singles: 'You and one other player',
  doubles: 'Two a side, four on court',
  hit: 'Rally and drill, no score kept',
};
const GAME_NAME: Record<HitRequest['format'], string> = { singles: 'Singles', doubles: 'Doubles', hit: 'Just hitting' };

/** The three games, a row each, with a small court showing who's on it. */
export function GameList({ value, onChange }: { value: HitRequest['format']; onChange: (f: HitRequest['format']) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Game">
      {(['singles', 'doubles', 'hit'] as const).map((f, i) => {
        const on = f === value;
        return (
          <Pressable key={f} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={`${GAME_NAME[f]}. ${GAME_LINE[f]}`} onPress={() => onChange(f)}
            style={({ pressed }) => [styles.rowPress, pressed && styles.rowPressed]}>
            <View style={[styles.gameRow, i > 0 && styles.rule]}>
              <GameGlyph format={f} on={on} />
              <View style={styles.gameWords}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.gameName, on && styles.gameNameOn]}>{GAME_NAME[f]}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.gameLine}>{GAME_LINE[f]}</Text>
              </View>
              <Radio on={on} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A tick when chosen, an empty ring when not: the one mark a list of choices uses. */
function Radio({ on }: { on: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return on ? <Ionicons name="checkmark-circle" size={24} color={colors.brand} /> : <View style={styles.ring} />;
}

/**
 * A court from above with the players on it: one at each end for singles, two for doubles, and for just hitting
 * one at each end with the ball's path between them. CourtSide's own drawing, in the line weight of CourtGlyph.
 */
export function GameGlyph({ format, on }: { format: HitRequest['format']; on: boolean }) {
  const line = on ? colors.brand : colors.textMuted;
  const dot = on ? colors.brand : colors.text;
  const ends = format === 'doubles' ? [9.5, 18.5] : [14];
  return (
    <Svg width={31} height={44} viewBox="0 0 28 40" fill="none">
      <Rect x={5} y={4} width={18} height={32} rx={1.6} stroke={line} strokeWidth={1.4} />
      <Line x1={5} y1={20} x2={23} y2={20} stroke={line} strokeWidth={1.8} />
      <Line x1={5} y1={12} x2={23} y2={12} stroke={line} strokeWidth={1} />
      <Line x1={5} y1={28} x2={23} y2={28} stroke={line} strokeWidth={1} />
      <Line x1={14} y1={12} x2={14} y2={28} stroke={line} strokeWidth={1} />
      {format === 'hit' ? <Path d="M15.5 7.5 C 21 14, 21 26, 15.5 32.5" stroke={dot} strokeWidth={1.3} strokeDasharray="1.6 2.4" strokeLinecap="round" /> : null}
      {ends.map((x) => <Circle key={`t${x}`} cx={x} cy={4} r={3.1} fill={dot} stroke={colors.bg} strokeWidth={1.6} />)}
      {ends.map((x) => <Circle key={`b${x}`} cx={x} cy={36} r={3.1} fill={dot} stroke={colors.bg} strokeWidth={1.6} />)}
    </Svg>
  );
}

/** A few choices side by side, the chosen one marked as every choice on this sheet is. `small`: the half-past switch. */
export function Segments<T extends string>({ options, value, onChange, label, small = false }: { options: { value: T; label: string; a11y?: string }[]; value: T; onChange: (v: T) => void; label: string; small?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.segments, small && styles.segmentsSmall]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={o.a11y ?? o.label} hitSlop={small ? { top: 7, bottom: 7, left: 2, right: 2 } : { top: 4, bottom: 4, left: 2, right: 2 }}
            onPress={() => { if (!on) onChange(o.value); }} style={({ pressed }) => [styles.segment, small && styles.segmentSmall, on && styles.chosen, pressed && !on && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.segmentText, on && styles.segmentTextOn]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One fewer, the count, one more: flat, in the sheet's quiet fill. */
export function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (by: 1 | -1) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const button = (by: 1 | -1) => {
    const off = by < 0 ? value <= min : value >= max;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={by < 0 ? 'One fewer' : 'One more'} accessibilityState={{ disabled: off }} disabled={off} hitSlop={3} onPress={() => onChange(by)}
        style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}>
        <Ionicons name={by < 0 ? 'remove' : 'add'} size={20} color={off ? colors.borderStrong : colors.text} />
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper}>
      {button(-1)}
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.stepValue} accessibilityLiveRegion="polite">{value}</Text>
      {button(1)}
    </View>
  );
}

/**
 * One of the rarer choices under the hit: what it is on the left, quiet, and the answer (or the control that is the
 * answer) on the right. With `onPress` the whole row is the tap; its answer is in ink with a ›.
 */
export function ExtraRow({ label, hint, answer, control, onPress, first = false, a11y, under }: {
  label: string; hint?: string; answer?: string; control?: React.ReactNode; onPress?: () => void; first?: boolean; a11y?: string;
  /** Shown under the row's line, before the next hairline (who to invite). */ under?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const inner = (
    <View style={[styles.extra, !first && styles.rule]}>
      <View style={styles.extraLine}>
        <View style={styles.extraWords}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.extraLabel}>{label}</Text>
          {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.extraHint}>{hint}</Text> : null}
        </View>
        {control}
        {answer !== undefined ? (
          <View style={styles.extraAnswer}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.extraAnswerText} numberOfLines={2}>{answer}</Text>
            {onPress ? <Ionicons name="chevron-forward" size={17} color={colors.textMuted} /> : null}
          </View>
        ) : null}
      </View>
      {under}
    </View>
  );
  if (!onPress) return <View style={styles.rowPress}>{inner}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? `${label}: ${answer ?? ''}`} onPress={onPress} style={({ pressed }) => [styles.rowPress, pressed && styles.rowPressed]}>
      {inner}
    </Pressable>
  );
}

/** "Add a note": a quiet row with a pencil, until it is tapped and becomes the box. */
export function AddRow({ label, icon, onPress, first = false }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; first?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.rowPress, pressed && styles.rowPressed]}>
      <View style={[styles.extra, styles.addRow, !first && styles.rule]}>
        <Ionicons name={icon} size={18} color={colors.brand} />
        {/* In the brand where it reads at 4.5:1 on the page (not Melbourne's sky blue on its pale ground), else in ink. */}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.addText, { color: readsOn(colors.brand, colors.bg) ? colors.brand : colors.text }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

/**
 * The hit drawn as it will stand in Open hits: your face and "Your hit", when, where and how far, the game and
 * level with the spots left, the note, and who it is for while it is not out to everyone. The card's own sizes and
 * colours (HitCard), without its buttons: nothing here can be joined yet. A tap on the time, the court or the game
 * goes back to that step.
 */
export function HitPreview({ me, when, place, miles, surface, format, level, spots, note, audience, onWhen, onWhere, onGame }: {
  me: { name: string; seed: string; uri?: string };
  when: string; place: string | null; miles: string | null; surface: SurfaceKind | null;
  format: HitRequest['format']; level: string; spots: number; note: string; audience: { line: string; icon: React.ComponentProps<typeof Ionicons>['name'] } | null;
  onWhen: () => void; onWhere: () => void; onGame: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.card} accessibilityLabel="Your hit, as players will see it">
      <Pressable accessibilityRole="button" accessibilityLabel={`${when}. Change the time`} onPress={onWhen} style={({ pressed }) => [styles.cardHead, pressed && styles.dim]}>
        <Avatar name={me.name} seed={me.seed} uri={me.uri} size={40} />
        <View style={styles.cardHeadWords}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardWho} numberOfLines={1}>Your hit</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardWhen} numberOfLines={1}>{when}</Text>
        </View>
      </Pressable>
      <View style={styles.cardFacts}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${place ?? 'No court yet'}${miles ? `, ${miles}` : ''}. Change where`} onPress={onWhere} hitSlop={{ top: 10, bottom: 4, left: 4, right: 4 }} style={({ pressed }) => [styles.cardPlace, pressed && styles.dim]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.cardPlaceText, !place && styles.cardMissing]} numberOfLines={2}>
            {place ?? 'Pick a court'}
            {miles ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardMiles}>{` · ${miles.replace(/ /g, ' ')}`}</Text> : null}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${GAME_NAME[format]}, ${level}, ${spots} ${spots === 1 ? 'spot' : 'spots'} left. Change the game`} onPress={onGame} hitSlop={{ top: 4, bottom: 10, left: 4, right: 4 }} style={({ pressed }) => [styles.cardMeta, pressed && styles.dim]}>
          {surface ? (
            <View style={styles.cardSurface} accessible accessibilityLabel={`${surfaceAdjective[surface]} court`}>
              <View style={[styles.cardSurfaceDot, { backgroundColor: surfaceTint(surface) }]} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardDetails}>{surfaceLabel[surface]} ·</Text>
            </View>
          ) : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardDetails} numberOfLines={1}>
            <Text style={styles.cardFormat}>{GAME_NAME[format]}</Text>{` · ${level}`}
          </Text>
          <View style={styles.cardTag}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardTagText}>{`${spots} ${spots === 1 ? 'spot' : 'spots'} left`}</Text>
          </View>
        </Pressable>
      </View>
      {note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardNote} numberOfLines={3}>{note}</Text> : null}
      {audience ? (
        <View style={styles.cardAudience}>
          <Ionicons name={audience.icon} size={15} color={colors.brand} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.cardAudienceText}>{audience.line}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The sheet's one button. While something is missing it says what, in grey, and a tap still goes to it; while it
 * posts it turns a small wheel; once posted it says so with a tick, a moment before the sheet goes.
 */
export function FootButton({ label, waiting, busy = false, done = false, onPress, a11y }: { label: string; waiting?: string | null; busy?: boolean; done?: boolean; onPress: () => void; a11y?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const wait = !!waiting && !busy && !done;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? (wait ? waiting! : label)} accessibilityState={{ busy, disabled: wait }} disabled={busy || done} onPress={onPress}
      style={({ pressed }) => [styles.button, wait ? styles.buttonWait : styles.buttonInk, pressed && !wait && styles.shrink]}>
      {busy ? <ActivityIndicator size="small" color={colors.bg} /> : done ? <Ionicons name="checkmark-circle" size={20} color={colors.bg} /> : null}
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.buttonText, wait && styles.buttonTextWait]} numberOfLines={1}>{wait ? waiting : label}</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  nav: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginHorizontal: -spacing.sm },
  side: { width: 52, flexDirection: 'row' },
  sideEnd: { justifyContent: 'flex-end' },
  navButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  navTitle: { ...typography.heading, flex: 1, textAlign: 'center', color: colors.text },
  dim: { opacity: PRESS_DIM },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { flex: 1, backgroundColor: colors.brand, transformOrigin: 'left' },

  body: { gap: spacing.xl },
  heading: { gap: 6, paddingTop: spacing.md },
  headingText: { ...font('500'), fontSize: 26, lineHeight: 31, letterSpacing: -0.5, color: colors.text },
  headingLine: { ...typography.body, lineHeight: 20, color: colors.textMuted },

  // A choice made: the quick step's pale brand tint and ring. Each choice carries the ring's room, clear, so choosing never moves the row.
  chosen: { backgroundColor: colors.brandDim, borderColor: colors.brand },

  days: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minHeight: 64, borderRadius: corner(14), borderWidth: 1.5, borderColor: 'transparent', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayTop: { fontSize: 12, lineHeight: 15, ...font('500'), color: colors.textMuted },
  dayTopOn: { ...font('600'), color: colors.text },
  dayMain: { fontSize: 20, lineHeight: 24, ...font('600'), letterSpacing: -0.2, color: colors.text, fontVariant: ['tabular-nums'] },

  answerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 44 },
  answer: { ...typography.heading, flexShrink: 1, color: colors.text },

  grid: { gap: spacing.sm },
  gridRow: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1, minHeight: 48, borderRadius: corner(12), borderWidth: 1.5, borderColor: 'transparent', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  cellGap: { flex: 1 },
  cellText: { fontSize: 15, ...font('500'), color: colors.text, fontVariant: ['tabular-nums'] },
  cellTextOn: { ...font('600') },

  // A list row reaches the sheet's edges (its press tint does too); its hairline stays in the column.
  rowPress: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  gameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 76, paddingVertical: spacing.md },
  gameWords: { flex: 1, minWidth: 0, gap: 2 },
  gameName: { fontSize: 17, lineHeight: 22, ...font('500'), letterSpacing: -0.2, color: colors.text },
  gameNameOn: { ...font('600') },
  gameLine: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  ring: { width: 22, height: 22, margin: 1, borderRadius: 11, borderWidth: 1.5, borderColor: colors.borderStrong },

  segments: { flexDirection: 'row', gap: 6 },
  segmentsSmall: { gap: 4 },
  segment: { minHeight: 36, minWidth: 52, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  segmentSmall: { minHeight: 30, minWidth: 46, paddingHorizontal: 10 },
  segmentText: { fontSize: 14, ...font('500'), color: colors.text, fontVariant: ['tabular-nums'] },
  segmentTextOn: { ...font('600') },

  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, padding: 2 },
  step: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  stepPressed: { backgroundColor: colors.border },
  stepValue: { minWidth: 26, textAlign: 'center', fontSize: 17, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },

  extra: { paddingVertical: spacing.md, minHeight: 60, justifyContent: 'center', gap: spacing.md },
  extraLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  extraWords: { flex: 1, minWidth: 0, gap: 2 },
  extraLabel: { ...typography.body, fontSize: 16, lineHeight: 21, color: colors.textMuted },
  extraHint: { ...typography.small, lineHeight: 17, color: colors.textMuted },
  extraAnswer: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1, maxWidth: '62%' },
  extraAnswerText: { fontSize: 16, lineHeight: 21, ...font('600'), color: colors.text, textAlign: 'right', flexShrink: 1 },
  addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 10 },
  addText: { fontSize: 16, lineHeight: 21, ...font('600'), color: colors.brand },

  // The hit's card, as HitCard draws it (LESS_AI_HITS: a hairline round a white card, no shadow).
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: corner(20), borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardHeadWords: { flex: 1, minWidth: 0 },
  cardWho: { ...typography.bodyStrong, color: colors.brand },
  cardWhen: { ...typography.title, fontSize: 20, color: colors.text, marginTop: -2 },
  cardFacts: { gap: spacing.sm },
  cardPlace: { alignSelf: 'flex-start', maxWidth: '100%' },
  cardPlaceText: { ...typography.body, ...font('500'), color: colors.text, lineHeight: 20, letterSpacing: -0.15 },
  cardMissing: { color: colors.brand, ...font('600') },
  cardMiles: { ...typography.body, color: colors.textMuted, letterSpacing: 0 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardSurface: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0, marginRight: -4 },
  cardSurfaceDot: { width: 7, height: 7, borderRadius: 4 },
  cardDetails: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  cardFormat: { ...font('600'), color: colors.text },
  cardTag: { marginLeft: 'auto', paddingHorizontal: 8, minHeight: 22, borderRadius: 6, justifyContent: 'center', backgroundColor: colors.brandDim },
  cardTagText: { ...typography.caption, fontSize: 12, letterSpacing: 0, color: colors.text },
  cardNote: { ...typography.body, color: colors.text, lineHeight: 21 },
  cardAudience: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bgElevated },
  cardAudienceText: { ...typography.smallStrong, color: colors.brand, flex: 1 },

  button: { minHeight: 50, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  buttonInk: { backgroundColor: colors.text },
  buttonWait: { backgroundColor: colors.surfaceAlt },
  buttonText: { ...typography.bodyStrong, fontSize: 16, color: colors.bg },
  buttonTextWait: { color: colors.textMuted },
});
