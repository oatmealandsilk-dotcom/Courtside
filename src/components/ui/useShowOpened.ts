import { useEffect, useRef } from 'react';
import type { View } from 'react-native';

import { showWhole, type Measurable } from '@/lib/keyboardScroll';

/**
 * For a line that unfolds what it holds under itself: low on a page, what opened is brought up into view with it, once as
 * it opens and again when it has its whole height (`ms`, its fold's own). Put the ref on the box round the line and its
 * fold. `foot`: what lies over the end of the page there (the tab bar's useBarInset).
 */
export function useShowOpened(open: boolean, ms: number, foot = 0) {
  const box = useRef<View>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (!open) return undefined;
    const show = () => showWhole(box.current as Measurable | null, foot);
    const soon = setTimeout(show, 120);
    const whole = setTimeout(show, ms + 60);
    return () => { clearTimeout(soon); clearTimeout(whole); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return box;
}
