import React, { useId, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, G, LinearGradient, Mask, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BrandWash } from '@/components/ui/BrandWash';
import { CardWash, cardLook } from '@/components/session/SessionCard';
import { themes, useTheme } from '@/theme/ThemeProvider';
import { colors, pageIsDark } from '@/theme';

/*
 * The Tennis profile's soft band (Dec 16, owner: of the Profile tab's section "a tiny bit of gradient too ... it can
 * just be like edge to edge of the screen", then of Your play's This week: "Make the gradient again from edge to edge
 * and make it like before, but make it super good uiux"). One band for both places, from one edge of the screen to the
 * other: no box, no corner, no edge of its own.
 *
 * Two layers, both from the theme, nothing hardcoded:
 *  - the veil: the court's pale tint (colors.brandDim on a light page: mint on Clean, sky in Melbourne, sand in Paris,
 *    sage in London; the court colour at a whisper on a dark page: green on Night, blue in New York, whose yellow
 *    would turn the navy muddy), eased in from nothing at the top and eased back out at the bottom. Eased, not
 *    straight, so neither end of the fade shows a line where it starts or stops.
 *  - the light: a wide soft pool of the court's own colour high on the left, fading toward the right, so the band has
 *    the direction the card's diagonal had instead of reading as a tinted strip. It is gone before the top and bottom.
 * Faint enough that every word on it keeps the page's contrast (4.5:1 and up). Nothing on it moves.
 */

/** The soft band drawn at all (Dec 22, owner: no gradients like it). */
const SOFT_BAND: boolean = false;

/** Smoothstep, sampled: an S-curve between two strengths, so a fade has no visible start or stop. */
const EASE = [0, 0.104, 0.352, 0.648, 0.896, 1];

/** The veil's stops down the band: eased in over [0, rise], full to `fall`, eased out to the bottom. */
function veilStops(rise: number, fall: number) {
  const up = EASE.map((e, i) => ({ at: (rise * i) / (EASE.length - 1), a: e }));
  const down = EASE.map((e, i) => ({ at: fall + ((1 - fall) * i) / (EASE.length - 1), a: 1 - e }));
  return [...up, ...down];
}

/** The light's falloff from its centre: quick at first, a long soft tail, nothing at the rim. */
const POOL = [{ at: 0, a: 1 }, { at: 0.3, a: 0.78 }, { at: 0.55, a: 0.42 }, { at: 0.8, a: 0.12 }, { at: 1, a: 0 }];

/**
 * An oval glow. Phones draw an SVG radial gradient's rx/ry as an oval; browsers ignore rx/ry and draw a circle, so
 * on the web the same oval is drawn with a gradientTransform (as components/Wash does).
 */
const ellipse = (cx: number, cy: number, rx: number, ry: number) => (Platform.OS === 'web'
  ? { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${cy}) scale(${rx} ${ry})` }
  : { cx, cy, rx, ry });

/** The band's colours and strengths for the page's theme. */
function tones() {
  return pageIsDark()
    ? { veil: colors.court, veilFull: 0.16, light: colors.court, lightFull: 0.12 }
    : { veil: colors.brandDim, veilFull: 0.85, light: colors.brand, lightFull: 0.055 };
}

/**
 * Clean's green, as the Tennis profile card wore it before Oct 24 (OLD_TENNIS_CARD in
 * features/players/makeover/tennisProfileLook, Dec 18): Clean's club green under its brand fade, a lighter green pooling
 * low on the left and a white light high on the right (BrandWash's glow), in Clean's own colours (only Clean wears it:
 * Night shown over Clean is Night's own look since Dec 19). Lay it first; it fills its parent.
 */
export function CleanGreen({ radius = 0 }: { radius?: number }) {
  const green = themes.clean.brand;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden', backgroundColor: green }]}>
      <BrandWash radius={radius} glow base={green} court="clean" />
    </View>
  );
}

/**
 * The court's own old Tennis profile card fill (OLD_TENNIS_CARD 'all', Dec 18): cardLook's fill under its CardWash
 * (the shirt's two corner fades), as the card wore it before Oct 24, with no edge. Lay it first; it fills its parent.
 */
export function OldCardFill({ radius = 0 }: { radius?: number }) {
  const { theme } = useTheme();
  const look = cardLook(theme);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden', backgroundColor: look.fill }]}>
      <CardWash look={look} radius={radius} edge={false} flat={false} />
    </View>
  );
}

/**
 * The band. Put it first in the part it sits behind (absolute, behind what follows). `bleed` is the page's side margin
 * it reaches past to the screen's edges; `below` lets its fade run on into the room under the part, so the tint has
 * left before the next heading without moving anything. `tone` 'green' is Clean's old card green (CleanGreen) in the
 * same place, edge to edge, in place of the soft glow; 'card' the court's own old card fill (OldCardFill).
 */
export function WashBand({ bleed, below = 0, rise = 0.26, fall = 0.6, tone = 'soft' }: { bleed: number; below?: number; rise?: number; fall?: number; tone?: 'soft' | 'green' | 'card' }) {
  if (tone === 'green' || tone === 'card') {
    return (
      <View pointerEvents="none" style={[styles.band, { left: -bleed, right: -bleed, bottom: -below }]}>
        {tone === 'green' ? <CleanGreen /> : <OldCardFill />}
      </View>
    );
  }
  // Off (Dec 22, owner: "All gradients like this should never exist"): the part sits on the plain page. Undo: true.
  if (!SOFT_BAND) return null;
  return <SoftBand bleed={bleed} below={below} rise={rise} fall={fall} />;
}

function SoftBand({ bleed, below, rise, fall }: { bleed: number; below: number; rise: number; fall: number }) {
  const { theme } = useTheme();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(0);
  // On a computer the page sits in a centred column, so the band's ends are not the screen's: feather them there.
  const feather = width > 0 && window.width - width > 2;
  // The court's name is part of every id: iOS keeps a gradient by its id and would not repaint one whose colours
  // changed under the same name (as components/Wash found).
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}`;
  const t = tones();
  const top = rise * 100 + 14;
  return (
    <View
      pointerEvents="none"
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={[styles.band, { left: -bleed, right: -bleed, bottom: -below }]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`v${id}`} x1="0" y1="0" x2="0" y2="1">
            {veilStops(rise, fall).map((s, i) => <Stop key={i} offset={s.at} stopColor={t.veil} stopOpacity={s.a * t.veilFull} />)}
          </LinearGradient>
          {/* High on the left, wide across the band, its top and bottom inside the band's own fades. */}
          <RadialGradient id={`l${id}`} {...ellipse(16, top, 78, top)} gradientUnits="userSpaceOnUse">
            {POOL.map((s, i) => <Stop key={i} offset={s.at} stopColor={t.light} stopOpacity={s.a * t.lightFull} />)}
          </RadialGradient>
          {feather ? (
            <>
              <LinearGradient id={`e${id}`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                <Stop offset="0.12" stopColor="#fff" stopOpacity={1} />
                <Stop offset="0.88" stopColor="#fff" stopOpacity={1} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
              </LinearGradient>
              <Mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                <Rect x="0" y="0" width="100" height="100" fill={`url(#e${id})`} />
              </Mask>
            </>
          ) : null}
        </Defs>
        <G mask={feather ? `url(#m${id})` : undefined}>
          <Rect x="0" y="0" width="100" height="100" fill={`url(#v${id})`} />
          <Rect x="0" y="0" width="100" height="100" fill={`url(#l${id})`} />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', top: 0 },
});
