import { Platform, type FlatList } from 'react-native';

import { reduceMotionNow } from '@/lib/useReducedMotion';

/** Long enough to be seen as a move, short enough that the next message never waits on it. */
const RISE_MS = 260;

/**
 * A browser only: the newest `rows` just drawn at the foot of the chat's upside-down list have already moved everything
 * over them up by their own height, all in one frame. This starts the chat from where it was and lets it rise to its
 * place, the new message coming up from under it, as a phone's list does by itself. Called before the browser paints.
 */
export function riseChat(list: FlatList | null, rows: number): void {
  if (Platform.OS !== 'web' || rows < 1 || reduceMotionNow()) return;
  const scroller = list?.getScrollableNode?.() as HTMLElement | undefined;
  const all = scroller?.firstElementChild as HTMLElement | null | undefined;
  if (!scroller || !all?.animate) return;
  // The list's own first child is its header (someone typing); the newest messages are the ones after it.
  let by = scroller.scrollTop;
  for (let i = 1; i <= rows; i++) by += (all.children[i] as HTMLElement | undefined)?.offsetHeight ?? 0;
  if (by < 1) return;
  scroller.scrollTop = 0;
  // The list is drawn upside down, so up the page is its own down.
  all.animate([{ transform: `translateY(${-by}px)` }, { transform: 'translateY(0)' }], { duration: RISE_MS, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' });
}
