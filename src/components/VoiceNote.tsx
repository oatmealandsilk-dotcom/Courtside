import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import Ionicons from '@expo/vector-icons/Ionicons';

import { nowPlaying, stoppedPlaying } from '@/features/voice/nowPlaying';
import { clock } from '@/features/voice/useVoiceRecorder';
import { show as showToast } from '@/lib/toast';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';

/**
 * A voice note in a chat: play and pause, a line that fills as it plays, and
 * its length. The player is only made when it is first played, so a long
 * chat full of voice notes costs nothing until one is tapped.
 */
export function VoiceNote({ url, ms, mine, sentAt }: {
  url: string; ms: number; mine: boolean;
  /** When it was sent ("9:41 AM"), for a screen reader. */
  sentAt?: string;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const [started, setStarted] = useState(false);
  const ink = mine ? colors.brandInk : colors.text;
  if (started) return <Playing url={url} ms={ms} mine={mine} onDone={() => setStarted(false)} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Play voice note, ${clock(ms)}${sentAt ? `, sent ${sentAt}` : ''}`} onPress={() => setStarted(true)} style={[styles.note, mine ? styles.mine : styles.theirs]}>
      <Ionicons name="play" size={20} color={ink} />
      <View style={[styles.track, mine && styles.trackMine]} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, { color: ink }]}>{clock(ms)}</Text>
    </Pressable>
  );
}

/** How long a voice note may take to start before it counts as one this phone can't play. */
const LOAD_LIMIT_MS = 10_000;

function Playing({ url, ms, mine, onDone }: { url: string; ms: number; mine: boolean; onDone: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  // The sound is left on when a note ends or is paused (keepAudioSessionActive). Turned off, the phone tells the
  // music it stopped as CourtSide opened that it may play again, and Spotify or Apple Music would start up mid-chat;
  // his music stays stopped (owner, Nov 30: "Music should stop playing whenever the app is open like Instagram";
  // src/lib/stopMusicOnOpen.ts). iPhone only: Android and the website ignore it.
  const player = useAudioPlayer(url, { keepAudioSessionActive: true });
  const status = useAudioPlayerStatus(player);
  const ink = mine ? colors.brandInk : colors.text;
  // A note this phone can't play (one recorded in a browser in a kind an
  // iPhone can't read, or one gone from the server) never loads: rather than
  // a play button that does nothing, it says so and goes back to how it was.
  // A browser's player says it is loaded from its very first word (expo-audio's web status), so there only
  // a length or a moving position counts as started; a phone's says loaded once it truly is.
  const started = useRef(false);
  started.current = started.current || status.duration > 0 || status.currentTime > 0 || (Platform.OS !== 'web' && status.isLoaded);
  const failed = /fail|error/i.test(status.playbackState ?? '');
  // The player's own error (a missing file, or a kind this device can't read) ends it whenever it comes.
  const broken = !!status.error;
  const cantPlay = useRef(() => {});
  cantPlay.current = () => { showToast({ title: 'Can’t play this voice note', body: 'It may have been removed, or recorded in a way this device can’t play.', icon: 'alert-circle-outline' }); onDone(); };
  // One note plays at a time: starting this one pauses any other (features/voice/nowPlaying).
  const note = useMemo(() => ({ pause: () => { try { player.pause(); } catch { /* already let go */ } } }), [player]);
  useEffect(() => () => stoppedPlaying(note), [note]);
  useEffect(() => {
    nowPlaying(note);
    try { player.play(); } catch { cantPlay.current(); return undefined; }
    const timer = setTimeout(() => { if (!started.current) cantPlay.current(); }, LOAD_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [player, note]);
  useEffect(() => { if (broken || (failed && !started.current)) cantPlay.current(); }, [broken, failed]);
  useEffect(() => { if (status.didJustFinish) onDone(); }, [status.didJustFinish]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = status.duration > 0 ? status.duration * 1000 : ms;
  const at = status.currentTime * 1000;
  const fraction = total ? Math.min(1, at / total) : 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'} onPress={() => { if (status.playing) { player.pause(); return; } nowPlaying(note); player.play(); }} style={[styles.note, mine ? styles.mine : styles.theirs]}>
      <Ionicons name={status.playing ? 'pause' : 'play'} size={20} color={ink} />
      <View style={[styles.track, mine && styles.trackMine]}>
        <View style={[styles.fill, mine && styles.fillMine, { width: `${fraction * 100}%` }]} />
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, { color: ink }]}>{clock(status.playing || at > 0 ? at : total)}</Text>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 14, paddingVertical: 10, borderRadius: corner(20), minWidth: 200 },
  mine: { backgroundColor: colors.bubbleMine },
  // Theirs in their bubbles' own colour, so a voice note reads as one of their messages.
  theirs: { backgroundColor: colors.bubble },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  trackMine: { backgroundColor: `${colors.brandInk}59` },
  fill: { height: 4, backgroundColor: colors.text },
  fillMine: { backgroundColor: colors.brandInk },
  time: { fontSize: 13, ...font('600'), fontVariant: ['tabular-nums'], minWidth: 34, textAlign: 'right' },
});
