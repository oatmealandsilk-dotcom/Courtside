import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { colors } from '@/theme';
import { EASE_OUT } from '@/theme/motion';

const FACE = 46;
/** The heading over the row, left uncovered, and the tip's card once practised, a little over. */
const HEADING = 74;
const CARD = 152;
/** Half of what is seen of it, rim and all. */
const R = FACE / 2 + 4.5;

/** When it touches the map, from the tap: the page lights up then. */
export const PRACTICE_LANDS_MS = 780;

/** Where it is set down: on the map, with the tip's card under it pointing at it where there is room for both. */
export function practiceSpot(hole: { y: number }, width: number): { x: number; y: number; /** The tip's card fits under it, over the row's own heading. */ under: boolean } {
  // To the side of the town's name and its lines, which stand in the map's middle.
  const y = hole.y - HEADING - CARD - R - 14;
  return y >= 130 ? { x: width * 0.8, y, under: true } : { x: width * 0.6, y: Math.max(150, Math.min(hole.y * 0.7, hole.y - 184)), under: false };
}

/**
 * The tutorial's practice of Up to hit: your face is lifted from the row and set down on the map, where friends would see it.
 * One movement and it is still (owner, Dec 30, of the version that hopped: "Looks a bit ai"; then picked this one): no
 * bounce, no rings, only the shadow under it closing up as it comes down. A picture only: nothing is turned on and nobody sees it.
 */
export function PracticeUp({ hole, width, open }: { /** The lit window round your own face. */ hole: { x: number; y: number; w: number; h: number }; width: number; open: boolean }) {
  const { currentUser } = useApp();
  const from = { x: hole.x + hole.w / 2, y: hole.y + Math.min(hole.w, hole.h) / 2 };
  // Clear of the town's name and who is there over it, and the tip's card under it.
  const to = practiceSpot(hole, width);
  /** 0 up, 1 on the map. */
  const down = useSharedValue(0);
  const lit = useSharedValue(0);
  const seen = useSharedValue(1);
  useEffect(() => {
    lit.value = withTiming(1, { duration: 320, easing: EASE_OUT });
    down.value = withDelay(60, withTiming(1, { duration: PRACTICE_LANDS_MS - 60, easing: Easing.bezier(0.45, 0, 0.15, 1) }));
    const thud = setTimeout(() => haptics.landed(), PRACTICE_LANDS_MS - 120);
    return () => clearTimeout(thud);
  }, [down, lit]);
  useEffect(() => { if (!open) seen.value = withTiming(0, { duration: 180 }); }, [open, seen]);

  // How far off the page it is: 0, 1 halfway, 0.
  const up = useDerivedValue(() => 4 * down.value * (1 - down.value));
  const face = useAnimatedStyle(() => {
    const p = down.value;
    return { opacity: seen.value, transform: [{ translateX: from.x + (to.x - from.x) * p }, { translateY: from.y + (to.y - from.y) * p }, { scale: 1 + 0.22 * up.value }] };
  });
  const shadow = useAnimatedStyle(() => {
    const p = down.value;
    const x = from.x + (to.x - from.x) * p;
    const y = from.y + (to.y - from.y) * p + 16 * up.value;
    // Dark only where it touches: from higher up there is hardly any.
    const close = 1 - 0.6 * up.value;
    return { opacity: seen.value * Math.min(1, p * 4) * 0.32 * close, transform: [{ translateX: x }, { translateY: y + 3 }, { scale: 1.25 - 0.25 * close }] };
  });
  // The ring round your own face in the row, on.
  const own = Math.min(hole.w, hole.h) - 16;
  const on = useAnimatedStyle(() => ({ opacity: lit.value * seen.value, transform: [{ scale: 1.25 - lit.value * 0.25 }] }));
  if (!currentUser) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.on, { left: from.x - own / 2, top: hole.y + 8, width: own, height: own, borderRadius: own / 2, borderColor: colors.brand }, on]} />
      <Animated.View style={[styles.shadow, shadow]} />
      <Animated.View style={[styles.face, face]}>
        <View style={[styles.rim, { borderColor: colors.brand, backgroundColor: colors.bg }]}><Avatar uri={currentUser.avatarUrl} name={currentUser.name} seed={currentUser.avatarSeed} size={FACE} /></View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  on: { position: 'absolute', borderWidth: 3 },
  face: { position: 'absolute', left: -R, top: -R },
  rim: { padding: 2, borderWidth: 2.5, borderRadius: FACE, boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.18)' },
  shadow: { position: 'absolute', left: -20, top: -20, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0, 0, 0, 0.7)', boxShadow: '0px 0px 12px 6px rgba(0, 0, 0, 0.7)' },
});
