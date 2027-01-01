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
 * Dec 30, 2026, owner: the Tennis profile card and the new coach card "could be blended a bit better" (it was cut off in
 * a straight line where the section began and ended), and of a glow with no end to it at all, "a bit too blended". So it
 * comes in and goes out over a short stretch (FEATHER) right where the section begins and ends: still a card, with no
 * line. Nothing it sits behind moves, and no colour is laid under it: the page shows through.
 */

/** How far the glow runs on above and below the section it sits behind, in points. */
const EASE = 14;
/** The height it takes to come in at the top and go out at the bottom. */
const FEATHER = 36;

/** On a computer the page is a column in the middle of the window: the glow reaches this far past it and fades there too. */
const SIDE = 72;

/** From full to nothing on a cosine: no bend where it starts and none where it stops, so neither end shows as a line. */
const FALL = Array.from({ length: 13 }, (_, i) => ({ at: i / 12, a: 0.5 + 0.5 * Math.cos((Math.PI * i) / 12) }));

/** In from nothing at each end of a mask, over `part` of it, on the same cosine. */
const fades = (part: number) => [
  ...[...FALL].reverse().map((s) => ({ at: (1 - s.at) * part, a: s.a })),
  ...FALL.map((s) => ({ at: 1 - part + s.at * part, a: s.a })),
].map((s) => <Stop key={s.at} offset={s.at} stopColor="#fff" stopOpacity={s.a} />);

const all = { x: '0', y: '0', width: '100', height: '100' } as const;
const whole = { ...all, maskUnits: 'userSpaceOnUse' } as const;

/** An oval: phones draw rx/ry as one, browsers draw a circle, so the web gets the same oval by a transform. */
const oval = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });

/** The words on the glow: figures and headings in the court's green, the lines under them a quieter green. */
export function glowInks() {
  return { figure: colors.brand, words: mixHex(colors.brand, colors.textMuted, 0.45) };
}

/**
 * Lay it first in the section; it fills it. `bleed` is the page's side margin. `soft`: the top of a sheet, which is no card
 * of its own: there it melts away with no end to see.
 */
export function CourtGlow({ bleed = spacing.lg, above = EASE, below = EASE, soft = false }: { bleed?: number; above?: number; below?: number; soft?: boolean }) {
  const { theme } = useTheme();
  const window = useWindowDimensions();
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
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
  const ends = soft ? 0 : Math.min(0.4, FEATHER / (height || 200));
  const clay = soft ? oval(-6, 62, 100, 38) : oval(0, 78, 88, 70);
  const court = soft ? oval(106, 37, 100, 37) : oval(102, 20, 84, 72);
  return (
    <View
      pointerEvents="none"
      onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); const h = Math.round(e.nativeEvent.layout.height); setSize((s) => (s.width === w && s.height === h ? s : { width: w, height: h })); }}
      style={[styles.glow, { left: -bleed, right: -bleed, top: -above, bottom: -below }]}
    >
      <View style={[styles.glow, { left: -side, right: -side, top: 0, bottom: 0 }]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={`c${id}`} {...clay} gradientUnits="userSpaceOnUse">
              {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={colors.clay} stopOpacity={s.a * strength.clay} />)}
            </RadialGradient>
            <RadialGradient id={`g${id}`} {...court} gradientUnits="userSpaceOnUse">
              {FALL.map((s) => <Stop key={s.at} offset={s.at} stopColor={green} stopOpacity={s.a * strength.green} />)}
            </RadialGradient>
            {column ? <LinearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="0">{fades(feather)}</LinearGradient> : null}
            {ends ? <LinearGradient id={`e${id}`} x1="0" y1="0" x2="0" y2="1">{fades(ends)}</LinearGradient> : null}
            {column ? <Mask id={`m${id}`} {...whole}><Rect {...all} fill={`url(#s${id})`} /></Mask> : null}
            {ends ? <Mask id={`n${id}`} {...whole}><Rect {...all} fill={`url(#e${id})`} /></Mask> : null}
          </Defs>
          <G mask={column ? `url(#m${id})` : undefined}>
            <G mask={ends ? `url(#n${id})` : undefined}>
              <Rect {...all} fill={`url(#c${id})`} />
              <Rect {...all} fill={`url(#g${id})`} />
            </G>
          </G>
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
});
