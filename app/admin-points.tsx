import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { plainList } from '@/components/plain/settingsCard';
import { Avatar, EmptyState, Screen, SegmentedControl } from '@/components/ui';
import type { AffiliatePointValues, AffiliatePointsMonth, AffiliatePointsRow } from '@/data/types';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { colors, spacing, typography } from '@/theme';

type Which = 'this' | 'last';

/** The first day of this month or last, YYYY-MM-01. Months are US Eastern, as the server counts them. */
const monthOf = (which: Which) => {
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number);
  const back = which === 'last' ? 1 : 0;
  const year = m - back < 1 ? y - 1 : y;
  const month = m - back < 1 ? 12 : m - back;
  return `${year}-${String(month).padStart(2, '0')}-01`;
};
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** What the points are made of, the most helpful things first. */
const partsOf = (r: AffiliatePointsRow) => [
  { label: 'Hits their tracker recorded', detail: r.tracker ? count(r.tracked.n, 'hit') : 'Tracker not turned on', points: r.tracked.points },
  { label: 'Hits both players confirmed', detail: count(r.confirmed.n, 'hit'), points: r.confirmed.points },
  { label: 'Scheduled it themselves', detail: `${r.hosted.n.toLocaleString()} of the recorded ones`, points: r.hosted.points },
  { label: 'Sessions posted', detail: count(r.sessionPosts.n, 'post'), points: r.sessionPosts.points },
  { label: 'Up to hit', detail: count(r.upDays.n, 'day'), points: r.upDays.points },
  { label: 'Other posts and threads', detail: count(r.posts.n, 'post'), points: r.posts.points },
  { label: 'Comments, messages, likes', detail: `${r.small.comments.toLocaleString()}, ${r.small.messages.toLocaleString()} and ${r.small.likes.toLocaleString()}`, points: r.small.points },
];

const rulesOf = (v: AffiliatePointValues): [string, string][] => [
  ['Play a hit, tracker recorded it', `${v.tracked}`],
  ['Post that session', `${v.sessionPost}`],
  ['Scheduled that hit', `${v.hosted}`],
  ['Up to hit, then played', `${v.up}`],
  ['Play a hit, both confirmed it', `${v.confirmed}`],
  ['Any other post or thread', `${v.post}`],
  ['Comment', `${v.comment}`],
  ['Message or like', `${v.message}`],
];

/**
 * Admin: which affiliates help the app most each month, for the bonus the owner pays by hand (Dec 28, owner: "who is
 * interacting the most you're gonna get paid a bonus", "Only affiliates"; migration 278). The points, the limits and the
 * counting are all the server's; this page only shows them. Tap someone to see what their points are made of.
 */
export default function AdminPoints() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const [which, setWhich] = useState<Which>('this');
  const [months, setMonths] = useState<Partial<Record<Which, AffiliatePointsMonth>>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [now, before] = await Promise.all([actions.fetchAffiliatePoints(monthOf('this')), actions.fetchAffiliatePoints(monthOf('last'))]);
      setMonths({ this: now, last: before });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the points.');
    }
  }, [actions]);
  useEffect(() => { if (currentUser?.isAdmin) void load(); }, [currentUser?.isAdmin, load]);

  if (!currentUser?.isAdmin) {
    return <Screen title="Affiliate points" compactTitle onBack={() => goBack()}><EmptyState icon="lock-closed-outline" title="Admins only" /></Screen>;
  }
  const month = months[which];

  return (
    <Screen title="Affiliate points" compactTitle onBack={() => goBack()} onRefresh={load}>
      <View style={styles.body}>
        <SegmentedControl<Which>
          slide
          calm
          value={which}
          onChange={(next) => { setWhich(next); setOpen(null); }}
          accessibilityLabel="Which month"
          segments={[{ value: 'this', label: 'This month' }, { value: 'last', label: 'Last month' }]}
        />
        {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        {!month && !error ? <View style={styles.loading}><CourtSpinner /></View> : null}
        {month && !month.rows.length ? <EmptyState icon="trophy-outline" title="No affiliates yet" /> : null}
        {month?.rows.length ? (
          <View style={styles.list}>
            {month.rows.map((r, i) => {
              const name = r.name || `@${r.handle}`;
              const shown = open === r.id;
              return (
                <View key={r.id} style={i > 0 && styles.rowLine}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: shown }}
                    accessibilityLabel={`${i + 1}. ${name}, ${r.points} points. ${shown ? 'Hide' : 'Show'} what for`}
                    onPress={() => setOpen(shown ? null : r.id)}
                    style={({ pressed }) => [styles.person, pressed && styles.pressed]}
                  >
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rank}>{i + 1}</Text>
                    <Avatar name={r.name || r.handle} seed={r.id} uri={r.avatarUrl} size={40} />
                    <View style={styles.words}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{name}</Text>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note} numberOfLines={1}>{`${count(r.tracked.n + r.confirmed.n, 'hit')} played with ${count(r.partners, 'person', 'people')}`}</Text>
                    </View>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.points}>{r.points.toLocaleString()}</Text>
                    <Ionicons name={shown ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
                  </Pressable>
                  {shown ? (
                    <View style={styles.parts}>
                      {partsOf(r).map((p) => (
                        <View key={p.label} style={styles.part}>
                          <View style={styles.words}>
                            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.partName}>{p.label}</Text>
                            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{p.detail}</Text>
                          </View>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.partPoints}>{p.points.toLocaleString()}</Text>
                        </View>
                      ))}
                      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push(`/user/${r.id}`)} style={({ pressed }) => [styles.profile, pressed && styles.pressed]}>
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.profileText}>Open profile</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
        {month ? (
          <View>
            <Text style={styles.section}>How points work</Text>
            {rulesOf(month.values).map(([what, worth]) => (
              <View key={what} style={styles.rule}>
                <Text style={styles.ruleName}>{what}</Text>
                <Text style={styles.partPoints}>{worth}</Text>
              </View>
            ))}
            <Text style={styles.foot}>
              {`Scheduling a hit or tapping I’m in earns nothing until it’s played. Recorded means their tracker, with a heart rate, saw at least 30 minutes of tennis at the time of a hit someone else joined. It can’t tell who they played, so the same person counts ${month.values.samePersonPerMonth} times a month at most. If either player says it didn’t happen, or takes it out of their log, it doesn’t count. Without a tracker, both players have to say they played or log it themselves: the same person counts once a month, ${month.values.confirmedPerWeek} hits a week at most. Other posts count ${month.values.postsPerWeek} times a week, and comments, messages and likes stop at ${month.values.smallPerWeek} points a week. Months run on US Eastern time, and last month can still change for its first 3 days. Admins aren’t ranked.`}
            </Text>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  loading: { paddingTop: spacing.xxl, alignItems: 'center' },
  error: { ...typography.small, color: colors.danger },
  list: plainList,
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, paddingHorizontal: spacing.lg },
  pressed: { backgroundColor: colors.surfaceAlt },
  rank: { ...typography.bodyStrong, color: colors.textMuted, minWidth: 18, textAlign: 'center', fontVariant: ['tabular-nums'] },
  words: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.text },
  note: { ...typography.small, color: colors.textMuted },
  points: { ...typography.heading, color: colors.text, fontVariant: ['tabular-nums'] },
  parts: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  part: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  partName: { ...typography.body, color: colors.text },
  partPoints: { ...typography.bodyStrong, color: colors.text, fontVariant: ['tabular-nums'] },
  profile: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  profileText: { ...typography.smallStrong, color: colors.link },
  section: { ...typography.heading, color: colors.text, paddingBottom: spacing.sm },
  rule: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 6 },
  ruleName: { ...typography.body, color: colors.text, flex: 1 },
  foot: { ...typography.small, color: colors.textMuted, lineHeight: 19, paddingTop: spacing.md },
});
