import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { flameInk } from '@/features/streak/flameColor';
import { RecapHighlights, spokenWeekDays } from '@/components/recap/RecapCard';
import type { ID, PracticeSession } from '@/data/types';
import { spokenDuration } from '@/features/activity/format';
import { streakLabel } from '@/features/practice/streakFlame';
import { plainCompareLine, recapStreakNow, recentWeeks, type WeekRecap } from '@/features/recap/recap';
import { duration } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, colors, font, oneLine, spacing, typography, withAlpha } from '@/theme';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** The 8 weeks' bars: this tall, the tallest at 82% so its time fits over it. */
const WEEKS_HEIGHT = 92;
/** Which weeks are named under their bar: the first, the fourth and this week. */
const NAMED = [0, 3, 7];

/** "Dec 7": a week's Monday under its bar. */
const monday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/**
 * "Your week says what happened" (features/inspo/weekrecap; the designer's recap-new.png): the top of the weekly
 * recap with no box. "Your biggest week yet" when it is, one plain line against the week before, the stacked numbers
 * a session post has, slim day bars, then the last 8 weeks with this one in green. The share row follows on the page.
 */
export function WeekPlain({ recap, me, sessions }: { recap: WeekRecap; me: ID; sessions: PracticeSession[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const line = plainCompareLine(recap);
  const mostDay = Math.max(...recap.days, 1);
  const weeks = useMemo(() => recentWeeks(me, sessions, recap.week), [me, sessions, recap.week]);
  // The 8 weeks only say something next to a week before this one.
  const showWeeks = weeks.slice(0, -1).some((w) => w.minutes > 0);
  const mostWeek = Math.max(...weeks.map((w) => w.minutes), 1);
  const barOf = (m: number) => (m ? Math.max(6, Math.round((m / mostWeek) * WEEKS_HEIGHT * 0.82)) : 3);
  // This court's green, quiet (worked out as it draws: a palette's colour, never a fixed one).
  const past = withAlpha(colors.brand, 0.22);
  const nowBar = barOf(weeks[weeks.length - 1].minutes);
  const stats: { label: string; value: string; unit?: string; spoken: string }[] = [
    { label: 'On court', value: duration(recap.minutes), spoken: `On court ${spokenDuration(recap.minutes)}` },
    { label: 'Sessions', value: String(recap.sessions), spoken: `Sessions ${recap.sessions}` },
  ];
  // A week with no match says nothing about matches, rather than "0–0" (as the card did).
  if (recap.won || recap.lost) {
    stats.push(recap.lost
      ? { label: 'Matches', value: `${recap.won}–${recap.lost}`, spoken: `Matches ${recap.won} won ${recap.lost} lost` }
      : { label: 'Matches', value: String(recap.won), unit: 'won', spoken: `Matches ${recap.won} won` });
  }
  return (
    <View>
      {recap.bestWeek ? <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Your biggest week yet</Text> : null}
      {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, recap.bestWeek && styles.lineUnder]}>{line}</Text> : null}

      <View style={[styles.stats, (recap.bestWeek || line) ? styles.statsUnder : null]}>
        {stats.map((x, i) => (
          <View key={x.label} style={[styles.stat, i === 0 && styles.statFirst, i === stats.length - 1 ? styles.statLast : styles.statRule]} accessible accessibilityLabel={x.spoken}>
            <Text {...oneLine(TextScale.CARD)} style={styles.label}>{x.label}</Text>
            <Text {...oneLine(TextScale.CARD)} style={styles.value}>
              {x.value}{x.unit ? <Text style={styles.unit}> {x.unit}</Text> : null}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.days} accessible accessibilityLabel={spokenWeekDays(recap.days)}>
        {recap.days.map((m, i) => (
          <View key={i} style={styles.dayCol}>
            <View style={[styles.dayBar, m ? { height: `${Math.max(14, Math.round((m / mostDay) * 100))}%` } : styles.barNone]} />
          </View>
        ))}
      </View>
      <View style={styles.dayLetters} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {DAY_LETTERS.map((d, i) => <Text key={i} maxFontSizeMultiplier={TextScale.CHROME} style={styles.dayLetter}>{d}</Text>)}
      </View>

      {showWeeks ? (
        <>
          <View style={styles.rule} />
          <View style={styles.weeksHead}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Your last 8 weeks</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>Hours on court</Text>
          </View>
          <View style={styles.weeks} accessible accessibilityLabel={`Your last 8 weeks: ${weeks.map((w) => `${monday(w.week)}, ${w.minutes ? spokenDuration(w.minutes) : 'nothing'}`).join('; ')}`}>
            {weeks.map((w, i) => {
              const now = i === weeks.length - 1;
              return (
                <View key={w.week} style={styles.weekCol}>
                  <View style={[styles.weekBar, { height: barOf(w.minutes) }, now ? styles.weekNow : w.minutes ? { backgroundColor: past } : styles.barNone]} />
                </View>
              );
            })}
            {/* This week's time over its bar, right-aligned to it (a row of its own, so it never wraps in the slim column). */}
            <View pointerEvents="none" style={[styles.tipRow, { bottom: nowBar + 4 }]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.tip}>{duration(weeks[weeks.length - 1].minutes)}</Text>
            </View>
          </View>
          <View style={styles.weekNames} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {weeks.map((w, i) => (
              <View key={w.week} style={[styles.weekNameCol, i === 0 && styles.weekNameFirst, i === weeks.length - 1 && styles.weekNameLast]}>
                {/* Its own 64-wide room, centred on the slim column and past its sides, so a browser (which holds one line
                    to its box) never cuts "Dec 14" to "Dec …"; an iPhone already gave it that width. */}
                {NAMED.includes(i) ? (
                  <View style={styles.weekNameRoom}>
                    <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.weekName, i === 0 && styles.weekNameLeft, i === weeks.length - 1 && styles.weekNameNow]}>{monday(w.week)}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/**
 * Under the share row: a hairline, then the day streak and, when it is the longest yet, "Best streak yet"; then any
 * record the week beat, as plain rows. A streak still going is today's count, the number Friends on a streak has
 * beside You under it ("9-day streak", recapStreakNow); one that has ended, the week's own.
 */
export function WeekPlainFoot({ recap, sessions }: { recap: WeekRecap; sessions: PracticeSession[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, posts, stories } = useApp();
  const live = currentUser?.stats.currentStreakDays ?? 0;
  const streak = useMemo(() => (currentUserId ? recapStreakNow(recap, live, currentUserId, sessions, posts, stories) : recap.streak), [recap, live, currentUserId, sessions, posts, stories]);
  return (
    <View>
      <View style={styles.footRule} />
      <View style={styles.streak} accessible accessibilityLabel={`${streakLabel(streak)}${recap.bestStreak ? '. Best streak yet' : ''}`}>
        <Ionicons name="flame" size={20} color={flameInk(streak)} style={styles.streakIcon} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>{streakLabel(streak)}</Text>
          {recap.bestStreak ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>Best streak yet</Text> : null}
        </View>
      </View>
      {/* Any record the week beat (nothing at all when none: the rows bring their own space). */}
      <RecapHighlights recap={recap} sessions={sessions} plain omit={['week', 'streak']} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  title: { ...typography.title, lineHeight: 27, color: colors.text },
  line: { ...typography.body, lineHeight: 21, color: colors.textMuted },
  lineUnder: { marginTop: 4 },
  stats: { flexDirection: 'row' },
  statsUnder: { marginTop: 20 },
  stat: { flex: 1, minWidth: 0, paddingHorizontal: 12 },
  statFirst: { paddingLeft: 0 },
  statLast: { paddingRight: 0 },
  statRule: { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.border },
  label: { ...typography.small, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  value: { ...font('500'), fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: colors.text, fontVariant: ['tabular-nums'] },
  unit: { ...font('400'), fontSize: 13, letterSpacing: 0, color: colors.textMuted },
  days: { flexDirection: 'row', alignItems: 'flex-end', gap: 18, height: 76, paddingHorizontal: 4, marginTop: 24 },
  dayCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  dayBar: { width: '100%', borderRadius: 5, backgroundColor: colors.brand },
  barNone: { height: 3, backgroundColor: colors.border },
  dayLetters: { flexDirection: 'row', gap: 18, paddingHorizontal: 4, marginTop: 6 },
  dayLetter: { flex: 1, textAlign: 'center', ...typography.small, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginTop: 24 },
  weeksHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, marginTop: 20 },
  section: { ...typography.heading, lineHeight: 21, color: colors.text, flexShrink: 1 },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  weeks: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: WEEKS_HEIGHT, marginTop: 14 },
  weekCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  weekBar: { width: '100%', borderRadius: 4 },
  weekNow: { backgroundColor: colors.brand },
  tipRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'flex-end' },
  tip: { ...font('600'), fontSize: 12, lineHeight: 16, color: colors.brand, fontVariant: ['tabular-nums'] },
  weekNames: { flexDirection: 'row', gap: 8, marginTop: 6 },
  weekNameCol: { flex: 1, alignItems: 'center' },
  // The first and the last keep to their own bar's outer edge (as the time over the last one does), so neither runs off
  // the page's margin on a small phone.
  weekNameFirst: { alignItems: 'flex-start' },
  weekNameLast: { alignItems: 'flex-end' },
  weekNameLeft: { textAlign: 'left' },
  weekNameRoom: { width: 64, alignItems: 'center' },
  weekName: { width: 64, textAlign: 'center', ...typography.small, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  weekNameNow: { ...font('600'), color: colors.text, textAlign: 'right' },
  footRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginTop: 12 },
  streak: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginTop: 20 },
  streakIcon: { width: 20 },
});
