import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import { useApp } from '@/store/AppContext';
import { colors } from '@/theme';
import { EASE_OUT } from '@/theme/motion';

const FACE = 46;
const HOP_MS = 760;

/**
 * The tutorial's practice of Up to hit: your face hops from its place in the row onto the map, where friends would see it,
 * and two rings run out from where it lands. A picture only: nothing is turned on and nobody sees it.
 */
export function PracticeUp({ hole, width, open }: { /** The lit window round your own face. */ hole: { x: number; y: number; w: number; h: number }; width: number; open: boolean }) {
  const { currentUser } = useApp();
  const from = { x: hole.x + hole.w / 2, y: hole.y + Math.min(hole.w, hole.h) / 2 };
  const to = { x: width * 0.56, y: Math.max(150, hole.y * 0.52) };
  const go = useSharedValue(0);
  const land = useSharedValue(0);
  const ringA = useSharedValue(0);
  const ringB = useSharedValue(0);
  const lit = useSharedValue(0);
  const seen = useSharedValue(1);
  useEffect(() => {
    lit.value = withTiming(1, { duration: 320, easing: EASE_OUT });
    go.value = withTiming(1, { duration: HOP_MS, easing: Easing.inOut(Easing.quad) });
    land.value = withDelay(HOP_MS - 40, withSpring(1, { damping: 9, stiffness: 190, mass: 1 }));
    ringA.value = withDelay(HOP_MS, withTiming(1, { duration: 950, easing: EASE_OUT }));
    ringB.value = withDelay(HOP_MS + 170, withTiming(1, { duration: 950, easing: EASE_OUT }));
  }, [go, land, lit, ringA, ringB]);
  useEffect(() => { if (!open) seen.value = withTiming(0, { duration: 180 }); }, [open, seen]);
  const face = useAnimatedStyle(() => {
    const p = go.value;
    return {
      opacity: seen.value * Math.min(1, p * 12),
      transform: [{ translateX: from.x + (to.x - from.x) * p }, { translateY: from.y + (to.y - from.y) * p - 100 * 4 * p * (1 - p) }, { scale: 1.2 + 0.5 * 4 * p * (1 - p) * 0.6 - 0.2 * p + 0.12 * (land.value - 1) * (p === 1 ? 1 : 0) }],
    };
  });
  const a = useAnimatedStyle(() => ({ opacity: ringA.value ? (1 - ringA.value) * 0.9 : 0, transform: [{ scale: 0.8 + ringA.value * 2.4 }] }));
  const b = useAnimatedStyle(() => ({ opacity: ringB.value ? (1 - ringB.value) * 0.9 : 0, transform: [{ scale: 0.8 + ringB.value * 2.4 }] }));
  // The ring round your own face in the row, on.
  const own = Math.min(hole.w, hole.h) - 16;
  const on = useAnimatedStyle(() => ({ opacity: lit.value * seen.value, transform: [{ scale: 1.25 - lit.value * 0.25 }] }));
  if (!currentUser) return null;
  const ring = { left: to.x - FACE / 2, top: to.y - FACE / 2, borderColor: colors.brand };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.on, { left: from.x - own / 2, top: hole.y + 8, width: own, height: own, borderRadius: own / 2, borderColor: colors.brand }, on]} />
      <Animated.View style={[styles.ring, ring, a]} />
      <Animated.View style={[styles.ring, ring, b]} />
      <Animated.View style={[styles.face, face]}>
        <View style={[styles.rim, { borderColor: colors.brand, backgroundColor: colors.bg }]}><Avatar uri={currentUser.avatarUrl} name={currentUser.name} seed={currentUser.avatarSeed} size={FACE} /></View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', width: FACE, height: FACE, borderRadius: FACE / 2, borderWidth: 2.5 },
  on: { position: 'absolute', borderWidth: 3 },
  face: { position: 'absolute', left: -FACE / 2 - 4.5, top: -FACE / 2 - 4.5 },
  rim: { padding: 2, borderWidth: 2.5, borderRadius: FACE, boxShadow: '0px 4px 14px rgba(0, 0, 0, 0.25)' },
});
