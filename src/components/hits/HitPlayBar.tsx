import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Submit } from '@/components/sheet/SheetForm';
import type { HitRequest } from '@/data/types';
import { liveState } from '@/features/activity/liveSession';
import { clockGoing, clockOpen, goodHit, guessMinutes, hitSheet, hitStep } from '@/features/hits/plays';
import { duration } from '@/lib/format';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';

/**
 * On a hit's own page, for anyone in it (Dec 31, Robert: "You should be able to mark hit completed or finished on hit"):
 * Start the clock from half an hour before; Finish hit once it has begun, which stops the clock and logs it for everyone;
 * then Finished, and your own session of it. Nothing on a server without migration 309, or on a hit with nobody in it.
 */
export function HitPlayBar({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId: me, hitPlays, hitPlaysOn, liveSession, sessions, actions } = useApp();
  const [busy, setBusy] = useState(false);
  // Drawn again as the hit begins, on a page left open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  const play = hitPlays[hit.id];
  const onClock = liveSession?.hitId === hit.id && liveState(liveSession) !== 'finished';
  // (Its clock is going here: never Start again, even before the server has answered.)
  const step = hitPlaysOn && onClock ? 'finish' : hitPlaysOn ? hitStep(hit, play, me, Math.max(now, Date.now())) : null;
  if (!step) return null;
  const running = clockGoing(play);
  const finish = async () => {
    if (busy) return;
    // On this phone's own clock: its page, for End or End for all. On someone else's: asked first, as it ends theirs.
    if (onClock) { router.push('/hit-clock'); return; }
    if (running) { router.push(hitSheet(hit.id, 'finish')); return; }
    setBusy(true);
    const said = await actions.playHit(hit.id, { minutes: guessMinutes(hit, play) });
    setBusy(false);
    if (said.ok) { router.push(goodHit(hit.id)); return; }
    haptics.reject();
    showToast({ title: said.why === 'not_yet' ? 'It hasn’t started yet' : said.why === 'nobody_joined' ? 'Nobody else is in this hit' : said.why === 'called_off' ? 'This hit was called off' : 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
  };
  const mine = sessions.find((s) => s.userId === me && (s.id === play?.sessionId || s.hitId === hit.id));
  if (step === 'done') {
    return (
      <View style={styles.box}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.words}>{mine ? `Finished · ${duration(mine.minutes)} on court` : 'Finished'}</Text>
        {mine ? <Submit short label="See your hit" onPress={() => router.push(goodHit(hit.id))} /> : <Submit short label="I played too" busy={busy} busyLabel="Logging…" onPress={() => { void finish(); }} />}
      </View>
    );
  }
  if (step === 'start') return <View style={styles.box}><Submit short label="Start the clock" onPress={() => router.push(hitSheet(hit.id, 'start'))} /></View>;
  return (
    <View style={styles.box}>
      <Submit short label={onClock ? 'Back to timer' : 'Finish hit'} busy={busy} busyLabel="Finishing…" onPress={() => { void finish(); }} />
      {onClock ? null
        : clockOpen(hit) && (running || !play?.clock) ? <Quiet label={running ? 'Join the clock' : 'Start the clock instead'} onPress={() => { if (running) void actions.startHitClock(hit.id, null).then((s) => { if (s.ok) router.push('/hit-clock'); }); else router.push(hitSheet(hit.id, 'start')); }} /> : null}
    </View>
  );
}

function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESS_DIM }]}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>{label}</Text></Pressable>;
}

const styleDefinitions = StyleSheet.create({
  box: { gap: spacing.xs, marginTop: spacing.lg, marginBottom: spacing.md },
  words: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginBottom: spacing.xs },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...typography.bodyStrong, color: colors.textMuted },
});
