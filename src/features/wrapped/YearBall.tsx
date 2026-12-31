import React, { useEffect } from 'react';
import { Image, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

/** One tennis ball, its shadow beside it: a picture, not a drawing, as there can be hundreds. */
export const BALL = require('../../../assets/courts/ball.webp') as number;
/** Drawn this much bigger than it shows, so it stays sharp when the camera is close. */
const FINE = 3;
/** The box round the ball, with its shadow, for a ball one across. */
const BOX = 48 / 39;
const BASE = 14;

/**
 * Where a ball is going, and how. `land`: it falls out of the air onto its day. `roll`: across the court to its next place.
 * `hop`: up and down where it is.
 */
export interface BallPlace { x: number; y: number; size: number; o: number; how: 'land' | 'roll' | 'hop'; wait: number }

const GLIDE = Easing.bezier(0.6, 0, 0.2, 1);
const same = (a: BallPlace, b: BallPlace) => a.x === b.x && a.y === b.y && a.size === b.size && a.o === b.o && a.how === b.how && a.wait === b.wait;

/** `turn`: how the seam lies. `part`: the same place in a new part of the year still plays again (a hop, a landing). */
export const YearBall = React.memo(function YearBall({ to, turn, part }: { to: BallPlace; turn: number; part: string }) {
  const x = useSharedValue(to.x);
  const y = useSharedValue(to.y);
  const s = useSharedValue(to.size / BASE);
  const o = useSharedValue(0);
  /** How high it is over the court: 0 on it. */
  const up = useSharedValue(0);
  const spin = useSharedValue(turn);
  useEffect(() => {
    if (to.how === 'land') {
      x.value = to.x; y.value = to.y; s.value = to.size / BASE; o.value = 0; up.value = 1;
      o.value = withDelay(to.wait - 300, withTiming(to.o, { duration: 120 }));
      up.value = withDelay(to.wait - 300, withSequence(
        withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }),
        withTiming(0.14, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 110, easing: Easing.in(Easing.quad) }),
      ));
      return;
    }
    const move = (v: number) => withDelay(to.how === 'hop' ? 0 : to.wait, withTiming(v, { duration: 680, easing: GLIDE }));
    x.value = move(to.x);
    y.value = move(to.y);
    s.value = move(to.size / BASE);
    o.value = withDelay(to.how === 'hop' ? 0 : to.wait, withTiming(to.o, { duration: 380 }));
    if (to.how === 'roll') spin.value = withDelay(to.wait, withTiming(spin.value + 400, { duration: 680, easing: GLIDE }));
    up.value = to.how === 'hop'
      ? withDelay(to.wait, withSequence(withTiming(0.62, { duration: 210, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 210, easing: Easing.in(Easing.quad) })))
      : withTiming(0, { duration: 200 });
  }, [to.x, to.y, to.size, to.o, to.how, to.wait, part]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: x.value }, { translateY: y.value - up.value * 46 }, { scale: (s.value * (1 + up.value * 0.55)) / FINE }, { rotate: `${spin.value}deg` }],
  }));
  return <Animated.View style={[styles.ball, style]}><Image source={BALL} style={styles.picture} fadeDuration={0} /></Animated.View>;
}, (a, b) => a.turn === b.turn && a.part === b.part && same(a.to, b.to));

const ACROSS = BASE * BOX * FINE;
const styles = StyleSheet.create({
  // Its middle on the place it is given.
  ball: { position: 'absolute', left: -ACROSS / 2, top: -ACROSS / 2, width: ACROSS, height: ACROSS },
  picture: { width: ACROSS, height: ACROSS },
});
