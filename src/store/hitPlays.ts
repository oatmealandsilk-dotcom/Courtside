import { useCallback, useMemo, useRef } from 'react';

import { remote, type HitPlayRefusal } from '@/data/remote';
import type { HitPlay, HitRequest, ID, LiveSession, PracticeSession, User } from '@/data/types';
import { isMapCourtId } from '@/features/places/courtName';
import { markAsked } from '@/features/hits/followUp';
import { clockFor, clockGoing, guessMinutes, leftClock, matesOf, playDay } from '@/features/hits/plays';
import { placeForLog } from '@/features/hits/flexible';
import { demoToldHit } from '@/data/mock/hitPlays';
import { localDay } from '@/features/practice/stats';
import { liveState } from '@/features/activity/liveSession';
import * as haptics from '@/lib/haptics';
import type { LiveSessionActions } from '@/store/liveSession';

/*
 * What became of your hits (features/hits/plays, migration 309), as one slice of the app's state, the way
 * store/liveSession is. The server decides everything: who is logged, that each has one session, and that a hit has one
 * clock. The demo answers the same from its own state.
 */

export interface HitPlaysState {
  /** By hit id; only hits something was said or started for. */
  hitPlays: Record<ID, HitPlay>;
  /** Whether the server can (migration 309); null until it has answered. Without it the app asks "How was the hit?" as before. */
  hitPlaysOn: boolean | null;
  /** Your hits of the last two days, for their pages: the open list lets a hit go an hour after it starts. */
  myPastHits: HitRequest[];
}
export const emptyHitPlays: HitPlaysState = { hitPlays: {}, hitPlaysOn: null, myPastHits: [] };

export type PlaySaid = { ok: true; sessionId?: ID } | { ok: false; why: HitPlayRefusal };

export interface HitPlaysActions {
  /** Asks the server afresh, and brings in any session it logged for you. */
  /** Handed back too, as the state on screen is a moment behind. Null: it couldn't be asked. */
  loadHitPlays: () => Promise<Record<ID, HitPlay> | null>;
  /** "Yes, we played", Finish hit, End for all: for you and everyone in it but `absent`. `alone` (End): for you only, and the clock runs on for the others. */
  playHit: (hitId: ID, input?: { minutes?: number; absent?: ID[]; alone?: boolean }) => Promise<PlaySaid>;
  /** "No, it didn't happen", "I wasn't there": for you alone. */
  hitDidntHappen: (hitId: ID) => Promise<PlaySaid>;
  /** Starts the hit's clock, or joins the one going. `minutes` null: no limit. */
  startHitClock: (hitId: ID, minutes: number | null) => Promise<PlaySaid>;
  /** Add time: how long you'll play in all; null, no limit. */
  setHitClock: (minutes: number | null) => Promise<boolean>;
  /** Thrown away: whoever started it stops it for everyone; anyone else only for themselves. */
  dropHitClock: () => void;
  /** A private note on a session of yours. Throws a plain sentence. */
  setSessionNote: (sessionId: ID, note: string) => Promise<void>;
}

interface Reads {
  currentUserId: ID | null; hitRequests: HitRequest[]; sessions: PracticeSession[]; users: User[]; liveSession: LiveSession | null; blockedIds: ID[];
}

export function useHitPlays<S extends HitPlaysState & Reads>(
  stateRef: { current: S },
  setState: (update: (prev: S) => S) => void,
  live: (...ids: (ID | null | undefined)[]) => boolean,
  clock: LiveSessionActions,
  logged: () => void,
): HitPlaysActions {
  const clockRef = useRef(clock);
  clockRef.current = clock;
  const loggedRef = useRef(logged);
  loggedRef.current = logged;
  // Counts what was said here: a read that set out before one is older than it, and is let go.
  const turn = useRef(0);

  const hitOf = useCallback((id: ID) => stateRef.current.hitRequests.find((h) => h.id === id) ?? stateRef.current.myPastHits.find((h) => h.id === id), [stateRef]);

  /** One hit's news in place, with your session of it brought in (or taken out) to match. */
  const place = useCallback(async (me: ID, play: HitPlay) => {
    const had = stateRef.current.hitPlays[play.hitId]?.sessionId;
    // Both the one it was and the one it is: a session that stays in your log but is no longer this hit comes back so.
    const ids = [...new Set([play.sessionId, had].filter((id): id is ID => !!id))];
    const got = await remote.fetchSessionsByIds(ids).catch(() => null);
    if (stateRef.current.currentUserId !== me) return;
    setState((prev) => ({
      ...prev, hitPlays: { ...prev.hitPlays, [play.hitId]: play },
      sessions: got ? [...got, ...prev.sessions.filter((s) => !ids.includes(s.id))] : prev.sessions,
    }));
    loggedRef.current();
  }, [stateRef, setState]);

  const loadHitPlays = useCallback(async () => {
    const me = stateRef.current.currentUserId;
    if (!me) return null;
    if (!live(me)) { 
      if (stateRef.current.hitPlaysOn !== null) return stateRef.current.hitPlays;
      const told = demoToldHit(localDay(new Date()));
      setState((prev) => ({ ...prev, hitPlaysOn: true, ...(told ? { hitPlays: { [told.play.hitId]: told.play }, sessions: [told.session, ...prev.sessions] } : {}) }));
      return told ? { [told.play.hitId]: told.play } : {};
    }
    const from = turn.current;
    const got = await remote.fetchMyHitPlays().catch(() => null);
    if (!got || stateRef.current.currentUserId !== me || turn.current !== from) return null;
    if (got === 'off') { setState((prev) => ({ ...prev, hitPlaysOn: false })); return null; }
    const here = new Set(stateRef.current.sessions.map((s) => s.id));
    const missing = got.map((p) => p.sessionId).filter((id): id is ID => !!id && !here.has(id));
    const fresh = missing.length ? await remote.fetchSessionsByIds(missing).catch(() => null) : [];
    if (stateRef.current.currentUserId !== me || turn.current !== from) return null;
    const hitPlays = Object.fromEntries(got.map((p) => [p.hitId, p]));
    // One logged on someone's word that has since gone (your own log of it took its place, or it was taken out elsewhere).
    const kept = new Set(got.map((p) => p.sessionId));
    const gone = stateRef.current.sessions.filter((s) => s.hitAuto && s.hitId && !kept.has(s.id) && got.some((p) => p.hitId === s.hitId)).map((s) => s.id);
    if (fresh?.length || gone.length || JSON.stringify(hitPlays) !== JSON.stringify(stateRef.current.hitPlays) || !stateRef.current.hitPlaysOn) {
      setState((prev) => ({ ...prev, hitPlays, hitPlaysOn: true, ...(fresh?.length || gone.length ? { sessions: [...(fresh ?? []).filter((f) => !prev.sessions.some((s) => s.id === f.id)), ...prev.sessions.filter((s) => !gone.includes(s.id))] } : {}) }));
    }
    if (fresh?.length) loggedRef.current();
    return hitPlays;
  }, [stateRef, setState, live]);

  /** The demo's own server: the same rules, for you alone (nobody else's phone is there to hear). */
  const demoPlay = useCallback((me: ID, h: HitRequest, minutes: number, alone: boolean): HitPlay => {
    const s = stateRef.current;
    const was = s.hitPlays[h.id];
    const mates = matesOf(h, me, s.blockedIds);
    const first = mates.length === 1 ? s.users.find((u) => u.id === mates[0])?.name.split(' ')[0] : undefined;
    const place = placeForLog(h.place);
    const session: PracticeSession = {
      id: was?.sessionId ?? `ses-hit-${h.id}`, userId: me, day: playDay(h, was), minutes, kind: h.format === 'hit' ? 'practice' : 'match', hitId: h.id,
      ...(first ? { opponent: first } : {}), ...(place ? { note: `At ${place}` } : {}), ...(isMapCourtId(h.place.id) ? { courtId: h.place.id } : {}), createdAt: new Date().toISOString(),
    };
    const play: HitPlay = { ...was, hitId: h.id, said: 'yes', by: undefined, sessionId: session.id, finished: !alone, ...(was?.clock && !alone ? { clock: { ...was.clock, endedAt: was.clock.endedAt ?? new Date().toISOString() } } : {}) };
    setState((prev) => ({ ...prev, hitPlays: { ...prev.hitPlays, [h.id]: play }, sessions: prev.sessions.some((x) => x.id === session.id) ? prev.sessions : [session, ...prev.sessions] }));
    return play;
  }, [stateRef, setState]);

  const playHit = useCallback(async (hitId: ID, input: { minutes?: number; absent?: ID[]; alone?: boolean } = {}): Promise<PlaySaid> => {
    const me = stateRef.current.currentUserId;
    const h = hitOf(hitId);
    const going = stateRef.current.liveSession;
    const mine = going?.hitId === hitId ? going : null;
    const play = stateRef.current.hitPlays[hitId];
    // Logged on someone else's word days ago: the hit itself may not be loaded any more, its session is enough.
    const logged = h || mine ? undefined : stateRef.current.sessions.find((s) => s.userId === me && (s.id === play?.sessionId || s.hitId === hitId));
    if (!me || (!h && !mine && !logged)) return { ok: false, why: 'other' };
    const minutes = input.minutes ?? logged?.minutes ?? guessMinutes(h ?? { startsAt: mine!.startedAt }, play);
    const day = logged?.day ?? playDay(h ?? { startsAt: mine!.startedAt }, play);
    turn.current += 1;
    let said: HitPlay;
    if (!live(me, hitId)) { if (!h) return { ok: false, why: 'not_in_hit' }; said = demoPlay(me, h, minutes, !!input.alone); } else {
      const got = await remote.hitPlayed(hitId, minutes, day, input.absent ?? [], !!input.alone).catch(() => 'other' as const);
      if (typeof got === 'string') return { ok: false, why: got };
      said = got;
      await place(me, got);
    }
    haptics.commit();
    // Its clock on this phone is done with.
    if (stateRef.current.liveSession?.hitId === hitId) clockRef.current.endLiveSession();
    return { ok: true, sessionId: said.sessionId };
  }, [stateRef, hitOf, live, place, demoPlay]);

  const hitDidntHappen = useCallback(async (hitId: ID): Promise<PlaySaid> => {
    const me = stateRef.current.currentUserId;
    if (!me) return { ok: false, why: 'other' };
    turn.current += 1;
    if (!live(me, hitId)) {
      const was = stateRef.current.hitPlays[hitId];
      setState((prev) => ({ ...prev, hitPlays: { ...prev.hitPlays, [hitId]: { hitId, finished: !!was?.finished, said: 'no' } }, sessions: prev.sessions.filter((s) => s.id !== was?.sessionId || !s.hitAuto) }));
      return { ok: true };
    }
    const got = await remote.hitNotPlayed(hitId).catch(() => 'other' as const);
    if (typeof got === 'string') return { ok: false, why: got };
    await place(me, got);
    return { ok: true, sessionId: got.sessionId };
  }, [stateRef, setState, live, place]);

  const startHitClock = useCallback(async (hitId: ID, minutes: number | null): Promise<PlaySaid> => {
    const me = stateRef.current.currentUserId;
    const h = hitOf(hitId);
    if (!me || !h) return { ok: false, why: 'other' };
    turn.current += 1;
    let play: HitPlay;
    if (!live(me, hitId)) {
      const was = stateRef.current.hitPlays[hitId];
      play = clockGoing(was) ? was! : { hitId, finished: false, clock: { startedAt: new Date().toISOString(), by: me, ...(minutes ? { minutes } : {}) } };
    } else {
      const got = await remote.startHitClock(hitId, minutes).catch(() => 'other' as const);
      if (typeof got === 'string') return { ok: false, why: got };
      play = got;
    }
    if (stateRef.current.currentUserId !== me) return { ok: false, why: 'other' };
    setState((prev) => ({ ...prev, hitPlays: { ...prev.hitPlays, [hitId]: play } }));
    if (!clockGoing(play)) return { ok: false, why: 'finished' };
    // A session already going on this phone is this hit's: tied to it, keeping its own start. Never a second clock.
    const s = stateRef.current.liveSession;
    const { plannedMinutes, startedBy, ...rest } = clockFor(h, play.clock!, me);
    if (s && liveState(s) !== 'finished') clockRef.current.tieLiveSession({ hitId, plannedMinutes, startedBy });
    else await clockRef.current.startLiveSession({ ...rest, plannedMinutes, startedBy });
    return { ok: true };
  }, [stateRef, setState, hitOf, live]);

  const setHitClock = useCallback(async (minutes: number | null): Promise<boolean> => {
    const me = stateRef.current.currentUserId;
    const s = stateRef.current.liveSession;
    if (!me || !s?.hitId) return false;
    const was = s.plannedMinutes;
    turn.current += 1;
    const set = (m: number | undefined) => {
      clockRef.current.tieLiveSession({ hitId: s.hitId, plannedMinutes: m, startedBy: s.startedBy });
      setState((prev) => { const p = prev.hitPlays[s.hitId!]; return p?.clock ? { ...prev, hitPlays: { ...prev.hitPlays, [s.hitId!]: { ...p, clock: { ...p.clock, minutes: m } } } } : prev; });
    };
    haptics.tap();
    set(minutes ?? undefined);
    if (!live(me, s.hitId)) return true;
    const got = await remote.setHitClock(s.hitId, minutes).catch(() => 'other' as const);
    if (typeof got === 'string') { set(was); return false; }
    return true;
  }, [stateRef, setState, live]);

  const dropHitClock = useCallback(() => {
    const me = stateRef.current.currentUserId;
    const s = stateRef.current.liveSession;
    if (!me || !s?.hitId) return;
    const hitId = s.hitId;
    turn.current += 1;
    // Never picked up again by itself on this phone (components/HitClock).
    void markAsked(me, [leftClock(hitId)]);
    if (!s.startedBy) {
      setState((prev) => { const { clock: _gone, ...p } = prev.hitPlays[hitId] ?? { hitId, finished: false }; return { ...prev, hitPlays: { ...prev.hitPlays, [hitId]: p } }; });
      if (live(me, hitId)) void remote.dropHitClock(hitId).catch(() => undefined);
    }
  }, [stateRef, setState, live]);

  const setSessionNote = useCallback(async (sessionId: ID, note: string) => {
    const me = stateRef.current.currentUserId;
    const had = stateRef.current.sessions.find((s) => s.id === sessionId && s.userId === me);
    if (!me || !had) return;
    const next = note.trim().slice(0, 280) || undefined;
    const put = (n: string | undefined) => setState((prev) => ({ ...prev, sessions: prev.sessions.map((s) => (s.id === sessionId ? { ...s, note: n } : s)) }));
    put(next);
    if (!live(me, sessionId)) return;
    try { await remote.updateSessionNote(sessionId, next ?? ''); } catch (e) { put(had.note); throw e; }
  }, [stateRef, setState, live]);

  return useMemo(() => ({ loadHitPlays, playHit, hitDidntHappen, startHitClock, setHitClock, dropHitClock, setSessionNote }),
    [loadHitPlays, playHit, hitDidntHappen, startHitClock, setHitClock, dropHitClock, setSessionNote]);
}
