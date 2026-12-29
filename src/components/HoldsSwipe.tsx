import React, { useMemo } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { stripTouch } from '@/features/navigation/gestureClaim';

/**
 * Round photos that swipe sideways inside a page that does too: a finger that comes down on them is theirs, and the
 * page's own swipe leaves it alone (gestureClaim's stripTouch). It only notes where the finger landed and steps aside at
 * once, so taps, the photos' own scrolling and the page's up and down are untouched. Takes one child, a plain View.
 * A browser has its own way (data-swipe-ignore, SwipeSurface.web), so there it is nothing (HoldsSwipe.web).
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
