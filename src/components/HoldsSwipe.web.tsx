import type React from 'react';

/** Nothing in a browser: what it holds is marked data-swipe-ignore instead (SwipeSurface.web). See HoldsSwipe.tsx. */
export function HoldsSwipe({ children }: { children: React.ReactElement }) {
  return children;
}
