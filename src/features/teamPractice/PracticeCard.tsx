import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InkButton } from '@/components/plain/Plain';
import { CourtGlow, glowInks } from '@/components/tennis/CourtGlow';
import type { TeamPractice } from '@/data/types';
import { BandHead, BigFigure, Figures } from '@/features/lessons/look';
import { clockWords } from '@/features/players/openToHit';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { dayWords, tally } from './words';

export const openPractice = (p: TeamPractice) => router.push({ pathname: '/team-practice', params: { id: p.practiceId, day: p.day } });

/** Your answer to a practice, saved as it is tapped. */
export function useAnswer(p: TeamPractice | undefined) {
  const { actions } = useApp();
  const [busy, setBusy] = useState<boolean | null>(null);
  const answer = async (yes: boolean, why?: string): Promise<boolean> => {
    if (!p || busy !== null) return false;
    setBusy(yes);
    try { await actions.answerTeamPractice(p.practiceId, p.day, yes, why); haptics.commit(); return true; } catch (e) {
      showToast({ title: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline' });
      return false;
    } finally { setBusy(null); }
  };
  return { answer, busy };
}

/**
 * I'm in / Can't make it. Answered, the one you picked turns green and the other is a tap away. `here`: on the practice's
 * own page, where the reason is asked for; from a card, saying no opens that page. `soft`: on a pale ground, where the
 * quiet one is the page's own color.
 */
export function AnswerButtons({ practice, here = false, soft = false }: { practice: TeamPractice; here?: boolean; soft?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { answer, busy } = useAnswer(practice);
  const said = practice.answer;
  const quiet = soft ? styles.quietOnSoft : null;
  return (
    <View style={styles.answers}>
      <InkButton tone={said === false ? 'quiet' : 'brand'} label={said ? 'You’re in' : 'I’m in'} loading={busy === true} onPress={() => { if (!said) void answer(true); }} style={[styles.answer, said === false && quiet]} />
      <InkButton tone={said === false ? 'brand' : 'quiet'} label={said === false ? 'You can’t come' : 'Can’t make it'} loading={busy === false} style={[styles.answer, said !== false && quiet]}
        // Then its page, where the reason goes.
        onPress={() => { if (said !== false) void answer(false).then((ok) => { if (ok && !here) openPractice(practice); }); else if (!here) openPractice(practice); }} />
    </View>
  );
}

/** "today", "tomorrow", "Thursday": after the time. */
export const daySaid = (p: TeamPractice) => dayWords(new Date(p.startsAt)).replace(/^To/, 'to');

/**
 * The next practice, as the Coach studio has the next lesson (Dec 30, "Your week"): its time large, how the answers stand,
 * and the one thing to do about it. `glow`: it stands in the middle of a page, so it brings the glow with it.
 */
export function PracticeCard({ practice: p, glow = false }: { practice: TeamPractice; glow?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { coming, cant, waiting } = tally(p);
  return (
    <View style={styles.card}>
      <CourtGlow above={glow ? undefined : 0} />
      {/* In the middle of a page, that page has its own heading over it. */}
      {glow ? null : <BandHead title="Next practice" />}
      <BigFigure figure={clockWords(new Date(p.startsAt))} after={daySaid(p)} />
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.where, { color: glowInks().words }]}>{p.place.name}</Text>
      {!p.team ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.where, { color: glowInks().words }]}>No players yet</Text>
        : <Figures items={p.yours ? [{ figure: String(coming), label: 'Coming' }, { figure: String(cant), label: 'Can’t' }, { figure: String(waiting), label: 'To answer' }] : [{ figure: String(coming), unit: `of ${p.team}`, label: 'Coming' }]} />}
      <View style={styles.act}>
        {p.yours ? <InkButton tone="brand" label="See who’s coming" onPress={() => openPractice(p)} />
          : <><AnswerButtons practice={p} /><InkButton tone="quiet" label="See the details" onPress={() => openPractice(p)} style={styles.more} /></>}
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  card: { paddingTop: 16, paddingBottom: 18 },
  where: { ...font('400'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, marginTop: 2 },
  act: { marginTop: spacing.lg, gap: spacing.sm },
  more: { backgroundColor: 'transparent' },
  answers: { flexDirection: 'row', gap: spacing.sm },
  answer: { flex: 1, minWidth: 0, paddingHorizontal: spacing.sm },
  quietOnSoft: { backgroundColor: colors.bg },
});
