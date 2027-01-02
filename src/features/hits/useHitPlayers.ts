import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ID, PracticeSession, SessionPlayer } from '@/data/types';
import { canTagKind, maxTagsFor, rolesForMatch } from '@/features/activity/sessionTags';
import type { HitPrefill } from '@/features/hits/followUp';
import { useApp } from '@/store/AppContext';

const NOBODY: ID[] = [];
const NO_PLAYERS: SessionPlayer[] = [];
const samePlayers = (a: SessionPlayer[], b: SessionPlayer[]) => a.length === b.length && a.every((p, i) => p.id === b[i].id && p.role === b[i].role);

/**
 * The people from a hit, already tagged when it is logged (Dec 29, Robert, of "How was the hit with Ambrose?": "make
 * them already tagged ... shouldn't have to re-tag"). Nobody is asked anything until the session is saved, and each is
 * one tap to take off.
 *
 * Anyone you can't tag (a block, someone only people they follow can tag) is left out. A match holds three others
 * (maxTagsFor): a doubles hit with more than that says nothing about which three were on your court, so nobody is
 * picked for you and the names are at the top of the list instead.
 */
export function useHitPlayers(hit: HitPrefill | null, kind: PracticeSession['kind'] | undefined): SessionPlayer[] {
  const { actions, sessionTagsReady } = useApp();
  const ids = hit?.playerIds ?? NOBODY;
  const [refused, setRefused] = useState<ID[]>(NOBODY);
  // The server has the last word on each, as when one is picked by hand.
  useEffect(() => {
    if (!sessionTagsReady || !ids.length) return undefined;
    let on = true;
    for (const id of ids) {
      void actions.sessionTagRefusal(id).then((no) => { if (on && no) setRefused((was) => (was.includes(id) ? was : [...was, id])); }).catch(() => undefined);
    }
    return () => { on = false; };
  }, [sessionTagsReady, ids]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    if (!sessionTagsReady || !canTagKind(kind)) return NO_PLAYERS;
    const open = ids.filter((id) => !refused.includes(id));
    // Counted before anyone is left out: a crowded hit stays crowded when one of them can't be tagged.
    if (!open.length || (hit?.others ?? 0) > maxTagsFor(kind)) return NO_PLAYERS;
    const beside = open.map((id): SessionPlayer => ({ id, role: 'partner' }));
    if (kind === 'match' && hit?.sides) return open.map((id): SessionPlayer => hit.sides!.find((p) => p.id === id) ?? { id, role: 'opponent' });
    return kind === 'match' ? rolesForMatch(beside, new Set()) : beside;
  }, [sessionTagsReady, ids, hit, refused, kind]);
}

/**
 * Who was there, starting as the hit's people (`fromHit`) until the list is changed by hand (`touched`); from then on
 * it is exactly what was picked, so someone taken off stays off.
 */
export function usePickedPlayers(fromHit: SessionPlayer[]) {
  const [picked, setPicked] = useState<SessionPlayer[] | null>(null);
  const setPlayers = useCallback((next: React.SetStateAction<SessionPlayer[]>) => setPicked((was) => {
    const now = was ?? fromHit;
    const list = typeof next === 'function' ? next(now) : next;
    // Handed back just as it was (the sides worked out again, say): still the hit's own list.
    return was === null && samePlayers(list, fromHit) ? null : list;
  }), [fromHit]);
  return { players: picked ?? fromHit, setPlayers, touched: picked !== null };
}
