import type React from 'react';

/** Nothing in a browser: what they hold is marked data-swipe-ignore instead (SwipeSurface.web). See HoldsSwipe.tsx. */
export function HoldsSwipe({ children }: { children: React.ReactElement }) {
  return children;
}
export function HeldScroller({ children }: { children: React.ReactElement }) {
  return children;
}
