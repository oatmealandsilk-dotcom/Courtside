import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInUp, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import { shownName } from '@/features/people/shownName';
import * as haptics from '@/lib/haptics';
import { colors, font } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { Image } from 'react-native';
import { BALL } from './YearBall';
import type { Spot } from './yearCourt';

/** From one racket to the other. */
const SHOT_MS = 430;
const WAIT_MS = 520;
/** Shots with each person: there, back, there, back. */
const EACH = 4;
export const rallyMs = (people: number) => WAIT_MS + people * EACH * SHOT_MS + 350;

const FACE = 64;
const BALL_W = 24;
/** How far to the side each shot is met, in turn, as shares of half the court. */
const SIDES = [0.12, -0.3, 0.3, -0.34, -0.22, 0.24, 0.26, -0.1, -0.3, 0.32, 0.1, -0.26, 0.12];

/** Across to where the next shot of yours (every other one, from `first`) is met. */
function acrossAt(t: number, first: number, half: number) {
  'worklet';
  const k = Math.max(0, (t - first) / 2);
  const i = Math.floor(k);
  const a = SIDES[Math.min(SIDES.length - 1, first + i * 2)];
  const b = SIDES[Math.min(SIDES.length - 1, first + i * 2 + 2)] ?? a;
  const u = k - i;
  return half * (a + (b - a) * (u * u * (3 - 2 * u)));
}

/** You and the people you played most, over the net: each takes their turn, a few shots, how many days you had. */
export function YearRally({ me, people, near, far, half }: { me: User; people: { user: User; days: number }[]; near: Spot; far: Spot; /** Half the court's width on the page. */ half: number }) {
  const shots = people.length * EACH;
  const t = useSharedValue(0);
  const [who, setWho] = useState(0);
  useEffect(() => {
    t.value = withDelay(WAIT_MS, withTiming(shots, { duration: shots * SHOT_MS, easing: Easing.linear }));
    const timers = Array.from({ length: shots }, (_, i) => setTimeout(haptics.tick, WAIT_MS + i * SHOT_MS));
    // The next person is there as your shot leaves for them.
    const turns = people.slice(1).map((_, i) => setTimeout(() => setWho(i + 1), WAIT_MS + (i + 1) * EACH * SHOT_MS - 260));
    return () => [...timers, ...turns].forEach((x) => clearTimeout(x));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = useAnimatedStyle(() => ({ transform: [{ translateX: near.x + acrossAt(t.value, 0, half) }, { translateY: near.y }] }));
  const ball = useAnimatedStyle(() => {
    const i = Math.min(shots - 1, Math.floor(t.value));
    const u = t.value - i;
    const mineNow = i % 2 === 0;
    const ax = half * SIDES[Math.min(SIDES.length - 1, i)];
    const bx = half * SIDES[Math.min(SIDES.length - 1, i + 1)];
    const a = mineNow ? near.y - 40 : far.y + 40;
    const b = mineNow ? far.y + 40 : near.y - 40;
    return { opacity: t.value <= 0 || t.value >= shots ? 0 : 1, transform: [{ translateX: near.x + ax + (bx - ax) * u }, { translateY: a + (b - a) * u }, { scale: 1 + 0.6 * Math.sin(u * Math.PI) }, { rotate: `${t.value * 300}deg` }] };
  });
  const now = people[who];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible accessibilityLabel={`Who you played with most: ${people.map((p) => `${shownName(p.user)}, ${p.days} ${p.days === 1 ? 'day' : 'days'}`).join('; ')}`}>
      <Animated.View entering={FadeIn.duration(300)} style={StyleSheet.absoluteFill}>
        <Animated.View style={[styles.face, mine]}><View style={styles.ring}><Avatar name={me.name} seed={me.avatarSeed} uri={me.avatarUrl} size={FACE} /></View></Animated.View>
        <Opponent key={now.user.id} person={now} t={t} far={far} half={half} />
        <Animated.View style={[styles.ball, ball]}><Image source={BALL} style={styles.ballPicture} fadeDuration={0} /></Animated.View>
      </Animated.View>
    </View>
  );
}

function Opponent({ person, t, far, half }: { person: { user: User; days: number }; t: SharedValue<number>; far: Spot; half: number }) {
  const at = useAnimatedStyle(() => ({ transform: [{ translateX: far.x + acrossAt(t.value, 1, half) }, { translateY: far.y }] }));
  return (
    <Animated.View style={[styles.face, at]}>
      <Animated.View entering={FadeInUp.duration(280).easing(EASE_OUT)} exiting={FadeOut.duration(160)} style={styles.stand}>
        <View style={styles.pill}><Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.name}>{shownName(person.user).split(' ')[0]} <Text style={styles.times}>{person.days} {person.days === 1 ? 'day' : 'days'}</Text></Text></View>
        <View style={styles.ring}><Avatar name={person.user.name} seed={person.user.avatarSeed} uri={person.user.avatarUrl} size={FACE} /></View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Its middle on the place it is given.
  face: { position: 'absolute', left: -110, top: -FACE / 2 - 3, width: 220, alignItems: 'center' },
  stand: { alignItems: 'center' },
  ring: { padding: 3, borderRadius: FACE, backgroundColor: '#FFFFFF', boxShadow: '0px 4px 14px rgba(0, 0, 0, 0.28)' },
  pill: { position: 'absolute', bottom: FACE + 16, maxWidth: 200, paddingHorizontal: 12, height: 32, justifyContent: 'center', borderRadius: 11, backgroundColor: '#FFFFFF', boxShadow: '0px 2px 10px rgba(0, 0, 0, 0.2)' },
  // On a white label over a photo, whatever the theme.
  name: { ...font('600'), fontSize: 15, color: '#0F1419' },
  times: { ...font('500'), color: '#46535F' },
  ball: { position: 'absolute', left: -BALL_W / 2, top: -BALL_W / 2, width: BALL_W, height: BALL_W },
  ballPicture: { width: BALL_W, height: BALL_W },
});
