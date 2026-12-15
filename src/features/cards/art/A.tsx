import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Reanimated, {
  Easing, cancelAnimation, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

import { cardLook, type CardLook } from '@/components/session/SessionCard';
import { colors, font, withAlpha } from '@/theme';
import type { ThemeName } from '@/theme/ThemeProvider';
import type { CardTier } from '../tiers';
import { ellipse, seeded, useBox, useSvgId } from './kit';
import type { CardArtSet, CardFaceProps, TierLook } from './types';

/*
 * DIRECTION A, "Real surfaces" (Dec 15, owner: "Cards should have a slight remake in design give me some options,
 * mainly the picture is the issue the format isn't bad"). The format (CollectibleCard) is untouched; only the picture
 * under the words changes.
 *
 * The picture is the court itself, from straight above and close: the corner where the baseline meets the two
 * sidelines (the tramlines), in the card's top right, where no words are. Every line keeps its real width (5 cm
 * sidelines, a 10 cm baseline, at 40 points a metre), so the lines run off the top and the right of the card and
 * never under a word. Under the words is the court's run-off, in the court's own material:
 *   - Clean and CourtSide: a club's green hard court (CourtSide's in the warmer green, with cream paint)
 *   - Night: the same green court after dark, lit from above the corner, the far side falling into the dark
 *   - Melbourne: the blue hard court inside its lighter blue surround
 *   - Paris: red clay, its crushed-brick grit and the drag mat's sweeps, tape lines dusted with clay
 *   - London: mown grass, its stripes and blades, chalk lines with the grass coming through
 *   - New York: the blue court inside a navy surround, a night session under the lights
 * The grit is drawn over the paint too, so the lines sit in the surface, not on it.
 *
 * Higher cards are richer material, never louder colour:
 *   - `base`: the page itself, as today: no picture. The court arrives with the first card earned.
 *   - `pastel` (4 days a month): the surface taken pale, as in strong morning sun, the paint soft on it.
 *   - `full` (8 days): the surface at full colour, fresh paint.
 *   - `foil` (16 days): the surface at its deepest, lacquered, the lines inlaid in the court's metal (gold, chrome,
 *     copper, lilac silver, pale green); now and then a glint runs along the inlay (held on the corner when still).
 * The specials, the same on every court:
 *   - `welcome`: CourtSide's own court: the brand's cream with the lines painted in its green, as the mark draws its
 *     court; the month they joined under the chevron.
 *   - `streak` (30 days): a red hard court at the end of the day, still out there on day 30: the last sun lies across
 *     the corner, the stand's shadow has taken the rest, its edge soft and slanting across the lines. No animation.
 *   - `platinum` (20 days, the rarest): a brushed platinum plate with the corner engraved in it and the mark struck in
 *     the tramlines as a hallmark; a band of light crosses the brushing now and then. No rainbow.
 *
 * Every colour a face draws is from this file's palettes (SURFACES, WELCOME, STREAK, PLATINUM) or its props, never the
 * live `colors` (the gallery draws each court inside a ThemeScope). `look` reads `colors` only for Base, the page's own.
 * Words are measured on these pictures (scripts/card-art-shots.mjs): small words 4.5:1 or more on every court.
 */

/* ------------------------------------------------------------------ the court */

/** Points per metre: close enough that the lines have their real widths and the surface its grain. */
const METRE = 40;

/**
 * The corner, from the card's top right: the doubles sideline's outer edge 192 points in from the right, the
 * baseline's back edge 80 points down. On the demo card the words end at 124 across ("NTRP") above that line and the
 * game line starts 12 points under it, so no line runs under a word.
 */
function cornerOf(w: number) {
  const side = Math.round(w - 192);
  const back = 80;
  const line = 0.05 * METRE;
  const base = 0.1 * METRE;
  const single = side + 1.37 * METRE;
  return { side, back, line, base, single };
}
type Corner = ReturnType<typeof cornerOf>;

/** The three lines as one shape (each a rectangle, overlapping at the corner): for paint, inlay and clips. */
function linesPath(w: number) {
  const { side, back, line, base, single } = cornerOf(w);
  const r = (x: number, y: number, rw: number, rh: number) => `M${x} ${y}h${rw}v${rh}h${-rw}z`;
  return r(side, -2, line, back + 2) + r(single, -2, line, back + 2) + r(side, back - base, w - side + 2, base);
}

/* ------------------------------------------------------------------ the palettes */

type Material = 'acrylic' | 'clay' | 'grass';

/** One finish of a court's surface (pastel, full or foil), and the words on it. */
interface Paint {
  /** The run-off: the card's ground, under every word. */
  ground: string;
  /** Inside the lines, where it differs from the run-off (Melbourne's and New York's blue court); else the same. */
  court: string;
  /** Grass only: the second stripe of the mowing. */
  stripe?: string;
  /** The lines' paint (pastel, full) or, on foil, the metal's middle tone. */
  line: string;
  /**
   * The surface's grit (acrylic sand, crushed brick, grass blades): its light and dark specks and how strong each is.
   * Under light words the light specks stay faint and the dark ones carry the texture; under dark words the reverse.
   */
  light: string; dark: string; gl: number; gd: number;
  ink: string; figure: string; muted: string; eyebrow: string;
}

/** The court's metal, for the foil's inlay: where the light catches it, its body, its shadowed turns. */
interface Metal { hi: string; mid: string; lo: string }

interface Surface {
  material: Material;
  /** Night play: the full card is lit from above the corner, the far side of it falling into the dark. */
  night?: boolean;
  pastel: Paint;
  full: Paint;
  foil: Paint & { metal: Metal };
}

const GOLD: Metal = { hi: '#FFF1C4', mid: '#E2BE68', lo: '#9E7430' };

const SURFACES: Record<ThemeName, Surface> = {
  // Clean: a club's green hard court in the brand's deep green, white paint.
  clean: {
    material: 'acrylic',
    pastel: { ground: '#DFECE1', court: '#DFECE1', line: '#FFFFFF', light: '#FFFFFF', dark: '#2E5A3A', gl: 0.2, gd: 0.045, ink: '#1E4A2D', figure: '#1E4A2D', muted: '#355840', eyebrow: '#1E4A2D' },
    full: { ground: '#1C5835', court: '#1C5835', line: '#F4F7F2', light: '#FFFFFF', dark: '#02140A', gl: 0.06, gd: 0.13, ink: '#FFFFFD', figure: '#FFFFFD', muted: '#D5E4D9', eyebrow: '#D5E4D9' },
    foil: { ground: '#0F2E1C', court: '#0F2E1C', line: '#E2BE68', light: '#FFFFFF', dark: '#000000', gl: 0.04, gd: 0.1, ink: '#F3EAD2', figure: '#E8C76F', muted: '#E0D2AE', eyebrow: '#E8C76F', metal: GOLD },
  },
  // CourtSide: the same green court in the brand's warmer green, the lines in cream paint; pastel a warm sage.
  default: {
    material: 'acrylic',
    pastel: { ground: '#E4E9D6', court: '#E4E9D6', line: '#FBF9F1', light: '#FFFFFF', dark: '#3A4A2E', gl: 0.2, gd: 0.045, ink: '#2B5034', figure: '#2B5034', muted: '#4A5642', eyebrow: '#2B5034' },
    full: { ground: '#325E3B', court: '#325E3B', line: '#F6F1E2', light: '#FFFFFF', dark: '#0B1A0E', gl: 0.06, gd: 0.13, ink: '#FAF8F0', figure: '#FAF8F0', muted: '#DDE6D6', eyebrow: '#DDE6D6' },
    foil: { ground: '#143320', court: '#143320', line: '#E2BE68', light: '#FFFFFF', dark: '#000000', gl: 0.04, gd: 0.1, ink: '#F3EAD2', figure: '#E8C76F', muted: '#E0D2AE', eyebrow: '#E8C76F', metal: GOLD },
  },
  // Night: the green court after dark under one floodlight; foil black-green, the lines in luminous green paint.
  night: {
    material: 'acrylic',
    night: true,
    pastel: { ground: '#D0E5D6', court: '#D0E5D6', line: '#FFFFFF', light: '#FFFFFF', dark: '#1D3A28', gl: 0.2, gd: 0.045, ink: '#163A25', figure: '#163A25', muted: '#2E4D38', eyebrow: '#163A25' },
    full: { ground: '#1A3124', court: '#1A3124', line: '#F1F5F0', light: '#FFFFFF', dark: '#000000', gl: 0.05, gd: 0.14, ink: '#7CC895', figure: '#7CC895', muted: '#A9B6AF', eyebrow: '#7CC895' },
    foil: { ground: '#08100B', court: '#08100B', line: '#8FE3A8', light: '#FFFFFF', dark: '#000000', gl: 0.035, gd: 0.1, ink: '#E6F4EA', figure: '#8FE3A8', muted: '#BAD7C3', eyebrow: '#8FE3A8', metal: { hi: '#E2FFE9', mid: '#8FE3A8', lo: '#3E8A57' } },
  },
  // Melbourne: the blue hard court inside its lighter blue surround; foil deep navy-blue, chrome.
  ao: {
    material: 'acrylic',
    pastel: { ground: '#D9EAF7', court: '#C6DEF2', line: '#FFFFFF', light: '#FFFFFF', dark: '#173E63', gl: 0.2, gd: 0.045, ink: '#0E2F4F', figure: '#0E2F4F', muted: '#23476B', eyebrow: '#0E2F4F' },
    full: { ground: '#8FC1E6', court: '#4A93CC', line: '#FFFFFF', light: '#FFFFFF', dark: '#0B2A47', gl: 0.14, gd: 0.07, ink: '#0E2F4F', figure: '#0B2A47', muted: '#143858', eyebrow: '#0B2A47' },
    foil: { ground: '#0E2F4F', court: '#123A60', line: '#CFE1F3', light: '#FFFFFF', dark: '#000000', gl: 0.04, gd: 0.1, ink: '#EDF4FB', figure: '#CFE1F3', muted: '#C4D5E6', eyebrow: '#CFE1F3', metal: { hi: '#F7FBFF', mid: '#CFE1F3', lo: '#6F8FAE' } },
  },
  // Paris: red clay. Pastel the clay dried pale in the sun; foil the clay watered dark, the lines in copper.
  'roland-garros': {
    material: 'clay',
    pastel: { ground: '#EFCFBA', court: '#EFCFBA', line: '#FFFBF7', light: '#FFF6EF', dark: '#8A3A1C', gl: 0.3, gd: 0.07, ink: '#6A2611', figure: '#6A2611', muted: '#6E301B', eyebrow: '#6A2611' },
    full: { ground: '#A04424', court: '#A04424', line: '#F7F1EA', light: '#F2A47E', dark: '#3E1307', gl: 0.1, gd: 0.26, ink: '#FFF8F1', figure: '#FFF8F1', muted: '#FFF4EC', eyebrow: '#FFF4EC' },
    foil: { ground: '#561D0D', court: '#561D0D', line: '#F0B595', light: '#C9653C', dark: '#1E0702', gl: 0.12, gd: 0.24, ink: '#FAE9DE', figure: '#F0B595', muted: '#ECCBB7', eyebrow: '#F0B595', metal: { hi: '#FFE8DA', mid: '#F0B595', lo: '#A35A3A' } },
  },
  // London: mown grass in stripes, chalk lines; foil the same grass at dusk, the lines in lilac silver.
  wimbledon: {
    material: 'grass',
    pastel: { ground: '#D8E8CE', court: '#D8E8CE', stripe: '#E2EED8', line: '#FFFFFF', light: '#F6FCF1', dark: '#3E6A3A', gl: 0.32, gd: 0.06, ink: '#1F4424', figure: '#1F4424', muted: '#365638', eyebrow: '#1F4424' },
    full: { ground: '#285C2D', court: '#285C2D', stripe: '#306A36', line: '#F4F6EE', light: '#9CCB86', dark: '#071F0B', gl: 0.1, gd: 0.3, ink: '#FAF8EF', figure: '#FAF8EF', muted: '#EDF1E5', eyebrow: '#EDF1E5' },
    foil: { ground: '#0F2717', court: '#0F2717', stripe: '#14321E', line: '#D9C8F2', light: '#5E8F55', dark: '#020A04', gl: 0.12, gd: 0.26, ink: '#F3ECF9', figure: '#D9C8F2', muted: '#D5C8E5', eyebrow: '#D9C8F2', metal: { hi: '#F6F0FF', mid: '#D9C8F2', lo: '#8A72B0' } },
  },
  // New York: the blue court inside a navy surround, a night session under the lights; foil navy and gold.
  'us-open': {
    material: 'acrylic',
    night: true,
    pastel: { ground: '#DAE2EF', court: '#C9D6EC', line: '#FFFFFF', light: '#FFFFFF', dark: '#1E3358', gl: 0.2, gd: 0.045, ink: '#172A4B', figure: '#172A4B', muted: '#2E4166', eyebrow: '#172A4B' },
    full: { ground: '#172C49', court: '#23518A', line: '#F2F6FB', light: '#FFFFFF', dark: '#000000', gl: 0.05, gd: 0.14, ink: '#F5D45F', figure: '#F5D461', muted: '#CBD8E6', eyebrow: '#F5D461' },
    foil: { ground: '#0F1D35', court: '#132846', line: '#E2BE68', light: '#FFFFFF', dark: '#000000', gl: 0.04, gd: 0.1, ink: '#F3EAD2', figure: '#E8C76F', muted: '#E0D2AE', eyebrow: '#E8C76F', metal: GOLD },
  },
};

/** Welcome to CourtSide: CourtSide's own court, the brand's cream with its lines in the brand's green (words 5:1 or more). */
const WELCOME = {
  ground: '#F4EEDF', line: '#4A7A53', light: '#FFFFFF', dark: '#5B5236',
  ink: '#2F5A39', muted: '#4C5643',
};

/**
 * Streak: a red hard court at the end of the day. `lit` where the last sun lies (the stamp sits in it: cream words 5:1),
 * `shade` the stand's shadow over the rest (a deep red glaze over the lit court, deeper toward the bottom left).
 */
const STREAK = {
  lit: '#AA4A24', shade: '#53050C', line: '#FFE6CF', light: '#FFD9BC', dark: '#2A0602',
  ink: '#FFF8EE', muted: '#FFEEDD', figure: '#FFF4D6', edge: '#E0875A', fill: '#7A2418',
};

/** Platinum: a brushed plate, bands of light across the brushing, the corner engraved (dark wall above, lit lip below). */
const PLATINUM = {
  plate: '#E3E6EA', bright: '#F6F7F9', dim: '#D2D6DC', deep: '#C5CAD1', groove: '#C9CED6', wall: '#6F7680', lip: '#FFFFFF',
  grain: '#8F959E', ink: '#1E2228', muted: '#3F454E', figure: '#16191F', shine: '#FFFFFF',
};

/* ------------------------------------------------------------------ the words' colours */

function paintLook(p: Paint, dark: boolean): TierLook {
  return {
    dark, wash: 'none', filled: true, fill: p.ground, border: 'transparent', rim: null,
    figure: p.figure, ink: p.ink, eyebrow: p.eyebrow, muted: p.muted, faint: p.muted,
    pillFill: p.ink, pillInk: p.ground, lines: withAlpha(p.muted, dark ? 0.26 : 0.22),
    zones: [0.22, 0.36, 0.52, 0.74, 1].map((a) => withAlpha(p.figure, a)), edge: 0,
  };
}

function look(tier: CardTier, theme: ThemeName): TierLook {
  const s = SURFACES[theme] ?? SURFACES.clean;
  const court: CardLook = cardLook(theme);
  switch (tier) {
    case 'pastel': return paintLook(s.pastel, false);
    case 'full': return paintLook(s.full, theme !== 'ao');
    case 'foil': return paintLook(s.foil, true);
    case 'welcome':
      return {
        ...court, dark: false, wash: 'none', filled: false, fill: WELCOME.ground, border: 'transparent', rim: null,
        figure: WELCOME.ink, ink: WELCOME.ink, eyebrow: WELCOME.ink, muted: WELCOME.muted, faint: WELCOME.muted,
        pillFill: WELCOME.ink, pillInk: WELCOME.ground, lines: withAlpha(WELCOME.ink, 0.2), edge: 0,
      };
    case 'streak':
      return {
        ...court, dark: true, wash: 'none', filled: true, fill: STREAK.fill, border: 'transparent', rim: null,
        figure: STREAK.figure, ink: STREAK.ink, eyebrow: STREAK.figure, muted: STREAK.muted, faint: STREAK.muted,
        pillFill: STREAK.ink, pillInk: STREAK.fill, lines: withAlpha(STREAK.ink, 0.34), edge: 0,
      };
    case 'platinum':
      return {
        ...court, dark: false, wash: 'none', filled: true, fill: PLATINUM.plate, border: 'transparent', rim: null,
        figure: PLATINUM.figure, ink: PLATINUM.ink, eyebrow: PLATINUM.figure, muted: PLATINUM.muted, faint: PLATINUM.muted,
        pillFill: PLATINUM.ink, pillInk: PLATINUM.plate, lines: withAlpha(PLATINUM.ink, 0.2), edge: 0,
      };
    case 'base':
    default:
      // The page's own ground and words; its only edge a hairline in the page's line colour (as today).
      return {
        ...court, dark: false, wash: 'none', filled: false, fill: 'transparent', border: colors.border, rim: null,
        figure: colors.text, ink: colors.text, eyebrow: colors.textMuted, muted: colors.textMuted, faint: colors.textFaint,
        pillFill: colors.brand, pillInk: colors.brandInk, lines: colors.border, edge: StyleSheet.hairlineWidth,
      };
  }
}

/* ------------------------------------------------------------------ the picture */

function Face({ tier, theme, joinedAt, radius, still }: CardFaceProps) {
  const s = SURFACES[theme] ?? SURFACES.clean;
  const key = `${tier}${theme.replace(/[^a-z]/g, '')}`;
  switch (tier) {
    case 'pastel': return <CourtFace surface={s} finish="pastel" k={key} radius={radius} still={still} />;
    case 'full': return <CourtFace surface={s} finish="full" k={key} radius={radius} still={still} />;
    case 'foil': return <CourtFace surface={s} finish="foil" k={key} radius={radius} still={still} />;
    case 'welcome': return <WelcomeFace joinedAt={joinedAt} radius={radius} />;
    case 'streak': return <StreakFace radius={radius} />;
    case 'platinum': return <PlatinumFace radius={radius} still={still} />;
    // Base: no picture, the page itself.
    default: return null;
  }
}

export const ART: CardArtSet = {
  id: 'A',
  idea: 'A: Real surfaces, the corner of a real court in its own paint, clay and grass, richer as you climb',
  look,
  Face,
};

/* ------------------------------------------------------------------ textures (drawn once, kept) */

const made = new Map<string, string>();
const keep = (key: string, make: () => string) => {
  let v = made.get(key);
  if (v === undefined) { v = make(); made.set(key, v); }
  return v;
};
const n = (v: number) => Math.round(v * 100) / 100;

/** Grit: `count` small square specks scattered over a `tile`-point square, one shape (the same every time for a seed). */
function specks(seed: number, tile: number, count: number, min: number, max: number) {
  return keep(`s${seed}-${tile}-${count}-${min}-${max}`, () => {
    const r = seeded(seed);
    let d = '';
    for (let i = 0; i < count; i += 1) {
      const x = r() * tile; const y = r() * tile; const s = min + r() * (max - min);
      d += `M${n(x)} ${n(y)}h${n(s)}v${n(s)}h${n(-s)}z`;
    }
    return d;
  });
}

/** Grass blades: short strokes leaning a little either way of upright, over a `tile`-point square. */
function blades(seed: number, tile: number, count: number) {
  return keep(`b${seed}-${tile}-${count}`, () => {
    const r = seeded(seed);
    let d = '';
    for (let i = 0; i < count; i += 1) {
      const x = r() * tile; const y = r() * tile; const len = 1.4 + r() * 2.2; const lean = (r() - 0.5) * 0.9;
      d += `M${n(x)} ${n(y)}l${n(Math.sin(lean) * len)} ${n(-Math.cos(lean) * len)}`;
    }
    return d;
  });
}

/** The drag mat's sweeps across clay: long shallow curves, every few points, running the width of the card. */
function sweeps(seed: number, w: number, h: number, every: number) {
  return keep(`w${seed}-${w}-${h}-${every}`, () => {
    const r = seeded(seed);
    let d = '';
    for (let y = -30; y < h + 30; y += every * (0.7 + r() * 0.6)) {
      const bow = 10 + r() * 16; const tilt = (r() - 0.5) * 14;
      d += `M-10 ${n(y)}Q${n(w / 2)} ${n(y + bow)} ${n(w + 10)} ${n(y + tilt)}`;
    }
    return d;
  });
}

/** Brushed metal: fine strokes across the plate, each a different length and weight. */
function brushing(seed: number, w: number, h: number, count: number) {
  return keep(`m${seed}-${w}-${h}-${count}`, () => {
    const r = seeded(seed);
    let d = '';
    for (let i = 0; i < count; i += 1) {
      const y = r() * h; const x = r() * w * 1.1 - w * 0.1; const len = w * (0.15 + r() * 0.6);
      d += `M${n(x)} ${n(y)}h${n(len)}`;
    }
    return d;
  });
}

/* ------------------------------------------------------------------ shared pieces */

/** The grit over a whole card: two tiles of specks of different sizes, so the pattern never visibly repeats. */
function GritDefs({ id, light, dark, gl, gd, coarse = 1 }: { id: string; light: string; dark: string; gl: number; gd: number; coarse?: number }) {
  return (
    <>
      <Pattern id={`${id}g1`} patternUnits="userSpaceOnUse" x={0} y={0} width={53} height={53}>
        <Path d={specks(11, 53, 520, 0.4 * coarse, 0.8 * coarse)} fill={light} fillOpacity={gl} />
        <Path d={specks(12, 53, 520, 0.4 * coarse, 0.8 * coarse)} fill={dark} fillOpacity={gd} />
      </Pattern>
      <Pattern id={`${id}g2`} patternUnits="userSpaceOnUse" x={0} y={0} width={89} height={89}>
        <Path d={specks(13, 89, 160, 0.7 * coarse, 1.3 * coarse)} fill={light} fillOpacity={gl * 0.8} />
        <Path d={specks(14, 89, 160, 0.7 * coarse, 1.3 * coarse)} fill={dark} fillOpacity={gd * 0.85} />
      </Pattern>
    </>
  );
}
const Grit = ({ id, w, h }: { id: string; w: number; h: number }) => (
  <>
    <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g1)`} />
    <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g2)`} />
  </>
);

/** Grass blades over a whole card, light and dark, from two tiles. */
function BladeDefs({ id, light, dark, gl, gd }: { id: string; light: string; dark: string; gl: number; gd: number }) {
  return (
    <>
      <Pattern id={`${id}b1`} patternUnits="userSpaceOnUse" x={0} y={0} width={47} height={47}>
        <Path d={blades(21, 47, 420)} stroke={light} strokeOpacity={gl} strokeWidth={0.5} strokeLinecap="round" fill="none" />
        <Path d={blades(22, 47, 420)} stroke={dark} strokeOpacity={gd} strokeWidth={0.5} strokeLinecap="round" fill="none" />
      </Pattern>
      <Pattern id={`${id}b2`} patternUnits="userSpaceOnUse" x={0} y={0} width={71} height={71}>
        <Path d={blades(23, 71, 300)} stroke={light} strokeOpacity={gl * 0.8} strokeWidth={0.6} strokeLinecap="round" fill="none" />
        <Path d={blades(24, 71, 300)} stroke={dark} strokeOpacity={gd * 0.85} strokeWidth={0.6} strokeLinecap="round" fill="none" />
      </Pattern>
    </>
  );
}
const Blades = ({ id, w, h }: { id: string; w: number; h: number }) => (
  <>
    <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}b1)`} />
    <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}b2)`} />
  </>
);

/** Daylight over the corner: a touch lighter where the court is, a touch deeper under the words. */
function DaylightDefs({ id, w, h, strength = 1 }: { id: string; w: number; h: number; strength?: number }) {
  return (
    <LinearGradient id={`${id}day`} x1={w} y1={0} x2={w * 0.25} y2={h} gradientUnits="userSpaceOnUse">
      <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.07 * strength} />
      <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} />
      <Stop offset="1" stopColor="#000000" stopOpacity={0.06 * strength} />
    </LinearGradient>
  );
}

/** The card's own hairline just inside its edge, so a pale card holds its shape on a pale page. */
const Rim = ({ radius, color }: { radius: number; color: string }) => (
  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: color }]} />
);

/* ------------------------------------------------------------------ Pastel, Full colour, Foil */

/**
 * A court card: the court's surface in one finish. The run-off fills the card; inside the lines (past the doubles
 * sideline, above the baseline) the court's own colour where it has one; then the material (grass stripes, clay
 * sweeps), the light, the lines, and the grit over everything, paint included. At night the far side of the card
 * falls into the dark. Foil adds the metal: the inlaid lines, a faint lacquer gloss, the glint and the metal edge.
 */
function CourtFace({ surface, finish, k, radius, still }: { surface: Surface; finish: 'pastel' | 'full' | 'foil'; k: string; radius: number; still: boolean }) {
  const p = surface[finish];
  const metal = finish === 'foil' ? surface.foil.metal : null;
  const night = finish === 'full' && surface.night;
  const [{ w, h }, onLayout] = useBox();
  const id = `${useSvgId('ra')}${k}`;
  const c = cornerOf(w);
  const lines = useMemo(() => (w ? linesPath(w) : ''), [w]);
  const grass = surface.material === 'grass';
  const clay = surface.material === 'clay';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            {grass
              ? <BladeDefs id={id} light={p.light} dark={p.dark} gl={p.gl} gd={p.gd} />
              : <GritDefs id={id} light={p.light} dark={p.dark} gl={p.gl} gd={p.gd} coarse={clay ? 1.35 : 1} />}
            <DaylightDefs id={id} w={w} h={h} strength={finish === 'foil' ? 0.6 : 1} />
            {night ? (
              <RadialGradient id={`${id}dark`} {...ellipse(w - 40, 10, 380, 260)} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#000000" stopOpacity={0} />
                <Stop offset="0.35" stopColor="#000000" stopOpacity={0.05} />
                <Stop offset="1" stopColor="#000000" stopOpacity={0.32} />
              </RadialGradient>
            ) : null}
            {metal ? (
              <LinearGradient id={`${id}metal`} x1={c.side} y1={0} x2={w} y2={c.back} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={metal.lo} />
                <Stop offset="0.22" stopColor={metal.hi} />
                <Stop offset="0.48" stopColor={metal.mid} />
                <Stop offset="0.7" stopColor={metal.hi} />
                <Stop offset="1" stopColor={metal.lo} />
              </LinearGradient>
            ) : null}
            {finish === 'foil' ? (
              <LinearGradient id={`${id}gloss`} x1={0} y1={0} x2={w} y2={h} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0} />
                <Stop offset="0.68" stopColor="#FFFFFF" stopOpacity={0.05} />
                <Stop offset="0.82" stopColor="#FFFFFF" stopOpacity={0} />
              </LinearGradient>
            ) : null}
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={p.ground} />
          {p.court !== p.ground ? <Rect x={c.side} y={-1} width={w - c.side + 1} height={c.back + 1} fill={p.court} /> : null}
          {grass && p.stripe ? <Stripes c={c} w={w} h={h} color={p.stripe} /> : null}
          {clay ? <Sweeps w={w} h={h} light={p.light} dark={p.dark} strength={finish === 'pastel' ? 0.6 : 1} /> : null}
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}day)`} />
          {metal
            ? <Inlay c={c} w={w} lines={lines} id={id} metal={metal} />
            : <Path d={lines} fill={p.line} fillOpacity={finish === 'pastel' ? 0.9 : 0.96} />}
          {clay ? <Path d={lines} fill={p.dark} fillOpacity={0.05} /> : null}
          {grass ? <Blades id={id} w={w} h={h} /> : <Grit id={id} w={w} h={h} />}
          {night ? <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}dark)`} /> : null}
          {finish === 'foil' ? <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}gloss)`} /> : null}
        </Svg>
      ) : null}
      {w && metal ? <Glint id={id} w={w} h={h} lines={lines} color={metal.hi} still={still} /> : null}
      {w && metal ? <MetalEdge w={w} h={h} id={id} radius={radius} metal={metal} /> : null}
      {finish === 'pastel' ? <Rim radius={radius} color={withAlpha(p.ink, 0.1)} /> : null}
    </View>
  );
}

/** The drag mat's sweeps on clay, lighter and darker, faint. */
const Sweeps = ({ w, h, light, dark, strength = 1 }: { w: number; h: number; light: string; dark: string; strength?: number }) => (
  <>
    <Path d={sweeps(31, w, h, 9)} stroke={light} strokeOpacity={0.07 * strength} strokeWidth={2.2} fill="none" />
    <Path d={sweeps(32, w, h, 13)} stroke={dark} strokeOpacity={0.09 * strength} strokeWidth={1.4} fill="none" />
  </>
);

/** The mowing: stripes as wide as a mower's pass, running with the sidelines, lined up on the doubles sideline. */
function Stripes({ c, w, h, color }: { c: Corner; w: number; h: number; color: string }) {
  const pass = 0.92 * METRE;
  const bands: number[] = [];
  for (let x = c.side - pass * Math.ceil(c.side / pass); x < w; x += pass * 2) bands.push(x);
  return <>{bands.map((x) => <Rect key={x} x={x} y={0} width={pass} height={h} fill={color} />)}</>;
}

/**
 * The lines in the court's metal: the metal's own light and dark along them, a bright lip on the side the light comes
 * from and a dark one on the other, so they read as inlaid rather than printed.
 */
function Inlay({ c, w, lines, id, metal }: { c: Corner; w: number; lines: string; id: string; metal: Metal }) {
  const hair = 0.6;
  return (
    <>
      <Path d={lines} fill={`url(#${id}metal)`} />
      <G fill={metal.hi} fillOpacity={0.85}>
        <Rect x={c.side} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.single} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.side} y={c.back - c.base} width={w - c.side + 2} height={hair} />
      </G>
      <G fill="#000000" fillOpacity={0.35}>
        <Rect x={c.side + c.line - hair} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.single + c.line - hair} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.side} y={c.back - hair} width={w - c.side + 2} height={hair} />
      </G>
    </>
  );
}

const ARect = Reanimated.createAnimatedComponent(Rect);

/** The glint's slant: it crosses the card at this angle (degrees), so it runs up a sideline rather than lighting it at once. */
const SLANT = 24;

/**
 * A glint running along the inlay: a short band of light that crosses the card every few seconds, seen only where it
 * passes over the metal (clipped to the lines), as light catches gold leaf when a card is tilted. Its own small
 * drawing over the court's, so only it is redrawn as it moves. Held where the singles sideline meets the baseline when still.
 */
function Glint({ id, w, h, lines, color, still }: { id: string; w: number; h: number; lines: string; color: string; still: boolean }) {
  const band = 46;
  const from = -band * 2;
  const to = w + band;
  // The resting place, in the band's own slanted frame: the point where the singles sideline meets the baseline.
  const c = cornerOf(w);
  const a = (-SLANT * Math.PI) / 180;
  const px = c.single + c.line / 2 - w / 2;
  const py = c.back - c.base / 2 - h / 2;
  const rest = px * Math.cos(a) - py * Math.sin(a) + w / 2 - band / 2;
  const x = useSharedValue(still ? rest : from);
  useEffect(() => {
    if (still) {
      cancelAnimation(x);
      x.value = rest;
      return undefined;
    }
    x.value = from;
    x.value = withDelay(900, withRepeat(withSequence(
      withTiming(to, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
      withDelay(4200, withTiming(from, { duration: 0 })),
    ), -1));
    return () => cancelAnimation(x);
  }, [x, still, rest, from, to]);
  const props = useAnimatedProps(() => ({ x: x.value }));
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <ClipPath id={`${id}clip`}><Path d={lines} /></ClipPath>
        <LinearGradient id={`${id}glint`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={color} stopOpacity={0} />
          <Stop offset="0.5" stopColor={color} stopOpacity={0.95} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <G clipPath={`url(#${id}clip)`}>
        <G transform={`rotate(${SLANT} ${w / 2} ${h / 2})`}>
          <ARect animatedProps={props} y={-h} width={band} height={h * 3} fill={`url(#${id}glint)`} />
        </G>
      </G>
    </Svg>
  );
}

/** The foil card's edge: a fine frame in the same metal, light where the light catches it, deep at the turns. */
function MetalEdge({ w, h, id, radius, metal }: { w: number; h: number; id: string; radius: number; metal: Metal }) {
  const width = 1.25;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={`${id}edge`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={metal.hi} stopOpacity={0.9} />
          <Stop offset="0.3" stopColor={metal.lo} stopOpacity={0.8} />
          <Stop offset="0.55" stopColor={metal.mid} stopOpacity={0.85} />
          <Stop offset="0.8" stopColor={metal.lo} stopOpacity={0.7} />
          <Stop offset="1" stopColor={metal.hi} stopOpacity={0.8} />
        </LinearGradient>
      </Defs>
      <Rect x={width / 2} y={width / 2} width={w - width} height={h - width} rx={radius - width / 2} ry={radius - width / 2} fill="none" stroke={`url(#${id}edge)`} strokeWidth={width} />
    </Svg>
  );
}

/* ------------------------------------------------------------------ the mark */

/** The CourtSide mark's shapes on its own 100-point grid (BrandMark's): the leaning court, its net, the post. */
function MarkShapes({ x, y, size, fill }: { x: number; y: number; size: number; fill: string }) {
  const k = size / 100;
  return (
    <G transform={`translate(${n(x)} ${n(y)}) scale(${k})`} fill={fill}>
      <G transform="translate(41 50) skewX(-14) translate(-41 -50)">
        <Path d="M16 14h50v72h-50zM23.5 21.5v57h35v-57z" fillRule="evenodd" />
        <Rect x={23.5} y={47.72} width={35} height={5.5} />
      </G>
      <G transform="translate(80.75 50) skewX(-14) translate(-80.75 -50)">
        <Rect x={77} y={14} width={7.5} height={72} />
      </G>
    </G>
  );
}

/** Where the hallmark sits: in the tramlines (the alley between the two sidelines), centred, `size` points across. */
function crestAt(c: Corner, size: number) {
  const alley = c.single - (c.side + c.line);
  return { x: c.side + c.line + (alley - size) / 2 + size * 0.04, y: (c.back - c.base - size) / 2 + 2 };
}

/* ------------------------------------------------------------------ Welcome */

/**
 * Welcome to CourtSide: CourtSide's own court. The brand's cream as the surface and the lines painted in its green,
 * as the mark draws its court; the court's grit over paint and all; the month they joined in small capitals under
 * the chevron.
 */
function WelcomeFace({ joinedAt, radius }: { joinedAt: string; radius: number }) {
  const f = WELCOME;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('rw');
  const lines = useMemo(() => (w ? linesPath(w) : ''), [w]);
  const joined = new Date(joinedAt);
  const when = Number.isNaN(joined.getTime()) ? '' : joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <GritDefs id={id} light={f.light} dark={f.dark} gl={0.22} gd={0.035} />
            <DaylightDefs id={id} w={w} h={h} strength={0.7} />
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={f.ground} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}day)`} />
          <Path d={lines} fill={f.line} />
          <Grit id={id} w={w} h={h} />
        </Svg>
      ) : null}
      {when ? <Text style={[styles.stamp, { color: f.muted }]}>JOINED {when}</Text> : null}
      <Rim radius={radius} color={withAlpha(f.ink, 0.16)} />
    </View>
  );
}

/* ------------------------------------------------------------------ Streak */

/** Where the stand's shadow ends: a slanting edge from the top, left of the corner, down to the card's right side. */
const SHADOW_FROM = { top: 140, right: 175 };
/** How soft the shadow's edge is (points either side of it). */
const PENUMBRA = 8;

/**
 * Streak: a red hard court at the end of the day, still out there on day 30. The last sun lies across the corner; the
 * stand's shadow has taken the rest of the court, its edge soft and slanting across the lines, the shade deepening
 * toward the bottom left. The shadow is a deep red glaze over everything, the lines included, so they go dim in it as
 * painted lines do. The stamp sits in the sun.
 */
function StreakFace({ radius }: { radius: number }) {
  const f = STREAK;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('rs');
  const lines = useMemo(() => (w ? linesPath(w) : ''), [w]);
  // The shadow's edge runs from (top, 0) to (w, right); n is its normal toward the sun.
  const ex = w - SHADOW_FROM.top; const ey = SHADOW_FROM.right; const len = Math.hypot(ex, ey);
  const nx = ey / len; const ny = -ex / len;
  const px = SHADOW_FROM.top + ex / 2; const py = ey / 2;
  // The glaze runs along n, from the far bottom left (deepest) to the top right corner (none).
  const far = (0 - px) * nx + (h - py) * ny;
  const near = (w - px) * nx + (0 - py) * ny;
  const span = near - far;
  const edge = -far / span;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
          <Defs>
            <GritDefs id={id} light={f.light} dark={f.dark} gl={0.07} gd={0.18} />
            <LinearGradient
              id={`${id}shade`} gradientUnits="userSpaceOnUse"
              x1={n(px + nx * far)} y1={n(py + ny * far)} x2={n(px + nx * near)} y2={n(py + ny * near)}
            >
              <Stop offset="0" stopColor={f.shade} stopOpacity={0.74} />
              <Stop offset={n(edge - PENUMBRA / span)} stopColor={f.shade} stopOpacity={0.6} />
              <Stop offset={n(edge + PENUMBRA / span)} stopColor={f.shade} stopOpacity={0} />
              <Stop offset="1" stopColor={f.shade} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={f.lit} />
          <Path d={lines} fill={f.line} fillOpacity={0.95} />
          <Grit id={id} w={w} h={h} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}shade)`} />
        </Svg>
      ) : null}
      <Text style={[styles.stamp, { color: f.ink }]}>30-DAY STREAK</Text>
      <Rim radius={radius} color={withAlpha(f.edge, 0.4)} />
    </View>
  );
}

/* ------------------------------------------------------------------ Platinum */

/**
 * Platinum: a brushed plate. Fine strokes run across it; the light falls in soft bands across the brushing, as it
 * does on brushed metal; the corner is engraved (a dark wall on the side away from the light, a bright lip on the
 * other); the CourtSide mark is struck in the tramlines as a hallmark; PLATINUM under the chevron. A band of light
 * crosses the brushing now and then (held to the right of the words when still). No rainbow.
 */
function PlatinumFace({ radius, still }: { radius: number; still: boolean }) {
  const f = PLATINUM;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('rp');
  const c = cornerOf(w);
  const lines = useMemo(() => (w ? linesPath(w) : ''), [w]);
  const sweep = useSharedValue(still ? 0.8 : 0);
  useEffect(() => {
    if (still) {
      cancelAnimation(sweep);
      sweep.value = 0.8;
      return undefined;
    }
    sweep.value = 0;
    sweep.value = withDelay(1500, withRepeat(withSequence(
      withTiming(1, { duration: 3000, easing: Easing.inOut(Easing.quad) }),
      withDelay(5200, withTiming(0, { duration: 0 })),
    ), -1));
    return () => cancelAnimation(sweep);
  }, [sweep, still]);
  const band = 120;
  const sheen = useAnimatedStyle(() => ({ transform: [{ translateX: -band + sweep.value * (w + band) }] }));
  const size = 30;
  const at = crestAt(c, size);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={`${id}bands`} x1={0} y1={0} x2={w} y2={0} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.dim} />
              <Stop offset="0.16" stopColor={f.bright} />
              <Stop offset="0.34" stopColor={f.plate} />
              <Stop offset="0.5" stopColor={f.dim} />
              <Stop offset="0.66" stopColor={f.bright} />
              <Stop offset="0.86" stopColor={f.plate} />
              <Stop offset="1" stopColor={f.deep} />
            </LinearGradient>
            <LinearGradient id={`${id}fall`} x1={0} y1={0} x2={0} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.25} />
              <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.05} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}bands)`} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}fall)`} />
          <Path d={brushing(41, w, h, 230)} stroke={f.lip} strokeOpacity={0.5} strokeWidth={0.45} fill="none" />
          <Path d={brushing(42, w, h, 200)} stroke={f.grain} strokeOpacity={0.16} strokeWidth={0.4} fill="none" />
          <Engraved lines={lines} c={c} w={w} />
          <MarkShapes x={at.x - 0.6} y={at.y - 0.6} size={size} fill={withAlpha(f.wall, 0.8)} />
          <MarkShapes x={at.x + 0.6} y={at.y + 0.6} size={size} fill={f.lip} />
          <MarkShapes x={at.x} y={at.y} size={size} fill={f.groove} />
        </Svg>
      ) : null}
      {w ? (
        <Reanimated.View style={[{ position: 'absolute', top: 0, left: 0, width: band, height: h }, sheen]}>
          <Svg width={band} height={h}>
            <Defs>
              <LinearGradient id={`${id}sheen`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={f.shine} stopOpacity={0} />
                <Stop offset="0.5" stopColor={f.shine} stopOpacity={0.42} />
                <Stop offset="1" stopColor={f.shine} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={band} height={h} fill={`url(#${id}sheen)`} />
          </Svg>
        </Reanimated.View>
      ) : null}
      <Text style={[styles.stamp, { color: f.muted }]}>PLATINUM</Text>
      <Rim radius={radius} color={withAlpha(f.wall, 0.55)} />
    </View>
  );
}

/** The corner cut into the plate: the groove's floor a shade deeper, its upper wall dark, its lower lip bright. */
function Engraved({ lines, c, w }: { lines: string; c: Corner; w: number }) {
  const f = PLATINUM;
  const hair = 0.7;
  return (
    <>
      <Path d={lines} fill={f.groove} />
      <G fill={f.wall} fillOpacity={0.8}>
        <Rect x={c.side} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.single} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.side} y={c.back - c.base} width={w - c.side + 2} height={hair} />
      </G>
      <G fill={f.lip}>
        <Rect x={c.side + c.line - hair} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.single + c.line - hair} y={-2} width={hair} height={c.back - c.base + 2} />
        <Rect x={c.side} y={c.back - hair} width={w - c.side + 2} height={hair} />
      </G>
    </>
  );
}

const styles = StyleSheet.create({
  // A card's small stamp in spaced capitals, top right under the chevron, inside the court ("30-DAY STREAK", "PLATINUM", "JOINED OCT 2025").
  stamp: { position: 'absolute', right: 16, top: 40, ...font('600'), fontSize: 10, lineHeight: 13, letterSpacing: 1.1 },
});
