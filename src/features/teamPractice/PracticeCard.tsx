import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/ui';
import type { TeamPractice } from '@/data/types';
import { photoFor } from '@/components/hits/CourtTop';
import { COURT_FOCUS, COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import { useLoadedSurface } from '@/features/players/courts';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

import { restWords, tally, whenWords } from './words';

export const openPractice = (p: TeamPractice) => router.push({ pathname: '/team-practice', params: { id: p.practiceId, day: p.day } });

/** A court like the one it is on, from above (never that very court, so nothing says it is). */
export function CourtPhoto({ place, style }: { place: TeamPractice['place']; style?: StyleProp<ViewStyle> }) {
  const kind = photoFor(useLoadedSurface(place.id));
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[{ overflow: 'hidden' }, style]}>
      <Image source={COURT_PHOTOS[kind]} contentFit="cover" contentPosition={{ top: COURT_FOCUS[kind], left: '50%' }} transition={200} style={StyleSheet.absoluteFill} />
    </View>
  );
}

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

/** I'm in / Can't make it. Answered, the one you picked stays dark and the other is a tap away. */
export function AnswerButtons({ practice }: { practice: TeamPractice }) {
  const styles = useThemedStyles(styleDefinitions);
  const { answer, busy } = useAnswer(practice);
  const said = practice.answer;
  return (
    <View style={styles.answers}>
      <View style={styles.answer}><Button full variant={said === false ? 'secondary' : 'primary'} label={said ? 'You’re in' : 'I’m in'} loading={busy === true} disabled={busy !== null} onPress={() => { if (!said) void answer(true); }} /></View>
      <View style={styles.answer}><Button full variant={said === false ? 'primary' : 'secondary'} label={said === false ? 'You can’t come' : 'Can’t make it'} loading={busy === false} disabled={busy !== null}
        // Then its page, where the reason goes.
        onPress={() => { if (said === false) openPractice(practice); else void answer(false).then((ok) => { if (ok) openPractice(practice); }); }} /></View>
    </View>
  );
}

/** The next practice: a court, when, how many are coming, and the one thing to do about it. */
export function PracticeCard({ practice, style }: { practice: TeamPractice; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { coming } = tally(practice);
  return (
    <View style={[styles.card, style]}>
      <CourtPhoto place={practice.place} style={styles.photo} />
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Next, {whenWords(practice).replace(/^(Today|Tomorrow)/, (w) => w.toLowerCase())}</Text>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.count}>{practice.team ? `${coming} of ${practice.team} coming` : 'No players yet'}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.quiet}>{practice.yours ? restWords(practice) : practice.place.name}</Text>
        <View style={styles.act}>
          {practice.yours
            ? <Button full label="See who’s coming" onPress={() => openPractice(practice)} />
            : <><AnswerButtons practice={practice} /><View style={styles.more}><Button full variant="ghost" label="See the details" onPress={() => openPractice(practice)} /></View></>}
        </View>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  card: { borderRadius: corner(22), overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  photo: { height: 128 },
  words: { padding: spacing.lg },
  quiet: { ...typography.body, color: colors.textMuted },
  count: { ...font('700'), fontSize: 26, lineHeight: 32, letterSpacing: -0.9, color: colors.text, marginVertical: 2 },
  act: { marginTop: spacing.lg },
  more: { marginTop: spacing.xs, marginBottom: -spacing.sm },
  answers: { flexDirection: 'row', gap: spacing.sm },
  answer: { flex: 1, minWidth: 0 },
});
