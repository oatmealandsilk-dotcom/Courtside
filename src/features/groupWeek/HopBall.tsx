import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Ball } from '@/components/tennis/court/Ball';
import * as haptics from '@/lib/haptics';

/** Where it lands: the point it touches. `soft`: a small bounce nobody feels. */
export interface Hop { x: number; y: number; soft?: boolean }

const SIZE = 19;
/** Its middle sits this far over what it lands on. */
const UP = SIZE / 2;

/** A real arc between two landings, whatever their heights: up to a top, then down. 0 to 1 along it. */
function arc(u: number, a: number, b: number, over: number) {
  'worklet';
  const top = Math.min(a, b) - over;
  const up = Math.sqrt(a - top);
  const down = Math.sqrt(b - top);
  const peak = up / (up + down);
  return u < peak ? top + (a - top) * (1 - u / peak) ** 2 : top + (b - top) * ((u - peak) / (1 - peak)) ** 2;
}

/** The tennis ball, one bounce for one thing: it lands on each in turn, `every` ms apart, from `wait` on, and leaves. */
export function HopBall({ hops, wait, every, from, off, over = 62 }: { hops: Hop[]; wait: number; every: number; from: { x: number; y: number }; off?: { x: number; y: number }; over?: number }) {
  // Counted in landings: -1 as it comes in, 0 on the first, then one each.
  const t = useSharedValue(-1);
  const last = hops.length - 1;
  const end = off ? last + 1.4 : last;
  useEffect(() => {
    const lead = Math.min(wait, 420);
    t.value = -1;
    t.value = withDelay(wait - lead, withTiming(0, { duration: lead, easing: Easing.linear }, (done) => {
      'worklet';
      if (done) t.value = withTiming(end, { duration: end * every, easing: Easing.linear });
    }));
    const timers = hops.map((h, i) => (h.soft ? undefined : setTimeout(haptics.landed, wait + i * every)));
    return () => timers.forEach((x) => clearTimeout(x));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => {
    const v = t.value;
    const spin = `${v * 210}deg`;
    if (v < 0) {
      const u = v + 1;
      return { opacity: u > 0.02 ? 1 : 0, transform: [{ translateX: from.x + (hops[0].x - from.x) * u }, { translateY: from.y + (hops[0].y - UP - from.y) * u * u }, { scaleX: 1 }, { scaleY: 1 }, { rotate: spin }] };
    }
    const i = Math.min(last, Math.floor(v));
    const u = v - i;
    if (i >= last) {
      if (!off) return { opacity: 0, transform: [{ translateX: hops[last].x }, { translateY: hops[last].y - UP }, { scaleX: 1 }, { scaleY: 1 }, { rotate: spin }] };
      const q = Math.min(1, u / 1.4);
      return { opacity: q >= 1 ? 0 : 1, transform: [{ translateX: hops[last].x + (off.x - hops[last].x) * q }, { translateY: arc(q * 0.62, hops[last].y - UP, hops[last].y - UP, 150) }, { scaleX: 1 }, { scaleY: 1 }, { rotate: spin }] };
    }
    const a = hops[i];
    const b = hops[i + 1];
    // Flat for a moment as it lands.
    const flat = Math.max(0, 1 - Math.min(u, 1 - u) / 0.12);
    return { opacity: 1, transform: [{ translateX: a.x + (b.x - a.x) * u }, { translateY: arc(u, a.y - UP, b.y - UP, over) + flat * 2.5 }, { scaleX: 1 + 0.2 * flat }, { scaleY: 1 - 0.26 * flat }, { rotate: spin }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.ball, look]}><Ball size={SIZE} /></Animated.View>;
}

const styles = StyleSheet.create({ ball: { position: 'absolute', left: -SIZE * 0.6, top: -SIZE * 0.6, zIndex: 80 } });
