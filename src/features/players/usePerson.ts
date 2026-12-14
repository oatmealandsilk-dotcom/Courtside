import { useCallback, useEffect, useState } from 'react';

import type { ID } from '@/data/types';
import { useApp } from '@/store/AppContext';

/**
 * A player opened from an alert, a link or a chat who may not be on this phone yet (they joined after it last loaded):
 * asked for by id, and what the page may say meanwhile.
 *
 *   'here'    they are in the app (or there is nobody to ask about).
 *   'asking'  not yet answered (or nobody signed in yet): show the page's loading look.
 *   'none'    the server says there is no such player: the only answer that may say so.
 *   'failed'  the server could not be asked: "Couldn't load", with `retry`.
 */
export function usePerson(userId: ID | null | undefined): { state: 'here' | 'asking' | 'none' | 'failed'; retry: () => void } {
  const { users, currentUserId, actions } = useApp();
  const { loadPeople } = actions;
  const here = !userId || users.some((u) => u.id === userId);
  const [answer, setAnswer] = useState<{ id: ID; got: 'found' | 'none' | 'failed' } | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (here || !userId || !currentUserId) return undefined;
    let on = true;
    void loadPeople([userId]).catch(() => 'failed' as const).then((got) => { if (on) setAnswer({ id: userId, got }); });
    return () => { on = false; };
  }, [here, userId, currentUserId, tries, loadPeople]);
  const retry = useCallback(() => { setAnswer(null); setTries((n) => n + 1); }, []);
  const got = answer && answer.id === userId ? answer.got : null;
  return { state: here ? 'here' : got === 'none' || got === 'failed' ? got : 'asking', retry };
}
