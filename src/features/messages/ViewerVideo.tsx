import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { VideoView, type VideoPlayer } from 'expo-video';
import Reanimated, { FadeOut } from 'react-native-reanimated';

import { ClipVideo, type ClipVideoHandle } from '@/components/ClipVideo';
import { CourtSpinner } from '@/components/CourtSpinner';
import { setSoundMuted, useSoundMuted } from '@/features/feed/sound';

/** Where a video stood on the card it was opened from: its moment, and (a phone) the card's own player, held on that frame. */
export interface VideoFrom { at: number; player: VideoPlayer | null }

/** A player that never says its first frame is up: its still goes this long after it can play (as the card's, CardClip). */
const LATE_MS = 400;
/** Still fetching after this long, the loading disc shows over the still (as a clip's: ClipPlayback). */
const SPIN_AFTER_MS = 2200;
const STILL_OUT = FadeOut.duration(120);

/**
 * A post's video full screen, in the row of its photos (PhotoViewer): it plays on from the moment its card was at, with
 * the sound as it was left (the one switch every clip shares), looping. A tap pauses it, and never touches the sound:
 * that is the speaker's (Dec 31, owner: "Should be a way to view this in full screen without muting the clip").
 * Made only for the page on show, so one plays at a time.
 */
export function ViewerVideo({ uri, still, label, from, onTime }: {
  uri: string;
  /** The video's still, over it until its first frame is up. */
  still: React.ReactNode;
  label: string;
  /** Opened from its card, playing there. */
  from?: VideoFrom;
  /** Where it is, in seconds, as it plays: the card carries on from there. */
  onTime: (seconds: number) => void;
}) {
  const clip = useRef<ClipVideoHandle>(null);
  const [soundOff] = useSoundMuted();
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [up, setUp] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [spin, setSpin] = useState(false);
  useEffect(() => {
    if (!ready || up || failed) return undefined;
    // (A browser's player has its first frame by the time it says it is ready.)
    if (Platform.OS === 'web') { setUp(true); return undefined; }
    const t = setTimeout(() => setUp(true), LATE_MS);
    return () => clearTimeout(t);
  }, [ready, up, failed]);
  const waiting = !up && !failed;
  useEffect(() => {
    if (!waiting) { setSpin(false); return undefined; }
    const t = setTimeout(() => setSpin(true), SPIN_AFTER_MS);
    return () => clearTimeout(t);
  }, [waiting]);
  // A browser's player is sent to the card's moment as soon as it can be; a phone's finds it by itself (clipResume's noteLeft).
  const placed = useRef(Platform.OS !== 'web' || !from);
  const place = () => { if (placed.current || !from) return; placed.current = true; clip.current?.seek(from.at); };
  const tap = () => {
    if (!failed) { setPaused((p) => !p); return; }
    setFailed(false);
    setReady(false);
    setAttempt((n) => n + 1);
  };
  const stopped = paused || failed;
  return (
    <>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <ClipVideo
          key={attempt}
          ref={clip}
          uri={uri}
          active
          paused={paused}
          muted={soundOff}
          fit="contain"
          onSize={place}
          onProgress={(_, seconds) => onTime(seconds)}
          onFirstFrame={() => setUp(true)}
          onReady={(ok) => { if (ok) setReady(true); }}
          onFailed={(atLoad) => { if (atLoad) setFailed(true); }}
          onSoundRefused={() => setSoundMuted(true)}
        />
        {up ? null : (
          <Reanimated.View exiting={STILL_OUT} style={StyleSheet.absoluteFill}>
            {still}
            {/* The very frame the card stopped on, so nothing jumps while this player gets there. (Android draws a player in one view only.) */}
            {from?.player && Platform.OS === 'ios' ? <VideoView player={from.player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} /> : null}
          </Reanimated.View>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}. ${stopped ? 'Play it' : 'Pause it'}`} onPress={tap} style={[StyleSheet.absoluteFill, styles.middle]}>
        {stopped ? <View style={styles.play}><Ionicons name="play" size={26} color="white" /></View> : spin ? <CourtSpinner ink="white" /> : null}
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' },
  play: { width: 56, height: 56, borderRadius: 28, paddingLeft: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
});
