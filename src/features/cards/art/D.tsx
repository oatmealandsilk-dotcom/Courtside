import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, FeColorMatrix, Filter, G, Image as SvgImage, Line, LinearGradient, Mask, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BrandMark } from '@/components/BrandMark';
import type { SurfacePreference } from '@/data/types';
import { colors, font, withAlpha } from '@/theme';
import type { ThemeName } from '@/theme/ThemeProvider';
import type { CardTier } from '../tiers';
import { demoCardPhoto, demoCardSurface, type CardPhoto } from './D-photo';
import { ellipse, seeded, useBox, useSvgId } from './kit';
import type { CardArtSet, CardFaceProps, TierLook } from './types';

/*
 * DIRECTION D, "Your photo" (Dec 15, owner: "Cards should have a slight remake in design give me some options, mainly
 * the picture is the issue the format isn't bad"). The picture is the player's own best photo from their posts, the
 * way a real player card is a picture of its player; with no photo yet, a drawing of their court's surface from above.
 * The format (CollectibleCard: every word, size and place) is not touched.
 *
 * One photo, one place, on every card but Base: a window in the card's top right corner, off its top and right edges,
 * from about where the numbers' last column begins to the edge and down to the rating's base. No word is ever over the
 * photo (only the chevron, and a special card's ribbon and label, which sit on it): the words stay on the card's own
 * colour, a calm band, so they read the same whatever the photo is. Along its top the photo deepens into the card, as
 * a photographer darkens a sky, so the chevron keeps some of the card under it.
 *
 * The card says its tier by how the photo is printed. Under Foil it is printed in three of the card's own inks, as a
 * printer pulls a poster (shadows, middle, highlights), so a court in the photo reads in the card's colour, not grey:
 * - Base: no picture, as before (the page's own ground and words, a hairline): a photo is what the first card earns.
 * - Pastel: the court's light ground; the photo light and soft (the court's colour, a pale tint of it, white).
 * - Full colour: the court's full-colour box; the photo bold (the court's deepest shade, its colour, a bright light).
 *   On Melbourne, the one light box, it is printed light like Pastel, so its navy chevron reads.
 * - Foil: the court's deepest colour; the photo in its own colours, a touch deeper, ruled in the court's metal; a metal
 *   frame; a glint that crosses now and then.
 * - Welcome to CourtSide: the brand's cream; the photo light in the brand's greens and cream; a certificate's fine
 *   inner edge; the month they joined on a cream label with the mark.
 * - Streak: fire; the photo printed in it (maroon, flame, amber); "30-DAY STREAK" on a deep red label with a flame.
 * - Platinum: brushed silver-white metal; the photo in its own colours, luminous as a platinum print (its darks lifted),
 *   ruled in silver; a silver frame; "PLATINUM" on a graphite plate. No rainbow.
 *
 * Drawn with react-native-svg only: the photo (an Image, or the surface drawing) once or twice, each through a colour
 * matrix (a phone draws it with Core Image's CIColorMatrix), inside one mask; the glint and the flame move by
 * transform (Reanimated). Colours come from this file's palettes, never the live `colors` (but `look` for Base, as
 * before). The matrices work in linear light, as both a phone (Core Image's working space) and a browser (the
 * filters' default) do.
 */

// ------------------------------------------------------------------------------------------------ colour arithmetic

type Rgb = [number, number, number];
const hexRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const linear = (hex: string): Rgb => hexRgb(hex).map(toLinear) as Rgb;

/**
 * How light a photo's colour reads to the card: far more red than the eye (a photographer's red filter), so skin and
 * clay lift, grass and sky deepen, and a court stands apart from the green around it.
 */
const WEIGH: Rgb = [0.7, 0.24, 0.06];

/**
 * Two inks: the photo's darks in `dark`, its lights in `light`, everything between on the line from one to the other
 * (`gain` stretches the photo's tones along it, `lift` moves them).
 */
function duotone(dark: string, light: string, gain: number, lift: number): number[] {
  const d = linear(dark);
  const l = linear(light);
  const row = (i: number) => [...WEIGH.map((k) => (l[i] - d[i]) * gain * k), 0, d[i] + (l[i] - d[i]) * lift];
  return [...row(0), ...row(1), ...row(2), 0, 0, 0, 1, 0];
}

/**
 * Three inks, as a printer would pull them: the shadows in `dark`, the middle in the card's own `colour` (so a court
 * reads in its colour, not a grey), the highlights in `light`. Two layers, since a colour matrix draws a straight
 * line: the first runs dark to the colour over the photo's darker half; the second lays the light over its lighter
 * part, as strongly as it is light (nothing at `pivot`, all of it at white).
 */
function tritone(dark: string, colour: string, light: string, pivot = 0.42): number[][] {
  const l = linear(light);
  const k = 1 / (1 - pivot);
  const highlights = [0, 0, 0, 0, l[0], 0, 0, 0, 0, l[1], 0, 0, 0, 0, l[2], ...WEIGH.map((w) => w * k), 0, -pivot * k];
  return [duotone(dark, colour, 1 / pivot, -0.02), highlights];
}

/**
 * The photo in its own colours, a touch quieter (s under 1) as a printed card has it, as bright as `light` says, its
 * darkest dark lifted to `lift` (a matte print).
 */
function fullColour(s: number, light = 1, lift = 0): number[] {
  const [r, g, b] = [0.2126, 0.7152, 0.0722];
  const k = light * (1 - lift);
  return [
    k * (r + s * (1 - r)), k * g * (1 - s), k * b * (1 - s), 0, lift,
    k * r * (1 - s), k * (g + s * (1 - g)), k * b * (1 - s), 0, lift,
    k * r * (1 - s), k * g * (1 - s), k * (b + s * (1 - b)), 0, lift,
    0, 0, 0, 1, 0,
  ];
}

// ------------------------------------------------------------------------------------------------ the courts' colours

interface Pastel { fill: string; ink: string; muted: string; dark: string; colour: string; light: string }
interface Full {
  fill: string; ink: string; figure: string; eyebrow: string; muted: string; lines: string;
  /** A box on a dark page keeps the page's 1-point edge, in this colour. */
  border?: string;
  /** Light words on it (a dark box): small marks take the card's ink. */
  filled: boolean;
  pillFill: string; pillInk: string;
  /** The photo's three inks: shadows, middle, highlights. */
  dark: string; colour: string; light: string;
}
interface Foil { fill: string; gold: string; edge: string; shine: string; ink: string; muted: string }
interface CourtD { pastel: Pastel; full: Full; foil: Foil }

/** Dark boxes: light words. */
const darkFull = (fill: string, ink: string, muted: string, inks: [string, string, string], extra: Partial<Full> = {}): Full => ({
  fill, ink, figure: ink, eyebrow: ink, muted, lines: withAlpha(ink, 0.18), filled: true, pillFill: ink, pillInk: fill,
  dark: inks[0], colour: inks[1], light: inks[2], ...extra,
});

const CLUB_GOLD: Foil = { fill: '#1F3B27', gold: '#E8C76F', edge: '#9C7631', shine: '#FFF4D2', ink: '#F3EAD2', muted: '#E0D2AE' };

const COURTS: Record<ThemeName, CourtD> = {
  // Clean: the brand green taken light, the photo soft green; the deeper green box with white words, the photo deep
  // green, green and a pale mint; club green and gold.
  clean: {
    pastel: { fill: '#E3EFE4', ink: '#1E4A2D', muted: '#355840', dark: '#4F8A60', colour: '#BBDDBF', light: '#FAFDF8' },
    full: darkFull('#1C5835', '#FFFFFD', '#C4D6C9', ['#03190C', '#2F8A52', '#E6F7DC'], { eyebrow: '#D3E0D6' }),
    foil: CLUB_GOLD,
  },
  // CourtSide: cream and sage, the photo sage to cream; the green box with cream words (its quiet words a touch fuller
  // than before: 4.8:1 on the green), the photo deep green, sage and cream; club green and gold.
  default: {
    pastel: { fill: '#F4EEDC', ink: '#2B5034', muted: '#4A5642', dark: '#6A8A63', colour: '#D2DDC0', light: '#FFF9EC' },
    full: darkFull('#3F7049', '#FAF8F0', '#E7EADF', ['#0B2414', '#5E9A5F', '#F6EEDA']),
    foil: CLUB_GOLD,
  },
  // Night: mint, the photo soft green to a pale gold light; the dark box with green words, the photo in luminous green;
  // luminous green metal.
  night: {
    pastel: { fill: '#DCECDF', ink: '#163A25', muted: '#2E4D38', dark: '#4A8A60', colour: '#B9DEC3', light: '#FFF9E4' },
    full: darkFull('#15251D', '#6FB583', '#A6B1AC', ['#010603', '#2C8A4E', '#A9F2BF'], { figure: '#6FB383', border: '#2C3832', lines: withAlpha('#EDF1EE', 0.1), filled: false, pillFill: '#6FB483', pillInk: '#0C1710' }),
    foil: { fill: '#0A110D', gold: '#8FE3A8', edge: '#3E8A57', shine: '#E2FFE9', ink: '#E6F4EA', muted: '#BAD7C3' },
  },
  // Melbourne: sky, the photo soft blue to ice; the light blue box with navy words, the photo printed light (blue to
  // ice) so the navy chevron reads on it; chrome on deep navy-blue.
  ao: {
    pastel: { fill: '#D5E8F7', ink: '#0E2F4F', muted: '#23476B', dark: '#4C80B0', colour: '#BCD9F2', light: '#F4FCFF' },
    full: {
      fill: '#6EA8D5', ink: '#0E2F4F', figure: '#0B2A47', eyebrow: '#0E2F4F', muted: '#143858', lines: withAlpha('#0B2A47', 0.16),
      filled: true, pillFill: '#0B2A47', pillInk: '#6EA8D5', dark: '#2C5E8C', colour: '#A3CDEE', light: '#F2FAFF',
    },
    foil: { fill: '#0E2F4F', gold: '#CFE1F3', edge: '#6F8FAE', shine: '#F2F8FF', ink: '#EDF4FB', muted: '#C4D5E6' },
  },
  // Paris: peach, the photo terracotta to apricot; the clay box with cream words, the photo brick, clay and peach;
  // copper on deep clay.
  'roland-garros': {
    pastel: { fill: '#F6DCCB', ink: '#6A2611', muted: '#74361F', dark: '#B5603C', colour: '#F0C0A2', light: '#FFF5EA' },
    full: darkFull('#A44627', '#FAF8EF', '#F6EFE6', ['#2A0B03', '#C9592F', '#FFE2C6'], { figure: '#FAF8F1' }),
    foil: { fill: '#4E1A0C', gold: '#F0B595', edge: '#A35A3A', shine: '#FFE8DA', ink: '#FAE9DE', muted: '#ECCBB7' },
  },
  // London: pale grass, the photo soft green to a lilac white (the touch of purple, Oct 25); the green box with cream
  // words, the photo deep green, grass and lilac; lilac metal on aubergine.
  wimbledon: {
    pastel: { fill: '#E0EDDA', ink: '#1F4424', muted: '#3A5A3C', dark: '#568C55', colour: '#C3DDBD', light: '#F9F4FE' },
    full: darkFull('#326F37', '#FAF8EF', '#F0F1E7', ['#0B2410', '#3F8E45', '#E6DCF6'], { figure: '#FAF8F1' }),
    foil: { fill: '#2C1736', gold: '#D9C8F2', edge: '#8A72B0', shine: '#F6F0FF', ink: '#F3ECF9', muted: '#D5C8E5' },
  },
  // New York: ice blue, the photo soft blue to butter; the navy box with yellow numbers, the photo navy, blue and the
  // shirt's yellow; gold on deep navy.
  'us-open': {
    pastel: { fill: '#DCE3F0', ink: '#172A4B', muted: '#2E4166', dark: '#4F6FA8', colour: '#C3D0EA', light: '#FFF8D6' },
    full: darkFull('#22497B', '#F5D45F', '#CBD8E6', ['#061230', '#2D5C9E', '#F5D460'], { figure: '#F5D461', border: '#32557A', lines: withAlpha('#E9F0F8', 0.12), filled: false, pillFill: '#F5D460', pillInk: '#1B1A0A' }),
    foil: { fill: '#13233F', gold: '#E8C76F', edge: '#9C7631', shine: '#FFF4D2', ink: '#F3EAD2', muted: '#E0D2AE' },
  },
};

/** Welcome to CourtSide: the brand's cream and green on every court (words 6:1 or more on the cream), the photo light in its greens. */
const WELCOME = { fill: '#F6F1E3', ink: '#2F5A39', muted: '#4C5643', dark: '#4E7F57', colour: '#C3D6B8', light: '#FFFCF2' };

/** Fire: orange top left to deep red bottom right; the photo printed maroon, flame and amber. Words 4.7:1 or more on every colour of it. */
const STREAK = {
  fill: '#A42A12', from: '#B9450E', to: '#7E1513', ink: '#FFF8EE', muted: '#FFEEDD', figure: '#FFF4D6',
  dark: '#4A0704', colour: '#D43C12', light: '#FFD27A', edge: '#FFB25C', heat: '#E2681A',   plate: '#5E0E0B', flameCore: '#FFE9A8', flameMid: '#FFB347', flameOuter: '#FF7A2A',
};

/** Brushed silver-white metal, bands of light, a fine grain; the photo in full colour ruled in silver; a graphite plate. No rainbow. */
const PLATINUM = {
  fill: '#E7E9ED', light: '#F8F9FB', mid: '#D8DBE0', dark: '#C3C7CE', ink: '#1E2228', muted: '#3F454E', figure: '#16191F',
  grain: '#8F959E', edgeLight: '#FFFFFF', edgeDark: '#9097A1', shine: '#FFFFFF', plate: '#2A2F36', plateInk: '#E9ECF0',
};

// ------------------------------------------------------------------------------------------------ the words' colours

function look(tier: CardTier, theme: ThemeName): TierLook {
  const c = COURTS[theme] ?? COURTS.clean;
  const base = { wash: 'none' as const, rim: null, zones: [0.22, 0.36, 0.52, 0.74, 1].map((a) => withAlpha('#000000', a)) };
  switch (tier) {
    case 'base':
      // The page's own ground and words; its only edge a hairline in the page's line colour (as before).
      return {
        ...base, dark: false, filled: false, fill: 'transparent', border: colors.border,
        figure: colors.text, ink: colors.text, eyebrow: colors.textMuted, muted: colors.textMuted, faint: colors.textFaint,
        pillFill: colors.brand, pillInk: colors.brandInk, lines: colors.border, edge: StyleSheet.hairlineWidth,
      };
    case 'pastel': {
      const p = c.pastel;
      return {
        ...base, dark: false, filled: true, fill: p.fill, border: 'transparent', rim: withAlpha(p.ink, 0.12),
        figure: p.ink, ink: p.ink, eyebrow: p.ink, muted: p.muted, faint: p.muted, pillFill: p.ink, pillInk: p.fill,
        lines: withAlpha(p.ink, 0.16), edge: 0,
      };
    }
    case 'full': {
      const f = c.full;
      return {
        ...base, dark: !!f.border, filled: f.filled, fill: f.fill, border: f.border ?? 'transparent',
        figure: f.figure, ink: f.ink, eyebrow: f.eyebrow, muted: f.muted, faint: f.muted, pillFill: f.pillFill, pillInk: f.pillInk,
        lines: f.lines, edge: f.border ? 1 : 0,
      };
    }
    case 'welcome':
      return {
        ...base, dark: false, filled: false, fill: WELCOME.fill, border: withAlpha(WELCOME.ink, 0.34),
        figure: WELCOME.ink, ink: WELCOME.ink, eyebrow: WELCOME.ink, muted: WELCOME.muted, faint: WELCOME.muted,
        pillFill: WELCOME.ink, pillInk: WELCOME.fill, lines: withAlpha(WELCOME.ink, 0.2), edge: 1,
      };
    case 'streak':
      return {
        ...base, dark: false, filled: true, fill: STREAK.fill, border: 'transparent',
        figure: STREAK.figure, ink: STREAK.ink, eyebrow: STREAK.figure, muted: STREAK.muted, faint: STREAK.muted,
        pillFill: STREAK.ink, pillInk: STREAK.fill, lines: withAlpha(STREAK.ink, 0.36), edge: 0,
      };
    case 'platinum':
      return {
        ...base, dark: false, filled: true, fill: PLATINUM.fill, border: 'transparent',
        figure: PLATINUM.figure, ink: PLATINUM.ink, eyebrow: PLATINUM.figure, muted: PLATINUM.muted, faint: PLATINUM.muted,
        pillFill: PLATINUM.ink, pillInk: PLATINUM.fill, lines: withAlpha(PLATINUM.ink, 0.22), edge: 0,
      };
    case 'foil':
    default: {
      const f = c.foil;
      return {
        ...base, dark: false, filled: true, fill: f.fill, border: 'transparent',
        figure: f.gold, ink: f.ink, eyebrow: f.gold, muted: f.muted, faint: f.muted,
        pillFill: f.gold, pillInk: f.fill, lines: withAlpha(f.gold, 0.34), edge: 0,
      };
    }
  }
}

// ------------------------------------------------------------------------------------------------ how each card prints the photo

interface Print {
  /** The photo's inks, laid one over the other: its own colours (one), or three inks (two layers, see tritone). */
  inks: number[][];
  /** A metal rule along the window's inner edges (the higher cards'). */
  rule?: [number, string][];
}

function printFor(tier: CardTier, theme: ThemeName): Print {
  const c = COURTS[theme] ?? COURTS.clean;
  switch (tier) {
    case 'pastel': return { inks: tritone(c.pastel.dark, c.pastel.colour, c.pastel.light) };
    case 'full': return { inks: tritone(c.full.dark, c.full.colour, c.full.light) };
    case 'welcome': return { inks: tritone(WELCOME.dark, WELCOME.colour, WELCOME.light) };
    case 'streak': return { inks: tritone(STREAK.dark, STREAK.colour, STREAK.light) };
    case 'platinum': return { inks: [fullColour(0.86, 1, 0.1)], rule: [[0, PLATINUM.edgeDark], [0.5, PLATINUM.edgeLight], [1, PLATINUM.edgeDark]] };
    case 'foil':
    default: return { inks: [fullColour(0.92, 0.85)], rule: [[0, c.foil.edge], [0.45, c.foil.gold], [0.7, c.foil.shine], [1, c.foil.gold]] };
  }
}

// ------------------------------------------------------------------------------------------------ the face

/** A collected card's picture, laid under its words. */
function Face({ tier, theme, joinedAt, radius, still, photo, surface }: CardFaceProps & { photo?: CardPhoto | null; surface?: SurfacePreference }) {
  // Base is no card at all: a photo is what the first card earns.
  if (tier === 'base') return null;
  return (
    <PhotoFace
      tier={tier} theme={theme} joinedAt={joinedAt} radius={radius} still={still}
      photo={photo === undefined ? demoCardPhoto() : photo} surface={surface ?? demoCardSurface() ?? 'hard'}
    />
  );
}

export const ART: CardArtSet = {
  id: 'D',
  idea: 'D: your photo. Your best photo is the card\'s picture, printed in the card\'s own inks, then in full colour ruled in metal on the top cards; the words stay on the card\'s colour',
  look,
  Face,
};

function PhotoFace({ tier, theme, joinedAt, radius, still, photo, surface }: { tier: CardTier; theme: ThemeName; joinedAt: string; radius: number; still: boolean; photo: CardPhoto | null; surface: SurfacePreference }) {
  const [{ w, h }, onLayout] = useBox();
  const c = COURTS[theme] ?? COURTS.clean;
  const print = useMemo(() => printFor(tier, theme), [tier, theme]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w && tier === 'streak' ? <FireGround w={w} h={h} /> : null}
      {w && tier === 'platinum' ? <MetalGround w={w} h={h} /> : null}
      {w ? <PhotoLayers w={w} h={h} print={print} photo={photo} surface={surface} /> : null}
      {tier === 'foil' && w ? <Shine w={w} h={h} color={c.foil.shine} strength={0.16} rest={0.7} still={still} /> : null}
      {tier === 'platinum' && w ? <Shine w={w} h={h} color={PLATINUM.shine} strength={0.34} rest={null} still={still} /> : null}
      {tier === 'foil' && w ? (
        <Edge w={w} h={h} radius={radius} width={2.5} stops={[[0, c.foil.shine], [0.22, c.foil.gold], [0.48, c.foil.edge], [0.7, c.foil.shine], [1, c.foil.edge]]} inner={withAlpha(c.foil.gold, 0.32)} />
      ) : null}
      {tier === 'platinum' && w ? (
        <Edge w={w} h={h} radius={radius} width={2.5} stops={[[0, PLATINUM.edgeLight], [0.28, PLATINUM.edgeDark], [0.52, PLATINUM.edgeLight], [0.8, PLATINUM.edgeDark], [1, PLATINUM.edgeLight]]} inner={withAlpha(PLATINUM.edgeDark, 0.5)} />
      ) : null}
      {tier === 'streak' && w ? (
        <Edge w={w} h={h} radius={radius} width={1.5} stops={[[0, STREAK.edge, 0.95], [0.5, STREAK.heat, 0.6], [1, STREAK.edge, 0.45]]} inner={withAlpha(STREAK.ink, 0.16)} />
      ) : null}
      {tier === 'pastel' ? <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(c.pastel.ink, 0.12) }]} /> : null}
      {tier === 'welcome' ? <View style={[styles.inner, { borderRadius: Math.max(0, radius - 4), borderColor: withAlpha(WELCOME.ink, 0.22) }]} /> : null}
      {tier === 'welcome' ? (
        <Label text={joinedLine(joinedAt)} fill={WELCOME.fill} ink={WELCOME.ink} edge={withAlpha(WELCOME.ink, 0.28)}>
          <BrandMark size={11} color={WELCOME.ink} />
        </Label>
      ) : null}
      {tier === 'streak' ? <Label text="30-DAY STREAK" fill={STREAK.plate} ink={STREAK.ink} edge={withAlpha(STREAK.edge, 0.45)}><Flame still={still} /></Label> : null}
      {tier === 'platinum' ? <Label text="PLATINUM" fill={PLATINUM.plate} ink={PLATINUM.plateInk} edge={withAlpha(PLATINUM.edgeLight, 0.55)} /> : null}
    </View>
  );
}

/** "JOINED OCT 2025": the month they joined, in small capitals. */
function joinedLine(joinedAt: string) {
  const joined = new Date(joinedAt);
  return Number.isNaN(joined.getTime()) ? 'WELCOME' : `JOINED ${joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase()}`;
}

// ------------------------------------------------------------------------------------------------ the photo

/*
 * The window, in the card's own points (the words never move, so neither does it): from about where the numbers'
 * last column begins (55% across: 202 of 370) to the right edge, from the top edge down to WIN_FOOT, level with the
 * rating's base and above "... · Hard court" (91). Its inner corner is rounded like the card's. Along the top the
 * photo deepens into the card (HEAD of its strength at the edge, whole by HEAD_TO), as a photographer darkens a sky,
 * so the chevron keeps some of the card's own colour under it.
 */
const winLeft = (w: number) => Math.round(w * 0.546);
const WIN_FOOT = 84;
const WIN_CORNER = 10;
const HEAD = 0.45;
const HEAD_TO = 40;
/** The photo covers the window and runs a little past it (past the card's edges, and under the rule). */
const BLEED = 18;
const REACH = 4;

/** The photo's place: covering the window, its focus brought as near the window's middle as that allows. */
function coverBox(photo: CardPhoto | null, w: number) {
  const left = winLeft(w);
  const region = { x: left - REACH, y: -BLEED, w: w - left + REACH + BLEED, h: WIN_FOOT + REACH + BLEED };
  const aspect = photo?.aspect ?? region.w / region.h;
  const focus = photo?.focus ?? { x: 0.5, y: 0.5 };
  const tall = Math.max(region.w / aspect, region.h);
  const box = { w: tall * aspect, h: tall };
  const anchor = { x: (left + w) / 2, y: WIN_FOOT / 2 + 4 };
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    region,
    anchor,
    x: clamp(anchor.x - focus.x * box.w, region.x + region.w - box.w, region.x),
    y: clamp(anchor.y - focus.y * box.h, region.y + region.h - box.h, region.y),
    w: box.w,
    h: box.h,
  };
}

/** The window's outline: off the top and right edges, a rounded inner corner bottom left. */
function windowPath(w: number) {
  const x = winLeft(w);
  const y = WIN_FOOT;
  const r = WIN_CORNER;
  return `M${x} -2 L${x} ${y - r} Q${x} ${y} ${x + r} ${y} L${w + 2} ${y} L${w + 2} -2 Z`;
}

function PhotoLayers({ w, h, print, photo, surface }: { w: number; h: number; print: Print; photo: CardPhoto | null; surface: SurfacePreference }) {
  // Colours and sizes in the ids: a phone keeps a gradient or filter by its id and would not redraw one that changed.
  const key = `${print.inks.map((m) => m.slice(0, 5).map((v) => Math.round(v * 1000)).join('')).join('')}${Math.round(w)}`.replace(/-/g, 'm');
  const id = `${useSvgId('photo')}${key}`;
  const box = coverBox(photo, w);
  const left = winLeft(w);
  const picture = photo
    ? <SvgImage href={photo.uri} x={box.x} y={box.y} width={box.w} height={box.h} preserveAspectRatio="none" />
    : <SurfaceArt surface={surface} x={box.region.x} y={box.region.y} w={box.region.w} h={box.region.h} anchor={box.anchor} />;
  const region = { x: -BLEED * 2, y: -BLEED * 2, width: w + BLEED * 4, height: h + BLEED * 4 };
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        {print.inks.map((matrix, i) => (
          <Filter key={i} id={`${id}ink${i}`} filterUnits="userSpaceOnUse" {...region}>
            <FeColorMatrix type="matrix" values={matrix} />
          </Filter>
        ))}
        <LinearGradient id={`${id}head`} x1={0} y1={0} x2={0} y2={HEAD_TO} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={HEAD} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={1} />
        </LinearGradient>
        <Mask id={`${id}window`} maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
          <Path d={windowPath(w)} fill={`url(#${id}head)`} />
        </Mask>
        {print.rule ? (
          <LinearGradient id={`${id}rule`} x1={left} y1={0} x2={w} y2={WIN_FOOT} gradientUnits="userSpaceOnUse">
            {print.rule.map(([offset, color], i) => <Stop key={i} offset={offset} stopColor={color} />)}
          </LinearGradient>
        ) : null}
      </Defs>
      <G mask={`url(#${id}window)`}>
        {print.inks.map((_, i) => <G key={i} filter={`url(#${id}ink${i})`}>{picture}</G>)}
      </G>
      {print.rule ? <Path d={`M${left} -2 L${left} ${WIN_FOOT - WIN_CORNER} Q${left} ${WIN_FOOT} ${left + WIN_CORNER} ${WIN_FOOT} L${w + 2} ${WIN_FOOT}`} fill="none" stroke={`url(#${id}rule)`} strokeWidth={1.25} /> : null}
    </Svg>
  );
}

/*
 * The card's picture with no photo: their court's surface from above, as a photo from the stands' roof would have it,
 * in its natural colours (a hard court's blue in its green surround, clay, mown grass, an indoor court), the whole
 * court about filling the window, leaning a little. Printed like a photo, so it takes each card's inks or its full
 * colour.
 */
// Each court lighter than what is around it (in the red-weighted light the inks read), so it stands out in every print.
const SURFACES: Record<SurfacePreference, { around: string; court: string; lines: string; stripe?: string }> = {
  hard: { around: '#2F5A3B', court: '#4A86BA', lines: '#F4F6F2' },
  clay: { around: '#7E4128', court: '#D07A4E', lines: '#F7EFE6', stripe: '#C97247' },
  grass: { around: '#3A6A36', court: '#5FA055', lines: '#F6F7F0', stripe: '#6CB060' },
  indoor: { around: '#2C3A46', court: '#4E8E79', lines: '#F2F4F2' },
};

function SurfaceArt({ surface, x, y, w, h, anchor }: { surface: SurfacePreference; x: number; y: number; w: number; h: number; anchor: { x: number; y: number } }) {
  const s = SURFACES[surface] ?? SURFACES.hard;
  // 7.6 points a metre: the whole court about fills the window, the net (across) at its middle, its ends just cut.
  const m = 7.6;
  const half = 23.77 / 2;
  const wide = 10.97 / 2;
  const single = 8.23 / 2;
  const service = 6.4;
  const stripes = s.stripe ? Array.from({ length: 16 }, (_, i) => i) : [];
  return (
    <G>
      <Rect x={x} y={y} width={w} height={h} fill={s.around} />
      <G transform={`rotate(-12 ${anchor.x} ${anchor.y}) translate(${anchor.x} ${anchor.y})`}>
        <Rect x={-half * m} y={-wide * m} width={half * 2 * m} height={wide * 2 * m} fill={s.court} />
        {stripes.map((i) => (i % 2 ? <Rect key={i} x={(-half + i * 1.5) * m} y={-wide * m} width={1.5 * m} height={wide * 2 * m} fill={s.stripe} fillOpacity={0.55} /> : null))}
        <G stroke={s.lines} strokeWidth={1.25} fill="none">
          <Rect x={-half * m} y={-wide * m} width={half * 2 * m} height={wide * 2 * m} />
          <Line x1={-half * m} y1={-single * m} x2={half * m} y2={-single * m} />
          <Line x1={-half * m} y1={single * m} x2={half * m} y2={single * m} />
          <Line x1={-service * m} y1={-single * m} x2={-service * m} y2={single * m} />
          <Line x1={service * m} y1={-single * m} x2={service * m} y2={single * m} />
          <Line x1={-service * m} y1={0} x2={service * m} y2={0} />
        </G>
        {/* The net: its shadow on the court, the net itself and its white tape, a post at each end. */}
        <Rect x={-0.1 * m} y={-(wide + 0.9) * m} width={0.9 * m} height={(wide + 0.9) * 2 * m} fill="#0E1A14" fillOpacity={0.28} />
        <Rect x={-0.12 * m} y={-(wide + 0.9) * m} width={0.24 * m} height={(wide + 0.9) * 2 * m} fill="#1B2622" />
        <Rect x={-0.05 * m} y={-(wide + 0.9) * m} width={0.1 * m} height={(wide + 0.9) * 2 * m} fill={s.lines} />
        <Circle cx={0} cy={-(wide + 0.95) * m} r={0.16 * m} fill="#1B2622" />
        <Circle cx={0} cy={(wide + 0.95) * m} r={0.16 * m} fill="#1B2622" />
      </G>
    </G>
  );
}

// ------------------------------------------------------------------------------------------------ the specials' grounds and marks

/** Fire: orange top left to deep red bottom right (the Streak card's ground, under its photo). */
function FireGround({ w, h }: { w: number; h: number }) {
  const id = useSvgId('fire');
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}g`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={STREAK.from} />
          <Stop offset="0.5" stopColor={STREAK.fill} />
          <Stop offset="1" stopColor={STREAK.to} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g)`} />
    </Svg>
  );
}

/** A small flame in the Streak card's label, flickering (held still for pictures). */
function Flame({ still }: { still: boolean }) {
  const id = useSvgId('flame');
  const flicker = useSharedValue(0);
  useEffect(() => {
    if (still) {
      cancelAnimation(flicker);
      flicker.value = 0;
      return undefined;
    }
    flicker.value = withRepeat(withSequence(
      withTiming(1, { duration: 420, easing: Easing.inOut(Easing.quad) }),
      withTiming(0.35, { duration: 300, easing: Easing.inOut(Easing.quad) }),
      withTiming(0.8, { duration: 360, easing: Easing.inOut(Easing.quad) }),
      withTiming(0, { duration: 520, easing: Easing.inOut(Easing.quad) }),
    ), -1);
    return () => cancelAnimation(flicker);
  }, [flicker, still]);
  const flame = useAnimatedStyle(() => ({ transform: [{ translateY: -flicker.value * 0.6 }, { scaleY: 1 + flicker.value * 0.08 }] }));
  return (
    <Reanimated.View style={[styles.mark, flame]}>
      <Svg width={9} height={12} viewBox="0 0 40 52">
        <Defs>
          <LinearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={STREAK.flameOuter} />
            <Stop offset="1" stopColor={STREAK.flameMid} />
          </LinearGradient>
        </Defs>
        <Path d="M20 2C24 12 36 18 36 32C36 44 28 51 20 51C12 51 4 44 4 33C4 25 9 20 12 15C13 22 16 25 19 25C17 17 17 9 20 2Z" fill={`url(#${id}o)`} />
        <Path d="M20 24C23 30 29 33 29 40C29 46 25 50 20 50C15 50 11 46 11 41C11 36 15 33 17 30C18 34 20 35 21 35C20 31 19 27 20 24Z" fill={STREAK.flameCore} />
      </Svg>
    </Reanimated.View>
  );
}

/**
 * Platinum's ground: brushed silver-white metal, bands of light the way a polished bar throws them back, a glint top
 * right, a fine grain running across (fewer and finer strokes than before, so it reads as metal, not as scratches).
 */
function MetalGround({ w, h }: { w: number; h: number }) {
  const f = PLATINUM;
  const id = useSvgId('metal');
  const brush = useMemo(() => {
    const r = seeded(23);
    return Array.from({ length: 160 }, () => ({ y: r(), x: r() * 1.1 - 0.2, len: 0.2 + r() * 0.6, width: 0.25 + r() * 0.3, light: r() > 0.45, alpha: 0.05 + r() * 0.09 }));
  }, []);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}bands`} x1="0" y1="0" x2={w * 0.35} y2={h} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={f.light} />
          <Stop offset="0.3" stopColor={f.mid} />
          <Stop offset="0.52" stopColor={f.light} />
          <Stop offset="0.78" stopColor={f.fill} />
          <Stop offset="1" stopColor={f.dark} />
        </LinearGradient>
        <RadialGradient id={`${id}glint`} {...ellipse(w * 0.3, h * 0.2, w * 0.42, h * 0.62)} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={f.shine} stopOpacity={0.5} />
          <Stop offset="1" stopColor={f.shine} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}bands)`} />
      <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}glint)`} />
      {brush.map((b, i) => <Line key={i} x1={b.x * w} y1={b.y * h} x2={(b.x + b.len) * w} y2={b.y * h} stroke={b.light ? f.shine : f.grain} strokeOpacity={b.light ? b.alpha * 1.4 : b.alpha * 0.45} strokeWidth={b.width} />)}
    </Svg>
  );
}

/**
 * A special card's small capitals on a label of their own, in the photo's bottom right corner ("JOINED OCT 2025",
 * "30-DAY STREAK", "PLATINUM"), with the card's small mark before them; the label makes them read on any photo.
 */
function Label({ text, fill, ink, edge, children }: { text: string; fill: string; ink: string; edge?: string; children?: React.ReactNode }) {
  return (
    <View style={[styles.label, { backgroundColor: fill, borderColor: edge ?? 'transparent' }]}>
      {children}
      <Text style={[styles.labelText, { color: ink }]}>{text}</Text>
    </View>
  );
}

/** A soft band of light that crosses the card now and then (held where it rests for pictures, or out of sight when `rest` is null). */
function Shine({ w, h, color, strength, rest, still }: { w: number; h: number; color: string; strength: number; rest: number | null; still: boolean }) {
  const id = useSvgId('shine');
  const sweep = useSharedValue(rest ?? 0);
  useEffect(() => {
    if (still) {
      cancelAnimation(sweep);
      sweep.value = rest ?? 0;
      return undefined;
    }
    sweep.value = withDelay(1200, withRepeat(withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.quad) }),
      withDelay(4400, withTiming(1, { duration: 0 })),
    ), -1));
    return () => cancelAnimation(sweep);
  }, [sweep, still, rest]);
  const band = 84;
  const travel = w + band * 2.2;
  // A sibling over the face (never a parent of glass), so fading it is safe; with no resting place it is out of sight
  // between sweeps.
  const shine = useAnimatedStyle(() => ({
    opacity: rest === null && (sweep.value <= 0 || sweep.value >= 1) ? 0 : 1,
    transform: [{ translateX: -band * 1.6 + sweep.value * travel }, { rotate: '20deg' }],
  }));
  return (
    <Reanimated.View style={[styles.sheen, { width: band, height: h * 2.4, top: -h * 0.7 }, shine]}>
      <Svg width={band} height={h * 2.4}>
        <Defs>
          <LinearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset="0.36" stopColor={color} stopOpacity={strength * 0.22} />
            <Stop offset="0.5" stopColor={color} stopOpacity={strength} />
            <Stop offset="0.6" stopColor={color} stopOpacity={strength * 0.3} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={band} height={h * 2.4} fill={`url(#${id}s)`} />
      </Svg>
    </Reanimated.View>
  );
}

/** A card's frame: its edge in a gradient running corner to corner (a metal catching the light), and a fine line just inside it. */
function Edge({ w, h, stops, width = 2, inner, radius }: { w: number; h: number; stops: [number, string, number?][]; width?: number; inner?: string; radius: number }) {
  const id = useSvgId('edge');
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}e`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
          {stops.map(([offset, color, opacity], i) => <Stop key={i} offset={offset} stopColor={color} stopOpacity={opacity ?? 1} />)}
        </LinearGradient>
      </Defs>
      <Rect x={width / 2} y={width / 2} width={w - width} height={h - width} rx={radius - width / 2} ry={radius - width / 2} fill="none" stroke={`url(#${id}e)`} strokeWidth={width} />
      {inner ? <Rect x={5} y={5} width={w - 10} height={h - 10} rx={Math.max(0, radius - 4.5)} ry={Math.max(0, radius - 4.5)} fill="none" stroke={inner} strokeWidth={0.75} /> : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  // In the window's bottom right corner, the words right-aligned with the card's (16 in), clear of the window's foot.
  label: { position: 'absolute', right: 10, top: WIN_FOOT - 26, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth },
  labelText: { ...font('600'), fontSize: 10, lineHeight: 13, letterSpacing: 1.1 },
  // A certificate's fine second edge just inside the first (the Welcome card's).
  inner: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 0.75 },
  sheen: { position: 'absolute', left: 0 },
  mark: { width: 9, height: 12, marginTop: -1 },
});
