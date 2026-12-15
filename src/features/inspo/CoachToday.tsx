import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { TournamentEntry, TrainingBlock, TrainingDay, TrainingPlan } from '@/data/types';
import { duration } from '@/lib/format';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';

/**
 * "AI coach opens on today" (switch: ./aitoday.ts). Today's session from your own week and tomorrow, as two plain
 * rows under "Today", each opening its day in This week. Drawn only once the week is in (never the stand-in shown
 * while the coach is still writing it).
 */

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Day 0 is Monday, as the plan has it. */
export function todayIndex(now = new Date()) {
  return (now.getDay() + 6) % 7;
}

/** The warm-up and cool-down every session opens and closes with: not what the day is about. */
const BOOKEND = /^(warm[\s-]?up|cool[\s-]?down)\b/i;

function training(day: TrainingDay | undefined): boolean {
  return !!day && !day.restDay && day.blocks.length > 0;
}

/** The day's longest block, as the week strip and the morning reminder name it ("Serve +1 patterns"). */
function mainBlock(day: TrainingDay): TrainingBlock {
  return day.blocks.reduce((best, b) => (b.minutes > best.minutes ? b : best), day.blocks[0]);
}

/** The blocks that make the session: without the warm-up and cool-down when there is anything else. */
function parts(day: TrainingDay): TrainingBlock[] {
  const middle = day.blocks.filter((b) => !BOOKEND.test(b.title.trim()));
  return middle.length ? middle : day.blocks;
}

/**
 * A block's name as said in a line ("serve +1", "fitness", "groundstrokes and movement"): the app's own week's long
 * names shortened, anything in brackets dropped. A name the coach wrote itself passes as it is.
 */
function spoken(title: string): string {
  const short = title
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/^off-court\s+/i, '')
    .replace(/\s+patterns$/i, '')
    .replace(/^groundstroke\b/i, 'Groundstrokes')
    .trim();
  return short || title;
}

const lower = (text: string) => (/^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text);
const upper = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

/** "2h 7m · Serve block, serve +1, fitness". */
function sessionLine(day: TrainingDay): string {
  const minutes = day.blocks.reduce((sum, b) => sum + b.minutes, 0);
  const names = parts(day).map((b, i) => (i === 0 ? upper(spoken(b.title)) : lower(spoken(b.title))));
  return `${duration(minutes)} · ${names.join(', ')}`;
}

/** The next registered tournament, said the way the plan's headline counts it: "4 weeks to LA Metro Open". */
function countdown(tournaments: TournamentEntry[], now: Date): string | null {
  const next = tournaments
    .filter((t) => t.registered && new Date(t.startsAt).getTime() >= now.getTime() - 86_400_000)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
  if (!next) return null;
  const days = Math.ceil((new Date(next.startsAt).getTime() - now.getTime()) / 86_400_000);
  if (days <= 0) return `${next.name} today`;
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} to ${next.name}`;
  const weeks = Math.ceil(days / 7);
  return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} to ${next.name}`;
}

type Row = { dayIndex: number; title: string; line: string | null; label: string };

/** Today and tomorrow from the plan, or null when the plan has no today (nothing to show: the page stays as it is). */
export function todayRows(plan: TrainingPlan, now = new Date()): { today: Row; tomorrow: Row | null; tryText: string | null } | null {
  const at = todayIndex(now);
  const day = (offset: number) => plan.days.find((d) => d.dayIndex === (at + offset) % 7);
  const today = day(0);
  if (!today) return null;

  const todayRow: Row = training(today)
    // The title in the same words as the line under it ("Groundstrokes and movement" on both, never one of each).
    ? { dayIndex: today.dayIndex, title: upper(spoken(mainBlock(today).title)), line: sessionLine(today), label: '' }
    : { dayIndex: today.dayIndex, title: 'Rest', line: today.blocks.length ? sessionLine(today) : null, label: '' };
  todayRow.label = `Today: ${todayRow.title}${todayRow.line ? `, ${todayRow.line}` : ''}`;

  const next = day(1);
  let tomorrow: Row | null = null;
  if (next && training(next)) {
    tomorrow = { dayIndex: next.dayIndex, title: `Tomorrow: ${upper(spoken(mainBlock(next).title))}`, line: sessionLine(next), label: '' };
  } else if (next) {
    // The next day that has a session, said by its day of the week ("Then groundstrokes and movement on Wednesday").
    let then: TrainingDay | undefined;
    for (let offset = 2; offset <= 7 && !then; offset++) { const d = day(offset); if (d && training(d)) then = d; }
    tomorrow = {
      dayIndex: next.dayIndex,
      title: 'Tomorrow: rest',
      line: then ? `Then ${lower(spoken(mainBlock(then).title))} on ${WEEKDAYS[then.dayIndex] ?? then.label}` : null,
      label: '',
    };
  }
  if (tomorrow) tomorrow.label = `${tomorrow.title}${tomorrow.line ? `, ${tomorrow.line}` : ''}`;

  // The Try line follows today's session: its first real block ("Walk me through today's serve block").
  const tryText = training(today) ? `Walk me through today’s ${lower(spoken(parts(today)[0].title))}` : null;
  return { today: todayRow, tomorrow, tryText };
}

export function AiToday({ plan, tournaments, onOpenDay, now = new Date() }: {
  plan: TrainingPlan;
  tournaments: TournamentEntry[];
  onOpenDay: (dayIndex: number) => void;
  now?: Date;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const rows = todayRows(plan, now);
  if (!rows) return null;
  const until = countdown(tournaments, now);
  const list = rows.tomorrow ? [rows.today, rows.tomorrow] : [rows.today];
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.heading} maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header">Today</Text>
        {until ? <Text style={styles.until} numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD}>{until}</Text> : null}
      </View>
      {list.map((row, i) => (
        <Pressable
          key={`${row.dayIndex}-${i}`}
          accessibilityRole="button"
          accessibilityLabel={row.label}
          accessibilityHint="Opens the day in This week"
          onPress={() => onOpenDay(row.dayIndex)}
          style={({ pressed }) => [styles.row, i > 0 && styles.between, pressed && { opacity: PRESS_DIM }]}
        >
          <View style={styles.words}>
            <Text style={styles.title} maxFontSizeMultiplier={TextScale.CARD}>{row.title}</Text>
            {row.line ? <Text style={styles.line} maxFontSizeMultiplier={TextScale.CARD}>{row.line}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </Pressable>
      ))}
      <View style={styles.rule} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // 24 under the switch (the page's own 16, then 8), 2 to the first row; the Try line 20 under the last rule.
  wrap: { marginTop: spacing.sm, marginBottom: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, marginBottom: 2 },
  heading: { ...typography.heading, lineHeight: 21, color: colors.text },
  until: { ...typography.small, lineHeight: 18, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14 },
  between: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 3 },
  title: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  line: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
