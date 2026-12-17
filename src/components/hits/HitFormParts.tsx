import React, { useLayoutEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Toggle } from '@/components/ui';
import type { HitAudience } from '@/data/types';
import { AUDIENCES, EVERYONE_FRIENDS_LINE } from '@/features/hits/audience';
import { nameOf } from '@/features/hits/WhoSeesFirst';
import { clockWords } from '@/features/players/openToHit';
import * as haptics from '@/lib/haptics';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, radius, readsOn, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useReducedMotion } from '@/lib/useReducedMotion';

/*
 * The pieces of the hit page's look C (HIT_FORM_LOOK 'C', app/hit-request/new.tsx): the choices that open under the
 * card when one of its parts is tapped. Flat on the sheet, as the card above them is the one object on it: a choice is
 * a filled pill with no shadow, the chosen one in the brand's pale tint with a ring in the brand (the court card's quick
 * step chooses the same way), and a list is rows on hairlines.
 */

/**
 * The theme's brand for small words where it reads (4.5:1) on every `fill` given; else its link colour (the same hue,
 * deeper: Melbourne's sky blue, Paris's clay on its own tint), else its ink. Read at draw time: `colors` is the live palette.
 */
export function brandOn(...fills: string[]): string {
  for (const ink of [colors.brand, colors.link]) if (fills.every((f) => readsOn(ink, f))) return ink;
  return colors.text;
}

/** The app's ease-out for things settling into place (Fold's and Collapse's curve). */
const SETTLE = Easing.bezier(0.22, 0.61, 0.36, 1);

/**
 * Something rising into place: from `rise` points down (and `grow`n from a little smaller), fading in, on its own view
 * only (never the sheet, never anything holding glass: Oct 17 rule). It runs as it first appears and again each time
 * `k` changes; `first: false` leaves its first showing still (a card part already there as the sheet opens). Shared
 * values rather than an entering animation, so a part that rolls in keeps its place in the line in a browser too.
 */
export function Rise({ k, rise = 6, grow, ms = 200, first = true, style, children }: { k?: string; rise?: number; grow?: number; ms?: number; first?: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const still = useReducedMotion();
  const y = useSharedValue(first && !still ? rise : 0);
  const shown = useSharedValue(first && !still ? 0 : 1);
  const size = useSharedValue(first && !still && grow ? grow : 1);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    const again = mounted.current;
    mounted.current = true;
    if (still || (!again && !first)) return;
    if (again) { y.value = rise; shown.value = 0; if (grow) size.value = grow; }
    const to = { duration: ms, easing: SETTLE };
    y.value = withTiming(0, to);
    shown.value = withTiming(1, to);
    if (grow) size.value = withTiming(1, to);
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  const moving = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: y.value }, { scale: size.value }] }));
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/** The editor's own line: what it changes, and Done to fold it away. */
export function EditorHead({ title, onDone }: { title: string; onDone: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.head}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.headTitle} accessibilityRole="header">{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Done with ${title.toLowerCase()}`} hitSlop={8} onPress={() => { haptics.untap(); onDone(); }} style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.doneText, { color: brandOn(colors.bg, colors.surface) }]}>Done</Text>
      </Pressable>
    </View>
  );
}

/** One choice: a flat pill, the chosen one tinted and ringed in the brand. `off`: there but not to be had (a time gone by). */
export function Choice({ label, sub, on, off = false, onPress, a11y, fill = false, tall = false }: { label: string; sub?: string; on: boolean; off?: boolean; onPress: () => void; a11y?: string; fill?: boolean; tall?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on, selected: on, disabled: off }} accessibilityLabel={a11y ?? label} disabled={off} onPress={onPress}
      style={({ pressed }) => [styles.choice, fill && styles.fill, tall && styles.tall, on && styles.choiceOn, off && styles.choiceOff, pressed && !on && styles.pressed]}>
      {sub ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.choiceSub, on && styles.choiceSubOn, off && styles.choiceTextOff]} numberOfLines={1}>{sub}</Text> : null}
      <Text maxFontSizeMultiplier={TextScale.CHROME} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.choiceText, fill && label.length > 5 && styles.choiceLong, tall && styles.choiceBig, on && styles.choiceTextOn, off && styles.choiceTextOff]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** A row of choices sharing its width (Singles, Doubles, Just hitting). */
export function ChoiceRow<T extends string>({ options, value, onChange, label, fill = true }: { options: { value: T; label: string; a11y?: string }[]; value: T; onChange: (v: T) => void; label: string; /** Share the row's width (false: each as wide as its words, at the end of a line). */ fill?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.row, !fill && styles.rowTight]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => <Choice key={o.value} fill={fill} label={o.label} a11y={o.a11y} on={o.value === value} onPress={() => { if (o.value !== value) { haptics.untap(); onChange(o.value); } }} />)}
    </View>
  );
}

/** The week, every day in sight: today (while time is left) and the six after it, the date under each day's name. */
export function DayGrid({ days, value, todayOpen, onChange }: { days: Date[]; value: number; todayOpen: boolean; onChange: (i: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.week} accessibilityRole="radiogroup" accessibilityLabel="Day">
      {days.map((d, i) => (
        <Choice key={i} fill tall sub={i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' })} label={String(d.getDate())} on={i === value} off={i === 0 && !todayOpen}
          a11y={i === 0 ? `Today, ${d.toLocaleDateString([], { month: 'long', day: 'numeric' })}` : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
          onPress={() => onChange(i)} />
      ))}
    </View>
  );
}

/**
 * Every start hour at once, six to a row: the morning, the afternoon and the evening each a row of their own, so the
 * evening (when most hits are) is never off the edge. An hour gone by today stays in its place, faint, so the grid
 * never shifts as the day changes. The grid picks the hour; Starts at, under it, the minutes (the card says both).
 */
export function HourGrid({ hours, value, isOpen, onChange }: { hours: number[]; value: number; isOpen: (h: number) => boolean; onChange: (h: number) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const rows = [hours.filter((h) => h < 12), hours.filter((h) => h >= 12 && h < 17), hours.filter((h) => h >= 17)];
  const words = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return clockWords(d); };
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Start time">
      {rows.map((row, r) => (
        <View key={r} style={styles.gridRow}>
          {Array.from({ length: 6 }, (_, k) => {
            const h = row[k];
            if (h === undefined) return <View key={`gap${k}`} style={styles.cell} />;
            const on = h === value;
            const open = isOpen(h);
            return (
              <View key={h} style={styles.cell}>
                <Choice fill label={words(h)} on={on} off={!open} onPress={() => onChange(h)} />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** On the hour or half past, said as the two real times ("6pm", "6:30pm"): the chosen hour's own two starts. */
export function StartRow({ hour, half, canHour, canHalf, onChange }: { hour: number; half: boolean; canHour: boolean; canHalf: boolean; onChange: (half: boolean) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = (m: boolean) => { const d = new Date(); d.setHours(hour, m ? 30 : 0, 0, 0); return clockWords(d); };
  return (
    <View style={styles.line}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lineLabel}>Starts at</Text>
      <View style={styles.pair} accessibilityRole="radiogroup" accessibilityLabel="Minutes past the hour">
        <Choice label={at(false)} a11y={`On the hour, ${at(false)}`} on={!half} off={!canHour} onPress={() => onChange(false)} />
        <Choice label={at(true)} a11y={`Half past, ${at(true)}`} on={half} off={!canHalf} onPress={() => onChange(true)} />
      </View>
    </View>
  );
}

/** A setting on a line of its own: the question left, quiet, with a line under it; the answer right. */
export function Line({ label, hint, children, rule = true }: { label: string; hint?: string; children: React.ReactNode; rule?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.line, rule && styles.rule]}>
      <View style={styles.lineWords}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lineLabel}>{label}</Text>
        {hint ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lineHint}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** Minus, the number, plus: flat round buttons, 44pt each. */
export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const step = (by: 1 | -1) => { haptics.untap(); onChange(Math.min(max, Math.max(min, value + by))); };
  return (
    <View style={styles.stepper} accessibilityLabel={label}>
      <Pressable accessibilityRole="button" accessibilityLabel="One fewer" disabled={value <= min} onPress={() => step(-1)} style={({ pressed }) => [styles.stepButton, value <= min && styles.stepOff, pressed && styles.pressed]}>
        <Ionicons name="remove" size={18} color={value <= min ? colors.textFaint : colors.text} />
      </Pressable>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.stepValue} accessibilityLiveRegion="polite">{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="One more" disabled={value >= max} onPress={() => step(1)} style={({ pressed }) => [styles.stepButton, value >= max && styles.stepOff, pressed && styles.pressed]}>
        <Ionicons name="add" size={18} color={value >= max ? colors.textFaint : colors.text} />
      </Pressable>
    </View>
  );
}

/** Who sees it, open in place: the three answers on hairlines, each with its one line, a tick on the chosen. */
export function AudienceList({ value, onChange, forFriends }: { value: HitAudience; onChange: (v: HitAudience) => void; forFriends: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Who sees it">
      {AUDIENCES.map((o, i) => {
        const on = o.value === value;
        // A teen's "Everyone" is the friends who follow them, and says so (the same words as the menu it replaces).
        const line = forFriends && o.value === 'everyone' ? EVERYONE_FRIENDS_LINE : o.line;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${nameOf(o.value, forFriends)}. ${line}`}
            onPress={() => { if (!on) { haptics.tap(); onChange(o.value); } }} style={({ pressed }) => [styles.option, i > 0 && styles.rule, pressed && styles.pressed]}>
            <View style={styles.lineWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.optionName, on && styles.optionNameOn]}>{nameOf(o.value, forFriends)}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lineHint}>{line}</Text>
            </View>
            <View style={styles.tickRoom}>{on ? <Ionicons name="checkmark" size={20} color={colors.brand} /> : null}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "My groups" as a line of the list: the same words and switch as its card on the other looks, with no box round it. */
export function GroupsLine({ on, onChange, count }: { on: boolean; onChange: (on: boolean) => void; count: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const line = on ? `Everyone in your ${count === 1 ? 'group' : `${count} groups`} can see it and join.` : 'Only the people you tick.';
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="My groups" accessibilityHint={line}
      onPress={() => { (on ? haptics.untap : haptics.tap)(); onChange(!on); }} style={({ pressed }) => [styles.option, styles.rule, pressed && styles.pressed]}>
      <View style={styles.lineWords}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.optionName}>My groups</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lineHint}>{line}</Text>
      </View>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Toggle value={on} onChange={onChange} />
      </View>
    </Pressable>
  );
}

/** A card part's value: rolled up into place each time it changes (`k`), still as the sheet opens. */
export function Roll({ k, children, style }: { k: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Rise k={k} rise={5} first={false} style={style}>{children}</Rise>;
}

/**
 * Schedule, at the sheet's foot: the ink button every sheet ends on (no boxes), saying what it will post. Waiting for
 * something it is quiet, and still answers a tap (the page opens what is missing) rather than lying dead; posted, it
 * says "Scheduled" with a tick for a moment before the sheet goes.
 */
export function ScheduleButton({ state, label, onPress }: { state: 'ready' | 'waiting' | 'busy' | 'done'; label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const ink = state !== 'waiting';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy: state === 'busy', disabled: state === 'busy' || state === 'done' }} accessibilityLabel={label}
      accessibilityHint={state === 'waiting' ? 'Shows what to choose' : undefined} disabled={state === 'busy' || state === 'done'} onPress={onPress}
      style={({ pressed }) => [styles.button, ink ? styles.buttonInk : styles.buttonWaiting, pressed && styles.buttonPressed]}>
      <View style={styles.buttonRow}>
        {state === 'busy' ? <ActivityIndicator size="small" color={colors.bg} /> : null}
        {state === 'done' ? <Rise rise={0} grow={0.5} ms={240}><Ionicons name="checkmark-circle" size={20} color={colors.bg} /></Rise> : null}
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.buttonText, ink ? styles.buttonTextInk : styles.buttonTextWaiting]} numberOfLines={1}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  button: { minHeight: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  buttonInk: { backgroundColor: colors.text },
  buttonWaiting: { backgroundColor: colors.surfaceAlt },
  buttonPressed: { transform: [{ scale: 0.985 }] },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  buttonText: { ...typography.bodyStrong, fontSize: 16 },
  buttonTextInk: { color: colors.bg },
  buttonTextWaiting: { color: colors.textMuted },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 44 },
  headTitle: { ...typography.heading, fontSize: 17, letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
  done: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end', marginRight: -2 },
  doneText: { ...typography.bodyStrong, color: colors.brand },
  pressed: { opacity: PRESS_DIM },
  row: { flexDirection: 'row', gap: spacing.sm },
  rowTight: { gap: 6, flexShrink: 0 },
  choice: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: radius.chip, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1, minWidth: 0, paddingHorizontal: 2 },
  tall: { minHeight: 54, paddingVertical: 6, gap: 1 },
  choiceOn: { backgroundColor: colors.brandDim, borderColor: colors.brand },
  // Gone by: no fill, its words faint; it keeps its place so the grid never shifts as the day changes.
  choiceOff: { backgroundColor: 'transparent' },
  choiceText: { ...typography.smallStrong, fontSize: 14, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  // A long label in a narrow cell ("10:30am"): a size down and a touch tighter, so it fits a 375pt phone's grid.
  choiceLong: { fontSize: 13, letterSpacing: -0.2 },
  choiceBig: { fontSize: 17, letterSpacing: -0.2, color: colors.text },
  choiceTextOn: { color: colors.text },
  choiceTextOff: { color: colors.textFaint, ...font('400') },
  choiceSub: { fontSize: 12, ...font('500'), color: colors.textMuted },
  choiceSubOn: { color: colors.text, ...font('600') },
  week: { flexDirection: 'row', gap: 6 },
  grid: { gap: spacing.sm },
  gridRow: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, minWidth: 0, flexDirection: 'row' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lineWords: { flex: 1, minWidth: 0, gap: 2 },
  lineLabel: { ...typography.body, color: colors.text },
  lineHint: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  pair: { flexDirection: 'row', gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  stepOff: { backgroundColor: 'transparent' },
  stepValue: { minWidth: 28, textAlign: 'center', fontSize: 17, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: 10 },
  optionName: { ...typography.body, ...font('500'), color: colors.text },
  optionNameOn: { ...font('600') },
  tickRoom: { width: 22, alignItems: 'flex-end' },
});
