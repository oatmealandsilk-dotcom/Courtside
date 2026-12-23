import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, DottedRule, Screen } from '@/components/ui';
import { InkButton, PlainActions, TextAction } from '@/components/plain/Plain';
import { CREW_MIN_OTHERS, crewLine, crewLockOn, hit } from '@/features/crew/crew';
import { demoInviteSent, useCrew } from '@/features/crew/useCrew';
import { daysLeftWords } from '@/features/commit/week';
import { goBack } from '@/lib/goBack';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { useApp } from '@/store/AppContext';
import { themes, useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';

const enter = (i: number) => FadeInDown.delay(60 + i * 60).duration(380).easing(EASE_OUT);

/**
 * Your crew's week (Dec 23 experiment, features/crew): the streak, how many days are left, and a row for each of
 * you with this week's count against their number. With the crew lock on and seats still empty, this is also the
 * page the app waits on: who's in, who's still to come, and the link to send again.
 */
export default function CrewPage() {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const { currentUserId, currentUser, users } = useApp();
  const crew = useCrew();
  const locked = crewLockOn();

  if (crew === undefined) return <Screen title="Your crew" compactTitle onBack={() => goBack('/profile')}><View /></Screen>;
  if (crew === null) return <Redirect href="/crew-start" />;

  const waiting = locked && !crew.full;
  const name = (id: string) => (id === currentUserId ? 'You' : (users.find((u) => u.id === id)?.name ?? 'Someone').split(' ')[0]);
  const share = async () => {
    try { await shareOutside(`Join ${crew.group.name} on CourtSide`, shareLink('group', crew.group.id, currentUser?.handle)); } catch { /* closed */ }
    demoInviteSent(crew.group.id, crew.members.map((m) => m.id));
  };
  const clay = themes[theme].clay;

  return (
    <Screen title={crew.group.name} compactTitle onBack={waiting ? undefined : () => goBack('/profile')}>
      <View style={styles.page}>
        <Animated.View entering={enter(0)} style={styles.top}>
          <View style={styles.streak} accessible accessibilityLabel={`${crew.streak.weeks} ${crew.streak.weeks === 1 ? 'week' : 'weeks'} in a row`}>
            <Ionicons name="flame" size={28} color={crew.streak.weeks ? clay : colors.textFaint} />
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.streakNumber, crew.streak.weeks ? { color: clay } : null]}>{crew.streak.weeks}</Text>
          </View>
          <View style={styles.topWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.topTitle}>{crew.streak.weeks === 1 ? 'week in a row' : 'weeks in a row'}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.topLine}>
              {waiting ? `${crew.others} of ${CREW_MIN_OTHERS} joined. CourtSide opens up once they’re in.` : `${daysLeftWords()} · ${crewLine(crew.rows, name, currentUserId ?? '')}`}
            </Text>
          </View>
        </Animated.View>

        <DottedRule />

        <View accessibilityRole="list">
          {crew.rows.map((r, i) => {
            const u = crew.members.find((m) => m.id === r.id);
            const done = hit(r);
            const share = Math.min(1, r.goal ? r.done / r.goal : 0);
            return (
              <Animated.View key={r.id} entering={enter(i + 1)} style={styles.row} accessible accessibilityLabel={`${name(r.id)}: ${r.unknown ? 'not counted yet' : `${r.done} of ${r.goal}`}`}>
                <Avatar uri={u?.avatarUrl} name={u?.name ?? ''} seed={r.id} size={40} />
                <View style={styles.rowWords}>
                  <View style={styles.rowTop}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.rowName}>{r.id === currentUserId ? 'You' : u?.name ?? 'Someone'}</Text>
                    <View style={styles.countWrap}>
                      {done ? <Ionicons name="checkmark-circle" size={14} color={colors.brand} /> : null}
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowCount, done && styles.rowCountDone]}>
                        {r.unknown ? 'Not counted yet' : `${r.done} of ${r.goal}`}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.track}><View style={[styles.fill, { width: `${(r.unknown ? 0 : share) * 100}%` }, done && styles.fillDone]} /></View>
                </View>
              </Animated.View>
            );
          })}
          {Array.from({ length: Math.max(0, CREW_MIN_OTHERS - crew.others) }, (_, i) => (
            <View key={`seat-${i}`} style={styles.row}>
              <View style={styles.emptySeat}><Ionicons name="person-add-outline" size={18} color={colors.textFaint} /></View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.waitingWord}>Waiting for someone to join</Text>
            </View>
          ))}
        </View>

        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rule}>
          Everyone plays their number by Sunday night and the streak goes on. Anyone misses, it starts again at 0.
        </Text>

        <PlainActions style={styles.actions}>
          {waiting ? null : <TextAction label="Open the group" onPress={() => router.push(`/g/${crew.group.id}`)} />}
          <TextAction label="Invite people" onPress={() => router.push({ pathname: '/group-invite', params: { id: crew.group.id } })} />
          <InkButton label="Send the link" onPress={() => { void share(); }} />
        </PlainActions>
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  streakNumber: { ...typography.display, ...font('500'), color: colors.textFaint, fontVariant: ['tabular-nums'] },
  topWords: { flex: 1, gap: 2 },
  topTitle: { ...typography.bodyStrong, color: colors.text },
  topLine: { ...typography.small, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowWords: { flex: 1, gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  countWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowCount: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  rowCountDone: { color: colors.brand, ...font('600') },
  track: { height: 4, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.textFaint },
  fillDone: { backgroundColor: colors.brand },
  emptySeat: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  waitingWord: { ...typography.body, color: colors.textFaint },
  rule: { ...typography.small, color: colors.textMuted },
  actions: { marginTop: spacing.sm, justifyContent: 'flex-end' },
});
