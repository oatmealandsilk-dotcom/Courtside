import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { font } from '@/theme';
import { PRINT_FONT, WEAR } from './boardFiles';
import { CARD, GAP, INK, MIDDLE_X, placeCard, printOf, ROOM, type Box } from './print';
import type { BoardTrack } from './track';

/** The three lines printed on the card, hidden above the edge of the card being lifted off it. The phone app's; a browser draws its own (BoardStage.web.tsx). */
export function BoardName({ name, track, box, frame, fontIn }: { name: string; track: BoardTrack; box: Box; frame: SharedValue<number>; fontIn: boolean }) {
  const print = useMemo(() => printOf(name), [name]);
  // Laid out at the size it ends at, so the letters are sharp where they are read.
  const end = track.card[track.card.length - 1];
  const k = ((end[2] - end[0]) * box.width) / CARD.width;
  const wide = CARD.width * k, high = CARD.height * k;
  // A window whose top is the lifted card's lower edge; what is in it is moved back up by as much.
  const shade = useAnimatedStyle(() => { const p = placeCard(track, frame.value, box); return { opacity: p ? 1 : 0, transform: [{ translateY: p ? Math.max(0, p[6]) : 0 }] }; });
  const own = useAnimatedStyle(() => {
    const p = placeCard(track, frame.value, box);
    if (!p) return { opacity: 0 };
    const [ax, ay, dx, dy, x, y, edge] = p;
    const a = ax / k, b = ay / k, c = dx / k, d = dy / k;
    const cx = wide / 2, cy = high / 2;
    return { opacity: 1, transform: [{ matrix: [a, b, 0, 0, c, d, 0, 0, 0, 0, 1, 0, a * cx + c * cy + x - cx, b * cx + d * cy + y - Math.max(0, edge) - cy, 0, 1] }] };
  });
  if (!print) return null;
  const size = print.size * k;
  return (
    <Animated.View style={[styles.window, { width: box.x + box.width, height: box.y + box.height }, shade]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.card, { width: wide, height: high }, own]}>
        {print.lines.map((l) => (
          <Animated.Text
            key={l.y}
            allowFontScaling={false}
            numberOfLines={1}
            adjustsFontSizeToFit={l.whole}
            style={[
              l.whole || !fontIn ? font('700') : { fontFamily: PRINT_FONT },
              styles.ink,
              // Half the last letter's own space is given back, so the line stands in the middle.
              { left: (MIDDLE_X - ROOM / 2 - 40 + (l.whole ? 0 : GAP / 2)) * k, width: (ROOM + 80) * k, paddingHorizontal: l.whole ? 40 * k : 0, top: (l.y - 0.65 * print.size) * k, fontSize: l.whole ? size * 0.9 : size, lineHeight: size * 1.2, letterSpacing: l.whole ? 0 : GAP * k },
            ]}
          >{l.text}</Animated.Text>
        ))}
        {/* The print's wear: flecks of the card showing through it. */}
        <Image source={WEAR} style={StyleSheet.absoluteFill} contentFit="fill" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  card: { position: 'absolute', left: 0, top: 0 },
  ink: { position: 'absolute', color: INK, textAlign: 'center', includeFontPadding: false },
});
