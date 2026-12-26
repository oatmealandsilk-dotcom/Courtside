import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { LitCourt } from '@/data/types';
import type { Court } from '@/features/players/courts';
import type { ViewBounds } from '@/features/players/positions';
import { useApp } from '@/store/AppContext';

/*
 * Lit courts from far away (Dec 26, owner, with the map zoomed out from Detroit to Savannah: "Should be able to see lit
 * courts from this far away").
 *
 * The map loads courts only round where it rests, zoomed in on a town (COURTS_MIN_ZOOM), so a court lit anywhere else was
 * never known about, let alone drawn. This asks the server only for the lit ones in the whole view, at any zoom
 * (lit_courts_in, migration 269), and then how each is lit (the same answers the courts nearby get: lightUp,
 * playedToday), so they wear the same green or gold. Quiet courts still wait until you zoom in.
 */

/** At most this many are kept, the newest looked at first (the server sends 200 at most). */
const KEEP = 200;
/** What the store asks about in one go. */
const ASK = 50;
/** How often a map left open asks again. */
const REFRESH_MS = 3 * 60_000;

/** The view and half of it again all round, kept on the globe. */
function wider(b: ViewBounds): ViewBounds {
  const lat = (b.maxLat - b.minLat) / 2;
  const lng = (b.maxLng - b.minLng) / 2;
  const minLng = b.minLng - lng;
  const maxLng = b.maxLng + lng;
  // Past the edge of the map (the date line, or the whole world in view): all the way round.
  const round = minLng < -180 || maxLng > 180;
  return { minLat: Math.max(-90, b.minLat - lat), maxLat: Math.min(90, b.maxLat + lat), minLng: round ? -180 : minLng, maxLng: round ? 180 : maxLng };
}

const inside = (b: ViewBounds, a: ViewBounds) => b.minLat >= a.minLat && b.maxLat <= a.maxLat && b.minLng >= a.minLng && b.maxLng <= a.maxLng;

/** The lit courts of everywhere the full map has looked; `look` is told the view each time the map comes to rest. */
export function useLitCourts(on: boolean): { courts: Court[]; look: (view: ViewBounds) => void } {
  const { courtNow, courtToday, actions } = useApp();
  const { fetchLitCourts, loadCourtsNow, loadCourtsToday } = actions;
  const [found, setFound] = useState<LitCourt[]>([]);
  const kept = useRef<LitCourt[]>([]);
  const area = useRef<ViewBounds | null>(null);

  const ask = useCallback(async (box: ViewBounds) => {
    area.current = box;
    const got = await fetchLitCourts(box);
    // Not answered: the next move of the map asks again. Overtaken by a newer view: that answer is the one to keep.
    if (area.current !== box) return;
    if (!got) { area.current = null; return; }
    const ids = new Set(got.map((c) => c.id));
    const next = [...got, ...kept.current.filter((c) => !ids.has(c.id))].slice(0, KEEP);
    kept.current = next;
    // How each is lit, the ones from before too, so one that has gone out goes quiet.
    const all = next.map((c) => c.id);
    for (let i = 0; i < all.length; i += ASK) {
      const some = all.slice(i, i + ASK);
      void loadCourtsNow(some);
      void loadCourtsToday(some);
    }
    setFound(next);
  }, [fetchLitCourts, loadCourtsNow, loadCourtsToday]);

  const look = useCallback((view: ViewBounds) => {
    if (!on || (area.current && inside(view, area.current))) return;
    void ask(wider(view));
  }, [on, ask]);

  useEffect(() => {
    if (!on) return undefined;
    const timer = setInterval(() => { if (area.current && AppState.currentState === 'active') void ask({ ...area.current }); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [on, ask]);

  // Only those with something to show by now: one gone quiet is an ordinary court, which waits for its own area to load.
  const key = found.filter((c) => {
    const now = courtNow[c.id];
    return !!courtToday[c.id] || !!now && (now.playing > 0 || now.youHere || now.friendIds.length > 0 || !!now.litStatus);
  }).map((c) => c.id).join(',');
  const courts = useMemo<Court[]>(() => {
    const ids = new Set(key.split(','));
    return found.filter((c) => ids.has(c.id)).map((c) => ({ ...c, count: 1 }));
  }, [found, key]);
  return { courts, look };
}
