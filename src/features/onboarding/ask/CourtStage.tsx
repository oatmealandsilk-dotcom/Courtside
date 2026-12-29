import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { COURT_FOCUS, COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import type { SurfacePreference } from '@/data/types';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { EASE_OUT } from '@/theme/motion';

/** CourtSide's deep green under the pictures, until they are in. */
const GROUND = '#1C3527';
/** Each court opens this much closer and settles back while it fades in. */
const CLOSER = 1.05;
/** A page coming up over the court, and going back down, on an iPhone sheet's own curve. */
const UP = { duration: 720, easing: Easing.bezier(0.32, 0.72, 0, 1) } as const;
const DOWN = { duration: 560, easing: Easing.bezier(0.5, 0, 0.2, 1) } as const;
/** The page's top corners while it moves. */
const CORNER = 28;

/** How close the camera is to the court. */
const Near = createContext<SharedValue<number> | null>(null);

/** Whether the question on the court is the one in front, not one still fading under the page that took its place. */
const InFront = createContext(true);
export const useOnCourt = () => useContext(InFront);

/** Moves the camera over the court to `to` (1 is the whole picture). */
export function useCourtNear(to: number) {
  const near = useContext(Near);
  const still = useReducedMotion();
  useEffect(() => { if (near) near.value = still ? to : withTiming(to, { duration: 1100, easing: Easing.out(Easing.cubic) }); }, [near, still, to]);
}

/**
 * Sign-up's one court, there from the first question to the last (owner, Dec 28: "Animation from the courts to next page
 * should be a bit better"; before, the picture was cut off and the next page stood in its place). A question asked on the
 * court is `over`; one asked on a plain page is `page`, which comes up over the court as a sheet, and goes back down to
 * show it again. A `page` covers the court even when `over` is given too; the other stays drawn until it is out of sight.
 */
export function CourtStage({ surface, surfaces, over, page }: {
  surface: SurfacePreference;
  /** Drawn ready, so picking another fades straight to it. */
  surfaces: SurfacePreference[];
  over: React.ReactNode;
  page: React.ReactNode;
}) {
  const still = useReducedMotion();
  const near = useSharedValue(1);
  const covered = !!page;
  const up = useSharedValue(covered ? 1 : 0);
  const [settled, setSettled] = useState(true);
  const moved = useRef(covered);
  const last = useRef<{ over: React.ReactNode; page: React.ReactNode }>({ over: null, page: null });
  if (over) last.current.over = over;
  if (page) last.current.page = page;
  // Known in the same draw as the change, so what is leaving is never missing for a frame.
  const moving = !settled || moved.current !== covered;
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (moved.current === covered) return;
    moved.current = covered;
    // The page going down is still drawn for a moment: its box takes no more typing.
    if (!covered) Keyboard.dismiss();
    if (still) { up.value = covered ? 1 : 0; setSettled(true); return; }
    setSettled(false);
    up.value = withTiming(covered ? 1 : 0, covered ? UP : DOWN, (done) => { 'worklet'; if (done) runOnJS(setSettled)(true); });
  }, [covered, still, up]);

  // The court moves a little the other way as the page passes over it.
  const court = useAnimatedStyle(() => ({ transform: [{ translateY: -46 * up.value }, { scale: near.value * (1 + 0.1 * up.value) }] }));
  const words = useAnimatedStyle(() => ({ opacity: interpolate(up.value, [0, 0.55], [1, 0], 'clamp') }));
  const sheet = useAnimatedStyle(() => {
    const corner = interpolate(up.value, [0.9, 1], [CORNER, 0], 'clamp');
    return { transform: [{ translateY: (1 - up.value) * height }], borderTopLeftRadius: corner, borderTopRightRadius: corner };
  });
  const showOver = !covered || moving;
  const showPage = covered || moving;
  return (
    <Near.Provider value={near}>
      <View style={styles.root} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <Animated.View style={[StyleSheet.absoluteFill, court]}>
            {surfaces.map((s) => <Place key={s} surface={s} on={s === surface} />)}
          </Animated.View>
        </View>
        {showOver ? (
          <Animated.View style={[StyleSheet.absoluteFill, words]} pointerEvents={covered ? 'none' : 'auto'} accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} aria-hidden={covered}>
            <InFront.Provider value={!covered}>{over ?? last.current.over}</InFront.Provider>
          </Animated.View>
        ) : null}
        {showPage ? (
          <Animated.View style={[StyleSheet.absoluteFill, styles.sheet, sheet]} pointerEvents={covered ? 'auto' : 'none'} accessibilityElementsHidden={!covered} importantForAccessibility={covered ? 'auto' : 'no-hide-descendants'} aria-hidden={!covered}>
            {page ?? last.current.page}
          </Animated.View>
        ) : null}
      </View>
    </Near.Provider>
  );
}

/** One of the courts, fading in over the last and settling as it does. */
function Place({ surface, on }: { surface: SurfacePreference; on: boolean }) {
  const still = useReducedMotion();
  const [ready, setReady] = useState(false);
  const seen = useSharedValue(0);
  const near = useSharedValue(1);
  const show = on && ready;
  useEffect(() => {
    seen.value = withTiming(show ? 1 : 0, { duration: still ? 0 : 560, easing: EASE_OUT });
    if (show && !still) { near.value = CLOSER; near.value = withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) }); }
  }, [show, still, seen, near]);
  const style = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ scale: near.value }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {/* A shorter or wider screen loses some sky and the near end, never the court. */}
      <Image source={COURT_PHOTOS[surface]} onLoad={() => setReady(true)} style={styles.photo} contentFit="cover" contentPosition={{ top: COURT_FOCUS[surface], left: '50%' }} priority={on ? 'high' : 'normal'} />
    </Animated.View>
  );
}

// A browser still scrolls a hidden box to bring a tapped or focused thing into view, which pushed the whole page sideways by
// the edge of the enlarged court; a clipped one it never scrolls.
const NEVER_SCROLLS = (Platform.OS === 'web' ? { overflow: 'clip' } : { overflow: 'hidden' }) as ViewStyle;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: GROUND, ...NEVER_SCROLLS },
  clip: { overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  sheet: { overflow: 'hidden' },
});
