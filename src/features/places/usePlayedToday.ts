import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { nearestKey } from '@/features/places/lightUp';
import { PLAYED_TODAY_GLOW, PLAYED_YESTERDAY, dayKey, litDaysFor, playedDays, todayStart, type PlayedDay } from '@/features/places/playedToday';
import type { MapModel } from '@/features/players/mapModel';
import { useOpenClock } from '@/features/players/useOpenClock';
import { useApp } from '@/store/AppContext';

/** How often a map left open asks again. */
const REFRESH_MS = 5 * 60_000;

/**
 * The full map's courts played on today, yesterday, and (LIT_DAYS, admins first) the days before (features/places/playedToday): asked for the courts nearest
 * where the map came to rest, again every few minutes while it stays open and once more past midnight. Null while
 * it is switched off, and on the still card (as the lit courts: useCourtGlow), so the map is as before.
 */
export function usePlayedToday(model: MapModel, expanded: boolean, card?: { full: boolean; seen: () => boolean; /** false: reads the answers only (the card alive asks itself: headingTweaks MAP_ALIVE). */ ask?: boolean }): Map<string, PlayedDay> | null {
  const on = PLAYED_TODAY_GLOW && (expanded || !!card?.full);
  const seen = useRef(card?.seen);
  seen.current = card?.seen;
  const { courtToday, actions, blockedIds, mutedIds, currentUser } = useApp();
  // How many days back a court stays gold for you (litDaysFor: a week for admins first, else yesterday).
  const days = litDaysFor(currentUser);
  const pool = model.courts;
  const at = model.courtsAt;
  const key = useMemo(() => (on ? nearestKey(pool, at) : ''), [on, pool, at]);
  // Which day it is: a map left open past midnight drops yesterday's and asks again.
  const [day, setDay] = useState(() => dayKey());
  // PLAYED_YESTERDAY: at midnight itself (the clock draws the map again then) the answer it has turns today's courts into
  // yesterday's, all in one go, so none of them ever goes out while the next answer is on its way.
  useOpenClock([]);
  const midnight = PLAYED_YESTERDAY ? todayStart().getTime() : 0;
  const { loadCourtsToday } = actions;
  const ask = card?.ask !== false;
  useEffect(() => {
    if (!key || !ask) return undefined;
    const ids = key.split(',');
    void loadCourtsToday(ids);
    const timer = setInterval(() => {
      const nowDay = dayKey();
      setDay(nowDay);
      if (AppState.currentState === 'active' && (seen.current?.() ?? true)) void loadCourtsToday(ids);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [key, ask, loadCourtsToday]);
  return useMemo(() => {
    if (!on) return null;
    const hidden = new Set([...blockedIds, ...mutedIds]);
    // `day` and `midnight` keep this fresh past midnight (playedDays reads the clock).
    void day;
    void midnight;
    return playedDays(courtToday, hidden, new Date(), days);
  }, [on, courtToday, blockedIds, mutedIds, day, midnight, days]);
}
