import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { litTilePaint } from '@/components/map/markers';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors } from '@/theme';

/**
 * A court from above filling its box, as the map's floodlit court draws it (markers' courtFromAbove): the doubles and
 * singles sidelines, the service boxes and the net reaching past the sidelines to its posts. A plain fill (quiet), or
 * the lit court's gradient, top to bottom. `id`: the gradient's, one per drawing on a page (the website shares ids).
 */
export function CourtFromAbove({ w, h, fill, gradient, ink, id = 'ct-lit', line = 1.3, net = 2.2 }: {
  w: number; h: number; fill?: string; gradient?: readonly [string, string, string]; ink: string; id?: string; line?: number; net?: number;
}) {
  const x0 = w * 0.15;
  const x1 = w - x0;
  const y0 = h * 0.1;
  const y1 = h - y0;
  const alley = (x1 - x0) * 0.125;
  const box = (y1 - y0) * 0.23;
  const mid = (y0 + y1) / 2;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      {gradient ? (
        <Defs>
          {/* The map's 170°: down and a touch across. */}
          <LinearGradient id={id} x1="0.42" y1="0" x2="0.58" y2="1">
            <Stop offset="0" stopColor={gradient[0]} />
            <Stop offset="0.46" stopColor={gradient[1]} />
            <Stop offset="1" stopColor={gradient[2]} />
          </LinearGradient>
        </Defs>
      ) : null}
      <Rect x={0} y={0} width={w} height={h} fill={gradient ? `url(#${id})` : fill} />
      <G stroke={ink} strokeWidth={line} strokeLinecap="square" fill="none">
        <Rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} />
        <Line x1={x0 + alley} y1={y0} x2={x0 + alley} y2={y1} />
        <Line x1={x1 - alley} y1={y0} x2={x1 - alley} y2={y1} />
        <Line x1={x0 + alley} y1={y0 + box} x2={x1 - alley} y2={y0 + box} />
        <Line x1={x0 + alley} y1={y1 - box} x2={x1 - alley} y2={y1 - box} />
        <Line x1={w / 2} y1={y0 + box} x2={w / 2} y2={y1 - box} />
      </G>
      <Line x1={x0 - 2} y1={mid} x2={x1 + 2} y2={mid} stroke={ink} strokeWidth={net} strokeLinecap="round" />
    </Svg>
  );
}

/** The small court at the start of a row under Community's map ("You're at <court>?", "Add a photo to…"): its size. */
export const ROW_TILE = { w: 30, h: 42 } as const;
const RIM = 2;
/** How far the court's light reaches across its row, from the row's start. */
const SPILL_W = 190;

/**
 * That small court, in the page's own frame (a rim of the page colour inside a hairline, as a court card's photo sits),
 * quiet: the court's lines on the card's sand. `lit` (0 to 1) brings the floodlit court in over it, the map's own lit
 * colours; `pop`: its size. Nothing here moves unless those do.
 */
export function RowCourtTile({ id, lit, pop }: { id: string; lit?: SharedValue<number>; pop?: SharedValue<number> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const paint = useMemo(() => litTilePaint(2), [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const litLook = useAnimatedStyle(() => ({ opacity: lit ? lit.value : 0 }));
  const popLook = useAnimatedStyle(() => ({ transform: [{ scale: pop ? pop.value : 1 }] }));
  const w = ROW_TILE.w - RIM * 2;
  const h = ROW_TILE.h - RIM * 2;
  return (
    <Animated.View style={[styles.tile, popLook]}>
      <View style={styles.court}>
        <CourtFromAbove w={w} h={h} fill={colors.surfaceAlt} ink={colors.textFaint} line={0.9} net={1.4} />
        {lit ? (
          <Animated.View style={[StyleSheet.absoluteFill, litLook]}>
            <CourtFromAbove w={w} h={h} gradient={[paint.top, paint.mid, paint.low]} ink={paint.ink} id={id} line={0.9} net={1.4} />
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

/**
 * The lit court's light on its row: a soft wash of the court's own green from the row's start, fading out across it
 * well before the words lose their contrast. Laid behind everything in the row (its first child), the row clipping it
 * to its corners. `glow` (0 to 1): how much of it shows.
 */
export function RowCourtLight({ id, glow }: { id: string; glow: SharedValue<number> }) {
  const { theme, dark } = useTheme();
  const paint = useMemo(() => litTilePaint(2), [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => ({ opacity: glow.value }));
  const strong = dark ? 0.3 : 0.24;
  return (
    <Animated.View pointerEvents="none" style={[lightStyle, look]}>
      <Svg width={SPILL_W} height="100%">
        <Defs>
          <LinearGradient id={`${id}-light`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={paint.mid} stopOpacity={strong} />
            <Stop offset="0.45" stopColor={paint.mid} stopOpacity={strong * 0.35} />
            <Stop offset="1" stopColor={paint.mid} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={SPILL_W} height="100%" fill={`url(#${id}-light)`} />
      </Svg>
    </Animated.View>
  );
}
const lightStyle = { position: 'absolute', top: 0, bottom: 0, left: 0, width: SPILL_W } as const;

const styleDefinitions = StyleSheet.create({
  tile: { width: ROW_TILE.w, height: ROW_TILE.h, borderRadius: 7, padding: RIM - StyleSheet.hairlineWidth, backgroundColor: colors.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  court: { flex: 1, borderRadius: 5, overflow: 'hidden' },
});
