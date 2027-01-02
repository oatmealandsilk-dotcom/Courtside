import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFonts } from 'expo-font';
import { createVideoPlayer, VideoView } from 'expo-video';
import { useSharedValue } from 'react-native-reanimated';

import type { SurfacePreference } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { cutFor, PRINT_FILE, PRINT_FONT } from './boardFiles';
import { BoardName } from './BoardName';
import { coverBox } from './print';

export interface BoardStageProps {
  /** The court picked on the page before: each has its own way down. */
  court: SurfacePreference;
  /** As typed; what of it is printed is print.ts's own. */
  name: string;
  /** Continue was tapped: down to the scoreboard. */
  rolling: boolean;
  /** Nothing is to move: straight to the name on the card. */
  held: boolean;
  width: number;
  height: number;
  /** The name is on the card, or it could not be shown at all. */
  onDone: () => void;
}

/** Pictures a second in the video. */
const RATE = 60;
const START_MS = 900;
const HELD_MS = 1500;

/** The court from above, down to its scoreboard, and the card that turns over to your name. */
export function BoardStage({ court, name, rolling, held, width, height, onDone }: BoardStageProps) {
  const cut = cutFor(court, width, height);
  const box = coverBox(cut.wide, width, height);
  const [fontIn] = useFonts({ [PRINT_FONT]: PRINT_FILE });
  const done = useRef(onDone);
  done.current = onDone;
  const lastFrame = cut.track.frames - 1;
  const frame = useSharedValue(0);
  const [stood, setStood] = useState(false);
  const [moving, setMoving] = useState(false);
  // Made and freed by hand, as every other video of ours is (VideoSurface).
  const player = useMemo(() => {
    try {
      // As the number itself: after an over-the-air update an Asset has no address a player can read.
      const p = createVideoPlayer(cut.video);
      p.loop = false;
      p.muted = true;
      // Their music plays on: this has no sound.
      p.audioMixingMode = 'mixWithOthers';
      return p;
    } catch { return null; }
  }, [cut.video]);
  useEffect(() => () => { try { player?.pause(); } catch { /* freed already */ } try { player?.release(); } catch { /* the same */ } }, [player]);

  const still = held || stood;
  useEffect(() => {
    if (!rolling && !still) return;
    if (still || !player) {
      frame.value = lastFrame;
      if (!still) { setStood(true); return; }
      const t = held ? undefined : setTimeout(() => done.current(), HELD_MS);
      return () => clearTimeout(t);
    }
    let gone = false;
    let ticket = 0;
    let started = false;
    let landed = false;
    const standIn = () => { if (!gone) { gone = true; try { player.pause(); } catch { /* freed */ } setStood(true); } };
    const tick = () => {
      if (gone) return;
      let at = 0;
      try { at = player.currentTime; } catch { standIn(); return; }
      if (at > 0.03 && !started) { started = true; setMoving(true); }
      const f = Math.min(lastFrame, Math.floor((at + 0.002) * RATE));
      frame.value = f;
      // The card falls into place: felt, once.
      if (f >= cut.track.lands && !landed) { landed = true; haptics.tap(); }
      if (f >= lastFrame - 1) { gone = true; frame.value = lastFrame; done.current(); return; }
      ticket = requestAnimationFrame(tick);
    };
    try { player.play(); } catch { standIn(); return; }
    ticket = requestAnimationFrame(tick);
    const slow = setTimeout(() => { if (!started) standIn(); }, START_MS);
    const never = setTimeout(standIn, (lastFrame / RATE) * 1000 + 2500);
    return () => { gone = true; cancelAnimationFrame(ticket); clearTimeout(slow); clearTimeout(never); try { player.pause(); } catch { /* freed */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, still, held, player]);

  const at = { position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height } as const;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={cut.start} style={at} contentFit="fill" />
      {player ? <VideoView player={player} surfaceType={Platform.OS === 'android' ? 'textureView' : undefined} nativeControls={false} allowsPictureInPicture={false} contentFit="fill" style={at} /> : null}
      {/* The first picture stays over the video until it moves: a player not yet ready draws black. */}
      {moving || still ? null : <Image source={cut.start} style={at} contentFit="fill" />}
      {rolling || still ? <Image source={cut.end} style={[at, { opacity: still ? 1 : 0 }]} contentFit="fill" /> : null}
      {(rolling && moving) || still ? <BoardName name={name} track={cut.track} box={box} frame={frame} fontIn={fontIn} /> : null}
    </View>
  );
}
