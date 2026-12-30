import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { CourtSpinner } from '@/components/CourtSpinner';
import { EmptyState, Screen } from '@/components/ui';
import { InkButton } from '@/components/plain/Plain';
import { Title } from '@/features/lessons/look';
import { PracticeCard } from '@/features/teamPractice/PracticeCard';
import { PracticeRow } from '@/features/teamPractice/PracticeRow';
import { useTeamPractices } from '@/features/teamPractice/useTeamPractices';
import { practiceKey, sortPractices } from '@/features/teamPractice/words';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { spacing } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** A group's practices, two weeks on (migration 289): the next one on top with the answer already on it, then the rest. */
export default function TeamPracticesPage() {
  const styles = useThemedStyles(styleDefinitions);
  const { group: id = '' } = useLocalSearchParams<{ group?: string }>();
  const { feedGroups, currentUserId } = useApp();
  const { practices, failed, read } = useTeamPractices(true);
  const group = feedGroups.find((g) => g.id === id);
  const admin = !!group?.members.some((m) => m.id === currentUserId && m.admin);
  const { next, after, unmarked } = sortPractices(practices, id);
  const schedule = () => router.push({ pathname: '/schedule-practice', params: { group: id } });

  return (
    <Screen title={group?.name ?? 'Practices'} compactTitle topGlow={!Array.isArray(practices) || !next ? 0 : 240} onBack={() => goBack(id ? `/g/${id}` : '/groups')}>
      {failed ? <EmptyState icon="cloud-offline-outline" title="Practices didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: read }} />
        : practices === undefined ? <View style={styles.loading}><CourtSpinner size={28} /></View>
          : practices === 'off' ? <EmptyState icon="calendar-outline" title="Practices aren’t on yet" body="Try again soon." />
            : !next && !after.length && !unmarked.length ? (
              <EmptyState icon="calendar-outline" title="No practices coming up" body={admin ? 'Pick the days and the time. Your team is asked who’s coming.' : 'When your coach schedules one, you say if you’re coming here.'}
                action={admin ? { label: 'Schedule practice', onPress: schedule } : undefined} />
            ) : (
              <View style={styles.page}>
                {next ? <PracticeCard practice={next} /> : null}
                {unmarked.length ? (
                  <View>
                    <Title style={styles.first}>Who was there?</Title>
                    {unmarked.map((p, i) => <PracticeRow key={practiceKey(p)} practice={p} line={i > 0} roll />)}
                  </View>
                ) : null}
                {after.length ? (
                  <View>
                    <Title style={styles.first}>{next ? 'After that' : 'Coming up'}</Title>
                    {after.map((p, i) => <PracticeRow key={practiceKey(p)} practice={p} line={i > 0} />)}
                  </View>
                ) : null}
                {admin ? <InkButton tone={next ? 'quiet' : 'brand'} label="Schedule another practice" onPress={schedule} /> : null}
              </View>
            )}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  loading: { paddingVertical: 60, alignItems: 'center' },
  page: { gap: spacing.xl, paddingBottom: spacing.xl },
  first: { marginTop: 0 },
});
