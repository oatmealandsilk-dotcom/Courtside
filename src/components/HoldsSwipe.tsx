import React, { useContext, useMemo } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { stripTouch } from '@/features/navigation/gestureClaim';
import { PageSwipes } from '@/features/navigation/pageSwipes';

/**
 * Round photos that swipe sideways inside a page that does too: a finger that comes down on them is theirs, and the
 * page's own swipe leaves it alone (gestureClaim's stripTouch). It only notes where the finger landed and steps aside at
 * once, so taps, the photos' own scrolling and the page's up and down are untouched. Takes one child, a plain View, with
 * the photos' scroller inside it in HeldScroller.
 * A browser has its own way (data-swipe-ignore, SwipeSurface.web), so there both are nothing (HoldsSwipe.web).
 */
export function HoldsSwipe({ children }: { children: React.ReactElement }) {
  const note = useMemo(() => Gesture.Pan()
    .manualActivation(true)
    .onTouchesDown((e, state) => {
      'worklet';
      const t = e.allTouches[0];
      if (t) stripTouch.value = { x: t.absoluteX, y: t.absoluteY, at: Date.now() };
      state.fail();
    }), []);
  return <GestureDetector gesture={note}>{children}</GestureDetector>;
}

/**
 * Round the sideways scroller itself (one ScrollView or FlatList): it scrolls alongside the page swipes round it. An
 * iPhone lets only one drag have a finger, the first to go about 10 points; a page swipe that got there first and then
 * stood down left the photos still, and lifting the finger opened the photo as a tap would.
 */
export function HeldScroller({ children }: { children: React.ReactElement }) {
  const swipes = useContext(PageSwipes);
  const native = useMemo(() => Gesture.Native().simultaneousWithExternalGesture(...swipes), [swipes]);
  return <GestureDetector gesture={native}>{children}</GestureDetector>;
}
