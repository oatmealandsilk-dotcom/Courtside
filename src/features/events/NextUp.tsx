import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { InkButton } from '@/components/plain/Plain';
import { CourtGlow, glowInks } from '@/components/tennis/CourtGlow';
import { BandHead, BigFigure, Figures } from '@/features/lessons/look';
import { AnswerButtons } from '@/features/teamPractice/PracticeCard';
import { colors, font, spacing } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { dayAfter, untilToday, type EventItem } from './model';

const open = (e: EventItem) => router.push(e.href as never);

/**
 * The next one, on the Tennis profile card's glow, as a group's next practice and the Coach studio's next lesson are: what
 * it is, its time large, where, how it stands, and the one thing to do about it. `run`: you are the one running it.
 */
export function NextUp({ event: e, run = false }: { event: EventItem; run?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const words = glowInks().words;
  // A team's practice you haven't answered: the answer is right here.
  const asks = !run && !!e.practice && e.now;
  return (
    <View style={styles.card}>
      <CourtGlow above={0} />
      <Press accessibilityRole="link" accessibilityLabel={`${e.name}, ${e.day} at ${e.time}, ${e.place}${e.end ? `. ${e.end}` : ''}`} onPress={() => open(e)}>
        <BandHead title={e.name} right={untilToday(e) ?? (run || asks ? undefined : e.end)} />
        <BigFigure figure={e.time} after={dayAfter(e)} />
        <View style={styles.where}>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.place, { color: words }]}>{e.place}</Text>
          {run || asks ? null : <Ionicons name="chevron-forward" size={18} color={words} />}
        </View>
        {e.figures.length ? <Figures items={e.figures} /> : null}
      </Press>
      {run ? (
        <View style={[styles.act, styles.two]}>
          <InkButton tone="brand" label={e.lesson ? 'See the lesson' : 'See who’s coming'} onPress={() => open(e)} style={styles.wide} />
          {e.change ? <InkButton tone="quiet" label="Change" accessibilityLabel={`Change ${e.name}`} onPress={() => router.push(e.change as never)} style={[styles.small, { backgroundColor: colors.bg }]} /> : null}
        </View>
      )
        : asks ? <View style={styles.act}><AnswerButtons practice={e.practice!} soft /></View> : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  card: { paddingTop: 18, paddingBottom: 18 },
  where: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginTop: 2 },
  place: { ...font('400'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, flexShrink: 1 },
  two: { flexDirection: 'row', gap: spacing.sm },
  wide: { flex: 1 },
  small: { paddingHorizontal: spacing.lg },
  act: { marginTop: spacing.lg },
});
