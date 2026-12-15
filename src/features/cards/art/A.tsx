import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BrandMark } from '@/components/BrandMark';
import { CardWash, cardLook, type CardLook } from '@/components/session/SessionCard';
import { mixHex } from '@/features/activity/zones';
import { colors, font, withAlpha } from '@/theme';
import type { ThemeName } from '@/theme/ThemeProvider';
import type { CardTier } from '../tiers';
import { ellipse, seeded, useBox, useSvgId } from './kit';
import type { CardArtSet, CardFaceProps, TierLook } from './types';

/*
 * DIRECTION A: one of the four new directions for the cards' picture (Dec 15, owner: "Cards should have a slight
 * remake in design give me some options, mainly the picture is the issue the format isn't bad"). It starts as an exact
 * copy of today's art (art/today.tsx); whoever draws direction A changes this file only, and says the idea in `idea`
 * below and in this note. The format (CollectibleCard) is the same for every direction and is not touched.
 */

/*
 * TODAY: the profile cards' art as drawn on Oct 6 (feat/card-earning, bf0f4be6: PlayerCard's TierFace and tierLook,
 * the palettes' pastel, foil and welcome colours, theme's cardFaces), moved here unchanged but for three things a
 * picture must not differ in: the corner follows the card's own (the app's roundness), each oval glow is drawn as an
 * oval in a browser too (as on a phone), and `still` holds every movement on its resting frame for pictures.
 *
 * The ladder, climbed by days played in a month:
 * - `base`: everyone's start. No card at all: the page's own ground, its own words, a hairline edge.
 * - `pastel` (Level 1): the court's shirt taken light, half a court in faint lines.
 * - `full` (Level 2): the court's full-colour shirt card, the one everyone wore before cards (on CourtSide, the green
 *   box with cream words).
 * - `foil` (Level 3): foil in the court's own metal (CourtSide's gold, Melbourne's chrome, Paris's copper...), a
 *   metal edge and numbers, a soft shine sweeping across now and then.
 * The specials, the same on every court:
 * - `welcome`: for finishing the tutorial: the brand's cream and green, the mark pressed into it, a Welcome ribbon
 *   (the card's own, CollectibleCard) and the month they joined.
 * - `streak`: a 30-day streak: fire, orange to deep red, a flickering flame.
 * - `platinum`: the rarest, 20 days in a month: brushed silver-white metal, bands of light, a soft sheen. No rainbow.
 *
 * Every colour a face draws comes from here (COURTS, WELCOME, STREAK, PLATINUM) or from its props, never from the
 * live `colors`: the gallery draws Night inside a ThemeScope, and a face that draws itself again (after it is laid
 * out) would read the app's own colours there. `look` may read `colors` (the page's inks for Base): the card works it
 * out once, while its court is drawn, and keeps it.
 */

/** A court's own colours for the cards that follow the court: Pastel and Foil. */
interface CourtArt {
  /** Pastel: the court's shirt taken light, its two corner colours as pastels, every word in the shirt's deep tone (5:1 or more on the fill and both corners). */
  pastelFill: string; pastelGlowTop: string; pastelGlowBottom: string; pastelInk: string; pastelMuted: string;
  /**
   * Foil: the court's deepest colour with a lift of light top right (glow), its metal for the numbers, edge and lines
   * (gold), the edge's turns (edge), the shine, and the words (ink, muted: small words 4.7:1 or more, under the shine too).
   */
  foilFill: string; foilGlow: string; foilGold: string; foilEdge: string; foilShine: string; foilInk: string; foilMuted: string;
}

const CLUB_GOLD = { foilFill: '#1F3B27', foilGlow: '#294B31', foilGold: '#E8C76F', foilEdge: '#9C7631', foilShine: '#FFF4D2', foilInk: '#F3EAD2', foilMuted: '#E0D2AE' };

const COURTS: Record<ThemeName, CourtArt> = {
  // CourtSide: cream, sage and peach, deep green words. Foil: club green, gold.
  default: { pastelFill: '#F4EEDC', pastelGlowTop: '#CDE0C0', pastelGlowBottom: '#F1CFAC', pastelInk: '#2B5034', pastelMuted: '#4A5642', ...CLUB_GOLD },
  // Clean: the brand green taken light, deep green words. Foil: club green, gold.
  clean: { pastelFill: '#E3EFE4', pastelGlowTop: '#CBE3CF', pastelGlowBottom: '#EAF1DC', pastelInk: '#1E4A2D', pastelMuted: '#355840', ...CLUB_GOLD },
  // Night: mint, pale green and pale gold corners, deep forest words. Foil: luminous green on near-black.
  night: {
    pastelFill: '#DCECDF', pastelGlowTop: '#BFDDC6', pastelGlowBottom: '#EEDCA8', pastelInk: '#163A25', pastelMuted: '#2E4D38',
    foilFill: '#0A110D', foilGlow: '#13241A', foilGold: '#8FE3A8', foilEdge: '#3E8A57', foilShine: '#E2FFE9', foilInk: '#E6F4EA', foilMuted: '#BAD7C3',
  },
  // Melbourne: the blue lighter still, sky and aqua corners, navy words. Foil: chrome, a silver-blue, on deep navy-blue.
  ao: {
    pastelFill: '#D5E8F7', pastelGlowTop: '#B5D8F3', pastelGlowBottom: '#B8ECE5', pastelInk: '#0E2F4F', pastelMuted: '#23476B',
    foilFill: '#0E2F4F', foilGlow: '#163F65', foilGold: '#CFE1F3', foilEdge: '#6F8FAE', foilShine: '#F2F8FF', foilInk: '#EDF4FB', foilMuted: '#C4D5E6',
  },
  // Paris: clay taken to a soft peach, clay and apricot corners, burnt brick words. Foil: copper, a rose gold, on deep clay.
  'roland-garros': {
    pastelFill: '#F6DCCB', pastelGlowTop: '#EFBFA6', pastelGlowBottom: '#F5D7A4', pastelInk: '#6A2611', pastelMuted: '#74361F',
    foilFill: '#4E1A0C', foilGlow: '#6A2914', foilGold: '#F0B595', foilEdge: '#A35A3A', foilShine: '#FFE8DA', foilInk: '#FAE9DE', foilMuted: '#ECCBB7',
  },
  // London: pale grass, a fresher green top right, the club's purple as a pale lilac bottom left, deep green words.
  // Foil: lilac, a silver-purple, on deep aubergine.
  wimbledon: {
    pastelFill: '#E0EDDA', pastelGlowTop: '#C9E3C0', pastelGlowBottom: '#D9D0EA', pastelInk: '#1F4424', pastelMuted: '#3A5A3C',
    foilFill: '#2C1736', foilGlow: '#3D2450', foilGold: '#D9C8F2', foilEdge: '#8A72B0', foilShine: '#F6F0FF', foilInk: '#F3ECF9', foilMuted: '#D5C8E5',
  },
  // New York: the navy taken to an ice blue, a paler blue top right, the shirt's yellow as butter bottom left, deep navy
  // words. Foil: deep New York navy, gold.
  'us-open': {
    pastelFill: '#DCE3F0', pastelGlowTop: '#BFCDE6', pastelGlowBottom: '#F5E5A0', pastelInk: '#172A4B', pastelMuted: '#2E4166',
    foilFill: '#13233F', foilGlow: '#1C3A63', foilGold: '#E8C76F', foilEdge: '#9C7631', foilShine: '#FFF4D2', foilInk: '#F3EAD2', foilMuted: '#E0D2AE',
  },
};

/** The Welcome to CourtSide card: the brand's own cream and green on every court (words 6:1 or more on the fill and both corners). */
const WELCOME = { fill: '#F6F1E3', glow: '#DCE7D0', warm: '#F2E5C8', ink: '#2F5A39', muted: '#4C5643', shine: '#FFFDF7' };

/** Fire: orange top left to deep red bottom right, a heat glow and a flame top right. Small words 4.7:1, big numbers 4.9:1 on every colour of it. */
const STREAK = {
  fill: '#A42A12', from: '#B9450E', to: '#7E1513', heat: '#E2681A', ink: '#FFF8EE', muted: '#FFEEDD', figure: '#FFF4D6',
  flameCore: '#FFE9A8', flameMid: '#FFB347', flameOuter: '#FF7A2A', edge: '#FFB25C', ember: '#FFC46B',
};

/** Brushed silver-white metal, bands of light as on a polished bar, a fine grain, a soft sheen now and then. No rainbow. Small words 5.7:1, numbers 10.4:1. */
const PLATINUM = {
  fill: '#E7E9ED', light: '#F8F9FB', mid: '#D8DBE0', dark: '#C3C7CE', ink: '#1E2228', muted: '#3F454E', figure: '#16191F',
  grain: '#8F959E', edgeLight: '#FFFFFF', edgeDark: '#9097A1', shine: '#FFFFFF',
};

/** The Pastel card's colours: the court's shirt taken light, every word in its deep tone, small marks in that ink. */
function pastelLook(c: CourtArt): CardLook {
  const ink = c.pastelInk;
  return {
    dark: false, wash: 'shirt', filled: true, fill: c.pastelFill, border: 'transparent', rim: withAlpha(ink, 0.12),
    figure: ink, ink, eyebrow: ink, muted: c.pastelMuted, faint: c.pastelMuted, pillFill: ink, pillInk: c.pastelFill,
    lines: withAlpha(ink, 0.16), zones: [0.22, 0.36, 0.52, 0.74, 1].map((a) => withAlpha(ink, a)),
  };
}

/** A special card's words, from its fixed colours: the same on every court. */
function specialLook(court: CardLook, face: { fill: string; ink: string; muted: string; figure: string }, lines: string): CardLook {
  return {
    ...court, dark: false, filled: true, fill: face.fill, border: 'transparent', rim: null,
    figure: face.figure, ink: face.ink, eyebrow: face.figure, muted: face.muted, faint: face.muted,
    pillFill: face.ink, pillInk: face.fill, lines,
  };
}

function look(tier: CardTier, theme: ThemeName): TierLook {
  const court = cardLook(theme);
  const c = COURTS[theme] ?? COURTS.default;
  switch (tier) {
    case 'full': {
      // On CourtSide, Level 2 is the full green box with cream words (Oct 6): the cream shirt card sat too close to
      // Pastel to read as a step up. On a dark page the box keeps the page's 1-point edge.
      const full = theme === 'default' ? cardLook('clean') : court;
      return { ...full, edge: full.dark ? 1 : 0 };
    }
    case 'pastel':
      return { ...pastelLook(c), edge: 0 };
    case 'streak':
      return { ...specialLook(court, STREAK, withAlpha(STREAK.ink, 0.36)), edge: 0 };
    case 'platinum':
      return { ...specialLook(court, PLATINUM, withAlpha(PLATINUM.ink, 0.22)), edge: 0 };
    case 'welcome':
      return {
        ...court, dark: false, filled: false, fill: WELCOME.fill, border: withAlpha(WELCOME.ink, 0.34), rim: null,
        figure: WELCOME.ink, ink: WELCOME.ink, eyebrow: WELCOME.ink, muted: WELCOME.muted, faint: WELCOME.muted,
        pillFill: WELCOME.ink, pillInk: WELCOME.fill, lines: withAlpha(WELCOME.ink, 0.2), edge: 1,
      };
    case 'base':
      // The page's own ground and words; its only edge a hairline in the page's line colour.
      return {
        ...court, dark: false, filled: false, fill: 'transparent', border: colors.border, rim: null,
        figure: colors.text, ink: colors.text, eyebrow: colors.textMuted, muted: colors.textMuted, faint: colors.textFaint,
        pillFill: colors.brand, pillInk: colors.brandInk, lines: colors.border, edge: StyleSheet.hairlineWidth,
      };
    case 'foil':
    default:
      return {
        ...court, dark: false, filled: true, fill: c.foilFill, border: 'transparent', rim: null,
        figure: c.foilGold, ink: c.foilInk, eyebrow: c.foilGold, muted: c.foilMuted, faint: c.foilMuted,
        pillFill: c.foilGold, pillInk: c.foilFill, lines: withAlpha(c.foilGold, 0.34), edge: 0,
      };
  }
}

/** A collected card's picture, laid under its words. */
function Face({ tier, look: l, theme, joinedAt, radius, still }: CardFaceProps) {
  const c = COURTS[theme] ?? COURTS.default;
  switch (tier) {
    case 'base': return null;
    case 'welcome': return <WelcomeFace joinedAt={joinedAt} radius={radius} />;
    case 'full': return <CardWash look={l} radius={radius} />;
    case 'pastel': return (
      <>
        <CornerWash radius={radius} rim={l.rim} top={c.pastelGlowTop} bottom={c.pastelGlowBottom} />
        <CourtLines color={l.ink} alpha={0.2} />
      </>
    );
    case 'foil': return <MetalFoil c={c} radius={radius} still={still} />;
    case 'streak': return <StreakFace radius={radius} still={still} />;
    case 'platinum': return <PlatinumFace radius={radius} still={still} />;
    default: return null;
  }
}

export const ART: CardArtSet = {
  id: 'A',
  idea: 'A: not drawn yet (a copy of today)',
  look,
  Face,
};

/**
 * One colour breathing in from the top right corner and another from the bottom left, full at the corner and gone
 * well before the middle (the court's shirt fade, ShirtWash's, with the corners given), and a hairline rim.
 */
function CornerWash({ radius, top, bottom, rim }: { radius: number; top: string; bottom: string; rim?: string | null }) {
  // The colours in the ids: iOS keeps a gradient by id and would not repaint one whose colours changed under the same name.
  const id = `${useSvgId('wash')}${top.slice(1)}${bottom.slice(1)}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`${id}t`} {...ellipse(106, -6, 84, 76)} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={top} stopOpacity={1} />
            <Stop offset="0.35" stopColor={top} stopOpacity={0.42} />
            <Stop offset="0.8" stopColor={top} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}b`} {...ellipse(-6, 106, 84, 76)} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={bottom} stopOpacity={1} />
            <Stop offset="0.35" stopColor={bottom} stopOpacity={0.42} />
            <Stop offset="0.8" stopColor={bottom} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}t)`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}b)`} />
      </Svg>
      {rim ? <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: rim }]} /> : null}
    </View>
  );
}

/** A card's outer edge in a gradient running corner to corner, and a fine second edge just inside it. */
function Edge({ w, h, id, stops, width = 2, inner, radius }: { w: number; h: number; id: string; stops: [number, string, number?][]; width?: number; inner?: string; radius: number }) {
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}edge`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
          {stops.map(([offset, color, opacity], i) => <Stop key={i} offset={offset} stopColor={color} stopOpacity={opacity ?? 1} />)}
        </LinearGradient>
      </Defs>
      <Rect x={width / 2} y={width / 2} width={w - width} height={h - width} rx={radius - width / 2} ry={radius - width / 2} fill="none" stroke={`url(#${id}edge)`} strokeWidth={width} />
      {inner ? <Rect x={4.5} y={4.5} width={w - 9} height={h - 9} rx={Math.max(0, radius - 4)} ry={Math.max(0, radius - 4)} fill="none" stroke={inner} strokeWidth={0.75} /> : null}
    </Svg>
  );
}

/**
 * The Streak card's face: fire, orange top left to deep red bottom right, a heat glow in the top right around a small
 * flame that flickers, a few embers rising off it, "30-DAY STREAK" over it and a warm edge.
 */
function StreakFace({ radius, still }: { radius: number; still: boolean }) {
  const f = STREAK;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('streak');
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
  const flame = useAnimatedStyle(() => ({ transform: [{ translateY: -flicker.value * 1.5 }, { scaleY: 1 + flicker.value * 0.06 }, { scaleX: 1 - flicker.value * 0.03 }] }));
  const embers: [number, number, number, number][] = [[w - 80, 72, 1.6, 0.8], [w - 24, 62, 1.2, 0.7], [w - 92, 98, 1.1, 0.55], [w - 20, 96, 1.4, 0.6], [w - 58, 58, 1, 0.5]];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}fire`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.from} />
              <Stop offset="0.5" stopColor={f.fill} />
              <Stop offset="1" stopColor={f.to} />
            </LinearGradient>
            <RadialGradient id={`${id}heat`} {...ellipse(w - 50, 90, 112, 92)} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.heat} stopOpacity={0.55} />
              <Stop offset="0.45" stopColor={f.heat} stopOpacity={0.18} />
              <Stop offset="1" stopColor={f.heat} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}fire)`} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}heat)`} />
          {embers.map(([x, y, r, a]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={f.ember} fillOpacity={a} />)}
        </Svg>
      ) : null}
      <Text style={[styles.stamp, { color: f.ink }]}>30-DAY STREAK</Text>
      <Reanimated.View style={[styles.flame, flame]}>
        <Svg width={40} height={52} viewBox="0 0 40 52">
          <Defs>
            <LinearGradient id={`${id}outer`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={f.flameOuter} />
              <Stop offset="1" stopColor={f.flameMid} />
            </LinearGradient>
            <LinearGradient id={`${id}core`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={f.flameMid} />
              <Stop offset="1" stopColor={f.flameCore} />
            </LinearGradient>
          </Defs>
          <Path d="M20 2C24 12 36 18 36 32C36 44 28 51 20 51C12 51 4 44 4 33C4 25 9 20 12 15C13 22 16 25 19 25C17 17 17 9 20 2Z" fill={`url(#${id}outer)`} />
          <Path d="M20 24C23 30 29 33 29 40C29 46 25 50 20 50C15 50 11 46 11 41C11 36 15 33 17 30C18 34 20 35 21 35C20 31 19 27 20 24Z" fill={`url(#${id}core)`} />
        </Svg>
      </Reanimated.View>
      {w ? <Edge w={w} h={h} id={id} radius={radius} width={1.5} stops={[[0, f.edge, 0.95], [0.5, f.heat, 0.6], [1, f.edge, 0.45]]} inner={withAlpha(f.ink, 0.18)} /> : null}
    </View>
  );
}

/**
 * The Platinum card's face, the rarest (owner, Oct 6: brushed silver-white metal, a subtle sheen, no rainbow): bands
 * of light across it the way a polished bar throws them back, bright top left and a deeper grey at the foot, a glint
 * top right, a fine brushed grain running across, the CourtSide mark stamped into it, a silver edge, and a soft band
 * of sheen that crosses it now and then.
 */
function PlatinumFace({ radius, still }: { radius: number; still: boolean }) {
  const f = PLATINUM;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('plat');
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (still) {
      cancelAnimation(sweep);
      sweep.value = 0;
      return undefined;
    }
    sweep.value = withDelay(1500, withRepeat(withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
      withDelay(5200, withTiming(1, { duration: 0 })),
    ), -1));
    return () => cancelAnimation(sweep);
  }, [sweep, still]);
  const band = 140;
  const travel = w + band * 2.2;
  const shine = useAnimatedStyle(() => ({ opacity: sweep.value > 0 && sweep.value < 1 ? 1 : 0, transform: [{ translateX: -band * 1.6 + sweep.value * travel }, { rotate: '18deg' }] }));
  const brush = useMemo(() => {
    const r = seeded(23);
    return Array.from({ length: 160 }, () => ({ y: r(), x: r() * 0.9 - 0.15, len: 0.25 + r() * 0.75, width: 0.35 + r() * 0.6, light: r() > 0.42, alpha: 0.1 + r() * 0.25 }));
  }, []);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}bands`} x1="0" y1="0" x2={w * 0.35} y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.light} />
              <Stop offset="0.3" stopColor={f.mid} />
              <Stop offset="0.52" stopColor={f.light} />
              <Stop offset="0.78" stopColor={f.fill} />
              <Stop offset="1" stopColor={f.dark} />
            </LinearGradient>
            <RadialGradient id={`${id}glint`} {...ellipse(w * 0.84, h * 0.14, w * 0.42, h * 0.62)} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.shine} stopOpacity={0.75} />
              <Stop offset="1" stopColor={f.shine} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}bands)`} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}glint)`} />
          {brush.map((b, i) => <Line key={i} x1={b.x * w} y1={b.y * h} x2={(b.x + b.len) * w} y2={b.y * h} stroke={b.light ? f.shine : f.grain} strokeOpacity={b.light ? b.alpha * 1.5 : b.alpha * 0.5} strokeWidth={b.width} />)}
        </Svg>
      ) : null}
      <Text style={[styles.stamp, { color: f.muted }]}>PLATINUM</Text>
      <Seal layers={[[withAlpha(f.grain, 0.42), 1], [f.edgeLight, -1], [f.mid, 0]]} />
      {w ? (
        <Reanimated.View style={[styles.sheen, { width: band, height: h * 2.4, top: -h * 0.7 }, shine]}>
          <Svg width={band} height={h * 2.4}>
            <Defs>
              <LinearGradient id={`${id}sheen`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={f.shine} stopOpacity={0} />
                <Stop offset="0.5" stopColor={f.shine} stopOpacity={0.38} />
                <Stop offset="0.6" stopColor={f.shine} stopOpacity={0.16} />
                <Stop offset="1" stopColor={f.shine} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={band} height={h * 2.4} fill={`url(#${id}sheen)`} />
          </Svg>
        </Reanimated.View>
      ) : null}
      {w ? <Edge w={w} h={h} id={id} radius={radius} width={1.5} stops={[[0, f.edgeLight], [0.28, f.edgeDark], [0.52, f.edgeLight], [0.8, f.edgeDark], [1, f.edgeLight]]} inner={withAlpha(f.edgeLight, 0.9)} /> : null}
    </View>
  );
}

/** The CourtSide mark in a ring, pressed into the card: each layer the ring and the mark in one colour, nudged by its offset (a light edge above, a shadow below, its face on top). */
function Seal({ layers }: { layers: [string, number][] }) {
  return (
    <View style={styles.seal}>
      {layers.map(([color, by], i) => (
        <View key={i} style={[styles.sealLayer, { transform: [{ translateX: by }, { translateY: by }] }]}>
          <View style={[styles.sealRing, { borderColor: color }]} />
          <BrandMark size={38} color={color} />
        </View>
      ))}
    </View>
  );
}

/**
 * The Welcome card's face, under its words: the brand's cream with a pale sage corner top right and a warm one bottom
 * left, a fine second edge just inside the first (a certificate's), the month they joined in small capitals, and under
 * that the CourtSide mark in a ring, pressed into the card like a seal.
 */
function WelcomeFace({ joinedAt, radius }: { joinedAt: string; radius: number }) {
  const joined = new Date(joinedAt);
  const when = Number.isNaN(joined.getTime()) ? '' : joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
  const face = mixHex(WELCOME.fill, WELCOME.glow, 0.3);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      <CornerWash radius={radius} top={WELCOME.glow} bottom={WELCOME.warm} />
      <View style={[styles.inner, { borderRadius: Math.max(0, radius - 4), borderColor: withAlpha(WELCOME.ink, 0.2) }]} />
      {when ? <Text style={[styles.stamp, { color: WELCOME.muted }]}>JOINED {when}</Text> : null}
      <Seal layers={[[withAlpha(WELCOME.ink, 0.22), 1], [WELCOME.shine, -1], [face, 0]]} />
    </View>
  );
}

/**
 * The Foil card's face (Level 3), in the court's own metal: the court's deepest colour with a lift of light in the top
 * right, half a court in faint metal, a metal edge (pale where the light catches it, deep at the turns) and a soft
 * band of shine that sweeps across every few seconds (held mid-card when still).
 */
function MetalFoil({ c, radius, still }: { c: CourtArt; radius: number; still: boolean }) {
  const [{ w, h }, onLayout] = useBox();
  const sweep = useSharedValue(0.45);
  useEffect(() => {
    if (still) {
      cancelAnimation(sweep);
      sweep.value = 0.45;
      return undefined;
    }
    sweep.value = withDelay(1200, withRepeat(withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
      withDelay(3800, withTiming(1, { duration: 0 })),
    ), -1));
    return () => cancelAnimation(sweep);
  }, [sweep, still]);
  const band = 110;
  const travel = w + band * 2.2;
  const shine = useAnimatedStyle(() => ({ transform: [{ translateX: -band * 1.6 + sweep.value * travel }, { rotate: '20deg' }] }));
  const id = useSvgId('foil');
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <RadialGradient id={`${id}glow`} {...ellipse(w, 0, w * 0.85, h * 1.3)} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.foilGlow} stopOpacity={1} />
              <Stop offset="1" stopColor={c.foilGlow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}glow)`} />
        </Svg>
      ) : null}
      <CourtLines color={c.foilGold} alpha={0.2} />
      {w ? (
        <Reanimated.View style={[styles.sheen, { width: band, height: h * 2.4, top: -h * 0.7 }, shine]}>
          <Svg width={band} height={h * 2.4}>
            <Defs>
              <LinearGradient id={`${id}sheen`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={c.foilShine} stopOpacity={0} />
                <Stop offset="0.5" stopColor={c.foilShine} stopOpacity={0.12} />
                <Stop offset="0.58" stopColor={c.foilShine} stopOpacity={0.05} />
                <Stop offset="1" stopColor={c.foilShine} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={band} height={h * 2.4} fill={`url(#${id}sheen)`} />
          </Svg>
        </Reanimated.View>
      ) : null}
      {w ? (
        <Edge
          w={w} h={h} id={id} radius={radius} width={2}
          stops={[[0, c.foilShine], [0.22, c.foilGold], [0.48, c.foilEdge], [0.7, c.foilShine], [1, c.foilEdge]]}
          inner={withAlpha(c.foilGold, 0.28)}
        />
      ) : null}
    </View>
  );
}

/**
 * Half a tennis court from above, in faint lines in the card's empty top right: the baseline and its centre mark, the
 * doubles and singles sidelines, the service line and the centre line, to scale (14 points a metre), its right alley
 * running off the edge, fading out before the numbers along the bottom, so every word still reads.
 */
function CourtLines({ color, alpha }: { color: string; alpha: number }) {
  const id = useSvgId('court');
  const m = 14, top = 16, left = 214;
  const right = left + 10.97 * m, alley = 1.37 * m, centre = (left + right) / 2;
  const service = top + (23.77 / 2 - 6.4) * m, net = top + (23.77 / 2) * m;
  const stroke = `url(#${id})`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 358 193" preserveAspectRatio="xMaxYMin slice">
        <Defs>
          <LinearGradient id={id} x1="0" y1={top} x2="0" y2={150} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={alpha} />
            <Stop offset="0.55" stopColor={color} stopOpacity={alpha / 2} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Line x1={left} y1={top} x2={right} y2={top} stroke={stroke} strokeWidth={1.2} />
        <Line x1={centre} y1={top} x2={centre} y2={top + 6} stroke={stroke} strokeWidth={1.2} />
        {[left, left + alley, right - alley, right].map((x) => <Line key={x} x1={x} y1={top} x2={x} y2={net} stroke={stroke} strokeWidth={1} />)}
        <Line x1={left + alley} y1={service} x2={right - alley} y2={service} stroke={stroke} strokeWidth={1} />
        <Line x1={centre} y1={service} x2={centre} y2={net} stroke={stroke} strokeWidth={1} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // A card's small stamp in spaced capitals, top right under the chevron ("30-DAY STREAK", "PLATINUM", "JOINED OCT 2025").
  stamp: { position: 'absolute', right: 16, top: 40, ...font('600'), fontSize: 10, lineHeight: 13, letterSpacing: 1.1 },
  // A certificate's fine second edge just inside the first (the Welcome card's).
  inner: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 0.75 },
  seal: { position: 'absolute', right: 20, top: 60, width: 60, height: 60 },
  sealLayer: { position: 'absolute', top: 0, left: 0, width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  sealRing: { position: 'absolute', top: 0, left: 0, width: 60, height: 60, borderRadius: 30, borderWidth: 1.5 },
  sheen: { position: 'absolute', left: 0 },
  // The Streak card's flame, where the Welcome and Platinum cards wear their seal.
  flame: { position: 'absolute', right: 30, top: 62, width: 40, height: 52 },
});
