import React, { useId, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, G, LinearGradient, Mask, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { WASHES } from '@/components/Wash';
import type { SurfacePreference } from '@/data/types';
import { mixHex } from '@/features/activity/zones';
import { tennisWash, type TennisWash, type WashColour } from '@/features/players/makeover/tennisWashLook';
import { surfaceSlot } from '@/features/players/tennisProfile';
import { useTheme, type ThemeName } from '@/theme/ThemeProvider';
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

interface BandProps {
  bleed: number;
  below?: number;
  rise?: number;
  fall?: number;
  /** The player's court (their preferred surface), for the look in its colour ('court'); none: the theme's court. */
  surface?: SurfacePreference;
}

/**
 * The band. Put it first in the part it sits behind (absolute, behind what follows). `bleed` is the page's side margin
 * it reaches past to the screen's edges; `below` lets its fade run on into the room under the part, so the tint has
 * left before the next heading without moving anything. How it is drawn is TENNIS_WASH's pick
 * (features/players/makeover/tennisWashLook): 'today' is the band below, exactly as it was.
 */
export function WashBand(props: BandProps) {
  const look = tennisWash();
  if (look === 'plain') return null;
  if (look === 'today') return <TodayBand {...props} />;
  if (look === 'og') return tintedPage() ? <TodayBand {...props} /> : <OgBand {...props} />;
  if (look.startsWith('today-')) return <TodayBand {...props} hue={look.slice('today-'.length) as WashColour} />;
  return <LookBand {...props} look={look as Exclude<TennisWash, 'today' | 'og' | `today-${WashColour}`>} />;
}

/** Today's band: the veil and the light, as it shipped (Dec 16); `hue` swaps only its two colours (Dec 17). */
function TodayBand({ bleed, below = 0, rise = 0.26, fall = 0.6, hue, surface }: BandProps & { hue?: WashColour }) {
  const { theme } = useTheme();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(0);
  // On a computer the page sits in a centred column, so the band's ends are not the screen's: feather them there.
  const feather = width > 0 && window.width - width > 2;
  // The court's name is part of every id: iOS keeps a gradient by its id and would not repaint one whose colours
  // changed under the same name (as components/Wash found).
  const colour = hue ? colourOf(hue, surface) : 'green';
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}${colour}`;
  const t = colour === 'green' ? tones() : hueTones(colour);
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

/*
 * The first card's wash, edge to edge (Dec 17, owner, of the Dec 14 card: "Yes more toward that theme, for the cards on
 * the gradient I jus think the green looks like slime"). Its shape exactly: a straight diagonal from the top-left
 * corner towards 90% across the bottom, the tint at the corner and gone by three quarters of the way (as CardWash's
 * 'soft' wash and the Dec 14 Tennis profile card drew it). Its colour, not slime: the court green made greyer, a touch
 * cooler (a fifth of the hard-court blue) and paler than the old mint, a pale sage. Night: the same sage, dark and
 * faint. The city courts keep today's band. Without the card's box it is eased in over the first few points under the
 * hairline and out before the row below, so no edge of its own shows.
 */
const OG_FADE = [{ at: 0, a: 1 }, { at: 0.2, a: 0.74 }, { at: 0.4, a: 0.43 }, { at: 0.6, a: 0.15 }, { at: 0.75, a: 0 }];
const OG_EDGES = [
  ...EASE.map((e, i) => ({ at: (0.08 * i) / (EASE.length - 1), a: e })),
  ...EASE.map((e, i) => ({ at: 0.72 + (0.28 * i) / (EASE.length - 1), a: 1 - e })),
];

function OgBand({ bleed, below = 0 }: BandProps) {
  const { theme } = useTheme();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const feather = width > 0 && window.width - width > 2;
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}og`;
  const dark = pageIsDark();
  const sage = mixHex(dark ? colors.court : colors.brand, colors.hard, 0.2);
  const tint = dark ? lit(sage, 0.6, 0.18, 0.18) : lit(sage, 0.915, 0.2, 0.2);
  const full = dark ? 0.2 : 1;
  return (
    <View
      pointerEvents="none"
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={[styles.band, { left: -bleed, right: -bleed, bottom: -below }]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`d${id}`} x1="0" y1="0" x2="0.9" y2="1">
            {OG_FADE.map((s, i) => <Stop key={i} offset={s.at} stopColor={tint} stopOpacity={s.a * full} />)}
          </LinearGradient>
          <LinearGradient id={`v${id}`} x1="0" y1="0" x2="0" y2="1">
            {OG_EDGES.map((s, i) => <Stop key={i} offset={s.at} stopColor="#fff" stopOpacity={s.a} />)}
          </LinearGradient>
          <Mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
            <Rect x="0" y="0" width="100" height="100" fill={`url(#v${id})`} />
          </Mask>
          {feather ? (
            <>
              <LinearGradient id={`e${id}`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                <Stop offset="0.12" stopColor="#fff" stopOpacity={1} />
                <Stop offset="0.88" stopColor="#fff" stopOpacity={1} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
              </LinearGradient>
              <Mask id={`s${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                <Rect x="0" y="0" width="100" height="100" fill={`url(#e${id})`} />
              </Mask>
            </>
          ) : null}
        </Defs>
        <G mask={feather ? `url(#s${id})` : undefined}>
          <G mask={`url(#m${id})`}>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#d${id})`} />
          </G>
        </G>
      </Svg>
    </View>
  );
}

/*
 * The other looks (Dec 17, owner: "Gradient needs to look significantly better give some options. They might not even
 * have to be green"). Drawn in the band's real size in points, so a light is round where it should be round. Each is
 * one or two soft lights, or a faint drawing, and then the band's own fade top and bottom, so nothing reaches the
 * hairline above or the row below: no edge, no strip, no box. Every colour is the theme's own.
 */

/** A light's falloff, centre to rim: (1 - t²)^2.4, flat at the centre and at the rim, so neither shows a ring. */
const BUMP = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((t) => ({ at: t, a: Math.pow(1 - t * t, 2.4) }));

/** One soft light: its centre and half-sizes as shares of the band's width and height, its colour and strength. */
interface Light { x: number; y: number; rx: number; ry: number; color: string; alpha: number }

/** A palette colour, made a light: its hue and strength kept, at the lightness given, so a tint of it stays clean. */
function lit(hex: string, lightness: number, most = 0.8, least = 0.3): string {
  const h = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min;
  const l0 = (max + min) / 2;
  const s0 = d === 0 ? 0 : d / (1 - Math.abs(2 * l0 - 1));
  const hue = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = Math.min(most, Math.max(least, s0));
  const c = (1 - Math.abs(2 * lightness - 1)) * s;
  const x = c * (1 - Math.abs((hue % 2) - 1));
  const m = lightness - c / 2;
  const [rr, gg, bb] = hue < 1 ? [c, x, 0] : hue < 2 ? [x, c, 0] : hue < 3 ? [0, c, x] : hue < 4 ? [0, x, c] : hue < 5 ? [x, 0, c] : [c, 0, x];
  return `#${[rr, gg, bb].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Whether the page has a colour of its own (the city courts' sky, sand, sage and navy), not white, cream or near-black.
 * A warm light laid thinly on a blue page, or a cool one on a sand page, mixes to grey: those pages get their own pairs.
 */
function tintedPage(): boolean {
  const h = colors.bg.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b) > 8;
}

/*
 * Today's band in other colours (Dec 17, owner, of the options: "idk i liked how our old graident was.in terms of like
 * the positioning. give more colors"). The band's shape, place, spread and strength stay exactly today's; only its two
 * colours change: the veil, a pale tint at about today's mint's lightness, and the light, the colour itself kept as
 * faint as today's green. Each colour comes from the theme's own (its hard-court blue, clay, sun, rose, link blue,
 * bright green, muted ink), so Night gets its own darker version. On the four city courts the band keeps the city's
 * own colour, as today: that colour is the reason to pick the court, and a second hue on a tinted page goes grey.
 */

/** The colour a hue is drawn in: 'court' is the player's court (blue hard, clay, today's green for grass or indoor). */
function colourOf(hue: WashColour, surface?: SurfacePreference): Exclude<WashColour, 'court'> | 'green' {
  if (tintedPage()) return 'green';
  if (hue !== 'court') return hue;
  return surface === 'hard' ? 'hard' : surface === 'clay' ? 'clay' : 'green';
}

/**
 * Each colour: its theme colour; the veil's lightness and saturation on a light page; and on a dark one, lightness,
 * saturation and, where it differs from today's, the veil's and light's strengths. A warm tint laid on a near-black
 * page reads as brown or olive, so at night Clay leans red and is laid thinner, Sunset leans rose, and Sand is only a
 * faint lift of the page.
 */
function hueSpec(hue: Exclude<WashColour, 'court'>): { key: string; light: [number, number]; dark: [number, number, number?, number?] } {
  switch (hue) {
    case 'hard': return { key: colors.hard, light: [0.915, 0.38], dark: [0.6, 0.42] };
    case 'clay': return {
      key: mixHex(colors.clay, colors.sun, 0.15), light: [0.905, 0.5],
      dark: [0.56, 0.6, 0.13, 0.1],
    };
    case 'sand': return { key: mixHex(colors.sun, colors.clay, 0.35), light: [0.905, 0.42], dark: [0.85, 0.1, 0.07, 0.06] };
    case 'sky': return { key: mixHex(colors.hard, colors.link, 0.5), light: [0.945, 0.85], dark: [0.62, 0.6] };
    case 'lilac': return { key: mixHex(colors.hard, colors.rose, 0.55), light: [0.93, 0.42], dark: [0.64, 0.4] };
    case 'sunset': return { key: mixHex(colors.clay, colors.rose, 0.3), light: [0.925, 0.65], dark: [0.6, 0.5, 0.14, 0.11] };
    case 'mint': return { key: mixHex(colors.brandBright, colors.hard, 0.3), light: [0.925, 0.5], dark: [0.6, 0.42] };
    case 'slate': return { key: colors.textMuted, light: [0.925, 0.14], dark: [0.62, 0.12] };
  }
}

/** A hue's veil and light, at today's strengths: the veil as strong as today's mint, the light as faint as its green. */
function hueTones(hue: Exclude<WashColour, 'court'>) {
  const { key, light, dark } = hueSpec(hue);
  if (pageIsDark()) {
    const sand = hue === 'sand';
    const c = lit(sand ? colors.text : hue === 'clay' ? mixHex(key, colors.rose, 0.2) : hue === 'sunset' ? mixHex(key, colors.rose, 0.4) : key, dark[0], dark[1], dark[1]);
    return { veil: c, veilFull: dark[2] ?? 0.16, light: c, lightFull: dark[3] ?? 0.12 };
  }
  return { veil: lit(key, light[0], light[1], light[1]), veilFull: 0.85, light: lit(key, 0.3, Math.max(0.12, light[1]), Math.min(0.5, light[1])), lightFull: 0.055 };
}

/*
 * On a light page each light is the colour made pale (lightness 0.78 to 0.88) and laid on strongly, rather than the
 * colour itself laid on thinly: a pale light keeps the page as bright as it was, so it reads as light, never as a smudge.
 */

/** The lights for a look, on this theme, for this player's court. */
function lightsFor(look: TennisWash, theme: ThemeName, dark: boolean, surface?: SurfacePreference): Light[] {
  switch (look) {
    case 'court': {
      // The court you play on: Courts near you's own colours (surfaceHard, surfaceClay, surfaceGrass), the theme's court
      // for indoor or none picked. One wide light from the right edge, where the page is emptiest, the words left clear.
      // A city court's page has a colour of its own: there the light is paler still, so a blue on Paris's sand stays clear.
      const ink = colors[surface ? surfaceSlot(surface) : 'court'];
      const tinted = tintedPage();
      return [{ x: 1.04, y: 0.5, rx: 0.95, ry: 1.2, color: dark ? lit(ink, 0.6) : lit(ink, tinted ? 0.84 : 0.78, 0.75), alpha: dark ? 0.22 : tinted ? 0.5 : 0.42 }];
    }
    case 'cream': {
      // Paper: two broad lights that meet, so the whole part sits on a slightly different page with no colour to speak
      // of. On white or near-black, CourtSide's cream (the theme's sun and clay, kept quiet); on a city court, whose page
      // has a colour of its own, the theme's own lighter paper (colors.surface), so it never goes grey.
      if (tintedPage()) {
        return [
          { x: 0.18, y: 0.78, rx: 0.95, ry: 1.15, color: colors.surface, alpha: dark ? 0.5 : 0.85 },
          { x: 0.92, y: 0.42, rx: 0.8, ry: 1.05, color: colors.surface, alpha: dark ? 0.35 : 0.6 },
        ];
      }
      const cream = dark ? lit(mixHex(colors.sun, colors.clay, 0.45), 0.8, 0.3) : lit(mixHex(colors.sun, colors.clay, 0.45), 0.88, 0.6);
      return [
        { x: 0.18, y: 0.78, rx: 0.95, ry: 1.15, color: cream, alpha: dark ? 0.11 : 0.5 },
        { x: 0.92, y: 0.42, rx: 0.8, ry: 1.05, color: cream, alpha: dark ? 0.07 : 0.36 },
      ];
    }
    case 'dusk': {
      // Late light on a court: warm high on the right, cool low on the left. On white, the sun and the court's shade; on
      // a dark page (Night, New York), a pale warm light that only lifts the page (a warm colour laid thinly on navy or
      // near-black turns brown or olive) and the court's blue; on a light city court, the two colours that court is known
      // by (components/Wash's pair: Melbourne's blue and sun, Paris's clay and yellow, London's green and purple).
      if (dark) {
        return [
          { x: 0.92, y: 0.36, rx: 0.78, ry: 1.1, color: lit(mixHex(colors.sun, colors.clay, 0.5), 0.84, 0.6), alpha: 0.11 },
          { x: 0.04, y: 0.82, rx: 0.72, ry: 1.1, color: lit(colors.hard, 0.6), alpha: 0.2 },
        ];
      }
      if (tintedPage()) {
        const [low, high] = WASHES[theme];
        const rgb = (g: readonly number[]) => `rgb(${g[0]}, ${g[1]}, ${g[2]})`;
        return [
          { x: 0.92, y: 0.36, rx: 0.78, ry: 1.1, color: rgb(high), alpha: high[3] * 0.8 },
          { x: 0.04, y: 0.82, rx: 0.72, ry: 1.1, color: rgb(low), alpha: low[3] * 0.8 },
        ];
      }
      return [
        { x: 0.92, y: 0.36, rx: 0.78, ry: 1.1, color: lit(mixHex(colors.sun, colors.clay, 0.3), 0.84, 0.8), alpha: 0.5 },
        { x: 0.04, y: 0.82, rx: 0.72, ry: 1.1, color: lit(colors.hard, 0.8, 0.7), alpha: 0.38 },
      ];
    }
    case 'accent':
      // The theme's own colour (its court colour on a dark page, as today's band), one light behind the rating.
      return [{ x: 0.04, y: 0.5, rx: 0.8, ry: 1.2, color: lit(dark ? colors.court : colors.brand, 0.55), alpha: dark ? 0.2 : 0.17 }];
    default:
      return [];
  }
}

/*
 * Court lines: a whole court as a camera high behind one baseline sees it (the television view), small, top right,
 * its far baseline near the top of the part and its near service boxes running off the bottom. Metres: x across,
 * y from the far baseline (−11.885) to the near one (+11.885).
 */
const COURT: readonly (readonly [number, number, number, number])[] = [
  [-5.485, -11.885, 5.485, -11.885], [-5.485, 11.885, 5.485, 11.885], // baselines
  [-5.485, -11.885, -5.485, 11.885], [5.485, -11.885, 5.485, 11.885], // doubles sidelines
  [-4.115, -11.885, -4.115, 11.885], [4.115, -11.885, 4.115, 11.885], // singles sidelines
  [-4.115, -6.4, 4.115, -6.4], [-4.115, 6.4, 4.115, 6.4], // service lines
  [0, -6.4, 0, 6.4], // centre service line
  [-5.485, 0, 5.485, 0], // the net
  [0, -11.885, 0, -11.585], [0, 11.885, 0, 11.585], // centre marks
];

function courtPath(w: number, h: number): string {
  // A pinhole camera 4 m behind the near baseline: the far baseline lands 30% down the part (under the chevron), 0.14 of
  // its height either side of the centre line; the near service line at the bottom, where the part's fade takes it.
  const back = 4;
  const z = (y: number) => 11.885 + back - y;
  const f = (0.14 * h * z(-11.885)) / 5.485;
  const up = (0.68 * h) / (f * (1 / z(6.4) - 1 / z(-11.885)));
  const top = 0.3 * h - (f * up) / z(-11.885);
  const cx = w * 0.87;
  const at = (x: number, y: number) => `${(cx + (f * x) / z(y)).toFixed(1)} ${(top + (f * up) / z(y)).toFixed(1)}`;
  return COURT.map(([x1, y1, x2, y2]) => `M${at(x1, y1)}L${at(x2, y2)}`).join('');
}

/** Court lines' fade from the right: all there over the right third, gone before the words on the left. */
const SIDE = EASE.map((e, i) => ({ at: 0.58 + (0.24 * i) / (EASE.length - 1), a: e }));

/** The band's fade top and bottom, as stops: eased in over [0, rise], full to `fall`, eased out to the bottom. */
const FEATHER = veilStops(0.3, 0.6);

function LookBand({ bleed, below = 0, surface, look }: BandProps & { look: TennisWash }) {
  const { theme } = useTheme();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  const feather = w > 0 && window.width - w > 2;
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, '')}${theme.replace(/-/g, '')}${look}${surface ?? ''}`;
  const dark = pageIsDark();
  const lights = lightsFor(look, theme, dark, surface);
  return (
    <View
      pointerEvents="none"
      onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: Math.round(width), h: Math.round(height) }); }}
      style={[styles.band, { left: -bleed, right: -bleed, bottom: -below }]}
    >
      {w > 0 && h > 0 ? (
        <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
          <Defs>
            {lights.map((l, i) => (
              <RadialGradient key={i} id={`p${i}${id}`} {...ellipse(l.x * w, l.y * h, l.rx * w, l.ry * h)} gradientUnits="userSpaceOnUse">
                {BUMP.map((s, j) => <Stop key={j} offset={s.at} stopColor={l.color} stopOpacity={s.a * l.alpha} />)}
              </RadialGradient>
            ))}
            <LinearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
              {FEATHER.map((s, i) => <Stop key={i} offset={s.at} stopColor="#fff" stopOpacity={s.a} />)}
            </LinearGradient>
            <Mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
              <Rect x="0" y="0" width={w} height={h} fill={`url(#f${id})`} />
            </Mask>
            {look === 'lines' ? (
              <>
                {/* The drawing on the right, gone before the rating and the words on the left. */}
                <LinearGradient id={`r${id}`} x1="0" y1="0" x2={w} y2="0" gradientUnits="userSpaceOnUse">
                  {SIDE.map((st, j) => <Stop key={j} offset={st.at} stopColor="#fff" stopOpacity={st.a} />)}
                </LinearGradient>
                <Mask id={`n${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
                  <Rect x="0" y="0" width={w} height={h} fill={`url(#r${id})`} />
                </Mask>
              </>
            ) : null}
            {feather ? (
              <>
                <LinearGradient id={`e${id}`} x1="0" y1="0" x2={w} y2="0" gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                  <Stop offset="0.12" stopColor="#fff" stopOpacity={1} />
                  <Stop offset="0.88" stopColor="#fff" stopOpacity={1} />
                  <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                </LinearGradient>
                <Mask id={`s${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
                  <Rect x="0" y="0" width={w} height={h} fill={`url(#e${id})`} />
                </Mask>
              </>
            ) : null}
          </Defs>
          <G mask={feather ? `url(#s${id})` : undefined}>
            <G mask={`url(#m${id})`}>
              {look === 'lines' ? (
                <G mask={`url(#n${id})`}>
                  <Path d={courtPath(w, h)} stroke={colors.text} strokeOpacity={dark ? 0.13 : 0.12} strokeWidth={1} strokeLinecap="round" fill="none" />
                </G>
              ) : lights.map((_, i) => <Rect key={i} x="0" y="0" width={w} height={h} fill={`url(#p${i}${id})`} />)}
            </G>
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', top: 0 },
});
