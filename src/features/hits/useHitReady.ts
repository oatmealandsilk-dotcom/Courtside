import { useEffect, useRef, useState } from 'react';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { hitPrefill, keepHitPrefill, prefillFor } from './followUp';

/** The longest a log waits for its hit; then it opens without it, as one logged by hand. */
const WAIT_MS = 8000;

/**
 * Whether a log opened for a hit (?hit=) may be drawn. The "How was the hit?" note hands its words over in the app's memory, so
 * after a reload they are gone, and the open hits no longer hold one that is over: the hit is read again first, or the log
 * would open empty, with nobody tagged and today's date. True at once when there is nothing to read, and never false again.
 */
export function useHitReady(hit?: string): boolean {
  const { ready, remoteLoaded, currentUserId, users, actions } = useApp();
  const [go, setGo] = useState(() => !hit || !!hitPrefill(hit) || !isSupabaseConfigured);
  const latest = useRef(users);
  latest.current = users;
  useEffect(() => {
    if (go) return undefined;
    const t = setTimeout(() => setGo(true), WAIT_MS);
    return () => clearTimeout(t);
  }, [go]);
  useEffect(() => {
    if (go || !hit || !ready) return undefined;
    if (!currentUserId) { setGo(true); return undefined; }
    if (!remoteLoaded) return undefined;
    let on = true;
    void actions.recentHits().then((list) => {
      const h = list.find((x) => x.id === hit);
      if (on && h && !hitPrefill(hit)) keepHitPrefill(prefillFor(h, currentUserId, latest.current));
    }).catch(() => undefined).finally(() => { if (on) setGo(true); });
    return () => { on = false; };
  }, [go, hit, ready, remoteLoaded, currentUserId, actions]);
  return go;
}
