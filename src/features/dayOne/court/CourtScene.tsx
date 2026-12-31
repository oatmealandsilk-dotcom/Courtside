import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import { Ball } from '@/components/tennis/court/Ball';
import type { SurfacePreference, User } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { OPEN_COURTS, layOpenCourt } from './openCourts';

/** Someone across the net: a player, or (no user) the friend a link went to. */
export interface Across { user?: User; name: string; line: string; /** Where they play, for their row. */ where?: string }
type Spot = { x: number; y: number };

const FACE = 58;
const BALL = 16;
/** One shot, from racket to racket. */
const SHOT_MS = 780;
/** Shots played once a friend is in, then the ball rests: a page left open doesn't play on for ever. */
const RALLY = 10;
/** Where on their side each shot is played, as shares of half the court's width. */
const SIDES = [0, 0.5, -0.42, 0.2, -0.3, 0.42];
const LINEAR = Easing.linear;
const MOVE = Easing.inOut(Easing.cubic);

/**
 * Your own court from above, you at one end. Players near you take turns across the net, one shot each way, then the other
 * end stands empty, waiting for whoever your next hit is with. They fly there when asked, the ball is served to them, and
 * the rally starts once they are in. `foot`: where the panel over the court's near end begins.
 */
export function CourtScene({ surface, width, top, foot, me, near, across, isIn, paused, onOpen, onAdd }: {
  surface: SurfacePreference;
  width: number;
  top: number;
  foot: number;
  me: User;
  /** Null while they are looked for. */
  near: Across[] | null;
  across: Across | null;
  isIn: boolean;
  paused: boolean;
  /** The other end stands empty: the + may ask to be tapped. */
  onOpen: () => void;
  /** The empty end, tapped: add someone. */
  onAdd?: () => void;
}) {
  const photo = OPEN_COURTS[surface] ?? OPEN_COURTS.hard;
  const at = useMemo(() => layOpenCourt(photo, width, top, foot), [photo, width, top, foot]);
  const spot = (end: 'near' | 'far', i: number): Spot => ({ x: at[end].x + SIDES[i % SIDES.length] * at.half * 0.8, y: at[end].y + (i % 2 ? (end === 'near' ? -8 : 10) : 0) });

  const [mine, setMine] = useState<Spot>(() => spot('near', 0));
  const [theirs, setTheirs] = useState<Spot>(() => spot('far', 0));
  const [guest, setGuest] = useState<number | null>(null);
  const [empty, setEmpty] = useState(false);
  const [landed, setLanded] = useState(false);
  const toured = useRef(false);

  /* The ball: a shot is where it goes from and to and how far along it is; between shots it bounces beside someone. */
  const from = useSharedValue<Spot>({ x: at.near.x, y: at.near.y - 30 });
  const to = useSharedValue<Spot>({ x: at.near.x, y: at.near.y - 30 });
  const p = useSharedValue(1);
  const hop = useSharedValue(0);
  const seen = useSharedValue(0);
  const rest = (s: Spot, bounces: number) => {
    from.value = { x: to.value.x, y: to.value.y };
    to.value = { x: s.x + 40, y: s.y + 10 };
    p.value = 0;
    p.value = withTiming(1, { duration: 260, easing: EASE_OUT });
    hop.value = bounces ? withDelay(260, withRepeat(withSequence(withTiming(1, { duration: 300, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) })), bounces, false)) : 0;
  };
  const shoot = (a: Spot, b: Spot) => {
    const down = b.y > a.y ? 1 : -1;
    cancelAnimation(hop);
    hop.value = 0;
    from.value = { x: a.x, y: a.y + down * 30 };
    to.value = { x: b.x, y: b.y - down * 30 };
    p.value = 0;
    p.value = withTiming(1, { duration: SHOT_MS, easing: LINEAR });
  };

  const partner = across ? `${across.user?.id ?? 'link'}-${isIn}` : '';
  const guests = near ? near.map((n) => n.user?.id).join() : null;
  useEffect(() => {
    if (paused) return undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, f: () => void) => { timers.push(setTimeout(f, ms)); };
    const home = spot('near', 0);
    const end = spot('far', 0);
    /** Shots back and forth from `ms` on, `n` of them, you first; tells how long they take. */
    const rally = (ms: number, n: number, who?: (turn: number) => void) => {
      let a = home;
      for (let i = 0; i < n; i += 1) {
        const far = i % 2 === 0;
        const b = spot(far ? 'far' : 'near', who && far ? 0 : Math.floor(i / 2) + 1);
        const start = a;
        later(ms + i * SHOT_MS, () => {
          if (far && who) who(i / 2);
          shoot(start, b);
          // They set off as the ball leaves the other racket, and are there when it lands.
          if (far) setTheirs(b); else setMine(b);
        });
        a = b;
      }
      return ms + n * SHOT_MS;
    };
    if (across) {
      setGuest(null);
      setEmpty(false);
      setTheirs(end);
      setMine(home);
      seen.value = withTiming(1, { duration: 200 });
      later(560, () => { setLanded(true); haptics.commit(); });
      if (isIn) {
        const over = rally(1100, RALLY);
        later(over, () => rest(spot('near', RALLY / 2), 4));
      } else {
        later(1000, () => { shoot(home, { x: end.x + 40, y: end.y + 40 }); });
      }
    } else {
      setLanded(false);
      // After you: the ball is there to be served once you have landed.
      seen.value = withDelay(920, withTiming(1, { duration: 160 }));
      const open = () => { toured.current = true; setGuest(null); setEmpty(true); setMine(home); rest(home, 24); onOpen(); };
      if (toured.current) { open(); }
      else if (near === null) { later(500, () => rest(home, 12)); }
      else if (!near.length) { later(900, open); }
      else {
        const over = rally(1100, near.length * 2, (turn) => setGuest(turn));
        later(over + 200, open);
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [paused, partner, guests, at]); // eslint-disable-line react-hooks/exhaustive-deps

  const flying = useAnimatedStyle(() => {
    const v = p.value;
    // Up off the racket, down to one bounce past the net, up again.
    const long = Math.abs(to.value.y - from.value.y) > 60;
    const h = !long ? hop.value * 0.8 : v < 0.7 ? 4 * (v / 0.7) * (1 - v / 0.7) : 1.2 * ((v - 0.7) / 0.3) * (1 - (v - 0.7) / 0.3);
    return {
      opacity: seen.value,
      transform: [{ translateX: from.value.x + (to.value.x - from.value.x) * v }, { translateY: from.value.y + (to.value.y - from.value.y) * v - h * 16 }, { scale: 1 + h * 0.8 }, { rotate: `${v * 300}deg` }],
    };
  });
  // The court comes a little closer as it opens, and settles.
  const zoom = useSharedValue(1.35);
  useEffect(() => { zoom.value = withTiming(1, { duration: 1300, easing: EASE_OUT }); }, [zoom]);
  const camera = useAnimatedStyle(() => ({ transform: [{ scale: zoom.value }] }));

  return (
    <View style={[StyleSheet.absoluteFill, styles.stage]} pointerEvents="box-none">
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { transformOrigin: `${width / 2}px ${at.net}px` }, camera]}>
        <Image source={photo.source} style={[styles.photo, at.photo]} contentFit="fill" priority="high" accessible={false} />
        {near?.map((n, i) => <Player key={n.user?.id ?? i} who={n} at={guest === i ? theirs : spot('far', 0)} on={guest === i && !across} />)}
        {across ? <Player key={`across-${across.user?.id ?? 'link'}`} who={across} at={theirs} on flyFrom={{ x: 42, y: foot + 90 }} ring={isIn ? 'full' : 'waiting'} said={landed} /> : null}
        <Player who={{ user: me, name: 'You', line: '' }} at={mine} on drop said={false} />
        <Animated.View pointerEvents="none" style={[styles.ball, flying]}><Ball size={BALL} /></Animated.View>
        <Slot at={spot('far', 0)} on={empty && !across} onAdd={onAdd} />
      </Animated.View>
    </View>
  );
}

/** The empty end: a dashed ring with a +, breathing, that adds someone (owner, Dec 31). What it does is said over it, where the players' names were. */
function Slot({ at, on, onAdd }: { at: Spot; on: boolean; onAdd?: () => void }) {
  const there = useSharedValue(0);
  const beat = useSharedValue(0);
  useEffect(() => { there.value = withTiming(on ? 1 : 0, { duration: 320, easing: EASE_OUT }); }, [on, there]);
  useEffect(() => {
    if (!on) { cancelAnimation(beat); return undefined; }
    beat.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), 40, true);
    return () => cancelAnimation(beat);
  }, [on, beat]);
  const look = useAnimatedStyle(() => ({ opacity: there.value, transform: [{ scale: there.value * (1 + beat.value * 0.07) }] }));
  const said = useAnimatedStyle(() => ({ opacity: there.value }));
  // It can be tapped from the start: while players take turns there too.
  const can = !!onAdd;
  return (
    <>
      {onAdd ? <Animated.View pointerEvents="none" style={[styles.tag, { left: at.x - 110, top: at.y - FACE / 2 - 42 }, said]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><View style={styles.pill}><Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={styles.name}>Add someone</Text></View></Animated.View> : null}
      <View pointerEvents={can ? 'auto' : 'none'} style={[styles.slot, { left: at.x - 32, top: at.y - 32 }]}>
        <Press dip accessibilityRole="button" accessibilityLabel="Add someone to hit with" accessibilityElementsHidden={!can} importantForAccessibility={can ? 'auto' : 'no-hide-descendants'} disabled={!can} hitSlop={14} onPress={onAdd} style={styles.slotIn}>
          <Animated.View style={[styles.slotIn, look]}>
          <Svg width={64} height={64} style={StyleSheet.absoluteFill}><Circle cx={32} cy={32} r={29} fill="rgba(255,255,255,0.2)" stroke="#FFFFFF" strokeWidth={2} strokeDasharray="6 5.4" strokeLinecap="round" /></Svg>
          <Ionicons name="add" size={30} color="#FFFFFF" />
          </Animated.View>
        </Press>
      </View>
    </>
  );
}

function Player({ who, at, on, drop = false, flyFrom, ring, said = true }: { who: Across; at: Spot; on: boolean; /** You: down onto the court from above. */ drop?: boolean; /** From their row in the panel, over the net. */ flyFrom?: Spot; ring?: 'waiting' | 'full'; /** Their name over them. */ said?: boolean }) {
  const x = useSharedValue(flyFrom?.x ?? at.x);
  const y = useSharedValue(flyFrom?.y ?? at.y);
  const size = useSharedValue(drop ? 1.45 : flyFrom ? 0.72 : 0.86);
  const there = useSharedValue(flyFrom ? 1 : 0);
  const words = useSharedValue(0);
  /** How far over the court it still is, 1 to 0. */
  const high = useSharedValue(drop ? 1 : 0);
  const flew = useRef(false);
  useEffect(() => {
    const t = flyFrom && !flew.current ? 560 : 600;
    flew.current = true;
    x.value = withTiming(at.x, { duration: t, easing: MOVE });
    y.value = withTiming(at.y, { duration: t, easing: MOVE });
  }, [at.x, at.y]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (flyFrom) { size.value = withSequence(withTiming(1.2, { duration: 280, easing: EASE_OUT }), withTiming(1, { duration: 300, easing: Easing.inOut(Easing.quad) })); return undefined; }
    if (drop) {
      // Set down on the court, seen from over it: one movement, and still.
      there.value = withDelay(250, withTiming(1, { duration: 140 }));
      const down = { duration: 700, easing: Easing.bezier(0.3, 0, 0.1, 1) };
      size.value = withDelay(250, withTiming(1, down));
      high.value = withDelay(250, withTiming(0, down));
      const thud = setTimeout(() => haptics.landed(), 800);
      return () => clearTimeout(thud);
    }
    there.value = withTiming(on ? 1 : 0, { duration: on ? 140 : 220 });
    size.value = withTiming(on ? 1 : 0.86, { duration: on ? 320 : 220, easing: EASE_OUT });
    return undefined;
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { words.value = withDelay(on && said ? 120 : 0, withTiming(on && said ? 1 : 0, { duration: 200 })); }, [on, said, words]);
  const face = useAnimatedStyle(() => ({ opacity: there.value, transform: [{ translateX: x.value }, { translateY: y.value }, { scale: size.value }] }));
  const under = useAnimatedStyle(() => ({ opacity: there.value * (0.42 - 0.24 * high.value), transform: [{ translateX: x.value + 10 * high.value }, { translateY: y.value + 4 + 22 * high.value }, { scale: 0.98 + 0.4 * high.value }] }));
  const label = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateX: x.value }, { translateY: y.value + (1 - words.value) * 6 }] }));
  const full = ring === 'full';
  return (
    <>
      {drop ? <Animated.View pointerEvents="none" style={[styles.face, styles.under, under]} /> : null}
      <Animated.View pointerEvents="none" style={[styles.face, face]}>
        {who.user ? <Avatar uri={who.user.avatarUrl} name={who.user.name} seed={who.user.avatarSeed} size={FACE} /> : <View style={styles.link}><Ionicons name="paper-plane" size={22} color="#0F1419" /></View>}
        {ring ? (
          <View style={styles.ring}><Svg width={FACE + 16} height={FACE + 16}><Circle cx={(FACE + 16) / 2} cy={(FACE + 16) / 2} r={FACE / 2 + 5} fill="none" stroke={full ? '#7BE0A0' : '#FFFFFF'} strokeWidth={full ? 3 : 2.5} strokeDasharray={full ? undefined : '7 6'} strokeLinecap="round" /></Svg></View>
        ) : <View style={styles.rim} />}
      </Animated.View>
      {who.name && who.name !== 'You' ? (
        <Animated.View pointerEvents="none" style={[styles.tag, label]}>
          <View style={styles.pill}><Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={styles.name}>{who.name}{who.line ? <Text style={styles.line}>{`  ${who.line}`}</Text> : null}</Text></View>
        </Animated.View>
      ) : null}
    </>
  );
}

// (White and ink on every theme: they stand on the photo, which is the same on all of them.)
const styles = StyleSheet.create({
  stage: { overflow: 'hidden', backgroundColor: '#2E4A3C' },
  photo: { position: 'absolute' },
  slot: { position: 'absolute', width: 64, height: 64 },
  slotIn: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', left: -FACE / 2, top: -FACE / 2, width: FACE, height: FACE },
  rim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: FACE / 2 + 2, margin: -2, borderWidth: 2.5, borderColor: '#FFFFFF' },
  ring: { position: 'absolute', left: -8, top: -8 },
  under: { borderRadius: FACE / 2, backgroundColor: 'rgba(0, 0, 0, 0.8)', boxShadow: '0px 0px 10px 3px rgba(0, 0, 0, 0.8)' },
  link: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  tag: { position: 'absolute', left: -110, top: -FACE / 2 - 42, width: 220, alignItems: 'center' },
  pill: { maxWidth: 220, paddingHorizontal: 10, height: 30, justifyContent: 'center', borderRadius: 10, backgroundColor: '#FFFFFF' },
  name: { ...typography.smallStrong, color: '#0F1419' },
  line: { ...typography.small, color: '#536471' },
  ball: { position: 'absolute', left: -BALL * 0.6, top: -BALL * 0.6 },
});
