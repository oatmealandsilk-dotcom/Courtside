import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Line, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import type { SurfacePreference, User } from '@/data/types';
import { surfaceSlot } from '@/features/players/tennisProfile';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, pageIsDark, radius, spacing } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';

/** Someone standing on the court. */
export type Stander = Pick<User, 'id' | 'name' | 'avatarSeed' | 'avatarUrl'>;

export interface CourtScene {
  /** The court's surface; none picked yet, only its lines are drawn. */
  surface?: SurfacePreference;
  /** The new player, on the near side. */
  me?: Stander | null;
  /** What their plate says: the name, and a line under it. */
  plate?: { name: string; line?: string } | null;
  /** Which side of the middle they stand: a left-hander moves across. */
  side?: 'left' | 'right';
  /** Who is over the net, first come first; the empty place shows until someone is. */
  across?: Stander[];
  /** A ball going back and forth. */
  rally?: boolean;
  /** Their face large, for the photo page. */
  big?: boolean;
}

/* ------------------------------ The camera ------------------------------ */

/** A doubles court in metres, seen from behind the near baseline: across from the middle, and up the court from it. */
const HALF = 5.485;
const SINGLES = 4.115;
const LONG = 23.77;
const NET = LONG / 2;
const SERVICE = 6.4;
/** How far behind the baseline the camera stands: far back and high, so the court fills the picture and no sky shows. */
const BACK = 26;

/** Where a spot on the court falls on screen, for a stage this size. `top`: where the far baseline sits. */
function camera(w: number, h: number, top: number) {
  const court = Math.min(w, 460);
  const near = h * 1.02;
  const drop = (near - top) / (1 / BACK - 1 / (BACK + LONG));
  const lift = near - drop / BACK;
  const spread = (court * 0.45 * BACK) / HALF;
  return {
    at: (x: number, z: number) => ({ x: w / 2 + (x * spread) / (BACK + z), y: lift + drop / (BACK + z) }),
    /** One metre's size at that distance. */
    metre: (z: number) => spread / (BACK + z),
  };
}
type Camera = ReturnType<typeof camera>;

const points = (...list: { x: number; y: number }[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/** The lines, the net and its posts, in one ink. */
function Lines({ cam, ink, net }: { cam: Camera; ink: string; net: string }) {
  const line = (x1: number, z1: number, x2: number, z2: number, wide = 1.6) => {
    const a = cam.at(x1, z1);
    const b = cam.at(x2, z2);
    return <Line key={`${x1},${z1},${x2},${z2}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ink} strokeWidth={wide} strokeLinecap="round" />;
  };
  const l = cam.at(-HALF - 0.9, NET);
  const r = cam.at(HALF + 0.9, NET);
  const tall = cam.metre(NET) * 1.07;
  return (
    <>
      {line(-HALF, LONG, HALF, LONG, 1.2)}
      {line(-SINGLES, LONG - (NET - SERVICE), SINGLES, LONG - (NET - SERVICE), 1.2)}
      {line(-HALF, 0, HALF, 0, 3)}
      {line(-SINGLES, NET - SERVICE, SINGLES, NET - SERVICE, 2)}
      {[-HALF, HALF, -SINGLES, SINGLES].map((x) => line(x, 0, x, LONG, 1.8))}
      {line(0, NET - SERVICE, 0, NET + SERVICE)}
      <Polygon points={points(l, r, { x: r.x, y: r.y - tall }, { x: l.x, y: l.y - tall })} fill={net} fillOpacity={0.34} />
      <Line x1={l.x} y1={l.y - tall} x2={r.x} y2={r.y - tall} stroke={ink} strokeWidth={2.4} />
      <Line x1={l.x} y1={l.y + 1} x2={l.x} y2={l.y - tall - 2} stroke={ink} strokeWidth={2.4} strokeLinecap="round" />
      <Line x1={r.x} y1={r.y + 1} x2={r.x} y2={r.y - tall - 2} stroke={ink} strokeWidth={2.4} strokeLinecap="round" />
    </>
  );
}

/** The court painted in its surface, with its run-off round it. */
function Painted({ w, h, cam, surface }: { w: number; h: number; cam: Camera; surface: SurfacePreference }) {
  const paint = surface === 'indoor' ? colors.surfaceOther : colors[surfaceSlot(surface)];
  const round = surface === 'clay' ? colors.surfaceClay : colors.surfaceGrass;
  return (
    <Svg width={w} height={h}>
      <Rect x={0} y={0} width={w} height={h} fill={surface === 'indoor' ? colors.surfaceHard : round} />
      {/* The run-off a shade under the court, so the court's edge reads on clay and grass too. */}
      <Rect x={0} y={0} width={w} height={h} fill="#000" fillOpacity={0.2} />
      <Polygon points={points(cam.at(-HALF, 0), cam.at(HALF, 0), cam.at(HALF, LONG), cam.at(-HALF, LONG))} fill={paint} />
      <Lines cam={cam} ink="#fff" net="#000" />
    </Svg>
  );
}

/* ------------------------------ The pieces ------------------------------ */

/** The new paint sweeping up the court from the baseline, over what was there. */
function PaintIn({ w, h, onDone, still, children }: { w: number; h: number; onDone: () => void; still: boolean; children: React.ReactNode }) {
  const up = useSharedValue(still ? h : 0);
  useEffect(() => {
    up.value = withTiming(h, { duration: still ? 0 : 720, easing: Easing.inOut(Easing.cubic) });
    const t = setTimeout(onDone, still ? 0 : 760);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useAnimatedStyle(() => ({ height: up.value }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, bottom: 0, width: w, overflow: 'hidden' }, box]}>
      <View style={{ position: 'absolute', left: 0, bottom: 0, width: w, height: h }}>{children}</View>
    </Animated.View>
  );
}

/** Night: the court dimmed, with the lights' pool in its middle. */
function Night({ w, h }: { w: number; h: number }) {
  return (
    <Svg width={w} height={h}>
      <Defs>
        <RadialGradient id="court-dim" cx="50%" cy="58%" r="75%">
          <Stop offset="0" stopColor="#050B12" stopOpacity={0.22} />
          <Stop offset="1" stopColor="#050B12" stopOpacity={0.78} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill="url(#court-dim)" />
    </Svg>
  );
}

/** A face standing on the court, dropped in with a small landing, its shadow under it. */
function Standing({ who, size, x, y, delay = 0, still }: { who: Stander; size: number; x: number; y: number; delay?: number; still: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Animated.View
      entering={still ? undefined : FadeInDown.delay(delay).duration(380).easing(EASE_OUT)}
      exiting={still ? undefined : FadeOut.duration(160)}
      style={[styles.stander, { left: x - size / 2, top: y - size, width: size, height: size }]}
    >
      <View style={[styles.shadow, { width: size * 0.86, height: size * 0.2, left: size * 0.07, bottom: -size * 0.09, borderRadius: '50%' }]} />
      <View style={[styles.faceRing, { borderRadius: size }]}>
        <Avatar name={who.name || '?'} seed={who.avatarSeed} uri={who.avatarUrl} size={size - 4} />
      </View>
    </Animated.View>
  );
}

/** How far setup's sheet laps up over the court (CourtPage). */
export const LAP = 26;

const BALL_MS = 1050;
/** The ball over the net and back, high in the middle and small at the far end. */
function Rally({ cam, from, to }: { cam: Camera; from: number; to: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(500, withRepeat(withSequence(withTiming(1, { duration: BALL_MS, easing: Easing.linear }), withTiming(0, { duration: BALL_MS, easing: Easing.linear })), -1));
    return () => cancelAnimation(t);
  }, [t]);
  const near = cam.at(from, 4);
  const far = cam.at(to, LONG - 1.5);
  const lift = cam.metre(NET) * 2.4;
  // Seen from here a ball going away covers the screen quickly, then slowly.
  const ball = useAnimatedStyle(() => {
    const p = 1 - (1 - t.value) * (1 - t.value);
    return { transform: [{ translateX: near.x + (far.x - near.x) * p }, { translateY: near.y - 22 + (far.y - 10 - near.y + 22) * p - Math.sin(Math.PI * t.value) * lift }, { scale: 1 - 0.4 * p }] };
  });
  const shade = useAnimatedStyle(() => {
    const p = 1 - (1 - t.value) * (1 - t.value);
    return { transform: [{ translateX: near.x + (far.x - near.x) * p }, { translateY: near.y + (far.y - near.y) * p }, { scale: 1 - 0.4 * p }] };
  });
  return (
    <>
      <Animated.View style={[styles.ballShade, shade]} />
      <Animated.View style={[styles.ball, ball]} />
    </>
  );
}

/* ------------------------------- The stage ------------------------------ */

/**
 * How the court was left, so the next page of setup opens on it as it was: no surface painted in twice, nobody
 * landing again. Kept for this run of the app only.
 */
const left: { surface?: SurfacePreference; seen: Set<string>; inviter?: Stander; spot?: { x: number; y: number; size: number }; lit?: boolean } = { seen: new Set() };

/** Whoever they said invited them, standing over the net from then on. */
export const noteInviter = (who: Stander) => { left.inviter = who; };

/** The court as setup has it so far, for a page that adds nothing of its own: the surface, them and their plate, whoever invited them. */
export function courtSoFar(user: User | null | undefined): CourtScene {
  const p = user?.profile;
  const town = user?.location?.split(',')[0]?.trim();
  const level = p?.onboardedAt && p.rating > 0 ? `${p.skillSystem} ${p.rating.toFixed(1)}` : '';
  return {
    surface: p?.preferredSurface ?? left.surface,
    me: user ?? null,
    plate: user?.name ? { name: user.name.split(' ')[0], line: level || town || undefined } : null,
    side: p?.handedness === 'left' ? 'left' : 'right',
    across: left.inviter ? [left.inviter] : [],
  };
}

/** How tall the court stands over the sheet: about two fifths of a phone, less on a short one. */
export function useStageHeight(share = 0.4) {
  const { height } = useWindowDimensions();
  // A short phone gives the question more of the screen.
  return Math.round(Math.max(190, Math.min(600, height * share * (height < 720 ? 0.86 : 1))));
}

/** The court over setup's sheet. A picture: what it shows is said by the page's own boxes and words. */
export function CourtStage({ height, scene }: { height: number; scene: CourtScene }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const still = useReducedMotion();
  const { width: w } = useWindowDimensions();
  const h = height;
  const { top: inset } = useSafeAreaInsets();
  // Who is over the net stands clear of the progress bar.
  const farSize = Math.max(28, Math.min(40, h * 0.1));
  const top = Math.max(h * 0.2, inset + 40 + farSize);
  const cam = useMemo(() => camera(w, h, top), [w, h, top]);
  const dark = pageIsDark();

  // The surface on show, and the one being painted over it.
  const [under, setUnder] = useState<SurfacePreference | undefined>(() => (scene.surface === left.surface ? scene.surface : left.surface));
  const over = scene.surface !== under ? scene.surface : undefined;
  const landed = () => { setUnder(over); left.surface = over; };

  const painted = !!(under || over) || dark;
  const me = scene.me ?? null;
  const across = scene.across ?? [];
  const wasHere = useRef(new Set(left.seen)).current;
  const everyone = [me?.id, ...across.map((p) => p.id)].join();
  useEffect(() => { everyone.split(',').forEach((id) => { if (id) left.seen.add(id); }); }, [everyone]);

  // Lights already on when the page opened stay on: only turning them on here fades them in.
  const wasLit = useRef(!!left.lit);
  useEffect(() => { left.lit = dark; if (!dark) wasLit.current = false; }, [dark]);

  // The near player: glides across for the other hand, and to the middle, larger, for their photo.
  const size = scene.big ? Math.min(168, h * 0.44) : Math.min(64, h * 0.2);
  // They stand, and their name is written, in the clear strip between the service line and the sheet: no line runs through it.
  const strip = { from: cam.at(0, NET - SERVICE).y, to: h - LAP };
  const mine = { x: cam.at(scene.side === 'left' ? -2.3 : 2.3, 3).x, y: Math.min((strip.from + strip.to + size) / 2, strip.to - 6) };
  const room = strip.to - strip.from;
  // Two lines where they fit, the name alone on a short court.
  const plateLine = room >= 46 ? scene.plate?.line : undefined;
  const plateTall = plateLine ? 42 : 22;
  const plateFits = room >= 24;
  const mid = cam.at(0, scene.big ? 6 : 1.2);
  const here = !!me;
  const spot = scene.big ? mid : mine;
  const x = useSharedValue(left.spot?.x ?? spot.x);
  const y = useSharedValue(left.spot?.y ?? spot.y);
  const s = useSharedValue(left.spot?.size ?? size);
  useEffect(() => {
    const go = { duration: still ? 0 : 560, easing: Easing.inOut(Easing.cubic) };
    x.value = withTiming(spot.x, go);
    y.value = withTiming(spot.y, go);
    s.value = withTiming(size, go);
    // The next page's player starts from here, and glides on.
    if (here) left.spot = { x: spot.x, y: spot.y, size };
  }, [here, spot.x, spot.y, size, still, x, y, s]);
  const walk = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));

  // One stands back by the far baseline; more line up behind the net, clear of each other. A large face has the court to itself.
  const far = (i: number, n: number) => {
    if (n < 2) return cam.at(-1.9, LONG - 2);
    const step = Math.min(3, 12 / (n - 1));
    return cam.at((i - (n - 1) / 2) * step, LONG - 5);
  };
  const empty = far(0, 1);

  return (
    <View style={[styles.stage, { height: h }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {/* No surface yet: the court as lines only, on a faint green. */}
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={w} height={h} fill={colors.brandDim} />
        <Lines cam={cam} ink={colors.brand} net={colors.brand} />
      </Svg>
      {under ? <View style={StyleSheet.absoluteFill}><Painted w={w} h={h} cam={cam} surface={under} /></View> : null}
      {over ? <PaintIn key={over} w={w} h={h} still={still} onDone={landed}><Painted w={w} h={h} cam={cam} surface={over} /></PaintIn> : null}
      {dark ? <Animated.View entering={still || wasLit.current ? undefined : FadeIn.duration(520)} exiting={still ? undefined : FadeOut.duration(320)} style={StyleSheet.absoluteFill}><Night w={w} h={h} /></Animated.View> : null}

      {scene.big ? null : across.length ? across.slice(0, 6).map((p, i, all) => {
        const at = far(i, all.length);
        return <Standing key={p.id} who={p} size={farSize} x={at.x} y={at.y} delay={i * 60} still={still || wasHere.has(p.id)} />;
      }) : (
        // Nobody over the net yet: their place, waiting.
        <Animated.View exiting={still ? undefined : FadeOut.duration(160)} style={[styles.empty, under || dark ? styles.emptyOnPaint : null, { left: empty.x - farSize / 2, top: empty.y - farSize, width: farSize, height: farSize, borderRadius: farSize }]} />
      )}
      {scene.rally && across.length ? <Rally cam={cam} from={scene.side === 'left' ? -1 : 1} to={across.length > 1 ? 0 : -1.9} /> : null}

      {me ? (
        <Animated.View style={[styles.walker, walk]}>
          <Grown value={s}><Standing who={me} size={150} x={0} y={0} still={still || wasHere.has(me.id)} /></Grown>
        </Animated.View>
      ) : null}
      {me && scene.plate && plateFits && !scene.big ? (
        <Animated.View key={scene.side ?? 'right'} entering={still ? undefined : FadeIn.delay(260).duration(300).easing(EASE_OUT)} style={[styles.plate, scene.side === 'left' ? { left: mine.x + size / 2 + 12 } : { right: w - mine.x + size / 2 + 12 }, { top: (strip.from + strip.to - plateTall) / 2 }]}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.plateName, !painted && styles.onLines]}>{scene.plate.name}</Text>
          {plateLine ? <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.plateLine, !painted && styles.onLines]}>{plateLine}</Text> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** A 150 face drawn at whatever size the glide is at, from its feet. */
function Grown({ value, children }: { value: { value: number }; children: React.ReactNode }) {
  const grown = useAnimatedStyle(() => ({ transform: [{ scale: value.value / 150 }] }));
  return <Animated.View style={[{ width: 0, height: 0 }, grown]}>{children}</Animated.View>;
}

const styleDefinitions = StyleSheet.create({
  stage: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', backgroundColor: colors.bg },
  walker: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  stander: { position: 'absolute' },
  shadow: { position: 'absolute', backgroundColor: 'rgba(0, 0, 0, 0.28)' },
  faceRing: { borderWidth: 2, borderColor: colors.bg, overflow: 'hidden' },
  empty: { position: 'absolute', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brand },
  emptyOnPaint: { borderColor: colors.onMedia },
  // Straight on the court, as a scoreboard's name is: no box.
  plate: { position: 'absolute', maxWidth: 190, gap: 1 },
  plateName: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.onMedia },
  plateLine: { ...font('500'), fontSize: 14, lineHeight: 18, color: 'rgba(255, 255, 255, 0.86)', fontVariant: ['tabular-nums'] },
  onLines: { color: colors.brand },
  ball: { position: 'absolute', left: -7, top: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: '#DCEB4B' },
  ballShade: { position: 'absolute', left: -6, top: -2, width: 12, height: 4, borderRadius: 4, backgroundColor: 'rgba(0, 0, 0, 0.3)' },
});
