import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';

import { Press } from '@/components/Press';
import { StillComing } from '@/components/StillComing';
import type { DayOneAnswer } from '@/features/dayOne/dayOne';
import { DayOnePage } from '@/features/dayOne/DayOnePage';
import { HitsPath } from '@/features/dayOne/HitsPath';
import { MemoriesPath } from '@/features/dayOne/MemoriesPath';
import { PeoplePath } from '@/features/dayOne/PeoplePath';
import { TalkPath } from '@/features/dayOne/TalkPath';
import { START_HREF, goToStart } from '@/features/navigation/startTab';
import * as haptics from '@/lib/haptics';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The four answers, each on one of Robert's own photos (Dec 29, owner's pick: "A: photos"). */
const ANSWERS: { key: Exclude<DayOneAnswer, 'look'>; label: string; photo: number }[] = [
  { key: 'hits', label: 'Find someone to hit with', photo: require('../assets/day-one/hits.webp') },
  { key: 'people', label: 'Meet tennis people', photo: require('../assets/day-one/people.webp') },
  { key: 'talk', label: 'Get tips and talk tennis', photo: require('../assets/day-one/talk.webp') },
  { key: 'memories', label: 'Keep my tennis memories', photo: require('../assets/day-one/memories.webp') },
];

/**
 * "What brings you to CourtSide?": one question, once, right after the tutorial (features/dayOne). One tap answers it and
 * opens that answer's one thing to do; Back comes back here. "Just looking around" goes to the map.
 */
export default function DayOne() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, actions } = useApp();
  const loading = useStillLoading();
  const [answer, setAnswer] = useState<Exclude<DayOneAnswer, 'look'> | null>(null);
  // This page closes first, onto the map; what was asked for then opens over it, so Back from there lands in the app.
  const done = (go?: () => void) => { goToStart(); if (go) setTimeout(go, 60); };
  const back = () => setAnswer(null);
  if (loading) return <View style={styles.wait}><StillComing /></View>;
  if (!currentUserId) return <Redirect href={START_HREF} />;
  if (answer === 'hits') return <HitsPath onBack={back} onDone={done} />;
  if (answer === 'people') return <PeoplePath onBack={back} onDone={done} />;
  if (answer === 'talk') return <TalkPath onBack={back} onDone={done} />;
  if (answer === 'memories') return <MemoriesPath onBack={back} onDone={done} />;
  const tile = ({ key, label, photo }: (typeof ANSWERS)[number]) => (
    <Press key={key} dip accessibilityRole="button" accessibilityLabel={label} onPress={() => { haptics.tap(); actions.noteDayOne(key); setAnswer(key); }} style={styles.tile}>
      <Image source={photo} style={styles.photo} contentFit="cover" />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{label}</Text>
    </Press>
  );
  return (
    <DayOnePage
      step="question" title="What brings you to CourtSide?" lead="Pick one. You can do the rest any time."
      quiet={{ label: 'Just looking around', onPress: () => { actions.noteDayOne('look'); done(); } }}
    >
      <View style={styles.grid}>
        <View style={styles.pair}>{ANSWERS.slice(0, 2).map(tile)}</View>
        <View style={styles.pair}>{ANSWERS.slice(2).map(tile)}</View>
      </View>
    </DayOnePage>
  );
}

const styleDefinitions = StyleSheet.create({
  wait: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' },
  grid: { gap: spacing.xl },
  pair: { flexDirection: 'row', gap: 14 },
  tile: { flex: 1, minWidth: 0, gap: 9 },
  photo: { width: '100%', aspectRatio: 0.922, borderRadius: corner(14), backgroundColor: colors.surfaceAlt },
  label: { ...typography.bodyStrong, color: colors.text },
});
