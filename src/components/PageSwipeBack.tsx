import React, { useEffect, useMemo, useRef } from 'react';
import { Dimensions, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, State } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useNavigation } from 'expo-router';

import { isPageSwipeLocked, lockPageSwipe, setPageDragging, subscribePageSwipeLock } from '@/features/navigation/swipeLock';

/**
 * iPhones before iOS 26 only go back from the screen's left edge; from 26 on,
 * the system's own swipe goes back from anywhere on the page. Read once: a
 * phone's iOS does not change while the app is open.
 */
const OLD_IOS = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) < 26;

/** How far a finger travels before the page decides whether a drag is its own (past a row's 10). */
const SLOP = 12;
/** A drag that starts this close to the left edge is the system's own edge swipe, left alone. */
const EDGE = 28;
/** `within` left out: wider than any screen. */
const ANYWHERE = 100000;
/** Let go past this share of the width (or flicked), and the page goes back. */
const COMMIT_AT = 0.35;
/** A sideways drag this long is told to `sideways`. */
const SIDEWAYS = 44;
/** A flick this fast (points per second) toward the right goes back however short. */
const FLICK = 450;
/**
 * How far the page itself moves under the finger, at most. Before iOS 26 the
 * page below a pushed page is taken off screen, so dragging further would
 * only uncover a plain background; once the drag goes back, the stack's own
 * slide takes the page off with the real page below showing.
 */
const PULL = 60;

/** 1: the finger went left, on to the next. -1: to the right. `from`: how far from the left edge it went down. */
export type SidewaysSwipe = (by: 1 | -1, from: number) => void;

interface PageSwipeBackProps {
  children: React.ReactNode;
  onBack: () => void;
  /** While true (a row slid open, the hold menu up) the page leaves every drag alone. */
  standDown?: SharedValue<boolean>;
  /** A rightward drag the page left alone because of `standDown`: shut the open row, say. */
  onStandDown?: () => void;
  /**
   * The page takes the drag itself on every iPhone, iOS 26 too: for a page the
   * system's own swipe from anywhere does not reach (the reel moved in with
   * Apple's zoom, whose own close starts only at the left edge: moveIn).
   */
  own?: boolean;
  /** A drag that starts this close to the left edge stays the system's (EDGE by default). */
  edge?: number;
  /** Only a drag that starts this close to the left edge is taken (sign-up's courts and map, which are dragged too). */
  within?: number;
  /**
   * The page has sideways drags of its own (sign-up's courts): each one, either way, is told to this with where it began,
   * and the page neither leans nor goes back by itself. One gesture for both: beside a PanResponder an iPhone let neither
   * have the finger, and failing this one as the finger went down lost the first swipe on the page after.
   */
  sideways?: React.RefObject<SidewaysSwipe | null>;
}

/**
 * A page that goes back when dragged to the right from anywhere on it, not
 * just from the screen's left edge (Oct 22, the Messages inbox).
 *
 * On iOS 26 and later the native stack does the dragging itself: a stack
 * page already goes back from a rightward drag anywhere on it (the system's
 * own content swipe, on by default in react-native-screens), with the page
 * underneath showing. All this needs there is that nothing on the page takes
 * a rightward drag first (SwipeRow lets go of one), so this adds nothing.
 *
 * Older iPhones (Oct 23, owner: "Build every iPhone") get the app's own
 * version, the browser's (PageSwipeBack.web.tsx) done with Gesture Handler:
 * the stack's full-screen option there is a pan that also starts on leftward
 * drags and would steal a row's swipe to Mute/Delete, so it stays off. Only a
 * drag that is clearly sideways and to the right is taken; leftward ones stay
 * the rows', up-and-down ones the list's, and one that starts at the left
 * edge stays the system's edge swipe. The page leans with the finger, up to
 * PULL (a transform, never its opacity, so the glass over it stays glass);
 * let go past a third of the way, or with a flick, and it goes back with the
 * stack's own slide, the page below showing; sooner, and it eases back into
 * place. While `standDown` is true (a row slid open, the hold menu up) the
 * page leaves every drag alone, and a rightward one calls `onStandDown`.
 * The keyboard goes down as the drag starts. Android keeps its own
 * back gesture: nothing changes there either.
 */
export function PageSwipeBack({ children, onBack, standDown, onStandDown, own = false, edge = EDGE, within, sideways }: PageSwipeBackProps) {
  if (!OLD_IOS && !(own && Platform.OS === 'ios')) return <>{children}</>;
  return <DragBack onBack={onBack} standDown={standDown} onStandDown={onStandDown} edge={edge} within={within} sideways={sideways}>{children}</DragBack>;
}

/**
 * Spread onto a strip that scrolls sideways inside the page (who is up to hit
 * today): a drag on it is the strip's, never the page's. Only older iPhones
 * need it; elsewhere it is empty.
 */
export const pageSwipeStrip = OLD_IOS
  ? { onTouchStart: () => lockPageSwipe(true), onTouchEnd: () => lockPageSwipe(false), onTouchCancel: () => lockPageSwipe(false) }
  : {};

function DragBack({ children, onBack, standDown, onStandDown, edge = EDGE, within = ANYWHERE, sideways }: PageSwipeBackProps) {
  const navigation = useNavigation();
  const x = useSharedValue(0);
  const width = useSharedValue(Dimensions.get('window').width);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const reach = useSharedValue(within);
  useEffect(() => { reach.value = within; }, [reach, within]);
  // (Read as a finger goes down. Given to the gesture itself, a page just arrived at still had the last page's.)
  const across = useSharedValue(!!sideways);
  useEffect(() => { across.value = !!sideways; }, [across, sideways]);
  /** This drag is told to `sideways`. */
  const telling = useSharedValue(false);
  /** Not this page's to take: the system's own edge, or past `within`. */
  const notOurs = useSharedValue(false);
  const leaving = useSharedValue(false);
  const locked = useSharedValue(isPageSwipeLocked());
  const none = useSharedValue(false);
  const stand = standDown ?? none;
  useEffect(() => {
    locked.value = isPageSwipeLocked();
    return subscribePageSwipeLock(() => { locked.value = isPageSwipeLocked(); });
  }, [locked]);

  const latest = useRef({ onBack, onStandDown, sideways });
  latest.current = { onBack, onStandDown, sideways };
  const dragging = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    if (dragging.current) setPageDragging(false);
  }, []);

  const pan = useMemo(() => {
    const began = () => {
      dragging.current = true;
      setPageDragging(true);
      // The keyboard lives in its own window and would stay put while the page moves: down it goes now, as with the system's swipe.
      Keyboard.dismiss();
    };
    const stoodDown = () => latest.current.onStandDown?.();
    const told = (by: 0 | 1 | -1, from: number) => {
      dragging.current = false;
      setPageDragging(false);
      if (by) latest.current.sideways?.current?.(by, from);
    };
    const letGo = (commit: boolean) => {
      dragging.current = false;
      setPageDragging(false);
      if (!commit) return;
      // The stack's own slide takes the page off, with the page below showing under it.
      latest.current.onBack();
      // Still here (nowhere it could go): ready for the next drag.
      timers.current.push(setTimeout(() => {
        if (navigation.isFocused()) leaving.value = false;
      }, 600));
    };
    return Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((e, state) => {
        'worklet';
        if (e.state === State.ACTIVE) return;
        // A second finger before the page has the drag: not a back swipe.
        if (e.numberOfTouches > 1) { state.fail(); return; }
        const t = e.changedTouches[0];
        if (!t) return;
        sx.value = t.absoluteX;
        sy.value = t.absoluteY;
        telling.value = across.value;
        notOurs.value = t.absoluteX < edge || t.absoluteX > reach.value;
      })
      .onTouchesMove((e, state) => {
        'worklet';
        if (e.state === State.ACTIVE) return;
        const t = e.allTouches[0];
        if (!t) return;
        const dx = t.absoluteX - sx.value;
        const dy = t.absoluteY - sy.value;
        if (telling.value) {
          if (Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy) * 1.4) state.activate();
          else if (Math.abs(dy) > SLOP) state.fail();
          return;
        }
        if (dx > SLOP && dx > Math.abs(dy) * 1.4) {
          if (notOurs.value || leaving.value || locked.value) state.fail();
          else if (stand.value) {
            // A row is slid open (or the hold menu is up): not a way back, but it does shut the open row, as iOS does.
            state.fail();
            runOnJS(stoodDown)();
          } else state.activate();
        } else if (Math.abs(dy) > SLOP || dx < -SLOP) {
          state.fail();
        }
      })
      .onStart(() => {
        'worklet';
        runOnJS(began)();
      })
      .onUpdate((e) => {
        'worklet';
        if (telling.value) return;
        // Follows the finger at first, then less and less, never past PULL.
        const t = Math.max(0, e.translationX);
        x.value = PULL * (1 - Math.exp(-t / PULL));
      })
      .onEnd((e, success) => {
        'worklet';
        if (telling.value) {
          const far = success && Math.abs(e.translationX) > SIDEWAYS;
          runOnJS(told)(far ? (e.translationX < 0 ? 1 : -1) : 0, sx.value);
          return;
        }
        const travel = Math.max(0, e.translationX);
        const commit = success && (travel > width.value * COMMIT_AT || (e.velocityX > FLICK && travel > 30));
        if (commit) leaving.value = true;
        runOnJS(letGo)(commit);
        // Back into place; on a commit, while the stack slides the page off (an ease like its own, so the two never pull against each other).
        x.value = withTiming(0, { duration: commit ? 320 : 240, easing: Easing.bezier(0.2, 0.8, 0.25, 1) });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // At rest (and on the first render) the page is in place: a stale settled value can only ever put it back there.
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={styles.fill} onLayout={(event) => { width.value = event.nativeEvent.layout.width; }}>
        <Animated.View style={[styles.fill, moved]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
