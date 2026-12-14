import { startTransition, useCallback, useLayoutEffect, useRef, useState } from 'react';

import { useIsGuest } from '@/features/guest/guestStatus';

/**
 * A heart, bookmark, vote or poll that answers on the tap itself (the Follow button's way, FollowPill): the tap is drawn
 * at once from the button's own small "ahead" value, while the app's redraw for it goes on as background work. The
 * ahead value is cleared in the same background redraw that brings the app's answer, so the two hand over in one
 * frame; whatever the app says by then is what shows, also when the answer turned out to be "no".
 *
 * `key` names the thing: a row handed another one shows what the app says for that, never the last one's tap.
 * `send(next, commit)`: what to show from here (worked out from what is shown now, so two quick taps count as two), and
 * the app's action. A guest's tap only runs the action (it asks them to join): nothing fills that cannot count.
 */
export function useAhead<T>(key: string, stored: T): { shown: T; send: (next: (shown: T) => T, commit: () => void) => void } {
  const isGuest = useIsGuest();
  const [ahead, setAhead] = useState<{ key: string; value: T } | null>(null);
  const shown = ahead && ahead.key === key ? ahead.value : stored;
  // What the last tap asked for, for a second one before the first has been drawn.
  const latest = useRef(shown);
  useLayoutEffect(() => { latest.current = shown; }, [shown]);
  const send = useCallback((next: (shown: T) => T, commit: () => void) => {
    if (isGuest) { commit(); return; }
    const mark = { key, value: next(latest.current) };
    latest.current = mark.value;
    setAhead(mark);
    startTransition(() => {
      // Whatever the action did, the button goes back to what the app says (a newer tap's own value stays).
      try { commit(); } finally { setAhead((a) => (a === mark ? null : a)); }
    });
  }, [key, isGuest]);
  return { shown, send };
}
