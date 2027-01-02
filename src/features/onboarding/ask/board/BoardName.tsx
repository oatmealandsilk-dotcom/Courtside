import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { font } from '@/theme';
import { PRINT_FONT, WEAR } from './boardFiles';
import { CARD, GAP, INK, inkAt, placeLine, printAt, printOf, ROOM, type BoardLine, type Box } from './print';
import type { BoardTrack } from './track';

/** As wide as the longest line and a little over, so nothing of it is cut. */
const SIDE = ROOM + 80;

/** The three lines printed on the card, each bending with its own part of it. The phone app's; a browser draws its own (BoardStage.web.tsx). */
export function BoardName({ name, track, box, frame, fontIn }: { name: string; track: BoardTrack; box: Box; frame: SharedValue<number>; fontIn: boolean }) {
  const print = useMemo(() => printOf(name), [name]);
  if (!print) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {print.lines.map((l, i) => <Line key={l.y} line={l} row={i} size={print.size} track={track} box={box} frame={frame} fontIn={fontIn} />)}
    </View>
  );
}

function Line({ line, row, size, track, box, frame, fontIn }: { line: BoardLine; row: number; size: number; track: BoardTrack; box: Box; frame: SharedValue<number>; fontIn: boolean }) {
  const pictures = printAt(track);
  const { from, lands } = track;
  // Laid out at the size it ends at, so the letters are sharp where they are read.
  const k = pictures[pictures.length - 1][row * 6] * box.width;
  const wide = SIDE * k, high = size * 1.2 * k;
  const own = useAnimatedStyle(() => {
    const p = placeLine(pictures, from, frame.value, row, box);
    if (!p) return { opacity: 0 };
    return { opacity: inkAt(frame.value, from, lands), transform: [{ matrix: [p[0] / k, p[1] / k, 0, 0, p[2] / k, p[3] / k, 0, 0, 0, 0, 1, 0, p[4] - wide / 2, p[5] - high / 2, 0, 1] }] };
  });
  return (
    <Animated.View style={[styles.line, { width: wide, height: high }, own]}>
      <Animated.Text
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit={line.whole}
        style={[
          line.whole || !fontIn ? font('700') : { fontFamily: PRINT_FONT },
          styles.ink,
          // Half the last letter's own space is given back, so the line stands in the middle. The capitals' middle is a little above the line's own.
          { left: line.whole ? 0 : (GAP / 2) * k, width: wide, paddingHorizontal: line.whole ? 40 * k : 0, top: -0.05 * size * k, fontSize: (line.whole ? size * 0.9 : size) * k, lineHeight: size * 1.2 * k, letterSpacing: line.whole ? 0 : GAP * k },
        ]}
      >{line.text}</Animated.Text>
      {/* The print's wear: flecks of the card showing through it. */}
      <Image source={WEAR} style={{ position: 'absolute', left: wide / 2 - (CARD.width / 2) * k, top: high / 2 - line.y * k, width: CARD.width * k, height: CARD.height * k }} contentFit="fill" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  ink: { position: 'absolute', color: INK, textAlign: 'center', includeFontPadding: false },
});
