import React, { memo, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Press } from '@/components/Press';
import Reanimated, { Easing, ReduceMotion, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import Ionicons from '@expo/vector-icons/Ionicons';

import { nowPlaying, stoppedPlaying } from '@/features/voice/nowPlaying';
import { clock, type LiveLevels } from '@/features/voice/useVoiceRecorder';
import { useFileLevels } from '@/features/voice/fileLevels';
import { readLevels, toBars } from '@/features/voice/levels';
import { show as showToast } from '@/lib/toast';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';

/**
 * A voice note in a chat: play and pause, bars as tall as it is loud (their
 * color runs along them as it plays), and its length. The player is only made when it is first played, so a long
 * chat full of voice notes costs nothing until one is tapped.
 */
export function VoiceNote({ url, ms, levels, mine, sentAt, onLongPress }: {
  url: string; ms: number; mine: boolean;
  /** How loud it is along the way (features/voice/levels). */
  levels?: string;
  /** When it was sent ("9:41 AM"), for a screen reader. */
  sentAt?: string;
  /** Held: the message's menu, as on every other message, playing or not (sweep Dec 29: a hold on a phone did nothing). What plays plays on. */
  onLongPress?: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const [started, setStarted] = useState(false);
  const ink = mine ? colors.brandInk : colors.text;
  const measured = useFileLevels(url, ms, !readLevels(levels));
  const bars = useBars(levels, measured, ms);
  if (started) return <Playing url={url} ms={ms} bars={bars} mine={mine} onDone={() => setStarted(false)} onLongPress={onLongPress} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Play voice note, ${clock(ms)}${sentAt ? `, sent ${sentAt}` : ''}`} onPress={() => setStarted(true)} onLongPress={onLongPress} delayLongPress={HOLD_MS} style={[styles.note, mine ? styles.mine : styles.theirs]}>
      <PlayDisc icon="play" mine={mine} />
      <Bars bars={bars} color={ink} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, mine && styles.timeMine]}>{clock(ms)}</Text>
    </Pressable>
  );
}

/** How long a hold takes to open the menu: the same as on a bubble, a photo or a card in the chat. */
const HOLD_MS = 320;

/** How long a voice note may take to start before it counts as one this phone can't play. */
const LOAD_LIMIT_MS = 10_000;

function Playing({ url, ms, bars, mine, onDone, onLongPress }: { url: string; ms: number; bars: number[]; mine: boolean; onDone: () => void; onLongPress?: () => void }) {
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
  // The color runs along the bars smoothly: the player only says where it is a few times a second, so between
  // those it glides on at the note's own speed, and is put right only when it has drifted.
  const played = useSharedValue(0);
  const left = Math.max(0, total - at);
  useEffect(() => {
    if (!status.playing) { cancelAnimation(played); played.value = fraction; return; }
    if (Math.abs(played.value - fraction) > 0.04) played.value = fraction;
    // It shows where the sound is, so it runs under Reduce Motion too.
    played.value = withTiming(1, { duration: left, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
  }, [status.playing, fraction, left, played]);
  const width = barsWidth(bars.length);
  const fill = useAnimatedStyle(() => ({ width: width * played.value }));
  return (
    <Press accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'} onPress={() => { if (status.playing) { player.pause(); return; } nowPlaying(note); player.play(); }} onLongPress={onLongPress} delayLongPress={HOLD_MS} style={[styles.note, mine ? styles.mine : styles.theirs]}>
      <PlayDisc icon={status.playing ? 'pause' : 'play'} mine={mine} />
      <View>
        <View style={styles.ahead}><Bars bars={bars} color={ink} /></View>
        <Reanimated.View style={[styles.behind, fill]}><Bars bars={bars} color={ink} /></Reanimated.View>
      </View>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, mine && styles.timeMine]}>{clock(status.playing || at > 0 ? at : total)}</Text>
    </Press>
  );
}

/** Play or pause in its own soft circle (Dec 28, owner's pick, "Fine bars"). */
function PlayDisc({ icon, mine }: { icon: 'play' | 'pause'; mine: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.disc, mine && styles.discMine]}>
      {/* The triangle's weight is on its left: nudged, it looks centered. */}
      <Ionicons name={icon} size={17} color={mine ? colors.brandInk : colors.text} style={icon === 'play' ? styles.playNudge : null} />
    </View>
  );
}

/** A bar and the gap after it, and how tall the loudest one stands. */
const BAR = 2;
const GAP = 2;
const TALLEST = 30;
const barsWidth = (count: number) => count * (BAR + GAP) - GAP;
const barHeight = (level: number) => BAR + (TALLEST - BAR) * level;

/** The note's bars: a longer note has more of them (22 to 44, fewer on a small phone). With nothing measured, even dots. */
function useBars(levels: string | undefined, measured: string | undefined, ms: number): number[] {
  // What a small phone has left beside the play button, the time and a group's column of faces.
  const most = Math.min(44, Math.floor((useWindowDimensions().width - 210) / (BAR + GAP)));
  const count = Math.min(most, Math.round(22 + ms / 800));
  return useMemo(() => {
    const read = readLevels(levels) ?? readLevels(measured);
    return read ? toBars(read, count) : Array.from({ length: count }, () => 0);
  }, [levels, measured, count]);
}

const Bars = memo(function Bars({ bars, color }: { bars: number[]; color: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={[styles.bars, { width: barsWidth(bars.length) }]}>
      {bars.map((level, i) => <View key={i} style={[styles.bar, { height: barHeight(level), backgroundColor: color }]} />)}
    </View>
  );
});

/**
 * The bars while you record: a new one at the right each moment, as tall as
 * your voice is loud, the older ones moving left. Only this redraws with them.
 */
export function LiveBars({ levels }: { levels: LiveLevels }) {
  const styles = useThemedStyles(styleDefinitions);
  const [room, setRoom] = useState(0);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => levels.watch(redraw), [levels]);
  const count = Math.max(0, Math.floor((room + GAP) / (BAR + GAP)));
  const heard = count > 0 ? levels.now().slice(-count) : [];
  // Dots wait where nothing has been said yet, so the row is full from the start.
  const waiting = count - heard.length;
  const shown = [...Array.from({ length: waiting }, () => 0), ...heard];
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={styles.live}>
      {shown.map((level, i) => <View key={i} style={[styles.bar, styles.liveBar, i < waiting && styles.waiting, { height: barHeight(level) }]} />)}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: 8, paddingRight: 14, paddingVertical: 7, borderRadius: corner(24) },
  mine: { backgroundColor: colors.bubbleMine },
  // Theirs in their bubbles' own colour, so a voice note reads as one of their messages.
  theirs: { backgroundColor: colors.bubble },
  disc: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  discMine: { backgroundColor: `${colors.brandInk}29` },
  playNudge: { marginLeft: 2 },
  bars: { flexDirection: 'row', alignItems: 'center', gap: GAP, height: TALLEST },
  bar: { width: BAR, borderRadius: BAR / 2, flexShrink: 0 },
  // Still to play: the same bars, faded, under the ones played.
  ahead: { opacity: 0.38 },
  behind: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  live: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: GAP, height: TALLEST, overflow: 'hidden' },
  liveBar: { backgroundColor: colors.text },
  waiting: { opacity: 0.25 },
  time: { fontSize: 13, ...font('500'), color: colors.textMuted, fontVariant: ['tabular-nums'], minWidth: 30, textAlign: 'right' },
  timeMine: { color: colors.brandInk },
});
