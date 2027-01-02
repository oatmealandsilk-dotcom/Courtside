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
  /** The card is as good as still: the next page may get ready under it. */
  onSettled: () => void;
  /** The name is on the card, or it could not be shown at all. */
  onDone: () => void;
}

/** Pictures a second in the video. */
const RATE = 60;
const START_MS = 900;
const HELD_MS = 1500;
/** The last picture has this long to load before the name is shown without it. */
const END_MS = 1200;
/** This many pictures before the end nothing on the card moves by more than a hair. */
export const SETTLED = 22;
/** A phone drawing fewer than this many screens a second may show the video late: its name waits for the card to be at rest. */
const SLOW = 42;
const SLOW_WAIT = 30;

/** The court from above, down to its scoreboard, and the card that turns over to your name. */
export function BoardStage({ court, name, rolling, held, width, height, onSettled, onDone }: BoardStageProps) {
  const cut = cutFor(court, width, height);
  const box = coverBox(cut.wide, width, height);
  const [fontIn] = useFonts({ [PRINT_FONT]: PRINT_FILE });
  const done = useRef(onDone);
  done.current = onDone;
  const settled = useRef(onSettled);
  settled.current = onSettled;
  const lastFrame = cut.track.frames - 1;
  const frame = useSharedValue(0);
  const [stood, setStood] = useState(false);
  const [moving, setMoving] = useState(false);
  const [endIn, setEndIn] = useState(false);
  // At rest the last picture lies over the video, so a video that fell behind its own clock never keeps the old card under the name.
  const [resting, setResting] = useState(false);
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
  // The name never stands on the court from above: it waits for the picture it belongs to.
  useEffect(() => { if (!still) return; const t = setTimeout(() => setEndIn(true), END_MS); return () => clearTimeout(t); }, [still]);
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
    let calm = false;
    let drawn = 0;
    let since = 0;
    let slow = false;
    const standIn = () => { if (!gone) { gone = true; try { player.pause(); } catch { /* freed */ } setStood(true); } };
    const tick = () => {
      if (gone) return;
      let at = 0;
      try { at = player.currentTime; } catch { standIn(); return; }
      if (at > 0.03 && !started) { started = true; setMoving(true); }
      const f = Math.min(lastFrame, Math.floor((at + 0.002) * RATE));
      if (at > 0.5 && !since) since = Date.now();
      if (since && f < cut.track.from) { drawn += 1; slow = (drawn * 1000) / Math.max(1, Date.now() - since) < SLOW; }
      frame.value = slow && f < cut.track.lands + SLOW_WAIT ? 0 : f;
      // The card falls into place: felt, once.
      if (f >= cut.track.lands && !landed) { landed = true; haptics.tap(); }
      if (f >= lastFrame - SETTLED && !calm) { calm = true; setResting(true); settled.current(); }
      if (f >= lastFrame - 1) { gone = true; frame.value = lastFrame; done.current(); return; }
      ticket = requestAnimationFrame(tick);
    };
    try { player.play(); } catch { standIn(); return; }
    ticket = requestAnimationFrame(tick);
    const late = setTimeout(() => { if (!started) standIn(); }, START_MS);
    const never = setTimeout(standIn, (lastFrame / RATE) * 1000 + 2500);
    return () => { gone = true; cancelAnimationFrame(ticket); clearTimeout(late); clearTimeout(never); try { player.pause(); } catch { /* freed */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, still, held, player]);

  const at = { position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height } as const;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={cut.start} style={at} contentFit="fill" />
      {player ? <VideoView player={player} surfaceType={Platform.OS === 'android' ? 'textureView' : undefined} nativeControls={false} allowsPictureInPicture={false} contentFit="fill" style={at} /> : null}
      {/* The first picture stays over the video until it moves: a player not yet ready draws black. */}
      {moving || still ? null : <Image source={cut.start} style={at} contentFit="fill" />}
      {rolling || still ? <Image source={cut.end} onLoad={() => setEndIn(true)} style={[at, { opacity: still || resting ? 1 : 0 }]} contentFit="fill" /> : null}
      {(still ? endIn : rolling && moving) ? <BoardName name={name} track={cut.track} box={box} frame={frame} fontIn={fontIn} /> : null}
    </View>
  );
}
