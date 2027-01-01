import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import { barEdges } from '@/lib/barTint';
import { COURT_EDGES, COURT_FOCUS, COURT_PHOTOS, COURT_SOFT, restOfCourtsToo } from '@/features/onboarding/ask/courtPhotos';
import type { SurfacePreference } from '@/data/types';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors } from '@/theme';
import { EASE_OUT } from '@/theme/motion';

/** Under the pictures. */
const GROUND = '#1C3527';
/** Each court opens this much closer and settles back while it fades in. */
const CLOSER = 1.05;
/** One page moving sideways over the court, or off it, on an iPhone's own curve. */
const TURN = { duration: 460, easing: Easing.bezier(0.32, 0.72, 0, 1) } as const;
/** How far the court moves the same way under the page, as a share of the screen. */
const TRAIL = 0.3;
/** The longest the first court's photo is waited for (its soft copy shows after that). */
const PHOTO_WAIT_MS = 350;
/**
 * The longest "Who invited you?" is waited for: only so a dead connection never holds anyone. It was 0.9 seconds, and on
 * a slower answer the court showed for a moment, then that question came over it (Dec 31, owner: "There's a blip of a
 * court before this screen"). A wait longer than SIGN_MS shows the loading sign.
 */
const WAIT_MS = 8000;
const SIGN_MS = 900;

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
export function CourtStage({ surface, surfaces, over, page, at, wait, returned = false }: {
  /** Whether a question before the first may still turn up: the court is not shown until that is known. */
  wait: boolean;
  /** Which question this is, in order: a higher one is on, a lower one is back. Below 0: asked before the first. */
  at: number;
  /** The question before the first was gone back to, rather than turning up late: it comes from the left. */
  returned?: boolean;
  surface: SurfacePreference;
  /** Drawn ready, so picking another fades straight to it. */
  surfaces: SurfacePreference[];
  over: React.ReactNode;
  page: React.ReactNode;
}) {
  const still = useReducedMotion();
  const near = useSharedValue(1);
  // The page before this one left the plain ground behind (useLeave): it stays until the court is ready, then moves off to
  // show it, as any page does.
  const [ready, setReady] = useState(false);
  // The courts drawn: the one on show, those picked before, and the rest once the first is in (restOfCourtsToo).
  const [rest, setRest] = useState(false);
  const picked = useRef(new Set<SurfacePreference>());
  picked.current.add(surface);
  const [arrived, setArrived] = useState(!!page);
  const [waited, setWaited] = useState(false);
  const [slow, setSlow] = useState(false);
  const asked = !!page;
  useEffect(() => { if (asked || (!wait && (ready || waited))) setArrived(true); }, [asked, wait, ready, waited]);
  useEffect(() => {
    const photo = setTimeout(() => setWaited(true), PHOTO_WAIT_MS);
    const sign = setTimeout(() => setSlow(true), SIGN_MS);
    const all = setTimeout(() => setArrived(true), WAIT_MS);
    return () => { clearTimeout(photo); clearTimeout(sign); clearTimeout(all); };
  }, []);
  const covered = !!page || !arrived;
  const up = useSharedValue(covered ? 1 : 0);
  const [settled, setSettled] = useState(true);
  const moved = useRef(covered);
  const last = useRef<{ over: React.ReactNode; page: React.ReactNode }>({ over: null, page: null });
  if (over) last.current.over = over;
  if (page) last.current.page = page;
  // Known in the same draw as the change, so what is leaving is never missing for a frame.
  const moving = !settled || (moved.current !== covered && !still);
  const [width, setWidth] = useState(0);
  const lastAt = useRef(at);
  const way = useRef<1 | -1>(1);
  if (lastAt.current !== at) { way.current = (at < 0 && !returned) || at > lastAt.current ? 1 : -1; lastAt.current = at; }
  /** The side the page is on while it is not over the court: 1 the right, -1 the left. */
  const side = useSharedValue(1);

  useEffect(() => {
    if (moved.current === covered) return;
    moved.current = covered;
    // The page going off is still drawn for a moment: its box takes no more typing.
    if (!covered) Keyboard.dismiss();
    if (still) { up.value = covered ? 1 : 0; setSettled(true); return; }
    setSettled(false);
    side.value = covered ? way.current : -way.current;
    up.value = withTiming(covered ? 1 : 0, TURN, (done) => { 'worklet'; if (done) runOnJS(setSettled)(true); });
  }, [covered, still, up, side]);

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
            {/* The one on show first; the rest are fetched once it is in. */}
            {surfaces.filter((s) => (ready && rest) || picked.current.has(s)).map((s) => <Place key={s} surface={s} on={s === surface} onReady={s === surface ? () => { if (!ready) setRest(restOfCourtsToo(s)); setReady(true); } : undefined} />)}
          </Animated.View>
        </View>
        {showOver ? (
          <Animated.View style={[StyleSheet.absoluteFill, words]} pointerEvents={covered ? 'none' : 'auto'} accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} aria-hidden={covered}>
            <InFront.Provider value={!covered}>{over ?? last.current.over}</InFront.Provider>
          </Animated.View>
        ) : null}
        {showPage ? (
          <Animated.View style={[StyleSheet.absoluteFill, styles.sheet, sheet]} pointerEvents={covered ? 'auto' : 'none'} accessibilityElementsHidden={!covered} importantForAccessibility={covered ? 'auto' : 'no-hide-descendants'} aria-hidden={!covered}>
            <Way.Provider value={way.current}>{page ?? last.current.page ?? <View style={[styles.photo, styles.blank, { backgroundColor: colors.bg }]}>{slow && !arrived ? <CourtSpinner size={28} /> : null}</View>}</Way.Provider>
          </Animated.View>
        ) : null}
      </View>
    </Near.Provider>
  );
}

/** One of the courts, fading in over the last and settling as it does. */
function Place({ surface, on, onReady }: { surface: SurfacePreference; on: boolean; onReady?: () => void }) {
  const still = useReducedMotion();
  // The first one is there from the start, soft until its photo is in; one picked later fades in over it.
  const seen = useSharedValue(on ? 1 : 0);
  const sharp = useSharedValue(0);
  const first = useRef(on);
  const near = useSharedValue(1);
  useEffect(() => {
    seen.value = withTiming(on ? 1 : 0, { duration: still ? 0 : 560, easing: EASE_OUT });
    if (on && !still && !first.current) { near.value = CLOSER; near.value = withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) }); }
    first.current = false;
  }, [on, still, seen, near]);
  const loaded = () => { sharp.value = withTiming(1, { duration: still ? 0 : 260, easing: EASE_OUT }); onReady?.(); };
  const photo = useAnimatedStyle(() => ({ opacity: sharp.value }));
  const at = { top: COURT_FOCUS[surface], left: '50%' } as const;
  const style = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ scale: near.value }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {/* A shorter or wider screen loses some sky and the near end, never the court. */}
      <Image source={{ uri: COURT_SOFT[surface] }} style={[StyleSheet.absoluteFill, styles.photo]} contentFit="cover" contentPosition={at} />
      <Animated.View style={[StyleSheet.absoluteFill, photo]}>
        <Image source={COURT_PHOTOS[surface]} onLoad={loaded} style={styles.photo} contentFit="cover" contentPosition={at} priority={on ? 'high' : 'normal'} />
      </Animated.View>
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
  blank: { alignItems: 'center', justifyContent: 'center' },
});
