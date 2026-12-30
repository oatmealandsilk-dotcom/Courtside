import React, { useId, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, G, LinearGradient, Mask, RadialGradient, Rect, Stop } from 'react-native-svg';

import { mixHex } from '@/features/activity/zones';
import { colors, pageIsDark, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/*
 * The Court glow: a little clay low on the left, a little of the court's green high on the right, from one edge of the
 * screen to the other. Behind the Tennis profile on Profile and on a player's page, This week on the Tennis profile
 * page, and the top of the coach pages, so they are one look.
 *
 * Dec 30, 2026, owner: the Tennis profile card and the new coach card "could be blended a bit better". It used to be cut
 * off in a straight line where the section began and ended. Now each colour is gone before the glow's own top and
 * bottom, and the glow runs on past the section (GLOW_ABOVE, GLOW_BELOW), so it has no edge anywhere. Nothing it sits
 * behind moves, and no colour is laid under it: the page shows through.
 */

/** How far the glow runs on above and below the section it sits behind, in points. */
export const GLOW_ABOVE = 48;
export const GLOW_BELOW = 56;

/** On a computer the page is a column in the middle of the window: the glow reaches this far past it and fades there too. */
const SIDE = 72;

/** From full to nothing on a cosine: no bend where it starts and none where it stops, so neither end shows as a line. */
const FALL = Array.from({ length: 13 }, (_, i) => ({ at: i / 12, a: 0.5 + 0.5 * Math.cos((Math.PI * i) / 12) }));

/** An oval: phones draw rx/ry as one, browsers draw a circle, so the web gets the same oval by a transform. */
const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });

/** The words on the glow: figures and headings in the court's green, the lines under them a quieter green. */
export function glowInks() {
  return { figure: colors.brand, words: mixHex(colors.brand, colors.textMuted, 0.45) };
}

/** Lay it first in the section; it fills it and runs on past it. `bleed` is the page's side margin. */
export function CourtGlow({ bleed = spacing.lg, above = GLOW_ABOVE, below = GLOW_BELOW }: { bleed?: number; above?: number; below?: number }) {
  const { theme } = useTheme();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(0);
  // The court's name is in the ids: an iPhone keeps a gradient by its id and would not repaint it in a new court's colours.
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}${pageIsDark() ? 'd' : ''}`;
  const column = width > 0 && window.width - width > 2;
  const side = column ? SIDE : 0;
  const dark = pageIsDark();
  const strength = dark ? { clay: 0.15, green: 0.26 } : { clay: 0.23, green: 0.19 };
  // On a dark page the court's own colour: New York's yellow would turn its navy muddy.
  const green = dark ? colors.court : colors.brand;
  // The feather at each side, in hundredths of the drawing: the room past the column and a little into it.
  const feather = column ? Math.min(0.3, (SIDE * 1.7) / (width + SIDE * 2)) : 0;
  return (
    <View
      pointerEvents="none"
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={[styles.glow, { left: -bleed, right: -bleed, top: -above, bottom: -below }]}
    >
      <View style={[styles.glow, { left: -side, right: -side, top: 0, bottom: 0 }]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={`c${id}`} {...oval(-6, 62, 100, 38)} gradientUnits="userSpaceOnUse">
              {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={colors.clay} stopOpacity={s.a * strength.clay} />)}
            </RadialGradient>
            <RadialGradient id={`g${id}`} {...oval(106, 37, 100, 37)} gradientUnits="userSpaceOnUse">
              {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={green} stopOpacity={s.a * strength.green} />)}
            </RadialGradient>
            {column ? (
              <>
                <LinearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="0">
                  {[
                    ...[...FALL].reverse().map((s) => ({ at: (1 - s.at) * feather, a: s.a })),
                    ...FALL.map((s) => ({ at: 1 - feather + s.at * feather, a: s.a })),
                  ].map((s) => <Stop key={s.at} offset={s.at} stopColor="#fff" stopOpacity={s.a} />)}
                </LinearGradient>
                <Mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                  <Rect x="0" y="0" width="100" height="100" fill={`url(#s${id})`} />
                </Mask>
              </>
            ) : null}
          </Defs>
          <G mask={column ? `url(#m${id})` : undefined}>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#c${id})`} />
            <Rect x="0" y="0" width="100" height="100" fill={`url(#g${id})`} />
          </G>
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
});
