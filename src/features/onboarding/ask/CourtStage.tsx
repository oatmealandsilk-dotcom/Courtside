import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { barEdges } from '@/lib/barTint';
import { COURT_EDGES, COURT_FOCUS, COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import type { SurfacePreference } from '@/data/types';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { EASE_OUT } from '@/theme/motion';

/** CourtSide's deep green under the pictures, until they are in. */
const GROUND = '#1C3527';
/** Each court opens this much closer and settles back while it fades in. */
const CLOSER = 1.05;
/** One page moving sideways over the court, or off it, on an iPhone's own curve. */
const TURN = { duration: 460, easing: Easing.bezier(0.32, 0.72, 0, 1) } as const;
/** How far the court moves the same way under the page, as a share of the screen. */
const TRAIL = 0.3;

/** How close the camera is to the court. */
const Near = createContext<SharedValue<number> | null>(null);

/** Whether the question on the court is the one in front, not one still there under the page that took its place. */
const InFront = createContext(true);
export const useOnCourt = () => useContext(InFront);

/** The way sign-up last went: 1 on to the next question, -1 back to the one before. */
const Way = createContext<1 | -1>(1);
export const useWay = () => useContext(Way);

/** Moves the camera over the court to `to` (1 is the whole picture). */
export function useCourtNear(to: number) {
  const near = useContext(Near);
  const still = useReducedMotion();
  useEffect(() => { if (near) near.value = still ? to : withTiming(to, { duration: 1100, easing: Easing.out(Easing.cubic) }); }, [near, still, to]);
}

/**
 * Sign-up's one court, there from the first question to the last (owner, Dec 28: "Animation from the courts to next page
 * should be a bit better"; before, the picture was cut off and the next page stood in its place). A question asked on the
 * court is `over`; one asked on a plain page is `page`. Each comes in from the right, and going back they come from
 * the left (owner, Dec 28, of three shown: "Sideways is better"; before, plain pages slid up and down). A `page` covers the court even when `over` is given too; the other stays drawn until it is out of sight.
 */
export function CourtStage({ surface, surfaces, over, page, at }: {
  /** Which question this is, in order: a higher one is on, a lower one is back. Below 0: asked before the first. */
  at: number;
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
  // The question asked before the first is found out a moment after the court shows: it is simply there, nothing moves.
  const atOnce = still || (covered && at < 0);
  const moving = !settled || (moved.current !== covered && !atOnce);
  const [width, setWidth] = useState(0);
  const lastAt = useRef(at);
  const way = useRef<1 | -1>(1);
  if (lastAt.current !== at) { way.current = at < 0 || at > lastAt.current ? 1 : -1; lastAt.current = at; }
  /** The side the page is on while it is not over the court: 1 the right, -1 the left. */
  const side = useSharedValue(1);

  useEffect(() => {
    if (moved.current === covered) return;
    moved.current = covered;
    // The page going off is still drawn for a moment: its box takes no more typing.
    if (!covered) Keyboard.dismiss();
    if (atOnce) { up.value = covered ? 1 : 0; setSettled(true); return; }
    setSettled(false);
    side.value = covered ? way.current : -way.current;
    up.value = withTiming(covered ? 1 : 0, TURN, (done) => { 'worklet'; if (done) runOnJS(setSettled)(true); });
  }, [covered, atOnce, up, side]);

  // The court and its words follow the page, more slowly.
  const court = useAnimatedStyle(() => ({ transform: [{ translateX: -TRAIL * width * up.value * side.value }, { scale: near.value }] }));
  const words = useAnimatedStyle(() => ({ transform: [{ translateX: -TRAIL * width * up.value * side.value }] }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - up.value) * width * side.value }] }));
  const showOver = !covered || moving;
  const showPage = covered || moving;
  return (
    <Near.Provider value={near}>
      <View style={styles.root} {...barEdges(...COURT_EDGES[surface])} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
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
            <Way.Provider value={way.current}>{page ?? last.current.page}</Way.Provider>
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
