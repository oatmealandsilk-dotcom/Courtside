import React, { useId, type ComponentProps } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Mask, Rect, Stop } from 'react-native-svg';

import { useTheme, type ThemeName } from '@/theme/ThemeProvider';

/*
 * The page's tint under the court (owner, Dec 31: "Less gradient too much", "Gradient should be like YouTube's once I
 * scroll down", "Shouldn't look dead"; then, of four: "Green into peach but a bit more peach less green"). A breath of
 * green where the court ends, warming to peach, gone by 64% of the screen; weaker than YouTube's ("a bit too strong", the same evening). Once the court
 * has gone up it stays at the top of the screen, the page moving over it. One layer, as two crossing ones left rings.
 */
type Tint = readonly [r: number, g: number, b: number, alpha: number];
const COURTSIDE = [[46, 140, 84, 0.058], [232, 146, 96, 0.087]] as const;
const TINTS: Record<ThemeName, readonly [from: Tint, into: Tint]> = {
  default: COURTSIDE,
  clean: COURTSIDE,
  night: [[111, 180, 131, 0.064], [214, 142, 106, 0.081]],
  ao: [[30, 122, 196, 0.07], [52, 190, 205, 0.075]],
  'roland-garros': [[198, 116, 67, 0.075], [240, 190, 60, 0.075]],
  wimbledon: [[78, 138, 74, 0.07], [206, 196, 84, 0.075]],
  'us-open': [[92, 140, 214, 0.104], [208, 138, 94, 0.058]],
};
/** It comes in over the court's own fade, this far above where the court ends. */
export const TINT_LEAD = 84;
const REACH = 0.64;
/** From full to nothing on a cosine, so it shows no line where it stops. */
const FALL = Array.from({ length: 13 }, (_, i) => ({ at: i / 12, a: 0.5 + 0.5 * Math.cos((Math.PI * i) / 12) }));
const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
/** The colour has turned by this far down, and only from there does it go. */
const TURNED = 0.42;
const run = ([from, into]: readonly [Tint, Tint]) => Array.from({ length: 25 }, (_, i) => {
  const at = i / 24;
  const m = ease(at / TURNED);
  const mix = (k: 0 | 1 | 2 | 3) => from[k] + (into[k] - from[k]) * m;
  return <Stop key={at} offset={at} stopColor={`rgb(${Math.round(mix(0))}, ${Math.round(mix(1))}, ${Math.round(mix(2))})`} stopOpacity={mix(3) * (1 - ease((at - TURNED) / (1 - TURNED)))} />;
});
const all = { x: '0', y: '0', width: '100', height: '100' } as const;

export const CourtTint = React.memo(function CourtTint({ style }: { style: ComponentProps<typeof Animated.View>['style'] }) {
  const { theme } = useTheme();
  const { height } = useWindowDimensions();
  // An iPhone keeps a gradient by its id: two courts never share one.
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}`;
  const tall = TINT_LEAD + Math.round(height * REACH);
  /** Where the court ends, in hundredths of the drawing. */
  const at = (TINT_LEAD / tall) * 100;
  return (
    <Animated.View pointerEvents="none" aria-hidden style={[styles.layer, { height: tall }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          {/* A little across as well as down, so it isn't a flat band. */}
          <LinearGradient id={`c${id}`} x1="0" y1={String(at)} x2="30" y2="100" gradientUnits="userSpaceOnUse">{run(TINTS[theme] ?? COURTSIDE)}</LinearGradient>
          <LinearGradient id={`l${id}`} x1="0" y1="0" x2="0" y2={String(at)} gradientUnits="userSpaceOnUse">
            {[...FALL].reverse().map((s) => <Stop key={s.at} offset={1 - s.at} stopColor="#fff" stopOpacity={s.a} />)}
          </LinearGradient>
          <Mask id={`m${id}`} {...all} maskUnits="userSpaceOnUse"><Rect {...all} fill={`url(#l${id})`} /></Mask>
        </Defs>
        <Rect {...all} fill={`url(#c${id})`} mask={`url(#m${id})`} />
      </Svg>
    </Animated.View>
  );
});

const styles = StyleSheet.create({ layer: { position: 'absolute', left: 0, right: 0, top: 0 } });
