import { useEffect, useRef } from 'react';

import type { ID, PracticeSession } from '@/data/types';

/**
 * Tells the page which day you just logged a session on, while it is open under the log sheet, so it can show that
 * day. Only one you logged yourself, just now: a tracker's, or the rest of your log coming down, moves nothing.
 */
export function useJustLogged(me: ID, sessions: PracticeSession[], onDay: (day: string) => void) {
  const known = useRef<Set<ID> | null>(null);
  const tell = useRef(onDay);
  tell.current = onDay;
  useEffect(() => {
    const before = known.current;
    const mine = sessions.filter((s) => s.userId === me);
    known.current = new Set(mine.map((s) => s.id));
    if (!before) return;
    const fresh = mine.filter((s) => !before.has(s.id) && !s.autoLogged && Math.abs(Date.now() - Date.parse(s.createdAt)) < 60_000);
    // One at a time is you; several at once is the log arriving.
    if (fresh.length === 1) tell.current(fresh[0].day);
  }, [me, sessions]);
}
