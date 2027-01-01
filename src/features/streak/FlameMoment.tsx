import React, { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useFrameCallback, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

import type { FlameStage } from './flameColor';
import { DrawnFlame, FLAME_BOX } from './DrawnFlame';

export interface Spot { x: number; y: number; r: number }
/** The flame's middle, in its own units: what it holds, and the ring of page round it. */
const HELD = 46;

/** It lights where it stands, and only then goes up. */
export const LIGHT_MS = 420;
export const RISE_MS = 760;
const MOVE = Easing.bezier(0.4, 0, 0.1, 1);

/**
 * Something already on the page (your face, today's tick) catches fire, goes up to the middle as one piece, and comes back
 * to its place with a small flame still on it (Jan 1, owner: the first ones were "disconnected from the app"). `up` moves
 * it; `move` is shared with the page, which makes room by it.
 */
export function FlameMoment({ stage, home, away, up, move, low = 0.42, children }: {
  stage: FlameStage; home: Spot; away: Spot; up: boolean; move: SharedValue<number>;
  /** How tall the flame stands at home, next to its full height. */
  low?: number;
  /** What it holds, drawn at the size it has up there. */
  children: ReactNode;
}) {
  const clock = useSharedValue(0);
  const born = useSharedValue(0);
  // Added up, not read off the frame's own count: that starts again whenever the page redraws, and the flame with it.
  useFrameCallback((f) => { clock.value += Math.min(f.timeSincePreviousFrame ?? 0, 60) / 1000; });
  useEffect(() => {
    move.value = up ? withDelay(LIGHT_MS, withTiming(1, { duration: RISE_MS, easing: MOVE })) : withTiming(0, { duration: RISE_MS, easing: MOVE });
  }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  const grow = useSharedValue(low);
  useEffect(() => {
    grow.value = up ? withDelay(LIGHT_MS + 120, withTiming(1, { duration: RISE_MS, easing: Easing.bezier(0.2, 0, 0.1, 1.25) })) : withTiming(low, { duration: RISE_MS, easing: MOVE });
  }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  const scale = away.r / HELD;
  const w = FLAME_BOX.w * scale;
  const h = FLAME_BOX.h * scale;
  const mx = FLAME_BOX.x * scale;
  const my = FLAME_BOX.y * scale;
  const small = home.r / away.r;
  const at = useAnimatedStyle(() => {
    const m = move.value;
    const s = small + (1 - small) * m;
    // Scaled about its middle: the box's own middle is moved to match.
    const x = home.x + (away.x - home.x) * m;
    const y = home.y + (away.y - home.y) * m;
    return { transform: [{ translateX: x - w / 2 - (mx - w / 2) * s }, { translateY: y - h / 2 - (my - h / 2) * s }, { scale: s }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: w, height: h }, at]}>
      <DrawnFlame stage={stage} scale={scale} clock={clock} born={born} grow={grow} />
      <View style={[StyleSheet.absoluteFill, { left: mx - away.r, top: my - away.r, width: away.r * 2, height: away.r * 2 }]}>{children}</View>
    </Animated.View>
  );
}
