import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, ZoomIn, ZoomOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Avatar } from '@/components/ui/Avatar';
import type { SurfacePreference, User } from '@/data/types';
import { surfaceSlot } from '@/features/players/tennisProfile';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, pageIsDark, radius, spacing } from '@/theme';
import { EASE_OUT, EASE_OUT_BACK } from '@/theme/motion';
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
/** How far behind the baseline the camera stands. */
const BACK = 7.04;

/** Where a spot on the court falls on screen, for a stage this size. */
function camera(w: number, h: number) {
  const court = Math.min(w, 460);
  const sky = h * 0.3;
  const drop = h * 0.64 * BACK;
  const spread = (court * 0.48 * BACK) / HALF;
  return {
    sky,
    at: (x: number, z: number) => ({ x: w / 2 + (x * spread) / (BACK + z), y: sky + drop / (BACK + z) }),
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
      <Rect x={0} y={cam.sky} width={w} height={h - cam.sky} fill={surface === 'indoor' ? colors.surfaceHard : round} />
      {/* The run-off a shade under the court, so the court's edge reads on clay and grass too. */}
      <Rect x={0} y={cam.sky} width={w} height={h - cam.sky} fill="#000" fillOpacity={0.2} />
      {/* The fence's windscreen. */}
      <Rect x={0} y={cam.sky} width={w} height={h * 0.05} fill="#000" fillOpacity={0.24} />
      <Polygon points={points(cam.at(-HALF, 0), cam.at(HALF, 0), cam.at(HALF, LONG), cam.at(-HALF, LONG))} fill={paint} />
      {surface === 'grass' ? [0, 1, 2, 3].map((i) => (
        // Mown stripes.
        <Polygon key={i} points={points(cam.at(-HALF, i * 5.94), cam.at(HALF, i * 5.94), cam.at(HALF, i * 5.94 + 2.97), cam.at(-HALF, i * 5.94 + 2.97))} fill="#fff" fillOpacity={0.07} />
      )) : null}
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

/** Night: the page's dark over everything, two floodlights, and the light they throw on the court. */
function Night({ w, h, cam }: { w: number; h: number; cam: Camera }) {
  const lamps = [w / 2 - Math.min(w, 460) * 0.4, w / 2 + Math.min(w, 460) * 0.4];
  const top = cam.sky * 0.42;
  return (
    <Svg width={w} height={h}>
      <Defs>
        <RadialGradient id="court-lamp" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFF6D8" stopOpacity={0.95} />
          <Stop offset="0.25" stopColor="#FFF0C2" stopOpacity={0.4} />
          <Stop offset="1" stopColor="#FFF0C2" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="court-pool" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFF3CF" stopOpacity={0.34} />
          <Stop offset="1" stopColor="#FFF3CF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={cam.sky} width={w} height={h - cam.sky} fill="#050B12" fillOpacity={0.46} />
      <Ellipse cx={w / 2} cy={cam.at(0, 7).y} rx={Math.min(w, 460) * 0.62} ry={h * 0.42} fill="url(#court-pool)" />
      {lamps.map((x) => (
        <React.Fragment key={x}>
          <Line x1={x} y1={top} x2={x} y2={cam.at(0, LONG + 6).y} stroke="#8D989F" strokeWidth={2} />
          <Rect x={x - 11} y={top - 5} width={22} height={9} rx={2} fill="#FFF6D8" />
          <Circle cx={x} cy={top} r={h * 0.2} fill="url(#court-lamp)" />
        </React.Fragment>
      ))}
    </Svg>
  );
}

/** A face standing on the court, dropped in with a small landing, its shadow under it. */
function Standing({ who, size, x, y, delay = 0, still }: { who: Stander; size: number; x: number; y: number; delay?: number; still: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Animated.View
      entering={still ? undefined : ZoomIn.delay(delay).duration(420).easing(EASE_OUT_BACK)}
      exiting={still ? undefined : ZoomOut.duration(180)}
      style={[styles.stander, { left: x - size / 2, top: y - size, width: size, height: size }]}
    >
      <View style={[styles.shadow, { width: size * 0.86, height: size * 0.2, left: size * 0.07, bottom: -size * 0.09, borderRadius: '50%' }]} />
      <View style={[styles.faceRing, { borderRadius: size }]}>
        <Avatar name={who.name || '?'} seed={who.avatarSeed} uri={who.avatarUrl} size={size - 4} />
      </View>
    </Animated.View>
  );
}

/** The plate's height and the sheet's lap over the court, so a short court never hides it. */
const PLATE_ROOM = 78;

const BALL_MS = 1050;
/** The ball over the net and back, high in the middle and small at the far end. */
function Rally({ cam, from, to }: { cam: Camera; from: number; to: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(500, withRepeat(withSequence(withTiming(1, { duration: BALL_MS, easing: Easing.linear }), withTiming(0, { duration: BALL_MS, easing: Easing.linear })), -1));
    return () => cancelAnimation(t);
  }, [t]);
  const near = cam.at(from, 2.6);
  const far = cam.at(to, LONG - 1.5);
  const lift = cam.metre(NET) * 3.4;
  // Seen from here a ball going away covers the screen quickly, then slowly.
  const ball = useAnimatedStyle(() => {
    const p = 1 - (1 - t.value) * (1 - t.value);
    return { transform: [{ translateX: near.x + (far.x - near.x) * p }, { translateY: near.y - 26 + (far.y - 10 - near.y + 26) * p - Math.sin(Math.PI * t.value) * lift }, { scale: 1 - 0.58 * p }] };
  });
  const shade = useAnimatedStyle(() => {
    const p = 1 - (1 - t.value) * (1 - t.value);
    return { transform: [{ translateX: near.x + (far.x - near.x) * p }, { translateY: near.y + (far.y - near.y) * p }, { scale: 1 - 0.58 * p }] };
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
    plate: user?.name ? { name: user.name.split(' ')[0], line: [level, town].filter(Boolean).join(' · ') || undefined } : null,
    side: p?.handedness === 'left' ? 'left' : 'right',
    across: left.inviter ? [left.inviter] : [],
  };
}

/** How tall the court stands over the sheet: about two fifths of a phone, less on a short one. */
export function useStageHeight(share = 0.4) {
  const { height } = useWindowDimensions();
  return Math.round(Math.max(190, Math.min(460, height * share)));
}

/** The court over setup's sheet. A picture: what it shows is said by the page's own boxes and words. */
export function CourtStage({ height, scene }: { height: number; scene: CourtScene }) {
  const styles = useThemedStyles(styleDefinitions);
  useTheme();
  const still = useReducedMotion();
  const { width: w } = useWindowDimensions();
  const h = height;
  const cam = useMemo(() => camera(w, h), [w, h]);
  const dark = pageIsDark();

  // The surface on show, and the one being painted over it.
  const [under, setUnder] = useState<SurfacePreference | undefined>(() => (scene.surface === left.surface ? scene.surface : left.surface));
  const over = scene.surface !== under ? scene.surface : undefined;
  const landed = () => { setUnder(over); left.surface = over; };

  const me = scene.me ?? null;
  const across = scene.across ?? [];
  const wasHere = useRef(new Set(left.seen)).current;
  const everyone = [me?.id, ...across.map((p) => p.id)].join();
  useEffect(() => { everyone.split(',').forEach((id) => { if (id) left.seen.add(id); }); }, [everyone]);

  // Lights already on when the page opened stay on: only turning them on here fades them in.
  const wasLit = useRef(!!left.lit);
  useEffect(() => { left.lit = dark; if (!dark) wasLit.current = false; }, [dark]);

  // The near player: glides across for the other hand, and to the middle, larger, for their photo.
  const mine = cam.at(scene.side === 'left' ? -2.3 : 2.3, 1.7);
  const mid = cam.at(0, 1.2);
  const here = !!me;
  const spot = scene.big ? mid : mine;
  const size = scene.big ? Math.min(150, h * 0.44) : Math.min(76, h * 0.23);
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

  // One stands back by the far baseline; more line up along the net, clear of each other. Beside a large face, off to its left.
  const far = (i: number, n: number) => {
    if (n < 2) return scene.big ? cam.at(-8.5, NET + 2) : cam.at(-1.9, LONG - 2);
    const step = Math.min(3.4, 17 / (n - 1));
    return cam.at((i - (n - 1) / 2) * step, NET + 4 - (i % 2) * 0.8);
  };
  const farSize = Math.max(26, h * 0.1);
  const empty = far(0, 1);

  return (
    <View style={[styles.stage, { height: h }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {/* The sky: the page's own colour deepening upward by day, near black at night. */}
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`court-sky-${dark ? 'n' : 'd'}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={dark ? '#070D14' : colors.surfaceHard} stopOpacity={dark ? 1 : 0.34} />
            <Stop offset="1" stopColor={dark ? '#132231' : colors.surfaceHard} stopOpacity={dark ? 1 : 0.1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={cam.sky + 2} fill={`url(#court-sky-${dark ? 'n' : 'd'})`} />
        {/* Trees behind the fence. */}
        <G opacity={dark ? 0.4 : 0.5}>
        {[0.02, 0.13, 0.22, 0.36, 0.48, 0.6, 0.72, 0.84, 0.95].map((at, i) => (
          <Ellipse key={at} cx={w * at} cy={cam.sky + 2} rx={w * 0.09} ry={h * (0.06 + (i % 3) * 0.022)} fill={colors.surfaceGrass} />
        ))}
        </G>
        <Rect x={0} y={cam.sky} width={w} height={h - cam.sky} fill={colors.brandDim} />
        <Rect x={0} y={cam.sky - 1} width={w} height={h * 0.05} fill={colors.brand} fillOpacity={0.85} />
        <Lines cam={cam} ink={colors.brand} net={colors.brand} />
      </Svg>
      {under ? <View style={StyleSheet.absoluteFill}><Painted w={w} h={h} cam={cam} surface={under} /></View> : null}
      {over ? <PaintIn key={over} w={w} h={h} still={still} onDone={landed}><Painted w={w} h={h} cam={cam} surface={over} /></PaintIn> : null}
      {dark ? <Animated.View entering={still || wasLit.current ? undefined : FadeIn.duration(520)} exiting={still ? undefined : FadeOut.duration(320)} style={StyleSheet.absoluteFill}><Night w={w} h={h} cam={cam} /></Animated.View> : null}

      {across.length ? across.slice(0, 6).map((p, i, all) => {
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
      {me && scene.plate && !scene.big ? (
        <Animated.View key={scene.side ?? 'right'} entering={still ? undefined : FadeIn.delay(260).duration(300).easing(EASE_OUT)} style={[styles.plate, scene.side === 'left' ? { left: mine.x + size / 2 + 8 } : { right: w - mine.x + size / 2 + 8 }, { top: Math.min(mine.y - size * 0.86, h - PLATE_ROOM) }]}>
          <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.plateName}>{scene.plate.name}</Text>
          {scene.plate.line ? <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={styles.plateLine}>{scene.plate.line}</Text> : null}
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
  plate: { position: 'absolute', maxWidth: 190, backgroundColor: colors.bg, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 7, gap: 1 },
  plateName: { ...font('600'), fontSize: 15, letterSpacing: -0.1, color: colors.text },
  plateLine: { ...font('500'), fontSize: 13, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  ball: { position: 'absolute', left: -7, top: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: '#DCEB4B' },
  ballShade: { position: 'absolute', left: -6, top: -2, width: 12, height: 4, borderRadius: 4, backgroundColor: 'rgba(0, 0, 0, 0.3)' },
});
