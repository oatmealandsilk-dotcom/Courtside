import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Reanimated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { BrandMark } from '@/components/BrandMark';
import { cardLook, type CardLook } from '@/components/session/SessionCard';
import { mixHex } from '@/features/activity/zones';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, withAlpha } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { themes, type ThemeName } from '@/theme/ThemeProvider';
import { CARD_WINDOW, cardDaysSpoken, type CardDays } from '../cardDays';
import type { CardTier } from '../tiers';
import { seeded, useBox, useSvgId } from './kit';
import type { CardArtSet, CardFaceProps, TierLook, WordBox } from './types';

/*
 * B, "Your month": the profile cards' art (Dec 15, owner, of the cards: "mainly the picture is the issue the format
 * isn't bad"; of the four options drawn for him, "Do B"). Only the picture changes; the format (CollectibleCard) is
 * untouched.
 *
 * The picture is the player's own last 30 days. A small stadium seen from above sits in the card's empty top right,
 * a court to scale in the middle and the stands round it, one block of seats a day: the oldest just after the tunnel
 * at the top, running clockwise round to today, just before it.
 *   - a day played: its block filled (the stands fill up as the player plays),
 *   - a day without play: its block left empty, a faint tint,
 *   - today: outlined; once played, filled just inside its outline.
 * The 30 days roll on with the calendar, so a card is never all but empty on the 1st of a month. They are the
 * player's own days, counted as the streak counts them (cardDays.ts: on someone else's card, only what the person
 * looking may already see). The cards climb by how the stadium is made, not by what it shows:
 *   - `base`: no stadium. Everyone's start is the page itself (owner, Oct 6: a card "that looks like the background");
 *     earning a first card is what reveals the month.
 *   - `pastel`: the court's colours taken light, the days played in its deep ink, the court in its own surface colour.
 *   - `full`: the court's full-colour box, the days played in its light ink, the court a shade deeper.
 *   - `foil`: the court's deepest colour, the days played stamped in its metal (gold, Night's green, chrome, copper,
 *     lilac), a metal edge, and a shine that crosses now and then.
 * The specials, the same on every court:
 *   - `welcome`: the brand's cream, a certificate's fine second edge, and in the middle, in place of the court, the
 *     CourtSide mark (itself a court) set like a coin's face: "JOINED" over it, the month they joined under it.
 *   - `streak`: fire, and the streak still alive lit as one burning run of blocks, with an ember at its tip that
 *     glows; "30-DAY STREAK" in the head row beside the chevron.
 *   - `platinum`: brushed silver-white metal, the stadium engraved, the days played as graphite inlays; "PLATINUM" in
 *     the head row beside the chevron, where a premium card prints its tier. No rainbow.
 *
 * The stadium never touches a word. On a 402-point phone at the usual text size it sits where it was drawn for him;
 * on a narrower phone, with larger text or a longer line of how they play, it is drawn smaller (and nudged up or down)
 * to keep CLEAR points from every word (placeBowl, from where CollectibleCard measured the words). What moves, moves
 * by position or size only, never by fading.
 *
 * Every colour a face draws comes from this file's palettes, from `themes` by the court's name, or from its props,
 * never from the live `colors` (the gallery draws Night inside a ThemeScope). `look` may read `colors`.
 */

/* ------------------------------------------------------------------------------------------------ the stadium */

/**
 * The bowl at its full size: a superellipse (a rounded oblong between an oval and a box) `a` by `b` points from its
 * middle, its right edge on the card's 16-point margin, its middle 77.5 points down: on a 402-point phone at the
 * usual text size, level with the gap between the head row and the numbers' hairline, clear of every word.
 */
const BOWL = { a: 54, b: 33, n: 3, right: 16, cy: 77.5 };
/**
 * The stands round it: one block of seats a day, `depth` deep, `gap` apart, and the tunnel (a wider gap) at the top
 * where the 30 days begin and end. Inside them, `wall` further in, the field's low wall. All at full size.
 */
const STANDS = { depth: 7.5, gap: 1.5, tunnel: 7, wall: 2.4 };
/** The court in the middle, to scale: 23.77 m long, 10.97 m wide (doubles), drawn 62 points long at full size. */
const COURT_LONG = 62;
/** The least room between the stadium and any word, in points. */
const CLEAR = 8;
/** The smallest the stadium is drawn, of its full size. With less room than that it is left off the card. */
const SMALLEST = 0.6;
/** The card's own padding at its top and foot (CollectibleCard): the stadium stays inside it. */
const PAD_Y = 14;
/** Today, once played: its fill sits this far inside its outline. */
const TODAY_INSET = 1.3;

/** Where the stadium is drawn: its middle, and its size (1 = full). */
interface Place { cx: number; cy: number; s: number }

/**
 * The biggest the stadium can be drawn on a card `w` by `h` points, with no word nearer than CLEAR: full size where
 * it was drawn, when that is clear; otherwise as near its own height as the words allow (up or down half a point at a
 * time), then a size smaller, and so on down to `least` (SMALLEST, or more where the stadium holds words of its own).
 * Its right edge stays on the margin. Null when even that does not fit (the card then has no stadium).
 */
export function placeBowl(w: number, h: number, words: readonly WordBox[], least = SMALLEST): Place | null {
  const right = w - BOWL.right;
  for (let k = 0; k <= Math.round((1 - Math.max(SMALLEST, least)) * 100); k += 1) {
    const s = 1 - k / 100;
    const a = BOWL.a * s;
    const b = BOWL.b * s;
    const cx = right - a;
    for (let j = 0; j <= 160; j += 1) {
      const cy = BOWL.cy + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * 0.5;
      if (cy - b < PAD_Y || cy + b > h - PAD_Y) continue;
      if (words.every((r) => clearOf(r, cx, cy, a, b))) return { cx, cy, s };
    }
  }
  return null;
}

/**
 * Whether a block of words, grown by CLEAR all round, misses the bowl (|x/a|^n + |y/b|^n <= 1). The block's point
 * nearest the bowl's middle, by that measure, is the middle held inside the block.
 */
function clearOf(r: WordBox, cx: number, cy: number, a: number, b: number): boolean {
  const x = Math.min(Math.max(cx, r.x - CLEAR), r.x + r.w + CLEAR) - cx;
  const y = Math.min(Math.max(cy, r.y - CLEAR), r.y + r.h + CLEAR) - cy;
  return Math.abs(x / a) ** BOWL.n + Math.abs(y / b) ** BOWL.n > 1;
}

/** The stadium's own box on the card: what a screen reader names, and where the Welcome card's coin sits. */
const stadiumBox = ({ cx, cy, s }: Place) => ({ left: cx - BOWL.a * s, top: cy - BOWL.b * s, width: 2 * BOWL.a * s, height: 2 * BOWL.b * s });

type Pt = [number, number];
interface Spot { x: number; y: number; nx: number; ny: number }
interface Shape {
  at: (s: number) => Spot;
  /** Each day's block of seats (oldest first), its outline around the bowl's middle. */
  sections: Pt[][];
  /** Where each day's block starts and ends along the rim. */
  spans: [number, number][];
  /** A day's block taken in by TODAY_INSET all round (today's fill, inside its outline). */
  inset: (i: number) => Pt[];
  /** The field's wall. */
  wall: Pt[];
}

const shapes = new Map<number, Shape>();

/** The bowl at size `s`: every day's block, the oldest starting at the top and running clockwise to today. */
function shapeFor(s: number): Shape {
  const key = Math.round(s * 1000);
  const known = shapes.get(key);
  if (known) return known;
  const a = BOWL.a * s;
  const b = BOWL.b * s;
  const depth = STANDS.depth * s;
  const gap = STANDS.gap * s;
  const tunnel = STANDS.tunnel * s;
  const N = 960;
  const xs = new Float64Array(N + 1);
  const ys = new Float64Array(N + 1);
  const cum = new Float64Array(N + 1);
  for (let i = 0; i <= N; i += 1) {
    const t = -Math.PI / 2 + (i / N) * Math.PI * 2;
    const c = Math.cos(t);
    const si = Math.sin(t);
    xs[i] = a * Math.sign(c) * Math.abs(c) ** (2 / BOWL.n);
    ys[i] = b * Math.sign(si) * Math.abs(si) ** (2 / BOWL.n);
    if (i) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  }
  const length = cum[N];
  const at = (raw: number): Spot => {
    const along = ((raw % length) + length) % length;
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= along) lo = mid; else hi = mid;
    }
    const f = (along - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
    const dx = xs[hi] - xs[lo];
    const dy = ys[hi] - ys[lo];
    const len = Math.hypot(dx, dy) || 1;
    // Going clockwise on a screen (y down), the outward normal is the direction turned a quarter to the left.
    return { x: xs[lo] + dx * f, y: ys[lo] + dy * f, nx: dy / len, ny: -dx / len };
  };
  const inward = (p: Spot, by: number): Pt => [p.x - p.nx * by, p.y - p.ny * by];
  const each = (length - tunnel) / CARD_WINDOW;
  const spans = Array.from({ length: CARD_WINDOW }, (_, k): [number, number] => [
    tunnel / 2 + k * each + gap / 2,
    tunnel / 2 + (k + 1) * each - gap / 2,
  ]);
  const block = ([s0, s1]: [number, number], from: number, to: number): Pt[] => {
    const steps = 5;
    const outer = Array.from({ length: steps + 1 }, (_, i) => at(s0 + ((s1 - s0) * i) / steps));
    return [...outer.map((p) => inward(p, from)), ...outer.reverse().map((p) => inward(p, to))];
  };
  const sections = spans.map((span) => block(span, 0, depth));
  const inset = (i: number) => block([spans[i][0] + TODAY_INSET, spans[i][1] - TODAY_INSET], TODAY_INSET, depth - TODAY_INSET);
  const wall = Array.from({ length: 200 }, (_, i) => inward(at((i / 200) * length), depth + STANDS.wall * s));
  const shape = { at, sections, spans, inset, wall };
  shapes.set(key, shape);
  return shape;
}

/** Points around the bowl's middle as a path at (cx, cy). */
const pathOf = (pts: Pt[], cx: number, cy: number, close = true, dy = 0) => `${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(cx + x).toFixed(2)} ${(cy + y + dy).toFixed(2)}`).join(' ')}${close ? ' Z' : ''}`;

/** The colours one card's bowl is drawn in. */
interface Inks {
  /** A day played: a colour, or a gradient (url(#…)). */
  played: string;
  /** A fine edge round a day played (metal's). */
  playedEdge?: string;
  /** A day without play. */
  past: string;
  /** Today's ground inside its outline, until it is played. */
  future: string;
  /** Today's outline. */
  today: string;
  /** Every block cut as an outline in this colour rather than filled (Platinum's engraving). */
  cut?: string;
  /** A light line half a point under every cut: an engraving's lit lower edge. */
  engrave?: string;
  /** The field's wall, or none. */
  wall: string | null;
  /** The court's surface, or none. */
  court: string | null;
  lines: string;
  net: string;
}

/**
 * The bowl: a block of seats for each of the last 30 days round the field's wall, the court (or nothing, where the
 * Welcome card sets its coin) in the middle. Drawn into the card's own Svg. The Streak card lights its run itself
 * (`skip`).
 */
function Bowl({ place, days, inks, court = true, skip }: {
  place: Place;
  days: CardDays;
  inks: Inks;
  /** The court in the middle (the Welcome card sets its coin there instead). */
  court?: boolean;
  /** Days drawn by the face itself (the Streak card's run), as places in `days.played`. */
  skip?: { from: number; to: number } | null;
}) {
  const { cx, cy, s } = place;
  const shape = shapeFor(s);
  const today = CARD_WINDOW - 1;
  const blocks: React.ReactElement[] = [];
  for (let i = 0; i < CARD_WINDOW; i += 1) {
    if (skip && i >= skip.from && i <= skip.to) continue;
    const pts = shape.sections[i];
    const path = pathOf(pts, cx, cy);
    const lit = days.played[i];
    const engraved = inks.engrave ? <Path d={pathOf(pts, cx, cy, true, 0.55)} fill="none" stroke={inks.engrave} strokeWidth={0.6} /> : null;
    if (i === today) {
      // Today, outlined in its own ink: the faint ground inside until it is played, then filled just inside the line.
      blocks.push(
        <React.Fragment key={i}>
          {engraved}
          <Path d={path} fill={lit || inks.cut ? 'none' : inks.future} stroke={inks.today} strokeWidth={inks.cut ? 0.85 : 0.8} strokeLinejoin="round" />
          {lit ? <Path d={pathOf(shape.inset(i), cx, cy)} fill={inks.played} /> : null}
        </React.Fragment>,
      );
    } else if (inks.cut) {
      // Engraved: every block an outline cut into the metal, the days played filled (polished).
      blocks.push(
        <React.Fragment key={i}>
          {engraved}
          <Path d={path} fill={lit ? inks.played : 'none'} stroke={inks.cut} strokeWidth={0.6} strokeLinejoin="round" />
        </React.Fragment>,
      );
    } else if (lit) {
      blocks.push(<Path key={i} d={path} fill={inks.played} stroke={inks.playedEdge ?? 'none'} strokeWidth={inks.playedEdge ? 0.5 : 0} strokeLinejoin="round" />);
    } else {
      blocks.push(<Path key={i} d={path} fill={inks.past} />);
    }
  }
  return (
    <>
      {inks.wall ? <Path d={pathOf(shape.wall, cx, cy)} fill="none" stroke={inks.wall} strokeWidth={0.6} /> : null}
      {blocks}
      {court ? <Court place={place} inks={inks} /> : null}
    </>
  );
}

/**
 * A tennis court from above, to scale, lying across the bowl: its surface (when the card has one), the doubles and
 * singles lines, both service boxes, the centre marks and the net reaching a little past the sidelines to its posts.
 */
function Court({ place: { cx, cy, s }, inks }: { place: Place; inks: Inks }) {
  const long = COURT_LONG * s;
  const m = long / 23.77;
  const half = long / 2;
  const wide = (10.97 * m) / 2;
  const alley = 1.37 * m;
  const box = 6.4 * m;
  const post = 0.914 * m;
  const mark = 1.4 * s;
  const x0 = cx - half;
  const x1 = cx + half;
  const y0 = cy - wide;
  const y1 = cy + wide;
  const lines = (dy: number, ink: string, net: string) => (
    <>
      <Rect x={x0} y={y0 + dy} width={long} height={wide * 2} fill="none" stroke={ink} strokeWidth={0.75} />
      <Line x1={x0} y1={y0 + alley + dy} x2={x1} y2={y0 + alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={x0} y1={y1 - alley + dy} x2={x1} y2={y1 - alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx - box} y1={y0 + alley + dy} x2={cx - box} y2={y1 - alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx + box} y1={y0 + alley + dy} x2={cx + box} y2={y1 - alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx - box} y1={cy + dy} x2={cx + box} y2={cy + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={x0} y1={cy + dy} x2={x0 + mark} y2={cy + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={x1 - mark} y1={cy + dy} x2={x1} y2={cy + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx} y1={y0 - post + dy} x2={cx} y2={y1 + post + dy} stroke={net} strokeWidth={1.1} strokeLinecap="round" />
    </>
  );
  return (
    <>
      {inks.court ? <Rect x={x0} y={y0} width={long} height={wide * 2} fill={inks.court} /> : null}
      {inks.engrave ? lines(0.55, inks.engrave, inks.engrave) : null}
      {lines(0, inks.lines, inks.net)}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------ colours */

/** A court's own colours for the cards that follow the court: Pastel and Foil (today's, checked for every word). */
interface CourtArt {
  /** Pastel: the court's shirt taken light, every word in the shirt's deep tone. */
  pastelFill: string; pastelInk: string; pastelMuted: string;
  /** Foil: the court's deepest colour, its metal (gold), the metal's deep turn (edge), its shine, and the words. */
  foilFill: string; foilGold: string; foilEdge: string; foilShine: string; foilInk: string; foilMuted: string;
}

const CLUB_GOLD = { foilFill: '#1F3B27', foilGold: '#E8C76F', foilEdge: '#9C7631', foilShine: '#FFF4D2', foilInk: '#F3EAD2', foilMuted: '#E0D2AE' };

const COURTS: Record<ThemeName, CourtArt> = {
  default: { pastelFill: '#F4EEDC', pastelInk: '#2B5034', pastelMuted: '#4A5642', ...CLUB_GOLD },
  clean: { pastelFill: '#E3EFE4', pastelInk: '#1E4A2D', pastelMuted: '#355840', ...CLUB_GOLD },
  night: {
    pastelFill: '#DCECDF', pastelInk: '#163A25', pastelMuted: '#2E4D38',
    foilFill: '#0A110D', foilGold: '#8FE3A8', foilEdge: '#3E8A57', foilShine: '#E2FFE9', foilInk: '#E6F4EA', foilMuted: '#BAD7C3',
  },
  ao: {
    pastelFill: '#D5E8F7', pastelInk: '#0E2F4F', pastelMuted: '#23476B',
    foilFill: '#0E2F4F', foilGold: '#CFE1F3', foilEdge: '#6F8FAE', foilShine: '#F2F8FF', foilInk: '#EDF4FB', foilMuted: '#C4D5E6',
  },
  'roland-garros': {
    pastelFill: '#F6DCCB', pastelInk: '#6A2611', pastelMuted: '#74361F',
    foilFill: '#4E1A0C', foilGold: '#F0B595', foilEdge: '#A35A3A', foilShine: '#FFE8DA', foilInk: '#FAE9DE', foilMuted: '#ECCBB7',
  },
  wimbledon: {
    pastelFill: '#E0EDDA', pastelInk: '#1F4424', pastelMuted: '#3A5A3C',
    foilFill: '#2C1736', foilGold: '#D9C8F2', foilEdge: '#8A72B0', foilShine: '#F6F0FF', foilInk: '#F3ECF9', foilMuted: '#D5C8E5',
  },
  'us-open': {
    pastelFill: '#DCE3F0', pastelInk: '#172A4B', pastelMuted: '#2E4166',
    foilFill: '#13233F', foilGold: '#E8C76F', foilEdge: '#9C7631', foilShine: '#FFF4D2', foilInk: '#F3EAD2', foilMuted: '#E0D2AE',
  },
};

/** The Welcome to CourtSide card: the brand's cream and green on every court. */
const WELCOME = { fill: '#F6F1E3', ink: '#2F5A39', muted: '#4C5643', shine: '#FFFDF7' };

/** Fire: orange top left to deep red bottom right; the run burns from deep orange to a pale gold tip. */
const STREAK = {
  fill: '#A42A12', from: '#B9450E', to: '#7E1513', heat: '#E2681A', ink: '#FFF8EE', muted: '#FFEEDD', figure: '#FFF4D6',
  flameCore: '#FFE9A8', flameMid: '#FFB347', flameOuter: '#FF7A2A', edge: '#FFB25C', ember: '#FFC46B',
};

/** Brushed silver-white metal; the bowl cut into it (a grey line with a lit lower edge), the days played as graphite inlays. No rainbow. */
const PLATINUM = {
  fill: '#E7E9ED', light: '#F8F9FB', mid: '#D8DBE0', dark: '#C3C7CE', ink: '#1E2228', muted: '#3F454E', figure: '#16191F',
  grain: '#8F959E', cut: '#6D737D', edgeLight: '#FFFFFF', edgeDark: '#9097A1', shine: '#FFFFFF',
  // The days played: graphite inlays, lighter at the bowl's top and foot, as a polished cut throws the light back.
  inlay: '#6E757F', inlayLight: '#959CA6',
};

/** The Pastel card's words: the court's shirt taken light, every word in its deep tone. */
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

/** The words' colours on each card: today's, but for CourtSide's Full colour box (below). */
function look(tier: CardTier, theme: ThemeName): TierLook {
  const court = cardLook(theme);
  const c = COURTS[theme] ?? COURTS.default;
  switch (tier) {
    case 'full': {
      const full = theme === 'default' ? cardLook('clean') : court;
      // CourtSide's green box is a lighter green than Clean's: its quiet words at 70% of the cream fell to 3.6:1
      // there, so on it they go to 92% (4.9:1 and up). The box itself is flat now (no light corner under the words).
      const nearer = theme === 'default' ? withAlpha(full.ink, 0.92) : null;
      return { ...full, ...(nearer ? { muted: nearer, faint: nearer, eyebrow: nearer } : null), edge: full.dark ? 1 : 0 };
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
      // The page's own ground and words; its only edge a hairline in the page's line colour (as today's Base).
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

/** A #RRGGBB colour, or the fallback (a look's colour may be rgba). */
const hex = (v: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback);

/** How bright a #RRGGBB colour is to the eye (relative luminance, 0 black to 1 white), as contrast is measured. */
function luminance(color: string): number {
  const n = parseInt(color.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The bowl's colours on Pastel and Full colour; Foil's and the specials' are drawn in their faces. */
function ladderInks(tier: 'pastel' | 'full', theme: ThemeName, l: TierLook): Inks {
  const page = themes[theme];
  if (tier === 'pastel') {
    const c = COURTS[theme] ?? COURTS.default;
    const ink = c.pastelInk;
    // The days played in the shirt's deep ink, the court in its own surface colour taken light, its lines white.
    return {
      played: ink, past: withAlpha(ink, 0.15), future: withAlpha(ink, 0.07), today: withAlpha(ink, 0.8),
      wall: withAlpha(ink, 0.16), court: mixHex(c.pastelFill, page.court, 0.32), lines: 'rgba(255, 255, 255, 0.95)', net: '#FFFFFF',
    };
  }
  // Full colour: the days played in the box's own light ink (Night's green, New York's yellow), the court a shade deeper.
  const fill = hex(l.fill, page.cardFill);
  const ink = hex(l.figure, page.cardFigure);
  // A light box with deep words (Melbourne's light blue) gets a court in its surface colour with white lines.
  const lightBox = luminance(fill) > luminance(ink);
  return {
    played: ink, past: withAlpha(ink, 0.2), future: withAlpha(ink, 0.09), today: withAlpha(ink, 0.85),
    wall: withAlpha(ink, 0.18), court: lightBox ? mixHex(fill, page.court, 0.5) : mixHex(fill, '#000000', 0.2),
    lines: lightBox ? 'rgba(255, 255, 255, 0.95)' : withAlpha(ink, 0.72), net: lightBox ? '#FFFFFF' : ink,
  };
}

/* ------------------------------------------------------------------------------------------------ the faces */

/** What the picture says to a screen reader: the 30 days, and on the Welcome card the month they joined. None on Base. */
function pictureSaid(tier: CardTier, days: CardDays, joinedAt: string): string | null {
  if (tier === 'base') return null;
  const month = (() => {
    if (tier !== 'welcome') return '';
    const joined = new Date(joinedAt);
    return Number.isNaN(joined.getTime()) ? '' : joined.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  })();
  return month ? `Joined ${month}. ${cardDaysSpoken(days)}` : cardDaysSpoken(days);
}

/**
 * A collected card's picture, laid under its words. Base has none. The stadium is placed once both the card and its
 * words are laid out; one box over it carries the picture's words for a screen reader.
 */
function Face({ tier, look: l, theme, joinedAt, radius, still: asked, days, room }: CardFaceProps) {
  const reduce = useReducedMotion();
  const still = asked || reduce;
  const [{ w, h }, onLayout] = useBox();
  const { fontScale } = useWindowDimensions();
  const place = useMemo(() => {
    if (!w || !room || tier === 'base') return null;
    // The words are measured from the card's outer edge, the picture from inside its border.
    const e = l.edge;
    const words = e ? room.words.map((r) => ({ ...r, x: r.x - e, y: r.y - e })) : room.words;
    return placeBowl(w, h, words, tier === 'welcome' ? coinLeast(fontScale) : SMALLEST);
  }, [w, h, room, tier, l.edge, fontScale]);
  // Everyone's start is the page itself (owner, Oct 6): no picture. A first earned card is what reveals the month.
  if (tier === 'base') return null;
  const said = pictureSaid(tier, days, joinedAt) ?? undefined;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? <Art tier={tier} l={l} theme={theme} w={w} h={h} place={place} days={days} radius={radius} still={still} /> : null}
      {place ? (
        <View testID="card-stadium" accessibilityRole="image" accessibilityLabel={said} style={[styles.stadium, stadiumBox(place)]}>
          {tier === 'welcome' ? <Coin place={place} joinedAt={joinedAt} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export const ART: CardArtSet = {
  id: 'B',
  idea: 'B: Your month, the last 30 days set around a court and filled in as you play',
  look,
  Face,
  spoken: pictureSaid,
};

/** One card's picture, for its own kind of card, on a card `w` by `h`; the stadium where `place` says (none while null). */
function Art({ tier, l, theme, w, h, place, days, radius, still }: {
  tier: Exclude<CardTier, 'base'>;
  l: TierLook;
  theme: ThemeName;
  w: number;
  h: number;
  place: Place | null;
  days: CardDays;
  radius: number;
  still: boolean;
}) {
  switch (tier) {
    case 'pastel':
    case 'full':
      return <LadderFace tier={tier} theme={theme} l={l} w={w} h={h} place={place} days={days} radius={radius} />;
    case 'foil': return <FoilFace c={COURTS[theme] ?? COURTS.default} w={w} h={h} place={place} days={days} radius={radius} still={still} />;
    case 'welcome': return <WelcomeFace w={w} h={h} place={place} days={days} radius={radius} />;
    case 'streak': return <StreakFace w={w} h={h} place={place} days={days} radius={radius} still={still} />;
    case 'platinum': return <PlatinumFace w={w} h={h} place={place} days={days} radius={radius} still={still} />;
    default: return null;
  }
}

/**
 * Pastel and Full colour: the card's own flat ground (the frame's fill) with the bowl printed on it, and a breath of
 * tone toward the foot, always away from the words' colour (the old Full colour's light corner under light words is
 * what dropped them under 4.5:1).
 */
function LadderFace({ tier, theme, l, w, h, place, days, radius }: { tier: 'pastel' | 'full'; theme: ThemeName; l: TierLook; w: number; h: number; place: Place | null; days: CardDays; radius: number }) {
  const id = useSvgId(`ladder${tier}`);
  const inks = useMemo(() => ladderInks(tier, theme, l), [tier, theme, l]);
  const page = themes[theme];
  // The breath at the foot always moves the ground away from the words: deeper under light words (a dark box), lighter
  // under dark ones (Melbourne's light-blue box, whose small navy words a shade dropped under 4.5:1), the shirt's own
  // ink at a whisper on Pastel. Judged by the colours themselves: a look's `dark` is the page's, not the box's.
  const lightWords = luminance(hex(l.ink, page.text)) > luminance(hex(l.fill, page.cardFill));
  const shade = tier === 'pastel' ? hex(COURTS[theme]?.pastelInk ?? '#000000', '#000000') : lightWords ? '#000000' : '#FFFFFF';
  const deep = tier === 'pastel' ? 0.035 : lightWords ? 0.1 : 0.14;
  const gradient = `${id}shade${theme}${shade.slice(1)}`;
  return (
    <>
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id={gradient} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={shade} stopOpacity={0} />
            <Stop offset="1" stopColor={shade} stopOpacity={deep} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${gradient})`} />
        {place ? <Bowl place={place} days={days} inks={inks} /> : null}
      </Svg>
      {tier === 'pastel' ? <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(hex(COURTS[theme]?.pastelInk ?? page.text, page.text), 0.14) }]} /> : null}
    </>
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
 * A soft band of light crossing the card now and then (Foil, Platinum), moved only by a transform. At rest (still,
 * and between crossings) it waits off the card's left edge, so a picture never has a stripe across its words.
 */
function Shine({ w, h, color, peak, every, id }: { w: number; h: number; color: string; peak: number; every: number; id: string }) {
  const band = 96;
  const travel = w + band * 2.4;
  const sweep = useSharedValue(0);
  useEffect(() => {
    sweep.value = withDelay(1400, withRepeat(withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(1, { duration: 2300, easing: Easing.inOut(Easing.quad) }),
      withDelay(every, withTiming(1, { duration: 0 })),
    ), -1));
    return () => cancelAnimation(sweep);
  }, [sweep, every]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -band * 1.8 + sweep.value * travel }, { rotate: '20deg' }] }));
  return (
    <Reanimated.View style={[styles.sheen, { width: band, height: h * 2.4, top: -h * 0.7 }, style]}>
      <Svg width={band} height={h * 2.4}>
        <Defs>
          <LinearGradient id={`${id}sheen`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset="0.5" stopColor={color} stopOpacity={peak} />
            <Stop offset="0.6" stopColor={color} stopOpacity={peak * 0.4} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={band} height={h * 2.4} fill={`url(#${id}sheen)`} />
      </Svg>
    </Reanimated.View>
  );
}

/**
 * Foil: the court's deepest colour falling a shade deeper to the foot, the bowl stamped in the court's metal (each day
 * played a block of foil, light to deep across the bowl, with a fine lit edge), the court's surface touched with the
 * metal, a metal edge round the card, and a band of shine that crosses every few seconds.
 */
function FoilFace({ c, w, h, place, days, radius, still }: { c: CourtArt; w: number; h: number; place: Place | null; days: CardDays; radius: number; still: boolean }) {
  const id = `${useSvgId('foil')}${c.foilGold.slice(1)}`;
  const inks: Inks = {
    played: `url(#${id}metal)`, playedEdge: withAlpha(c.foilShine, 0.55), past: withAlpha(c.foilGold, 0.16), future: withAlpha(c.foilGold, 0.07),
    today: withAlpha(c.foilGold, 0.9), wall: withAlpha(c.foilGold, 0.24),
    court: mixHex(c.foilFill, c.foilGold, 0.07), lines: withAlpha(c.foilGold, 0.74), net: c.foilGold,
  };
  return (
    <>
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id={`${id}shade`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#000000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.14} />
          </LinearGradient>
          {place ? (
            <LinearGradient
              id={`${id}metal`}
              x1={place.cx - BOWL.a * place.s} y1={place.cy - BOWL.b * place.s} x2={place.cx + BOWL.a * place.s} y2={place.cy + BOWL.b * place.s}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={c.foilShine} />
              <Stop offset="0.3" stopColor={c.foilGold} />
              <Stop offset="0.55" stopColor={mixHex(c.foilGold, c.foilEdge, 0.55)} />
              <Stop offset="0.78" stopColor={c.foilGold} />
              <Stop offset="1" stopColor={c.foilShine} />
            </LinearGradient>
          ) : null}
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}shade)`} />
        {place ? <Bowl place={place} days={days} inks={inks} /> : null}
      </Svg>
      {!still ? <Shine w={w} h={h} color={c.foilShine} peak={0.13} every={4200} id={id} /> : null}
      <Edge
        w={w} h={h} id={id} radius={radius} width={2}
        stops={[[0, c.foilShine], [0.22, c.foilGold], [0.48, c.foilEdge], [0.7, c.foilShine], [1, c.foilEdge]]}
        inner={withAlpha(c.foilGold, 0.28)}
      />
    </>
  );
}

/**
 * Welcome to CourtSide: the brand's cream, a certificate's fine second edge, and the bowl in the brand's green with
 * no court in its middle: the Welcome card's coin sits there instead (Coin).
 */
function WelcomeFace({ w, h, place, days, radius }: { w: number; h: number; place: Place | null; days: CardDays; radius: number }) {
  const ink = WELCOME.ink;
  const inks: Inks = {
    played: ink, past: withAlpha(ink, 0.15), future: withAlpha(ink, 0.07), today: withAlpha(ink, 0.8),
    wall: withAlpha(ink, 0.18), court: null, lines: ink, net: ink,
  };
  return (
    <>
      <View style={[styles.inner, { borderRadius: Math.max(0, radius - 4), borderColor: withAlpha(ink, 0.2) }]} />
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        {place ? <Bowl place={place} days={days} inks={inks} court={false} /> : null}
      </Svg>
    </>
  );
}

/**
 * The Welcome card's coin, in the middle of its stadium where the others have their court: the CourtSide mark (itself
 * a court), "JOINED" over it and the month they joined under it. At full size it is laid out as drawn ("JOINED" 2.5
 * over a 17-point mark, the month 2 under it). The words grow with the phone's text size, within the shared cap, and
 * are never drawn over the stands: the field inside them is a rounded oblong, narrower toward its top and foot, so
 * in a smaller stadium, or with larger words, the three close up and the mark gets smaller, and below 11 points the
 * mark is left out and the two lines sit either side of the middle. Where a line is still too wide there (a phone's
 * largest text sizes on its narrowest screens), it shrinks a little to fit, as the app's other one-line words do
 * (textScale oneLine), never below 3/4 of its size.
 */
const COIN = {
  mark: 17, smallest: 11, over: 2.5, under: 2, line: 11,
  /** About how wide each letter of the legend is, at its own size (9-point semibold capitals, 0.8 apart): a guess until the lines are read. */
  letter: 6.4,
  /** The capitals' ink in a line: from a fifth of the way down its height to four fifths. */
  inkTop: 0.2, inkFoot: 0.8,
  /** How close the words may come to the field's wall. */
  room: 1,
  /** The least a line may shrink to fit (a phone's one-line words; a browser cannot shrink words, but never grows them either). */
  shrink: 0.75,
  /**
   * The stadium's least size is worked out before the lines are read, so it allows for lines this much wider than
   * guessed (a wide month, a wider font): at that size the real lines still fit.
   */
  spare: 1.06,
};

/** One line of the coin's legend: its height as drawn and how wide its words are. */
interface CoinLine { h: number; w: number }

/**
 * Where the coin's mark and lines go, relative to its middle, and how wide each line may be drawn there; `fits` when
 * each line fits that width (shrunk as far as was allowed, or not at all).
 */
interface CoinPlan { mark: number; overTop: number; underTop: number; overWidth: number; underWidth: number; fits: boolean }

/** The field's half-width at `y` from its middle (0 past its top or foot), in a stadium of size `s`, kept COIN.room off its wall. */
function fieldHalf(s: number, y: number): number {
  const inside = STANDS.depth + STANDS.wall;
  const fa = (BOWL.a - inside) * s - COIN.room;
  const fb = (BOWL.b - inside) * s - COIN.room;
  const t = Math.abs(y) / fb;
  return t >= 1 ? 0 : fa * Math.cbrt(1 - t ** BOWL.n);
}

/**
 * The coin's layout in a stadium of size `s` for lines this tall and wide: as drawn when it fits, else the three closer
 * with the mark as large as fits (down to COIN.smallest), else no mark. `shrink` is how far a line may shrink to fit
 * (1: not at all). Each line may be drawn as wide as the field is at its capitals' outer edge.
 */
function coinPlan(s: number, over: CoinLine, under: CoinLine, shrink: number): CoinPlan {
  const plan = (mark: number, gapOver: number, gapUnder: number, give: number): CoinPlan => {
    const overTop = mark ? -mark / 2 - gapOver - over.h : -1 - over.h;
    const underTop = mark ? mark / 2 + gapUnder : 1;
    const overWidth = 2 * fieldHalf(s, overTop + over.h * COIN.inkTop);
    const underWidth = 2 * fieldHalf(s, underTop + under.h * COIN.inkFoot);
    const fits = over.w * give <= overWidth && under.w * give <= underWidth && fieldHalf(s, mark / 2) >= mark / 2;
    return { mark, overTop, underTop, overWidth, underWidth, fits };
  };
  const drawn = plan(COIN.mark, COIN.over, COIN.under, 1);
  if (drawn.fits) return drawn;
  for (let mark = COIN.mark; mark >= COIN.smallest; mark -= 0.5) {
    const closer = plan(mark, 1, 1, 1);
    if (closer.fits) return closer;
  }
  const bare = plan(0, 0, 0, 1);
  return bare.fits || shrink >= 1 ? bare : plan(0, 0, 0, shrink);
}

/**
 * How far a line may shrink to fit when the stadium's least size is worked out: a phone shrinks it (oneLine), a
 * browser cannot, so there the stadium stays large enough for the lines as they are (a browser's text never grows).
 */
const coinShrink = Platform.OS === 'web' ? 1 : COIN.shrink;

/** The coin's lines before they are measured, at the phone's text size (within the cap). */
const coinLines = (fontScale: number, month: string): [CoinLine, CoinLine] => {
  const k = Math.min(Math.max(1, fontScale), TextScale.TITLE);
  return [{ h: COIN.line * k, w: 'JOINED'.length * COIN.letter * k }, { h: COIN.line * k, w: month.length * COIN.letter * k }];
};

/** The least size of the Welcome card's stadium that still holds its coin's two lines, as large as they are drawn. */
function coinLeast(fontScale: number): number {
  const [over, under] = coinLines(fontScale, 'MMM YYYY').map((l) => ({ h: l.h, w: l.w * COIN.spare }));
  for (let k = Math.round(SMALLEST * 100); k < 100; k += 1) {
    if (coinPlan(k / 100, over, under, coinShrink).fits) return k / 100;
  }
  return 1;
}

/** The month they joined, as the coin prints it ("OCT 2025"); empty when it is not known. */
const joinedMonth = (joinedAt: string) => {
  const joined = new Date(joinedAt);
  return Number.isNaN(joined.getTime()) ? '' : joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
};

function Coin({ place, joinedAt }: { place: Place; joinedAt: string }) {
  const when = joinedMonth(joinedAt);
  const { fontScale } = useWindowDimensions();
  // Each line's height and width at the phone's text size (within the cap), read from a hidden copy of it that is never
  // held to a width, so never shrunk: the lines drawn are held to the field and may shrink, and a phone then reports
  // them smaller than they are. Until the copies are read, a guess.
  const [sizes, setSizes] = useState<Record<'over' | 'under', CoinLine | null>>({ over: null, under: null });
  const [guessOver, guessUnder] = coinLines(fontScale, when);
  const read = (which: 'over' | 'under') => (e: LayoutChangeEvent) => {
    const { height: h } = e.nativeEvent.layout;
    // A browser reports a width in whole points, maybe rounded down: allow the half point it may have lost.
    const w = e.nativeEvent.layout.width + (Platform.OS === 'web' ? 0.5 : 0);
    setSizes((was) => {
      const got = was[which];
      return got && Math.abs(got.w - w) < 0.25 && Math.abs(got.h - h) < 0.25 ? was : { ...was, [which]: { w, h } };
    });
  };
  const { s } = place;
  // The coin's middle, in the stadium's own box.
  const mx = BOWL.a * s;
  const my = BOWL.b * s;
  const plan: CoinPlan = when
    ? coinPlan(s, sizes.over ?? guessOver, sizes.under ?? guessUnder, COIN.shrink)
    : { mark: COIN.mark, overTop: 0, underTop: 0, overWidth: 0, underWidth: 0, fits: true };
  // Each line sits centred in a row as wide as the field is there; one too wide for it shrinks to fit (a phone's
  // one-line words, down to COIN.shrink).
  const line = (text: string, top: number, room: number) => (
    <View style={[styles.legendRow, { left: mx - room / 2, top: my + top, width: room }]}>
      <Text {...oneLine(TextScale.TITLE, COIN.shrink)} numberOfLines={1} style={[styles.legend, { color: WELCOME.muted }]}>{text}</Text>
    </View>
  );
  return (
    <>
      {when ? (
        <View aria-hidden pointerEvents="none" style={styles.legendCopies}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} onLayout={read('over')} style={[styles.legend, styles.legendCopy]}>JOINED</Text>
          <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} onLayout={read('under')} style={[styles.legend, styles.legendCopy]}>{when}</Text>
        </View>
      ) : null}
      {when ? line('JOINED', plan.overTop, plan.overWidth) : null}
      {plan.mark ? (
        <View style={[styles.welcomeMark, { left: mx - plan.mark / 2, top: my - plan.mark / 2, width: plan.mark, height: plan.mark }]}>
          <BrandMark size={plan.mark} color={WELCOME.ink} weight={1.35} />
        </View>
      ) : null}
      {when ? line(when, plan.underTop, plan.underWidth) : null}
    </>
  );
}

/** The run's fire `t` of the way round it, from its start (0: deep orange) to its tip (1: pale gold). */
function fireAt(t: number): string {
  const k = Math.min(1, Math.max(0, t));
  return k <= 0.6 ? mixHex(STREAK.flameOuter, STREAK.flameMid, k / 0.6) : mixHex(STREAK.flameMid, STREAK.flameCore, (k - 0.6) / 0.4);
}

/**
 * Streak: fire (orange top left to deep red bottom right) with the bowl in the fire's pale ink, and the streak still
 * alive lit as one run of blocks round the stands, from the day it began to its last day, burning from deep orange to
 * a pale gold tip, each block in a soft heat, with an ember at the tip that glows (a transform; still, it rests lit).
 * Days played outside the run are embers. "30-DAY STREAK" sits in the head row beside the chevron.
 */
function StreakFace({ w, h, place, days, radius, still }: { w: number; h: number; place: Place | null; days: CardDays; radius: number; still: boolean }) {
  const f = STREAK;
  const id = useSvgId('streak');
  const run = days.run;
  const today = CARD_WINDOW - 1;
  const inks: Inks = {
    played: f.ember, past: withAlpha(f.ink, 0.16), future: withAlpha(f.ink, 0.08), today: withAlpha(f.ink, 0.9),
    wall: withAlpha(f.ink, 0.2), court: mixHex(f.fill, '#000000', 0.2), lines: withAlpha(f.ink, 0.6), net: withAlpha(f.ink, 0.8),
  };
  // The run burns round the stands, from where it starts (its first block, or the tunnel when it began before these 30
  // days) to its tip, the middle of its last block, where the ember is: each block in the fire's colour for how far
  // round the run its middle is (fireAt). A straight gradient from start to tip split a run reaching most of the way
  // round, as a 30-day one does, into a pale half and a deep one.
  const lit = useMemo(() => {
    if (!run || !place) return null;
    const shape = shapeFor(place.s);
    const mid = (STANDS.depth * place.s) / 2;
    const middle = (p: Spot) => ({ x: place.cx + p.x - p.nx * mid, y: place.cy + p.y - p.ny * mid });
    const centre = (i: number) => (shape.spans[i][0] + shape.spans[i][1]) / 2;
    const from = run.before ? 0 : shape.spans[run.from][0];
    const tip = centre(run.to);
    const burn = (i: number) => fireAt((centre(i) - from) / Math.max(1e-6, tip - from));
    return { shape, burn, tip: middle(shape.at(tip)) };
  }, [run, place]);
  const glow = useSharedValue(0);
  // The ember's glow runs only while there is an ember to show (a card with no streak alive draws none).
  const glowing = !!lit;
  useEffect(() => {
    if (still || !glowing) {
      cancelAnimation(glow);
      glow.value = 0.5;
      return undefined;
    }
    glow.value = withRepeat(withSequence(
      withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) }),
      withTiming(0.3, { duration: 380, easing: Easing.inOut(Easing.quad) }),
      withTiming(0.8, { duration: 440, easing: Easing.inOut(Easing.quad) }),
      withTiming(0, { duration: 600, easing: Easing.inOut(Easing.quad) }),
    ), -1);
    return () => cancelAnimation(glow);
  }, [glow, still, glowing]);
  const ember = useAnimatedStyle(() => ({ transform: [{ scale: 0.82 + glow.value * 0.36 }] }));
  const size = 14 * (place?.s ?? 1);
  const blocks = run && lit && place ? Array.from({ length: run.to - run.from + 1 }, (_, k) => run.from + k) : [];
  return (
    <>
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id={`${id}fire`} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={f.from} />
            <Stop offset="0.5" stopColor={f.fill} />
            <Stop offset="1" stopColor={f.to} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}fire)`} />
        {place ? <Bowl place={place} days={days} inks={inks} skip={run} /> : null}
        {lit && place ? blocks.map((i) => (
          <Path key={`h${i}`} d={pathOf(lit.shape.sections[i], place.cx, place.cy)} fill={f.heat} fillOpacity={0.5} stroke={f.heat} strokeOpacity={0.4} strokeWidth={2.6} strokeLinejoin="round" />
        )) : null}
        {lit && place ? blocks.map((i) => (
          // Today, in the run: outlined as every card has it, the burn just inside the line.
          <Path key={i} d={pathOf(i === today ? lit.shape.inset(i) : lit.shape.sections[i], place.cx, place.cy)} fill={lit.burn(i)} />
        )) : null}
        {lit && place && run?.to === today ? (
          <Path d={pathOf(lit.shape.sections[today], place.cx, place.cy)} fill="none" stroke={inks.today} strokeWidth={0.8} strokeLinejoin="round" />
        ) : null}
      </Svg>
      {lit ? (
        <Reanimated.View style={[styles.ember, { left: lit.tip.x - size / 2, top: lit.tip.y - size / 2, width: size, height: size }, ember]}>
          <Svg width={size} height={size} viewBox="0 0 14 14">
            <Circle cx={7} cy={7} r={5.2} fill={f.flameCore} fillOpacity={0.28} />
            <Circle cx={7} cy={7} r={3.3} fill={f.flameCore} fillOpacity={0.6} />
            <Circle cx={7} cy={7} r={1.8} fill="#FFFFFF" fillOpacity={0.92} />
          </Svg>
        </Reanimated.View>
      ) : null}
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.headStamp, { color: f.ink }]}>30-DAY STREAK</Text>
      <Edge w={w} h={h} id={id} radius={radius} width={1.5} stops={[[0, f.edge, 0.95], [0.5, f.heat, 0.6], [1, f.edge, 0.45]]} inner={withAlpha(f.ink, 0.18)} />
    </>
  );
}

/**
 * Platinum, the rarest: brushed silver-white metal (bands of light as a polished bar throws them back, a fine grain
 * running across), the bowl and court cut into it (grey lines with a lit lower edge), the days played as graphite inlays,
 * a silver edge, and a soft sheen that crosses now and then. "PLATINUM" sits in the head row beside the chevron, where
 * a premium card prints its tier.
 */
function PlatinumFace({ w, h, place, days, radius, still }: { w: number; h: number; place: Place | null; days: CardDays; radius: number; still: boolean }) {
  const f = PLATINUM;
  const id = useSvgId('plat');
  const brush = useMemo(() => {
    const r = seeded(29);
    return Array.from({ length: 150 }, () => ({ y: r(), x: r() * 0.7 - 0.1, len: 0.45 + r() * 0.8, width: 0.3 + r() * 0.45, light: r() > 0.45, alpha: 0.06 + r() * 0.15 }));
  }, []);
  const inks: Inks = {
    played: `url(#${id}polish)`, past: withAlpha(f.cut, 0.16), future: withAlpha(f.cut, 0.3), today: f.muted,
    cut: withAlpha(f.cut, 0.62), engrave: withAlpha(f.edgeLight, 0.95), wall: withAlpha(f.cut, 0.32),
    court: mixHex(f.mid, f.dark, 0.25), lines: withAlpha(f.cut, 0.62), net: withAlpha(f.cut, 0.8),
  };
  return (
    <>
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id={`${id}bands`} x1="0" y1="0" x2={w * 0.35} y2={h} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={f.light} />
            <Stop offset="0.3" stopColor={f.mid} />
            <Stop offset="0.52" stopColor={f.light} />
            <Stop offset="0.78" stopColor={f.fill} />
            <Stop offset="1" stopColor={f.dark} />
          </LinearGradient>
          {place ? (
            <LinearGradient id={`${id}polish`} x1={place.cx} y1={place.cy - BOWL.b * place.s} x2={place.cx} y2={place.cy + BOWL.b * place.s} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.inlayLight} />
              <Stop offset="0.55" stopColor={f.inlay} />
              <Stop offset="1" stopColor={f.inlayLight} />
            </LinearGradient>
          ) : null}
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}bands)`} />
        {brush.map((b, i) => <Line key={i} x1={b.x * w} y1={b.y * h} x2={(b.x + b.len) * w} y2={b.y * h} stroke={b.light ? f.shine : f.grain} strokeOpacity={b.light ? b.alpha * 1.4 : b.alpha * 0.45} strokeWidth={b.width} />)}
        {place ? <Bowl place={place} days={days} inks={inks} /> : null}
      </Svg>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.headStamp, { color: f.muted }]}>PLATINUM</Text>
      {!still ? <Shine w={w} h={h} color={f.shine} peak={0.4} every={5200} id={id} /> : null}
      <Edge w={w} h={h} id={id} radius={radius} width={1.5} stops={[[0, f.edgeLight], [0.28, f.edgeDark], [0.52, f.edgeLight], [0.8, f.edgeDark], [1, f.edgeLight]]} inner={withAlpha(f.edgeLight, 0.9)} />
    </>
  );
}

const styles = StyleSheet.create({
  /*
   * A special card's stamp in spaced capitals in the head row, ending 8 points before the chevron (16 margin + 15
   * chevron + 8), its middle level with "Tennis profile"'s.
   */
  headStamp: { position: 'absolute', right: 39, top: 18, ...font('600'), fontSize: 10, lineHeight: 13, letterSpacing: 1.1 },
  // The stadium's own box (a screen reader's one picture); the Welcome card's coin is laid out inside it.
  stadium: { position: 'absolute' },
  // The Welcome card's legend inside the bowl, over and under the mark, as on a coin ("JOINED", "OCT 2025"): each line
  // centred in a row as wide as the field is there.
  legendRow: { position: 'absolute', alignItems: 'center' },
  // The hidden copies of the legend's lines, each as wide as its words: a box anchored to the stadium's right edge,
  // reaching back over the card (never past it, so a browser page never widens).
  legendCopies: { position: 'absolute', right: 0, top: 0, width: 240, alignItems: 'flex-end' },
  legendCopy: { color: 'transparent' },
  legend: { textAlign: 'center', ...font('600'), fontSize: 9, lineHeight: 11, letterSpacing: 0.8 },
  welcomeMark: { position: 'absolute' },
  // A certificate's fine second edge just inside the first (the Welcome card's).
  inner: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 0.75 },
  sheen: { position: 'absolute', left: 0 },
  ember: { position: 'absolute' },
});
