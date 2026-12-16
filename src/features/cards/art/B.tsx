import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { BrandMark } from '@/components/BrandMark';
import { cardLook, type CardLook } from '@/components/session/SessionCard';
import { demoSessions } from '@/data/mock/sessions';
import { CURRENT_USER_ID } from '@/data/mock/users';
import { mixHex } from '@/features/activity/zones';
import { localDay } from '@/features/practice/stats';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, withAlpha } from '@/theme';
import { themes, type ThemeName } from '@/theme/ThemeProvider';
import type { CardTier } from '../tiers';
import { seeded, useBox, useSvgId } from './kit';
import type { CardArtSet, CardFaceProps, TierLook } from './types';

/*
 * DIRECTION B, "Your season" (Dec 15, owner: "Cards should have a slight remake in design give me some options, mainly
 * the picture is the issue the format isn't bad"). Only the picture changes; the format (CollectibleCard) is untouched.
 *
 * The picture is the player's own month. A stadium seen from above sits in the card's empty top right, a court to
 * scale in the middle and the stands round it, one block of seats for each day of this month, starting at the tunnel
 * at the top and running clockwise:
 *   - a day played: its block filled (the stands fill up as the player plays),
 *   - a day gone by without play: its block left empty, a faint tint,
 *   - today, not played yet: its block outlined,
 *   - the days still to come: fainter still.
 * So no two players' cards look alike, and a card fills in as its player plays; the cards themselves are earned by
 * days played in a month (tiers.ts), which is what the stands count. The cards climb by how the picture is made, not
 * by what it shows: the same stadium is printed, then inked, then foil-stamped, then engraved.
 *   - `base`: the page's own ground and greys, no colour (it already shows the month filling in).
 *   - `pastel`: the court's colours taken light, the days played in its deep ink, the court in its own surface colour.
 *   - `full`: the court's full-colour box, the days played in its light ink, the court a shade deeper.
 *   - `foil`: the court's deepest colour, the days played stamped in its metal (gold, Night's green, chrome, copper,
 *     lilac), a metal edge, and a shine that crosses now and then.
 * The specials, the same on every court:
 *   - `welcome`: the brand's cream, a certificate's fine second edge, and in the middle, in place of the court, the
 *     CourtSide mark (itself a court) set like a coin's face: "JOINED" over it, the month they joined under it.
 *   - `streak`: fire, and the streak still alive lit as one burning run of blocks, with an ember at its tip that
 *     glows; "30-DAY STREAK" in the head row.
 *   - `platinum`: brushed silver-white metal, the stadium engraved, the days played as graphite inlays; "PLATINUM" in
 *     the head row, where a premium card prints its tier. No rainbow.
 *
 * The days come from the player's log (sessions, as the profile's streak counts them). The card's format does not yet
 * hand the art its player, so until it does (one prop, see `seasonNow`) this reads the demo player's own log: the
 * gallery shows only the demo player (Alex Rivera), so every card there shows Alex's real December.
 *
 * Every colour a face draws comes from this file's palettes, from `themes` by the court's name, or from its props,
 * never from the live `colors` (the gallery draws Night inside a ThemeScope). `look` may read `colors`.
 */

/* ------------------------------------------------------------------------------------------------ the season */

/** One month of play, as the picture draws it. */
export interface Season {
  /** Days in this month (28 to 31). */
  days: number;
  /** Today's date in the month. */
  today: number;
  /** played[d]: something logged on day d of this month (index 0 unused). */
  played: boolean[];
  /** The streak still alive: its first and last day in this month, and whether it began in an earlier month. */
  run: { from: number; to: number; before: boolean } | null;
}

/** The month a set of logged days ("2026-12-14") makes, as of `now`. */
export function seasonOf(logged: ReadonlySet<string>, now: Date = new Date()): Season {
  const y = now.getFullYear();
  const m = now.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const today = now.getDate();
  const key = (d: number) => localDay(new Date(y, m, d, 12));
  const played = Array.from({ length: days + 1 }, (_, d) => d >= 1 && d <= today && logged.has(key(d)));
  // A streak lasts through today even before today is played (the profile's rule): it ends today or yesterday.
  const to = played[today] ? today : today > 1 && played[today - 1] ? today - 1 : 0;
  let run: Season['run'] = null;
  if (to >= 1) {
    let from = to;
    while (from > 1 && played[from - 1]) from -= 1;
    run = { from, to, before: from === 1 && logged.has(key(0)) };
  }
  return { days, today, played, run };
}

/**
 * The season the cards draw. To ship: CollectibleCard hands the Face its player's logged days (a `logged` prop) and
 * this goes; until then, the demo player's own log (src/data/mock/sessions), the only player the gallery shows.
 */
function seasonNow(): Season {
  return seasonOf(new Set(demoSessions.filter((s) => s.userId === CURRENT_USER_ID).map((s) => s.day)));
}

/* ------------------------------------------------------------------------------------------------ the bowl */

/**
 * The bowl: a stadium seen from above, a superellipse (a rounded oblong between an oval and a box) `a` by `b` points
 * from its middle, its right edge on the card's 16-point margin, its middle level with the gap between the head row
 * and the numbers' hairline, so it never sits under a word.
 */
const BOWL = { a: 54, b: 33, n: 3, right: 16, cy: 77.5 };
/**
 * The stands round it: one block of seats a day, `depth` deep, `gap` apart, and the tunnel (a wider gap) at the top
 * where the month begins and ends. Inside them, `wall` further in, the field's low wall.
 */
const STANDS = { depth: 7.5, gap: 1.5, tunnel: 7, wall: 2.4 };
/** The court in the middle, to scale: 23.77 m long, 10.97 m wide (doubles), drawn 62 points long. */
const COURT_LONG = 62;

type Pt = [number, number];
interface Spot { x: number; y: number; nx: number; ny: number }
interface Shape {
  at: (s: number) => Spot;
  /** Day d's block of seats (index d - 1), its outline around the bowl's middle. */
  sections: Pt[][];
  /** Where day d's block starts and ends along the rim. */
  spans: [number, number][];
  /** The field's wall. */
  wall: Pt[];
}

const shapes = new Map<number, Shape>();

/** The bowl for a month of `days`: every day's block, the month starting at the top and running clockwise. */
function shapeFor(days: number): Shape {
  const known = shapes.get(days);
  if (known) return known;
  const N = 960;
  const xs = new Float64Array(N + 1);
  const ys = new Float64Array(N + 1);
  const cum = new Float64Array(N + 1);
  for (let i = 0; i <= N; i += 1) {
    const t = -Math.PI / 2 + (i / N) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    xs[i] = BOWL.a * Math.sign(c) * Math.abs(c) ** (2 / BOWL.n);
    ys[i] = BOWL.b * Math.sign(s) * Math.abs(s) ** (2 / BOWL.n);
    if (i) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  }
  const length = cum[N];
  const at = (raw: number): Spot => {
    const s = ((raw % length) + length) % length;
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    const f = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
    const dx = xs[hi] - xs[lo];
    const dy = ys[hi] - ys[lo];
    const len = Math.hypot(dx, dy) || 1;
    // Going clockwise on a screen (y down), the outward normal is the direction turned a quarter to the left.
    return { x: xs[lo] + dx * f, y: ys[lo] + dy * f, nx: dy / len, ny: -dx / len };
  };
  const inward = (p: Spot, depth: number): Pt => [p.x - p.nx * depth, p.y - p.ny * depth];
  const each = (length - STANDS.tunnel) / days;
  const spans = Array.from({ length: days }, (_, k): [number, number] => [
    STANDS.tunnel / 2 + k * each + STANDS.gap / 2,
    STANDS.tunnel / 2 + (k + 1) * each - STANDS.gap / 2,
  ]);
  const sections = spans.map(([s0, s1]) => {
    const steps = 5;
    const outer = Array.from({ length: steps + 1 }, (_, i) => at(s0 + ((s1 - s0) * i) / steps));
    return [...outer.map((p) => inward(p, 0)), ...outer.reverse().map((p) => inward(p, STANDS.depth))];
  });
  const wall = Array.from({ length: 200 }, (_, i) => inward(at((i / 200) * length), STANDS.depth + STANDS.wall));
  const shape = { at, sections, spans, wall };
  shapes.set(days, shape);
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
  /** A day gone by without play. */
  past: string;
  /** A day still to come. */
  future: string;
  /** Today's outline, not played yet. */
  today: string;
  /** Every block cut as an outline in this colour rather than filled (Platinum's engraving). */
  cut?: string;
  /** A light line half a point under every cut: an engraving's lit lower edge. */
  engrave?: string;
  /** The field's wall, or none. */
  wall: string | null;
  /** The court's surface, or none (Base: lines only). */
  court: string | null;
  lines: string;
  net: string;
}

/** Where the bowl's middle sits on a card `w` points wide. */
const bowlMiddle = (w: number) => ({ cx: w - BOWL.right - BOWL.a, cy: BOWL.cy });

/**
 * The bowl: a block of seats for every day of the month round the field's wall, the court (or the Welcome card's mark)
 * in the middle. Drawn into the card's own Svg at (cx, cy). The Streak card lights its run itself (`skip`).
 */
function Bowl({ w, season, inks, court = true, skip }: {
  w: number;
  season: Season;
  inks: Inks;
  /** The court in the middle (the Welcome card puts its mark there instead). */
  court?: boolean;
  /** Days drawn by the face itself (the Streak card's run). */
  skip?: { from: number; to: number } | null;
}) {
  const { cx, cy } = bowlMiddle(w);
  const shape = shapeFor(season.days);
  const blocks: React.ReactElement[] = [];
  for (let d = 1; d <= season.days; d += 1) {
    if (skip && d >= skip.from && d <= skip.to) continue;
    const pts = shape.sections[d - 1];
    const path = pathOf(pts, cx, cy);
    const lit = season.played[d];
    const kind = lit ? 'played' : d < season.today ? 'past' : d === season.today ? 'today' : 'future';
    if (inks.cut) {
      // Engraved: every block an outline cut into the metal, the days played filled (polished).
      blocks.push(
        <React.Fragment key={d}>
          {inks.engrave ? <Path d={pathOf(pts, cx, cy, true, 0.55)} fill="none" stroke={inks.engrave} strokeWidth={0.6} /> : null}
          <Path
            d={path}
            fill={lit ? inks.played : 'none'}
            stroke={kind === 'future' ? inks.future : kind === 'today' ? inks.today : inks.cut}
            strokeWidth={kind === 'today' ? 0.85 : 0.6}
            strokeLinejoin="round"
          />
        </React.Fragment>,
      );
      continue;
    }
    if (kind === 'played') {
      blocks.push(<Path key={d} d={path} fill={inks.played} stroke={inks.playedEdge ?? 'none'} strokeWidth={inks.playedEdge ? 0.5 : 0} strokeLinejoin="round" />);
    } else if (kind === 'today') {
      blocks.push(<Path key={d} d={path} fill={inks.future} stroke={inks.today} strokeWidth={0.8} strokeLinejoin="round" />);
    } else {
      blocks.push(<Path key={d} d={path} fill={kind === 'past' ? inks.past : inks.future} />);
    }
  }
  return (
    <>
      {inks.wall ? <Path d={pathOf(shape.wall, cx, cy)} fill="none" stroke={inks.wall} strokeWidth={0.6} /> : null}
      {blocks}
      {court ? <Court cx={cx} cy={cy} inks={inks} /> : null}
    </>
  );
}

/**
 * A tennis court from above, to scale, lying across the bowl: its surface (when the card has one), the doubles and
 * singles lines, both service boxes, the centre marks and the net reaching a little past the sidelines to its posts.
 */
function Court({ cx, cy, inks }: { cx: number; cy: number; inks: Inks }) {
  const m = COURT_LONG / 23.77;
  const half = COURT_LONG / 2;
  const wide = (10.97 * m) / 2;
  const alley = 1.37 * m;
  const box = 6.4 * m;
  const post = 0.914 * m;
  const x0 = cx - half;
  const x1 = cx + half;
  const y0 = cy - wide;
  const y1 = cy + wide;
  const lines = (dy: number, ink: string, net: string) => (
    <>
      <Rect x={x0} y={y0 + dy} width={COURT_LONG} height={wide * 2} fill="none" stroke={ink} strokeWidth={0.75} />
      <Line x1={x0} y1={y0 + alley + dy} x2={x1} y2={y0 + alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={x0} y1={y1 - alley + dy} x2={x1} y2={y1 - alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx - box} y1={y0 + alley + dy} x2={cx - box} y2={y1 - alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx + box} y1={y0 + alley + dy} x2={cx + box} y2={y1 - alley + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx - box} y1={cy + dy} x2={cx + box} y2={cy + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={x0} y1={cy + dy} x2={x0 + 1.4} y2={cy + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={x1 - 1.4} y1={cy + dy} x2={x1} y2={cy + dy} stroke={ink} strokeWidth={0.6} />
      <Line x1={cx} y1={y0 - post + dy} x2={cx} y2={y1 + post + dy} stroke={net} strokeWidth={1.1} strokeLinecap="round" />
    </>
  );
  return (
    <>
      {inks.court ? <Rect x={x0} y={y0} width={COURT_LONG} height={wide * 2} fill={inks.court} /> : null}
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

/** The bowl's colours on a court-ladder card (Base, Pastel, Full colour); Foil's and the specials' are drawn in their faces. */
function ladderInks(tier: 'base' | 'pastel' | 'full', theme: ThemeName, l: TierLook): Inks {
  const page = themes[theme];
  if (tier === 'base') {
    // The page's own greys: the empty seats in its hairline colour, the days played in its quiet ink, no colour.
    return {
      played: withAlpha(page.textMuted, 0.82), past: page.border, future: withAlpha(page.border, 0.5), today: page.textMuted,
      wall: withAlpha(page.borderStrong, 0.7), court: null, lines: page.borderStrong, net: page.borderStrong,
    };
  }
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

/** A collected card's picture, laid under its words. */
function Face({ tier, look: l, theme, joinedAt, radius, still: asked }: CardFaceProps) {
  const reduce = useReducedMotion();
  const still = asked || reduce;
  const season = useMemo(seasonNow, []);
  switch (tier) {
    case 'base':
    case 'pastel':
    case 'full':
      return <LadderFace tier={tier} theme={theme} l={l} season={season} radius={radius} />;
    case 'foil': return <FoilFace c={COURTS[theme] ?? COURTS.default} season={season} radius={radius} still={still} />;
    case 'welcome': return <WelcomeFace joinedAt={joinedAt} season={season} radius={radius} />;
    case 'streak': return <StreakFace season={season} radius={radius} still={still} />;
    case 'platinum': return <PlatinumFace season={season} radius={radius} still={still} />;
    default: return null;
  }
}

export const ART: CardArtSet = {
  id: 'B',
  idea: 'B: Your season, this month\'s days set around a court and filled in as you play',
  look,
  Face,
};

/**
 * Base, Pastel and Full colour: the card's own flat ground (the frame's fill) with the bowl printed on it. The two
 * coloured ones take a breath of tone toward their foot, always away from the words' colour (the old Full colour's
 * light corner under light words is what dropped them under 4.5:1).
 */
function LadderFace({ tier, theme, l, season, radius }: { tier: 'base' | 'pastel' | 'full'; theme: ThemeName; l: TierLook; season: Season; radius: number }) {
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId(`ladder${tier}`);
  const inks = useMemo(() => ladderInks(tier, theme, l), [tier, theme, l]);
  const page = themes[theme];
  // The breath at the foot always moves the ground away from the words: deeper under light words (a dark box), lighter
  // under dark ones (Melbourne's light-blue box, whose small navy words a shade dropped under 4.5:1), the shirt's own
  // ink at a whisper on Pastel. Judged by the colours themselves: a look's `dark` is the page's, not the box's.
  const lightWords = luminance(hex(l.ink, page.text)) > luminance(hex(l.fill, page.cardFill));
  const shade = tier === 'pastel' ? hex(COURTS[theme]?.pastelInk ?? '#000000', '#000000') : lightWords ? '#000000' : '#FFFFFF';
  const deep = tier === 'pastel' ? 0.035 : lightWords ? 0.1 : 0.14;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          {tier !== 'base' ? (
            <>
              <Defs>
                <LinearGradient id={`${id}shade${theme}${shade.slice(1)}`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor={shade} stopOpacity={0} />
                  <Stop offset="1" stopColor={shade} stopOpacity={deep} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}shade${theme}${shade.slice(1)})`} />
            </>
          ) : null}
          <Bowl w={w} season={season} inks={inks} />
        </Svg>
      ) : null}
      {tier === 'pastel' ? <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(hex(COURTS[theme]?.pastelInk ?? page.text, page.text), 0.14) }]} /> : null}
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
function FoilFace({ c, season, radius, still }: { c: CourtArt; season: Season; radius: number; still: boolean }) {
  const [{ w, h }, onLayout] = useBox();
  const id = `${useSvgId('foil')}${c.foilGold.slice(1)}`;
  const { cx, cy } = bowlMiddle(w);
  const inks: Inks = {
    played: `url(#${id}metal)`, playedEdge: withAlpha(c.foilShine, 0.55), past: withAlpha(c.foilGold, 0.16), future: withAlpha(c.foilGold, 0.07),
    today: withAlpha(c.foilGold, 0.9), wall: withAlpha(c.foilGold, 0.24),
    court: mixHex(c.foilFill, c.foilGold, 0.07), lines: withAlpha(c.foilGold, 0.74), net: c.foilGold,
  };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}shade`} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#000000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.14} />
            </LinearGradient>
            <LinearGradient id={`${id}metal`} x1={cx - BOWL.a} y1={cy - BOWL.b} x2={cx + BOWL.a} y2={cy + BOWL.b} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.foilShine} />
              <Stop offset="0.3" stopColor={c.foilGold} />
              <Stop offset="0.55" stopColor={mixHex(c.foilGold, c.foilEdge, 0.55)} />
              <Stop offset="0.78" stopColor={c.foilGold} />
              <Stop offset="1" stopColor={c.foilShine} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}shade)`} />
          <Bowl w={w} season={season} inks={inks} />
        </Svg>
      ) : null}
      {w && !still ? <Shine w={w} h={h} color={c.foilShine} peak={0.13} every={4200} id={id} /> : null}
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
 * Welcome to CourtSide: the brand's cream, a certificate's fine second edge, and the bowl in the brand's green with
 * the CourtSide mark (a court itself) in its middle in place of the court, set like a coin's face: "JOINED" over it,
 * the month under it.
 */
function WelcomeFace({ joinedAt, season, radius }: { joinedAt: string; season: Season; radius: number }) {
  const [{ w, h }, onLayout] = useBox();
  const joined = new Date(joinedAt);
  const when = Number.isNaN(joined.getTime()) ? '' : joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
  const ink = WELCOME.ink;
  const inks: Inks = {
    played: ink, past: withAlpha(ink, 0.15), future: withAlpha(ink, 0.07), today: withAlpha(ink, 0.8),
    wall: withAlpha(ink, 0.18), court: null, lines: ink, net: ink,
  };
  const { cx, cy } = bowlMiddle(w);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} onLayout={onLayout}>
      <View style={[styles.inner, { borderRadius: Math.max(0, radius - 4), borderColor: withAlpha(ink, 0.2) }]} />
      {w ? (
        <>
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            <Bowl w={w} season={season} inks={inks} court={false} />
          </Svg>
          {when ? <Text maxFontSizeMultiplier={1} style={[styles.legend, { left: cx - 40, top: cy - 22, color: WELCOME.muted }]}>JOINED</Text> : null}
          <View style={[styles.welcomeMark, { left: cx - 8.5, top: cy - 8.5 }]}>
            <BrandMark size={17} color={ink} weight={1.35} />
          </View>
          {when ? <Text maxFontSizeMultiplier={1} style={[styles.legend, { left: cx - 40, top: cy + 10.5, color: WELCOME.muted }]}>{when}</Text> : null}
        </>
      ) : null}
    </View>
  );
}

/**
 * Streak: fire (orange top left to deep red bottom right) with the bowl in the fire's pale ink, and the streak still
 * alive lit as one run of blocks round the stands, from the day it began to its last day, burning from deep orange to
 * a pale gold tip, each block in a soft heat, with an ember at the tip that glows (a transform; still, it rests lit). Days
 * played outside the run are embers. "30-DAY STREAK" sits in the head row beside the chevron.
 */
function StreakFace({ season, radius, still }: { season: Season; radius: number; still: boolean }) {
  const f = STREAK;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('streak');
  const { cx, cy } = bowlMiddle(w);
  const shape = shapeFor(season.days);
  const run = season.run;
  const inks: Inks = {
    played: f.ember, past: withAlpha(f.ink, 0.16), future: withAlpha(f.ink, 0.08), today: withAlpha(f.ink, 0.9),
    wall: withAlpha(f.ink, 0.2), court: mixHex(f.fill, '#000000', 0.2), lines: withAlpha(f.ink, 0.6), net: withAlpha(f.ink, 0.8),
  };
  // The run from its first block's start (or the tunnel, when it began last month) to its last block's end, along
  // the middle of its blocks: where its burn starts and where its tip (the ember) is, the middle of its last block.
  const lit = useMemo(() => {
    if (!run) return null;
    const mid = STANDS.depth / 2;
    const middle = (p: Spot) => ({ x: cx + p.x - p.nx * mid, y: cy + p.y - p.ny * mid });
    const [last0, last1] = shape.spans[run.to - 1];
    return { start: middle(shape.at(run.before ? 0 : shape.spans[run.from - 1][0])), tip: middle(shape.at((last0 + last1) / 2)) };
  }, [run, shape, cx, cy]);
  const glow = useSharedValue(0);
  useEffect(() => {
    if (still) {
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
  }, [glow, still]);
  const ember = useAnimatedStyle(() => ({ transform: [{ scale: 0.82 + glow.value * 0.36 }] }));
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
            {lit ? (
              <LinearGradient id={`${id}run`} x1={lit.start.x} y1={lit.start.y} x2={lit.tip.x} y2={lit.tip.y} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={f.flameOuter} />
                <Stop offset="0.6" stopColor={f.flameMid} />
                <Stop offset="1" stopColor={f.flameCore} />
              </LinearGradient>
            ) : null}
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}fire)`} />
          <Bowl w={w} season={season} inks={inks} skip={run} />
          {run ? Array.from({ length: run.to - run.from + 1 }, (_, i) => (
            <Path key={`h${i}`} d={pathOf(shape.sections[run.from - 1 + i], cx, cy)} fill={f.heat} fillOpacity={0.5} stroke={f.heat} strokeOpacity={0.4} strokeWidth={2.6} strokeLinejoin="round" />
          )) : null}
          {run ? Array.from({ length: run.to - run.from + 1 }, (_, i) => (
            <Path key={i} d={pathOf(shape.sections[run.from - 1 + i], cx, cy)} fill={`url(#${id}run)`} />
          )) : null}
        </Svg>
      ) : null}
      {lit ? (
        <Reanimated.View style={[styles.ember, { left: lit.tip.x - 7, top: lit.tip.y - 7 }, ember]}>
          <Svg width={14} height={14}>
            <Circle cx={7} cy={7} r={5.2} fill={f.flameCore} fillOpacity={0.28} />
            <Circle cx={7} cy={7} r={3.3} fill={f.flameCore} fillOpacity={0.6} />
            <Circle cx={7} cy={7} r={1.8} fill="#FFFFFF" fillOpacity={0.92} />
          </Svg>
        </Reanimated.View>
      ) : null}
      <Text maxFontSizeMultiplier={1.2} style={[styles.headStamp, { color: f.ink }]}>30-DAY STREAK</Text>
      {w ? <Edge w={w} h={h} id={id} radius={radius} width={1.5} stops={[[0, f.edge, 0.95], [0.5, f.heat, 0.6], [1, f.edge, 0.45]]} inner={withAlpha(f.ink, 0.18)} /> : null}
    </View>
  );
}

/**
 * Platinum, the rarest: brushed silver-white metal (bands of light as a polished bar throws them back, a fine grain
 * running across), the bowl and court cut into it (grey lines with a lit lower edge), the days played as graphite inlays,
 * a silver edge, and a soft sheen that crosses now and then. "PLATINUM" sits in the head row, where a premium card
 * prints its tier.
 */
function PlatinumFace({ season, radius, still }: { season: Season; radius: number; still: boolean }) {
  const f = PLATINUM;
  const [{ w, h }, onLayout] = useBox();
  const id = useSvgId('plat');
  const { cx, cy } = bowlMiddle(w);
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
            <LinearGradient id={`${id}polish`} x1={cx} y1={cy - BOWL.b} x2={cx} y2={cy + BOWL.b} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={f.inlayLight} />
              <Stop offset="0.55" stopColor={f.inlay} />
              <Stop offset="1" stopColor={f.inlayLight} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}bands)`} />
          {brush.map((b, i) => <Line key={i} x1={b.x * w} y1={b.y * h} x2={(b.x + b.len) * w} y2={b.y * h} stroke={b.light ? f.shine : f.grain} strokeOpacity={b.light ? b.alpha * 1.4 : b.alpha * 0.45} strokeWidth={b.width} />)}
          <Bowl w={w} season={season} inks={inks} />
        </Svg>
      ) : null}
      <Text maxFontSizeMultiplier={1.2} style={[styles.headStamp, { color: f.muted }]}>PLATINUM</Text>
      {w && !still ? <Shine w={w} h={h} color={f.shine} peak={0.4} every={5200} id={id} /> : null}
      {w ? <Edge w={w} h={h} id={id} radius={radius} width={1.5} stops={[[0, f.edgeLight], [0.28, f.edgeDark], [0.52, f.edgeLight], [0.8, f.edgeDark], [1, f.edgeLight]]} inner={withAlpha(f.edgeLight, 0.9)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  /*
   * A special card's stamp in spaced capitals in the head row, ending 8 points before the chevron (16 margin + 15
   * chevron + 8), its middle level with "Tennis profile"'s.
   */
  headStamp: { position: 'absolute', right: 39, top: 18, ...font('600'), fontSize: 10, lineHeight: 13, letterSpacing: 1.1 },
  // The Welcome card's legend inside the bowl, over and under the mark, as on a coin ("JOINED", "OCT 2025").
  legend: { position: 'absolute', width: 80, textAlign: 'center', ...font('600'), fontSize: 9, lineHeight: 11, letterSpacing: 0.8 },
  welcomeMark: { position: 'absolute', width: 17, height: 17 },
  // A certificate's fine second edge just inside the first (the Welcome card's).
  inner: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 0.75 },
  sheen: { position: 'absolute', left: 0 },
  ember: { position: 'absolute', width: 14, height: 14 },
});
