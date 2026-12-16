import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Line, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';

import { cardLook, type CardLook } from '@/components/session/SessionCard';
import { mixHex } from '@/features/activity/zones';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, withAlpha } from '@/theme';
import type { ThemeName } from '@/theme/ThemeProvider';
import type { CardTier } from '../tiers';
import { seeded, useBox, useSvgId } from './kit';
import type { CardArtSet, CardFaceProps, TierLook } from './types';

/*
 * DIRECTION C, "Finishes" (Dec 15, owner: "Cards should have a slight remake in design give me some options, mainly
 * the picture is the issue the format isn't bad"). The picture is no longer a drawing laid on the card (no flame, no
 * court in lines, no glows in the corners): each card is a material, the way a premium card is, and the material gets
 * more precious as the card does. The format (CollectibleCard) is untouched: the same words, sizes and places.
 *
 * One family: every card is lit the same way (from the top left), has an edge that says what it is made of, and
 * wears the CourtSide mark in the same place (the empty top right), pressed into it in that card's own finish.
 * - `base`: the page itself, as today; the mark only blind-pressed into it, so it reads as a card waiting to be finished.
 * - `pastel` (4 days): matte enamel in the court's colours taken light; the mark raised in the same enamel.
 * - `full` (8 days): gloss enamel in the court's full colour (the box everyone knows); the mark pressed into it.
 * - `foil` (16 days): deep lacquer in the court's darkest colour, with the court's metal (gold, Night's green,
 *   Melbourne's chrome, Paris's copper, London's lilac, New York's gold on navy) on the edge, the stamped mark, the
 *   numbers and the rules.
 * The specials, the same on every court:
 * - `welcome`: cream cotton paper, a printer's double rule, the mark and its ring raised like a seal, the month they
 *   joined set in small capitals.
 * - `streak`: fired enamel, ember red over a sunray cut, a gold wire edge, the mark outlined in gold wire.
 * - `platinum`: solid brushed platinum (silver-white, no rainbow): a fine grain, broad bands of light, a polished
 *   chamfer and the mark engraved and polished.
 * Movement: one soft sheen crosses the metal cards (Foil, Streak, Platinum) once, as the card appears; nothing loops.
 * `still` leaves it out.
 *
 * Every colour a face draws comes from here or from its props (look), never from the live `colors` (the gallery draws
 * the other courts inside a ThemeScope). `look` may read `colors`: Base takes the page's inks and ground from it.
 */

// ---------------------------------------------------------------------------------------------------- colours

interface Metal { hi: string; light: string; mid: string; dark: string; deep: string }

const GOLD: Metal = { hi: '#FFF4D6', light: '#EED190', mid: '#CFA85A', dark: '#93702F', deep: '#5E461B' };
const NIGHT_GREEN: Metal = { hi: '#CDF3D9', light: '#82CC9B', mid: '#4A9668', dark: '#204F34', deep: '#10291B' };
const CHROME: Metal = { hi: '#FFFFFF', light: '#E2EBF4', mid: '#AFC2D4', dark: '#6E869E', deep: '#3F546B' };
const COPPER: Metal = { hi: '#FFE9DB', light: '#F3BC9C', mid: '#CC8461', dark: '#8F4B2E', deep: '#5B2A17' };
const LILAC: Metal = { hi: '#FCF8FF', light: '#DFCFF5', mid: '#B7A0DA', dark: '#7F67A6', deep: '#4F3D6E' };

/** Pastel: matte enamel, the court's colours taken light; words in the court's deep tone (6:1 or more). */
const PASTEL: Record<ThemeName, { fill: string; ink: string; muted: string }> = {
  default: { fill: '#E6EBDA', ink: '#2B5034', muted: '#4A5642' },
  clean: { fill: '#E3EFE4', ink: '#1E4A2D', muted: '#355840' },
  night: { fill: '#DCECDF', ink: '#163A25', muted: '#2E4D38' },
  ao: { fill: '#D5E8F7', ink: '#0E2F4F', muted: '#23476B' },
  'roland-garros': { fill: '#F6DCCB', ink: '#6A2611', muted: '#74361F' },
  wimbledon: { fill: '#E0EDDA', ink: '#1F4424', muted: '#3A5A3C' },
  'us-open': { fill: '#DCE3F0', ink: '#172A4B', muted: '#2E4166' },
};

/** Foil: lacquer in the court's darkest colour (lit top left, deepest bottom right) and the court's metal. */
interface FoilArt { top: string; fill: string; deep: string; metal: Metal; figure: string; ink: string; muted: string }

const CLUB_FOIL = { top: '#22442C', fill: '#1A3623', deep: '#112619', metal: GOLD, figure: '#E5C377', ink: '#F5EEDB', muted: '#DCD0B2' };

const FOIL: Record<ThemeName, FoilArt> = {
  default: CLUB_FOIL,
  clean: CLUB_FOIL,
  night: { top: '#131D17', fill: '#0B120E', deep: '#060907', metal: NIGHT_GREEN, figure: '#9BE6B3', ink: '#E8F4EC', muted: '#B4D2BE' },
  ao: { top: '#16395B', fill: '#0F2E4C', deep: '#0A2038', metal: CHROME, figure: '#D6E5F3', ink: '#EEF4FB', muted: '#BED0E2' },
  'roland-garros': { top: '#5A2010', fill: '#4A190C', deep: '#330E06', metal: COPPER, figure: '#F3BE9F', ink: '#FBEBE1', muted: '#E9C8B5' },
  wimbledon: { top: '#361F43', fill: '#2B1735', deep: '#1C0E24', metal: LILAC, figure: '#DECDF4', ink: '#F4EEFA', muted: '#D3C6E4' },
  'us-open': { top: '#1B3052', fill: '#13233F', deep: '#0C172B', metal: GOLD, figure: '#E5C377', ink: '#F5EEDB', muted: '#D8D2C0' },
};

/** Welcome: cream cotton paper and the brand's green ink (6.5:1 or more). */
const WELCOME = { top: '#FAF6EC', fill: '#F6F1E4', deep: '#F0E9D8', ink: '#2F5A39', muted: '#4C5643' };

/** Streak: fired enamel, ember red, lit top left; the words warm white (5:1 or more), the gold wire and stamp. */
const STREAK = {
  top: '#A3360F', fill: '#902A11', deep: '#6E1710', ray: '#FFB98A', cut: '#3D0804', cell: '#7E1D10',
  ink: '#FFF7EC', figure: '#FFF3E0', muted: '#FFE9D6', stamp: '#FFDDA0',
  gold: { hi: '#FFF2CC', light: '#F6D48E', mid: '#D9AE5E', dark: '#9A7130', deep: '#664716' } as Metal,
};

/** Platinum: silver-white metal, bands of light, graphite words (5.4:1 or more on the darkest band). */
const PLATINUM = {
  hi: '#F9FAFB', band: '#ECEEF1', low: '#DADEE3', deep: '#D0D5DB', grain: '#5B6370', chamferLit: '#FFFFFF', chamferDark: '#8A929C',
  polishDark: '#6F7782', polishMid: '#AEB5BE', ink: '#1C2026', figure: '#15181D', muted: '#3E444C', stamp: '#4B525C',
};

// ---------------------------------------------------------------------------------------------------- the words' colours

/** A #RRGGBB colour's relative luminance (0 black, 1 white). */
function luminance(hex: string) {
  const h = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return 1;
  const lin = (i: number) => {
    const u = parseInt(h.slice(i, i + 2), 16) / 255;
    return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
}

function words(court: CardLook, p: {
  fill: string; ink: string; figure: string; eyebrow: string; muted: string; lines: string; filled: boolean;
  pillFill?: string; pillInk?: string; border?: string; edge?: number; tint?: string;
}): TierLook {
  return {
    ...court, dark: false, wash: 'none', rim: null, fill: p.fill, ink: p.ink, figure: p.figure, eyebrow: p.eyebrow, muted: p.muted,
    faint: p.muted, lines: p.lines, filled: p.filled, pillFill: p.pillFill ?? p.ink, pillInk: p.pillInk ?? p.fill,
    border: p.border ?? 'transparent', edge: p.edge ?? 0, ...(p.tint ? { tint: p.tint } : {}),
  };
}

function look(tier: CardTier, theme: ThemeName): TierLook {
  const court = cardLook(theme);
  switch (tier) {
    case 'base':
      // The page's own ground and words, its edge a hairline in the page's line colour (today's Base). `tint` carries
      // the page's ground to the face, for the mark pressed into it.
      return words(court, {
        fill: 'transparent', ink: colors.text, figure: colors.text, eyebrow: colors.textMuted, muted: colors.textMuted, lines: colors.border,
        filled: false, pillFill: colors.brand, pillInk: colors.brandInk, border: colors.border, edge: StyleSheet.hairlineWidth, tint: colors.bg,
      });
    case 'pastel': {
      const p = PASTEL[theme] ?? PASTEL.default;
      return words(court, { fill: p.fill, ink: p.ink, figure: p.ink, eyebrow: p.ink, muted: p.muted, lines: withAlpha(p.ink, 0.16), filled: true });
    }
    case 'full': {
      // The court's own full-colour box (on CourtSide, the green box with cream words, as today). The quiet words go
      // nearly to full ink on the green boxes: the corner glow is gone, but CourtSide's mid green still needs them strong.
      const box = theme === 'default' ? cardLook('clean') : court;
      const brand = theme === 'default' || theme === 'clean';
      return words(court, {
        // Night's box is all but the page's black; its enamel is fired a bottle green, so it still reads as colour.
        fill: theme === 'night' ? '#183424' : box.fill, ink: box.ink, figure: box.figure, eyebrow: brand ? box.ink : box.eyebrow,
        muted: brand ? withAlpha(box.ink, theme === 'default' ? 0.94 : 0.84) : box.muted,
        lines: withAlpha(box.ink, 0.22), filled: box.filled,
      });
    }
    case 'foil': {
      const f = FOIL[theme] ?? FOIL.default;
      return words(court, { fill: f.fill, ink: f.ink, figure: f.figure, eyebrow: f.figure, muted: f.muted, lines: withAlpha(f.metal.mid, 0.42), filled: true });
    }
    case 'welcome':
      return words(court, {
        fill: WELCOME.fill, ink: WELCOME.ink, figure: WELCOME.ink, eyebrow: WELCOME.ink, muted: WELCOME.muted, lines: withAlpha(WELCOME.ink, 0.2),
        filled: false, pillFill: WELCOME.ink, pillInk: WELCOME.fill, border: withAlpha(WELCOME.ink, 0.34), edge: 1,
      });
    case 'streak':
      return words(court, { fill: STREAK.fill, ink: STREAK.ink, figure: STREAK.figure, eyebrow: STREAK.stamp, muted: STREAK.muted, lines: withAlpha(STREAK.gold.light, 0.42), filled: true });
    case 'platinum':
    default:
      return words(court, { fill: PLATINUM.band, ink: PLATINUM.ink, figure: PLATINUM.figure, eyebrow: PLATINUM.ink, muted: PLATINUM.muted, lines: withAlpha(PLATINUM.ink, 0.2), filled: true });
  }
}

// ---------------------------------------------------------------------------------------------------- the pictures

function Face({ tier, look: l, theme, joinedAt, radius, still }: CardFaceProps) {
  switch (tier) {
    case 'base': return <BaseFace l={l} radius={radius} />;
    case 'pastel': return <PastelFace l={l} radius={radius} />;
    case 'full': return <FullFace l={l} radius={radius} />;
    case 'foil': return <FoilFace f={FOIL[theme] ?? FOIL.default} theme={theme} radius={radius} still={still} />;
    case 'welcome': return <WelcomeFace joinedAt={joinedAt} radius={radius} />;
    case 'streak': return <StreakFace radius={radius} still={still} />;
    case 'platinum': return <PlatinumFace radius={radius} still={still} />;
    default: return null;
  }
}

export const ART: CardArtSet = {
  id: 'C',
  idea: 'C: Finishes, each card a material that gets more precious as you climb (paper, enamel, lacquer and foil, platinum)',
  look,
  Face,
};

// ---------------------------------------------------------------------------------------------------- the mark

const SKEW = Math.tan((14 * Math.PI) / 180);

/**
 * The CourtSide mark on its 100-point grid (BrandMark's): the court as an outline (drawn even-odd), its net, and the
 * sideline, all leaning 14 degrees about the middle. Its ink spans about 87 x 72 of the 100.
 */
const MARK_RECTS: [number, number, number, number][] = [[16, 14, 66, 86], [23.5, 21.5, 58.5, 78.5], [23.5, 47.72, 58.5, 53.22], [77.5, 14, 85, 86]];

/** The mark as one path, `size` across its grid, its middle at (cx, cy), nudged by (dx, dy). */
function markPath(cx: number, cy: number, size: number, dx = 0, dy = 0) {
  const s = size / 100;
  const pt = (x: number, y: number) => `${(cx + (x - SKEW * (y - 50) - 50.5) * s + dx).toFixed(2)} ${(cy + (y - 50) * s + dy).toFixed(2)}`;
  return MARK_RECTS.map(([x0, y0, x1, y1]) => `M${pt(x0, y0)}L${pt(x1, y0)}L${pt(x1, y1)}L${pt(x0, y1)}Z`).join('');
}

/** Where every card wears its mark: the empty top right, under the chevron (and under the specials' stamp). */
const MARK_SIZE = 46;
const markAt = (w: number) => ({ cx: w - 18 - MARK_SIZE * 0.435, cy: 84 });

/**
 * A shape raised from the card or pressed into it, lit from the top left: its shaded edge and its lit edge (the
 * shape nudged by `depth` each way), then its face over them, and over the face a `tone` (a raised face catches a
 * little more light, a pressed one a little less). Raised: the lit edge top left. Pressed: the shade.
 */
function Relief({ d, face, lit, shade, depth, raised, tone }: { d: (dx: number, dy: number) => string; face: string; lit: string; shade: string; depth: number; raised: boolean; tone?: string }) {
  const k = raised ? depth : -depth;
  return (
    <>
      <Path d={d(k, k)} fill={shade} fillRule="evenodd" />
      <Path d={d(-k, -k)} fill={lit} fillRule="evenodd" />
      <Path d={d(0, 0)} fill={face} fillRule="evenodd" />
      {tone ? <Path d={d(0, 0)} fill={tone} fillRule="evenodd" /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------- shared parts

/** A face's frame: clipped to the card's corner, drawn to its measured size. */
function Plate({ radius, children, onLayout }: { radius: number; children: React.ReactNode; onLayout: ReturnType<typeof useBox>[1] }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>{children}</View>;
}

/** The card's own rounded edge as a line `inset` in, `width` wide. */
function EdgeRect({ w, h, radius, inset, width, stroke }: { w: number; h: number; radius: number; inset: number; width: number; stroke: string }) {
  return <Rect x={inset} y={inset} width={w - inset * 2} height={h - inset * 2} rx={Math.max(0, radius - inset)} ry={Math.max(0, radius - inset)} fill="none" stroke={stroke} strokeWidth={width} />;
}

/**
 * A matte surface's tooth: a tile of tiny specks, light and dark, repeated across the card (an SVG pattern, drawn once
 * and tiled). Too fine to see as dots at a phone's distance; it only takes the shine off.
 */
function Tooth({ id, w, h, light, dark, strength, seed }: { id: string; w: number; h: number; light: string; dark: string; strength: number; seed: number }) {
  const size = 36;
  const specks = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: 640 }, () => ({ x: r() * size, y: r() * size, lit: r() > 0.5, a: 0.3 + r() * 0.7 }));
  }, [seed]);
  return (
    <>
      <Defs>
        <Pattern id={id} patternUnits="userSpaceOnUse" x={0} y={0} width={size} height={size}>
          {specks.map((p, i) => <Rect key={i} x={p.x} y={p.y} width={0.4} height={0.4} fill={p.lit ? light : dark} opacity={strength * p.a} />)}
        </Pattern>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill={`url(#${id})`} />
    </>
  );
}

/** Stops for a metal running corner to corner: bright where the light from the top left catches it, deep at the turns. */
function metalStops(m: Metal) {
  return [[0, m.light], [0.1, m.hi], [0.24, m.mid], [0.4, m.dark], [0.56, m.light], [0.66, m.hi], [0.8, m.mid], [1, m.dark]] as const;
}

/**
 * One soft band of light that crosses the card once, as it appears (a reveal, never a loop), a little after the screen
 * has settled: transforms only, laid over the picture and under the words. Left out when still (and under Reduce
 * Motion, should the app honour it again).
 */
function Sheen({ w, h, color, peak, still: held, delay = 650 }: { w: number; h: number; color: string; peak: number; still: boolean; delay?: number }) {
  const reduced = useReducedMotion();
  const still = held || reduced;
  const at = useSharedValue(0);
  const band = Math.max(90, w * 0.3);
  useEffect(() => {
    if (still || !w) return undefined;
    at.value = 0;
    at.value = withDelay(delay, withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.cubic) }));
    return () => cancelAnimation(at);
  }, [at, still, w, delay]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -band * 1.8 + at.value * (w + band * 2.6) }, { rotate: '22deg' }] }));
  const id = `${useSvgId('sheen')}${color.slice(1)}`;
  if (still || !w) return null;
  return (
    <Reanimated.View pointerEvents="none" style={[styles.sheen, { width: band, height: h * 3, top: -h }, style]}>
      <Svg width={band} height={h * 3}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset="0.45" stopColor={color} stopOpacity={peak * 0.7} />
            <Stop offset="0.55" stopColor={color} stopOpacity={peak} />
            <Stop offset="0.62" stopColor={color} stopOpacity={peak * 0.5} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={band} height={h * 3} fill={`url(#${id})`} />
      </Svg>
    </Reanimated.View>
  );
}

// ---------------------------------------------------------------------------------------------------- Base

/**
 * The page itself; only the mark, blind-pressed into it with no ink (a shade along its top left, a catch of light
 * along its foot, its face a breath darker), so the card reads as one waiting for its finish.
 */
function BaseFace({ l, radius }: { l: TierLook; radius: number }) {
  const [{ w, h }, onLayout] = useBox();
  const ground = l.tint ?? '#FFFFFF';
  const dark = luminance(ground) < 0.2;
  const { cx, cy } = markAt(w);
  return (
    <Plate radius={radius} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Relief
            d={(dx, dy) => markPath(cx, cy, MARK_SIZE, dx, dy)} face={ground} raised={false} depth={0.55}
            shade={dark ? 'rgba(0, 0, 0, 0.6)' : withAlpha(l.ink, 0.075)} lit={dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(255, 255, 255, 0.95)'}
            tone={dark ? 'rgba(0, 0, 0, 0.16)' : withAlpha(l.ink, 0.022)}
          />
        </Svg>
      ) : null}
    </Plate>
  );
}

// ---------------------------------------------------------------------------------------------------- Pastel

/**
 * Matte enamel: the court's light colour, a breath lighter at the top, a fine tooth that takes the shine off, a soft
 * lip at the edge, and the mark raised in the same enamel.
 */
function PastelFace({ l, radius }: { l: TierLook; radius: number }) {
  const [{ w, h }, onLayout] = useBox();
  const id = `${useSvgId('pastel')}${l.fill.slice(1)}`;
  const { cx, cy } = markAt(w);
  return (
    <Plate radius={radius} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}g`} x1="0" y1="0" x2={w * 0.25} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={mixHex(l.fill, '#FFFFFF', 0.3)} />
              <Stop offset="0.55" stopColor={l.fill} />
              <Stop offset="1" stopColor={mixHex(l.fill, l.ink, 0.045)} />
            </LinearGradient>
            <LinearGradient id={`${id}lip`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
              <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="1" stopColor={l.ink} stopOpacity={0.18} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g)`} />
          <Tooth id={`${id}t`} w={w} h={h} light="#FFFFFF" dark={l.ink} strength={0.09} seed={5} />
          <Relief
            d={(dx, dy) => markPath(cx, cy, MARK_SIZE, dx, dy)} face={`url(#${id}g)`} raised depth={0.8}
            lit="rgba(255, 255, 255, 0.95)" shade={withAlpha(l.ink, 0.13)} tone="rgba(255, 255, 255, 0.38)"
          />
          <EdgeRect w={w} h={h} radius={radius} inset={0.75} width={1.5} stroke={`url(#${id}lip)`} />
        </Svg>
      ) : null}
    </Plate>
  );
}

// ---------------------------------------------------------------------------------------------------- Full colour

/**
 * Gloss enamel in the court's full colour: deepening from the top left to the bottom right as a fired glaze does, a
 * soft reflection across the top that is gone before the small words, a crisp lip of light along the top edge, and
 * the mark pressed into it (crisp edges: gloss).
 */
function FullFace({ l, radius }: { l: TierLook; radius: number }) {
  const [{ w, h }, onLayout] = useBox();
  const id = `${useSvgId('full')}${l.fill.slice(1)}`;
  const { cx, cy } = markAt(w);
  // Light words on the box (the green boxes, Paris, London, New York, Night): it deepens toward the foot, where the
  // smallest words sit. Dark words (Melbourne): it lightens toward the top instead, so every word gains.
  const lightWords = luminance(l.ink) > luminance(l.fill);
  const from = lightWords ? l.fill : mixHex(l.fill, '#FFFFFF', 0.14);
  const to = lightWords ? mixHex(l.fill, '#000000', 0.18) : l.fill;
  return (
    <Plate radius={radius} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}g`} x1="0" y1="0" x2={w * 0.6} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
            <LinearGradient id={`${id}gloss`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={lightWords ? 0.06 : 0.16} />
              <Stop offset="0.38" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={`${id}lip`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} />
              <Stop offset="0.25" stopColor="#FFFFFF" stopOpacity={0.08} />
              <Stop offset="0.7" stopColor="#000000" stopOpacity={0.05} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.34} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g)`} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}gloss)`} />
          <Relief
            d={(dx, dy) => markPath(cx, cy, MARK_SIZE, dx, dy)} face={`url(#${id}g)`} raised={false} depth={0.75}
            lit="rgba(255, 255, 255, 0.3)" shade="rgba(0, 0, 0, 0.3)" tone="rgba(0, 0, 0, 0.13)"
          />
          <EdgeRect w={w} h={h} radius={radius} inset={0.75} width={1.5} stroke={`url(#${id}lip)`} />
        </Svg>
      ) : null}
    </Plate>
  );
}

// ---------------------------------------------------------------------------------------------------- Foil

/**
 * Deep lacquer in the court's darkest colour, with the court's metal: a foil edge, the mark stamped in foil (pressed
 * in, so a fine shade sits along its top left), and one sheen as the card appears.
 */
function FoilFace({ f, theme, radius, still }: { f: FoilArt; theme: ThemeName; radius: number; still: boolean }) {
  const [{ w, h }, onLayout] = useBox();
  const id = `${useSvgId('foil')}${theme.replace(/[^a-z]/g, '')}`;
  const { cx, cy } = markAt(w);
  const m = f.metal;
  return (
    <Plate radius={radius} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}g`} x1="0" y1="0" x2={w * 0.7} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.top} />
              <Stop offset="0.5" stopColor={f.fill} />
              <Stop offset="1" stopColor={f.deep} />
            </LinearGradient>
            <LinearGradient id={`${id}edge`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
              {metalStops(m).map(([o, c]) => <Stop key={o} offset={o} stopColor={c} />)}
            </LinearGradient>
            <LinearGradient id={`${id}stamp`} x1={cx - 24} y1={cy - 20} x2={cx + 24} y2={cy + 20} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={m.hi} />
              <Stop offset="0.35" stopColor={m.light} />
              <Stop offset="0.62" stopColor={m.mid} />
              <Stop offset="0.8" stopColor={m.light} />
              <Stop offset="1" stopColor={m.dark} />
            </LinearGradient>
            <LinearGradient id={`${id}gloss`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.07} />
              <Stop offset="0.36" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g)`} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}gloss)`} />
          <Relief d={(dx, dy) => markPath(cx, cy, MARK_SIZE, dx, dy)} face={`url(#${id}stamp)`} raised={false} depth={0.65} lit="rgba(255, 255, 255, 0.14)" shade="rgba(0, 0, 0, 0.62)" />
          <EdgeRect w={w} h={h} radius={radius} inset={1} width={2} stroke={`url(#${id}edge)`} />
          <EdgeRect w={w} h={h} radius={radius} inset={2.4} width={0.8} stroke="rgba(0, 0, 0, 0.4)" />
        </Svg>
      ) : null}
      <Sheen w={w} h={h} color={m.hi} peak={0.16} still={still} />
    </Plate>
  );
}

// ---------------------------------------------------------------------------------------------------- Welcome

/**
 * Cream cotton paper: a printer's double rule (the card's own edge and a fine one inside it), the month they joined in
 * small capitals, and under it the mark in its ring, raised from the paper like a seal.
 */
function WelcomeFace({ joinedAt, radius }: { joinedAt: string; radius: number }) {
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('welcome');
  const joined = new Date(joinedAt);
  const when = Number.isNaN(joined.getTime()) ? '' : joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
  const { cx, cy } = markAt(w);
  const ring = (dx: number, dy: number) => `M${cx + dx - 27} ${cy + dy}a27 27 0 1 0 54 0a27 27 0 1 0 -54 0Z M${cx + dx - 25.4} ${cy + dy}a25.4 25.4 0 1 1 50.8 0a25.4 25.4 0 1 1 -50.8 0Z`;
  return (
    <Plate radius={radius} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}g`} x1="0" y1="0" x2={w * 0.3} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={WELCOME.top} />
              <Stop offset="0.6" stopColor={WELCOME.fill} />
              <Stop offset="1" stopColor={WELCOME.deep} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g)`} />
          <Tooth id={`${id}t`} w={w} h={h} light="#FFFFFF" dark={WELCOME.ink} strength={0.07} seed={11} />
          <Relief d={ring} face={`url(#${id}g)`} raised depth={0.7} lit="rgba(255, 255, 255, 1)" shade={withAlpha(WELCOME.ink, 0.24)} />
          <Relief d={(dx, dy) => markPath(cx + 1, cy, 34, dx, dy)} face={`url(#${id}g)`} raised depth={0.7} lit="rgba(255, 255, 255, 1)" shade={withAlpha(WELCOME.ink, 0.24)} />
          <EdgeRect w={w} h={h} radius={radius} inset={4.5} width={0.75} stroke={withAlpha(WELCOME.ink, 0.26)} />
        </Svg>
      ) : null}
      {when ? <Text style={[styles.stamp, styles.pressedLight, { color: WELCOME.muted }]}>JOINED {when}</Text> : null}
    </Plate>
  );
}

// ---------------------------------------------------------------------------------------------------- Streak

/**
 * Fired enamel: ember red over a sunray cut (fine lines fanning up from below the card, catching the light in one
 * soft wedge, as a watch dial's do), a gold wire edge, the mark outlined in gold wire, "30-DAY STREAK" in gold.
 */
function StreakFace({ radius, still }: { radius: number; still: boolean }) {
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('streak');
  const { cx, cy } = markAt(w);
  // The sunray: fine lines fanning up from a point just under the card's foot, alternately catching and losing the
  // light, the light caught most in one soft wedge.
  const ox = w * 0.62;
  const oy = h + 95;
  const rays = useMemo(() => {
    const n = 300;
    return Array.from({ length: n }, (_, i) => {
      const deg = -172 + (164 * i) / (n - 1);
      const t = (deg * Math.PI) / 180;
      const wedge = Math.exp(-(((deg + 108) / 20) ** 2));
      return { dx: Math.cos(t) * 700, dy: Math.sin(t) * 700, lit: i % 2 === 0, a: i % 2 === 0 ? 0.025 + 0.06 * wedge : 0.04 };
    });
  }, []);
  return (
    <Plate radius={radius} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}g`} x1="0" y1="0" x2={w * 0.75} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={STREAK.top} />
              <Stop offset="0.5" stopColor={STREAK.fill} />
              <Stop offset="1" stopColor={STREAK.deep} />
            </LinearGradient>
            <LinearGradient id={`${id}wire`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
              {metalStops(STREAK.gold).map(([o, c]) => <Stop key={o} offset={o} stopColor={c} />)}
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}g)`} />
          {rays.map((r, i) => <Line key={i} x1={ox} y1={oy} x2={ox + r.dx} y2={oy + r.dy} stroke={r.lit ? STREAK.ray : STREAK.cut} strokeOpacity={r.a} strokeWidth={0.55} />)}
          <Path d={markPath(cx, cy, MARK_SIZE)} fill={STREAK.cell} fillRule="evenodd" />
          <Path d={markPath(cx, cy, MARK_SIZE)} fill="none" stroke={`url(#${id}wire)`} strokeWidth={1} />
          <EdgeRect w={w} h={h} radius={radius} inset={0.9} width={1.8} stroke={`url(#${id}wire)`} />
        </Svg>
      ) : null}
      <Text style={[styles.stamp, styles.pressedDark, { color: STREAK.stamp }]}>30-DAY STREAK</Text>
      <Sheen w={w} h={h} color={STREAK.gold.hi} peak={0.14} still={still} />
    </Plate>
  );
}

// ---------------------------------------------------------------------------------------------------- Platinum

/**
 * Solid brushed platinum: broad bands of light, a fine grain running across (soft-ended strokes of brushing over an
 * even grain), a polished chamfer at the edge, the mark engraved and polished, "PLATINUM" cut in small capitals, and
 * one sheen as the card appears. No rainbow.
 */
function PlatinumFace({ radius, still }: { radius: number; still: boolean }) {
  const f = PLATINUM;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('plat');
  const { cx, cy } = markAt(w);
  const grain = useMemo(() => {
    const r = seeded(41);
    return Array.from({ length: 360 }, (_, i) => ({ o: i / 359, lit: r() > 0.5, a: r() * 0.07 }));
  }, []);
  const strokes = useMemo(() => {
    const r = seeded(7);
    return Array.from({ length: 70 }, () => ({ x: r() * 1.2 - 0.25, y: r(), len: 0.3 + r() * 0.6, lit: r() > 0.45, a: 0.1 + r() * 0.22, t: 0.3 + r() * 0.35 }));
  }, []);
  return (
    <Plate radius={radius} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}bands`} x1="0" y1="0" x2={w * 0.55} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.band} />
              <Stop offset="0.18" stopColor={f.hi} />
              <Stop offset="0.42" stopColor={f.low} />
              <Stop offset="0.62" stopColor={f.band} />
              <Stop offset="0.82" stopColor={f.hi} />
              <Stop offset="1" stopColor={f.deep} />
            </LinearGradient>
            <LinearGradient id={`${id}grain`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
              {grain.map((g) => <Stop key={g.o} offset={g.o} stopColor={g.lit ? '#FFFFFF' : f.grain} stopOpacity={g.a} />)}
            </LinearGradient>
            <LinearGradient id={`${id}lit`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="0.3" stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset="0.7" stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={`${id}cut`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={f.grain} stopOpacity={0} />
              <Stop offset="0.3" stopColor={f.grain} stopOpacity={1} />
              <Stop offset="0.7" stopColor={f.grain} stopOpacity={1} />
              <Stop offset="1" stopColor={f.grain} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={`${id}chamfer`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.chamferLit} />
              <Stop offset="0.3" stopColor={f.chamferDark} />
              <Stop offset="0.55" stopColor={f.chamferLit} />
              <Stop offset="0.8" stopColor={f.chamferDark} />
              <Stop offset="1" stopColor={f.polishMid} />
            </LinearGradient>
            <LinearGradient id={`${id}polish`} x1={cx - 24} y1={cy - 20} x2={cx + 24} y2={cy + 20} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.polishDark} />
              <Stop offset="0.45" stopColor={f.hi} />
              <Stop offset="0.6" stopColor={f.polishMid} />
              <Stop offset="1" stopColor={f.polishDark} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}bands)`} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}grain)`} />
          {strokes.map((s, i) => <Rect key={i} x={s.x * w} y={s.y * h} width={s.len * w} height={s.t} fill={`url(#${id}${s.lit ? 'lit' : 'cut'})`} opacity={s.lit ? s.a : s.a * 0.35} />)}
          <Relief d={(dx, dy) => markPath(cx, cy, MARK_SIZE, dx, dy)} face={`url(#${id}polish)`} raised={false} depth={0.6} lit="rgba(255, 255, 255, 1)" shade={withAlpha(f.chamferDark, 0.9)} />
          <EdgeRect w={w} h={h} radius={radius} inset={0.9} width={1.8} stroke={`url(#${id}chamfer)`} />
          <EdgeRect w={w} h={h} radius={radius} inset={2.4} width={0.8} stroke="rgba(255, 255, 255, 0.85)" />
        </Svg>
      ) : null}
      <Text style={[styles.stamp, styles.pressedLight, { color: f.stamp }]}>PLATINUM</Text>
      <Sheen w={w} h={h} color="#FFFFFF" peak={0.5} still={still} />
    </Plate>
  );
}

const styles = StyleSheet.create({
  // A special card's small capitals, top right under the chevron ("JOINED OCT 2025", "30-DAY STREAK", "PLATINUM").
  stamp: { position: 'absolute', right: 16, top: 40, ...font('600'), fontSize: 10, lineHeight: 13, letterSpacing: 1.4 },
  // Cut into the card: a catch of light along the letters' foot (paper, metal), or a fine shade under a foil stamp.
  pressedLight: { textShadowColor: 'rgba(255, 255, 255, 0.9)', textShadowOffset: { width: 0, height: 0.75 }, textShadowRadius: 0 },
  pressedDark: { textShadowColor: 'rgba(40, 6, 2, 0.45)', textShadowOffset: { width: 0, height: 0.75 }, textShadowRadius: 0 },
  sheen: { position: 'absolute', left: 0 },
});
