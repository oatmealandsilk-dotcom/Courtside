import React, { useId, type ComponentProps } from 'react';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Mask, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme, type ThemeName } from '@/theme/ThemeProvider';

/*
 * The page's tint under the court (owner, Dec 31: "Less gradient too much", "Gradient should be like YouTube's once I
 * scroll down", "Shouldn't look dead"). Its level is YouTube's, measured off the owner's screenshot of it: about 14% of
 * the colour in the corner, half of that at the middle of the edge, nothing left by 64% of the screen. It starts where
 * the court ends, and once the court has gone up it stays at the top of the screen, the page moving over it.
 */
type Tint = readonly [r: number, g: number, b: number, alpha: number];
const GREEN: Tint = [46, 140, 84, 0.15];
const PEACH: Tint = [217, 138, 91, 0.08];
const TINTS: Record<ThemeName, readonly [corner: Tint, across: Tint]> = {
  default: [GREEN, PEACH],
  clean: [GREEN, PEACH],
  night: [[111, 180, 131, 0.13], [201, 138, 106, 0.06]],
  ao: [[30, 122, 196, 0.15], [52, 190, 205, 0.08]],
  'roland-garros': [[198, 116, 67, 0.16], [240, 190, 60, 0.08]],
  wimbledon: [[78, 138, 74, 0.15], [79, 38, 131, 0.06]],
  'us-open': [[208, 138, 94, 0.15], [245, 212, 96, 0.07]],
};
/** It comes in over the court's own fade, this far above where the court ends. */
export const TINT_LEAD = 84;
const REACH = 0.64;
/** From full to nothing on a cosine, so it shows no line where it stops. */
const FALL = Array.from({ length: 13 }, (_, i) => ({ at: i / 12, a: 0.5 + 0.5 * Math.cos((Math.PI * i) / 12) }));
/** An oval: phones draw rx/ry as one, browsers draw a circle, so the web gets the same oval by a transform. */
const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });
const all = { x: '0', y: '0', width: '100', height: '100' } as const;

export const CourtTint = React.memo(function CourtTint({ style }: { style: ComponentProps<typeof Animated.View>['style'] }) {
  const { theme } = useTheme();
  const { height } = useWindowDimensions();
  const [corner, across] = TINTS[theme] ?? TINTS.clean;
  // An iPhone keeps a gradient by its id: two courts never share one.
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}`;
  const tall = TINT_LEAD + Math.round(height * REACH);
  /** Where the court ends, in hundredths of the drawing. */
  const at = (TINT_LEAD / tall) * 100;
  const stops = (t: Tint) => FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={`rgb(${t[0]}, ${t[1]}, ${t[2]})`} stopOpacity={s.a * t[3]} />);
  return (
    <Animated.View pointerEvents="none" aria-hidden style={[styles.layer, { height: tall }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`c${id}`} {...oval(0, at, 100, 100 - at)} gradientUnits="userSpaceOnUse">{stops(corner)}</RadialGradient>
          <RadialGradient id={`a${id}`} {...oval(100, at, 80, 55)} gradientUnits="userSpaceOnUse">{stops(across)}</RadialGradient>
          <LinearGradient id={`l${id}`} x1="0" y1="0" x2="0" y2={String(at)} gradientUnits="userSpaceOnUse">
            {[...FALL].reverse().map((s) => <Stop key={s.at} offset={1 - s.at} stopColor="#fff" stopOpacity={s.a} />)}
          </LinearGradient>
          <Mask id={`m${id}`} {...all} maskUnits="userSpaceOnUse"><Rect {...all} fill={`url(#l${id})`} /></Mask>
        </Defs>
        <Rect {...all} fill={`url(#c${id})`} mask={`url(#m${id})`} />
        <Rect {...all} fill={`url(#a${id})`} mask={`url(#m${id})`} />
      </Svg>
    </Animated.View>
  );
});

const styles = StyleSheet.create({ layer: { position: 'absolute', left: 0, right: 0, top: 0 } });
