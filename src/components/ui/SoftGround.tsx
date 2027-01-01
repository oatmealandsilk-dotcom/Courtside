import React, { useId } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

/*
 * What a big card or a full screen of CourtSide's own is laid on in place of solid deep green (Dec 30, 2026, owner: "Big
 * cards though and stuff need to not be green"; green stays on the small things on it, the numbers and the mark): a little
 * peach low on the left and a little green high on the right, over a near-white. The strengths are the owner's too ("just a
 * little less gradient" than the first try, then "Cards could have even less gradient": about half). The same in every theme, as the pictures people share are; `dark` is for a
 * whole screen on a phone in dark mode.
 */

/** The ground's own colour, and the words on it: headings, and the small quiet ones (5.4:1 on either glow at its strongest). */
export const SOFT = { base: '#FFFEFB', ink: '#0F1419', words: '#46535F', green: '#1C5835' } as const;
/** The same on a dark screen. */
export const SOFT_DARK = { base: '#0F1412', ink: '#F1F4F2', words: '#A6B1AB', green: '#7ED492' } as const;

export const GLOWS = {
  light: { peach: '#D98A5B', peachAt: 0.17, green: '#4F9A6B', greenAt: 0.15 },
  dark: { peach: '#C98A6A', peachAt: 0.08, green: '#6FB483', greenAt: 0.1 },
} as const;

/** From full to nothing on a cosine, so neither glow shows where it stops. */
export const FALL = Array.from({ length: 13 }, (_, i) => ({ at: i / 12, a: 0.5 + 0.5 * Math.cos((Math.PI * i) / 12) }));

/** An oval: phones draw rx/ry as one, browsers draw a circle, so the web gets the same oval by a transform. */
export const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });

/** Lay it first; it fills its parent. `strength`: less of it, for a screen behind a card that wears it in full. */
export const SoftGround = React.memo(function SoftGround({ radius = 0, strength = 1, dark = false }: { radius?: number; strength?: number; dark?: boolean }) {
  // An iPhone keeps a gradient by its id: light and dark never share one.
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${dark ? 'd' : 'l'}`;
  const g = dark ? GLOWS.dark : GLOWS.light;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden', backgroundColor: dark ? SOFT_DARK.base : SOFT.base }]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`peach${id}`} {...oval(0, 84, 100, 66)} gradientUnits="userSpaceOnUse">
            {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={g.peach} stopOpacity={s.a * g.peachAt * strength} />)}
          </RadialGradient>
          <RadialGradient id={`green${id}`} {...oval(100, 10, 105, 66)} gradientUnits="userSpaceOnUse">
            {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={g.green} stopOpacity={s.a * g.greenAt * strength} />)}
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#peach${id})`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#green${id})`} />
      </Svg>
    </View>
  );
});
