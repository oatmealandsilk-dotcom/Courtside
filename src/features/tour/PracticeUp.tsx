import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { colors, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';

const FACE = 46;
/** Half of what is seen of it, rim and all. */
const R = FACE / 2 + 4.5;

/* One clock, in ms. It crouches, jumps, and comes down as a ball does: fast at the bottom, a small hop, a smaller one, still. */
const CROUCH = 120;
const FLY = 560;
const HOP = 230;
const LAST = 130;
const LANDS = CROUCH + FLY;
const HOPS = LANDS + HOP;
const RESTS = HOPS + LAST;
const END = RESTS + 160;
/** When it first touches the map, from the tap: the page lights up then. */
export const PRACTICE_LANDS_MS = LANDS;

const part = (t: number, from: number, long: number) => { 'worklet'; return Math.min(1, Math.max(0, (t - from) / long)); };
/** Up and down again under one pull: 0, 1 halfway, 0. */
const arc = (p: number) => { 'worklet'; return 4 * p * (1 - p); };
/** A quick press flat and back: 0, 1 a third of the way in, 0. */
const press = (p: number) => { 'worklet'; return p <= 0 || p >= 1 ? 0 : p < 0.3 ? p / 0.3 : (1 - (p - 0.3) / 0.7) ** 2; };

/**
 * The tutorial's practice of Up to hit: your face jumps from its place in the row and lands on the map, where friends would
 * see it. Its shadow waits on the map for it and closes up as it comes down; it flattens as it hits, hops twice and is still,
 * a ring runs out over the map, and its name tag opens. A picture only: nothing is turned on and nobody sees it.
 */
export function PracticeUp({ hole, width, open }: { /** The lit window round your own face. */ hole: { x: number; y: number; w: number; h: number }; width: number; open: boolean }) {
  const { currentUser } = useApp();
  const from = { x: hole.x + hole.w / 2, y: hole.y + Math.min(hole.w, hole.h) / 2 };
  // Clear of the town's name over it and the tip's card under it.
  const to = { x: width * 0.52, y: Math.max(150, hole.y * 0.6) };
  const high = Math.min(170, to.y * 0.5);
  const t = useSharedValue(0);
  const ring = useSharedValue(0);
  const tag = useSharedValue(0);
  const lit = useSharedValue(0);
  const seen = useSharedValue(1);
  useEffect(() => {
    lit.value = withTiming(1, { duration: 320, easing: EASE_OUT });
    t.value = withTiming(END, { duration: END, easing: Easing.linear });
    ring.value = withDelay(LANDS, withTiming(1, { duration: 900, easing: EASE_OUT }));
    tag.value = withDelay(HOPS + 40, withSpring(1, { damping: 15, stiffness: 260, mass: 0.8 }));
    const timers = [setTimeout(() => haptics.landed(), LANDS), setTimeout(() => haptics.tick(), HOPS)];
    return () => { timers.forEach(clearTimeout); cancelAnimation(t); };
  }, [lit, ring, t, tag]);
  useEffect(() => { if (!open) seen.value = withTiming(0, { duration: 180 }); }, [open, seen]);

  const face = useAnimatedStyle(() => {
    const p = part(t.value, CROUCH, FLY);
    const up = high * arc(p) + 24 * arc(part(t.value, LANDS, HOP)) + 6 * arc(part(t.value, HOPS, LAST));
    const flat = 0.14 * arc(part(t.value, 0, CROUCH)) + 0.22 * press(part(t.value, LANDS, 170)) + 0.12 * press(part(t.value, HOPS, 130)) + 0.05 * press(part(t.value, RESTS, 130));
    // Nearer to you at the top of the jump, so larger; drawn out a little while it is fast.
    const near = 1 + 0.6 * arc(p);
    const long = p > 0 && p < 1 ? 0.1 * Math.abs(1 - 2 * p) : 0;
    return {
      opacity: seen.value,
      transform: [
        { translateX: from.x + (to.x - from.x) * p }, { translateY: from.y + (to.y - from.y) * p - up + R * near * (flat - long) },
        { scaleX: near * (1 + flat * 0.75 - long * 0.6) }, { scaleY: near * (1 - flat + long) },
      ],
    };
  });
  const shadow = useAnimatedStyle(() => {
    const p = part(t.value, CROUCH, FLY);
    const up = arc(p) + 0.14 * arc(part(t.value, LANDS, HOP));
    return { opacity: seen.value * 0.42 * part(p, 0.45, 0.3) * (1 - up * 0.65), transform: [{ translateX: from.x + (to.x - from.x) * p }, { translateY: from.y + (to.y - from.y) * p + R - 3 }, { scale: 1 + up * 1.1 }] };
  });
  const wave = useAnimatedStyle(() => ({ opacity: ring.value ? (1 - ring.value) * seen.value : 0, transform: [{ scale: 0.5 + ring.value * 3.6 }] }));
  const fill = useAnimatedStyle(() => ({ opacity: ring.value ? (1 - ring.value) * 0.32 * seen.value : 0, transform: [{ scale: 0.5 + ring.value * 2.5 }] }));
  const words = useAnimatedStyle(() => ({ opacity: Math.min(1, tag.value * 1.6) * seen.value, transform: [{ translateY: (1 - tag.value) * -10 }, { scale: 0.6 + 0.4 * tag.value }] }));
  // The ring round your own face in the row, on.
  const own = Math.min(hole.w, hole.h) - 16;
  const on = useAnimatedStyle(() => ({ opacity: lit.value * seen.value, transform: [{ scale: 1.25 - lit.value * 0.25 }] }));
  if (!currentUser) return null;
  const spot = { left: to.x - FACE / 2, top: to.y - FACE / 2 };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.on, { left: from.x - own / 2, top: hole.y + 8, width: own, height: own, borderRadius: own / 2, borderColor: colors.brand }, on]} />
      <Animated.View style={[styles.ring, spot, { backgroundColor: colors.brand }, fill]} />
      <Animated.View style={[styles.ring, spot, styles.line, { borderColor: colors.brand }, wave]} />
      <Animated.View style={[styles.shadow, shadow]} />
      <Animated.View style={[styles.tag, { left: to.x - 80, top: to.y + R + 6 }, words]}>
        <View style={[styles.pill, { backgroundColor: colors.brand }]}><Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.up, { color: colors.brandInk }]}>Up to hit</Text></View>
      </Animated.View>
      <Animated.View style={[styles.face, face]}>
        <View style={[styles.rim, { borderColor: colors.brand, backgroundColor: colors.bg }]}><Avatar uri={currentUser.avatarUrl} name={currentUser.name} seed={currentUser.avatarSeed} size={FACE} /></View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', width: FACE, height: FACE, borderRadius: FACE / 2 },
  line: { borderWidth: 2 },
  on: { position: 'absolute', borderWidth: 3 },
  face: { position: 'absolute', left: -R, top: -R },
  rim: { padding: 2, borderWidth: 2.5, borderRadius: FACE, boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.18)' },
  shadow: { position: 'absolute', left: -13, top: -2, width: 26, height: 4, borderRadius: 13, backgroundColor: 'rgba(0, 0, 0, 0.8)', boxShadow: '0px 0px 6px 3px rgba(0, 0, 0, 0.8)' },
  tag: { position: 'absolute', width: 160, alignItems: 'center' },
  pill: { height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: 'center' },
  up: { ...typography.smallStrong, fontSize: 12, lineHeight: 16 },
});
