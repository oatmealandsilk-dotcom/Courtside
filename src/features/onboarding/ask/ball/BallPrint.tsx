import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { font } from '@/theme';
import { FELT, PRINT_FONT } from './ballFiles';
import { CAPS, INK, INK_STRONG, layLetter, printOf, rollingAt, SHUTTER } from './print';
import type { BallTrack } from './track';

/** Each letter is drawn this many times, a little apart while the ball rolls and one on the other at rest. */
const COPIES = [-1, 0, 1];
const EACH = 1 - Math.pow(1 - INK_STRONG, 1 / COPIES.length);
type Box = { x: number; y: number; width: number; height: number };

/** The name on the ball, each letter turned to lie on it. The phone app's; a browser draws its own (BallStage.web.tsx). */
export function BallPrint({ name, track, box, frame, fontIn }: { name: string; track: BallTrack; box: Box; frame: SharedValue<number>; fontIn: boolean }) {
  const print = useMemo(() => printOf(name), [name]);
  // Set at the size it ends at, so the letters are sharp where they are read.
  const size = print ? Math.max(1, (print.tall / CAPS) * track.where[track.where.length - 1][2] * box.width) : 1;
  if (!print) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {COPIES.map((c) => print.letters.map((l, i) => (
        <Letter key={`${c}${i}`} text={l.text} at={l.at} nudge={c * SHUTTER} size={size} tall={print.tall} room={print.whole ? print.span : undefined} track={track} box={box} frame={frame} fontIn={fontIn} />
      )))}
      <Felt track={track} box={box} frame={frame} />
    </View>
  );
}

function Letter({ text, at, nudge, size, tall, room, track, box, frame, fontIn }: { text: string; at: number; nudge: number; size: number; tall: number; room?: number; track: BallTrack; box: Box; frame: SharedValue<number>; fontIn: boolean }) {
  // One em in the type is this many of the ball's radii.
  const em = tall / CAPS;
  const wide = room ? (room / em) * size : size * 1.6;
  const high = size * 1.6;
  const own = useAnimatedStyle(() => {
    const [x, y, ax, ay, dx, dy, facing] = layLetter(track, frame.value, nudge, at, box);
    const k = em / size;
    return {
      opacity: EACH * Math.max(0, Math.min(1, (facing - 0.06) / 0.2)),
      transform: [{ matrix: [ax * k, ay * k, 0, 0, dx * k, dy * k, 0, 0, 0, 0, 1, 0, x - wide / 2, y - high / 2, 0, 1] }],
    };
  });
  return (
    <Animated.View style={[styles.letter, { width: wide, height: high }, own]}>
      <Animated.Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit={!!room} style={[room || !fontIn ? font('700') : { fontFamily: PRINT_FONT }, styles.ink, { fontSize: size, lineHeight: high }]}>{text}</Animated.Text>
    </Animated.View>
  );
}

/** The felt standing up through the ink, once the ball is slow enough to see it. */
function Felt({ track, box, frame }: { track: BallTrack; box: Box; frame: SharedValue<number> }) {
  const r = track.where[track.where.length - 1][2] * box.width;
  const wide = 1.6 * r, high = 0.8 * r;
  const own = useAnimatedStyle(() => {
    const [x, y, ax, ay, dx, dy] = layLetter(track, frame.value, 0, 0, box);
    return { opacity: Math.max(0, 1 - rollingAt(track, frame.value) / 0.6), transform: [{ matrix: [ax / r, ay / r, 0, 0, dx / r, dy / r, 0, 0, 0, 0, 1, 0, x - wide / 2, y - high / 2, 0, 1] }] };
  });
  return <Animated.View style={[styles.letter, { width: wide, height: high }, own]}><Image source={FELT} style={StyleSheet.absoluteFill} contentFit="fill" /></Animated.View>;
}

const styles = StyleSheet.create({
  letter: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  ink: { color: INK, textAlign: 'center', includeFontPadding: false },
});
