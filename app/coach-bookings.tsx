import React, { useCallback, useEffect, useState } from 'react';
import { Press } from '@/components/Press';
import { StyleSheet, Text, View } from 'react-native';
import { PaneFade } from '@/components/PickEase';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, EmptyState, Screen, SegmentedControl } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { goBack } from '@/lib/goBack';
import { money, relativeTime } from '@/lib/format';
import { dueText, isOpen, isOverdue, statusLabel } from '@/features/coaching/bookings';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';

/**
 * A coach's bookings: the open ones first, soonest due at the top, then the
 * answered and refunded ones. Pull down to check for new ones.
 */
export default function CoachBookings() {
  const { actions } = useApp();
  const refresh = useCallback(() => actions.refreshCoaching(), [actions]);
  return (
    <Screen title="Bookings" compactTitle onBack={() => goBack('/coach-studio')} onRefresh={refresh}>
      <BookingsPanel />
    </Screen>
  );
}

/** The bookings themselves, for this page and for the studio's Bookings tab. */
export function BookingsPanel() {
  const styles = useThemedStyles(styleDefinitions);
  const { coaches, coachingRequests, users, currentUserId, ready, actions } = useApp();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const coach = coaches.find((c) => c.userId === currentUserId);
  const refresh = useCallback(() => actions.refreshCoaching(), [actions]);
  useEffect(() => { if (ready) void refresh(); }, [ready, refresh]);

  const mine = coachingRequests.filter((r) => r.paidAt || !r.priceCents).filter((r) => (coach && r.coachId === coach.id) || r.coachUserId === currentUserId);
  const open = mine.filter(isOpen).sort((a, b) => Date.parse(a.dueAt ?? a.createdAt) - Date.parse(b.dueAt ?? b.createdAt));
  const done = mine.filter((r) => !isOpen(r)).sort((a, b) => Date.parse(b.respondedAt ?? b.refundedAt ?? b.createdAt) - Date.parse(a.respondedAt ?? a.refundedAt ?? a.createdAt));
  const list = tab === 'open' ? open : done;
  const earned = mine.filter((r) => r.status === 'answered' && !r.refundedAt).reduce((sum, r) => sum + (r.priceCents ?? 0) - (r.feeCents ?? 0), 0);

  return (
    <>
      <SegmentedControl segments={[{ value: 'open', label: open.length ? `Open · ${open.length}` : 'Open' }, { value: 'done', label: 'Done' }]} value={tab} onChange={setTab} slide calm />
      {earned ? <Text style={styles.earned}>{money(earned)} earned from answered bookings.</Text> : null}
      <PaneFade of={tab}>
      {list.length === 0 ? (
        <EmptyState icon="file-tray-outline" title={tab === 'open' ? 'Nothing waiting' : 'Nothing here yet'} body={tab === 'open' ? 'New bookings arrive here, with a notification.' : 'Answered and refunded bookings collect here.'} />
      ) : (
        <View style={styles.group}>
          {list.map((r, index) => {
            const player = users.find((u) => u.id === r.userId);
            const service = coach?.services.find((s) => s.id === r.serviceId);
            const late = isOverdue(r);
            return (
              <Press key={r.id} accessibilityRole="link" onPress={() => router.push(`/coach-request/${r.id}`)} style={[styles.row, index > 0 && styles.line]}>
                {/* The picture opens the player; the rest of the row still opens the booking (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
                <FaceLink userId={r.userId} name={player?.name}><Avatar grey name={player?.name ?? '?'} seed={player?.avatarSeed ?? r.id} uri={player?.avatarUrl} size={44} /></FaceLink>
                <View style={styles.words}>
                  <Text style={styles.title} numberOfLines={2}>{r.question}</Text>
                  <Text style={[styles.meta, late && { color: colors.danger }]} numberOfLines={2}>
                    {player?.name ?? 'Player'} · {service?.title ?? 'Booking'} · {isOpen(r) && r.dueAt ? (late ? 'late' : `due ${dueText(r.dueAt)}`) : `${statusLabel(r, true)} ${relativeTime(r.respondedAt ?? r.refundedAt ?? r.createdAt)}`}
                  </Text>
                </View>
                {r.status === 'submitted' ? <View style={styles.dot} accessibilityLabel="New" /> : null}
                <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
              </Press>
            );
          })}
        </View>
      )}
      </PaneFade>
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  earned: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  group: { marginTop: spacing.sm },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 66, paddingVertical: spacing.md },
  words: { flex: 1, gap: 1, minWidth: 0 },
  // A lesson's own row (features/lessons/LessonRow), so the studio's tabs read as one page.
  title: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  meta: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brand },
});
