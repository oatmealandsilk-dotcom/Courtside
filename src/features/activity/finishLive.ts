import { router } from 'expo-router';

import type { ID, LiveSession } from '@/data/types';
import { goodHit } from '@/features/hits/plays';
import { confirm } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import type { HitPlaysActions } from '@/store/hitPlays';
import type { LiveSessionActions } from '@/store/liveSession';
import { liveMinutes, liveState, tooShort } from './liveSession';

/**
 * The log for a finished live session (Oct 7, owner: "This should function
 * exactly like how our current sessions are logged once you click finish"):
 * the "Log it" composer a tracker's session opens, filled in from the clock
 * (app/compose?live=1), where a photo or a clip goes on and it is posted or
 * saved privately.
 */
export function openLiveLog(how: 'push' | 'replace' = 'push') {
  const to = { pathname: '/compose', params: { live: '1' } } as const;
  if (how === 'replace') router.replace(to);
  else router.push(to);
}

/**
 * Finish, from wherever it is tapped (the live page, the bar, "Still
 * playing?"), and "Log it" once finished: stops the clock and opens the log
 * (`open`, openLiveLog unless the caller has its own way out).
 *
 * Under five minutes on the clock (the shortest a session can be logged,
 * migration 39) it opens nothing: that is almost always a Start tapped by
 * accident, so the app's own small card asks instead, "That was under 5
 * minutes" with Discard (straight away, no second question: there is next
 * to nothing to lose) or Keep going (the clock runs on, from a pause too).
 */
export function finishLive(
  s: LiveSession,
  actions: Pick<LiveSessionActions, 'finishLiveSession' | 'resumeLiveSession' | 'discardLiveSession'> & Partial<Pick<LiveSessionActions, 'tieLiveSession'> & Pick<HitPlaysActions, 'playHit'>>,
  { open = () => openLiveLog(), openHit, onDiscard, onStay, alone }: { open?: () => void; /** Once a hit's clock is logged. */ openHit?: (hit: ID) => void; onDiscard?: () => void; /** It wasn't ended after all: they keep going, or it didn't save. */ onStay?: () => void; /** A hit's clock, on its own page (app/hit-clock): true for End, false for End for all. */ alone?: boolean } = {},
) {
  // A hit's clock is ended on its own page, where it is said for whom: End, or End for all.
  if (s.hitId && alone === undefined) { router.push('/hit-clock'); return; }
  if (tooShort(s)) {
    confirm({
      look: 'today',
      title: 'That was under 5 minutes',
      message: s.hitId && !s.startedBy ? 'Sessions count from 5 minutes. Discarding stops the clock for everyone in the hit.' : 'Sessions count from 5 minutes.',
      confirmLabel: 'Discard',
      destructive: true,
      cancelLabel: 'Keep going',
      onCancel: () => { actions.resumeLiveSession(); onStay?.(); },
      onConfirm: () => { actions.discardLiveSession(); onDiscard?.(); },
    });
    return;
  }
  if (liveState(s) !== 'finished') actions.finishLiveSession();
  // A hit's clock: logged for everyone in it, or with End for you alone, then says so (app/good-hit).
  if (s.hitId && actions.playHit) {
    const hit = s.hitId;
    void actions.playHit(hit, { minutes: liveMinutes(s), alone }).then((said) => {
      if (said.ok) { if (openHit) openHit(hit); else router.push(goodHit(hit)); return; }
      // Not a hit you can log any more (called off, left, over a week ago): the usual log, for you alone.
      if (said.why === 'off' || said.why === 'called_off' || said.why === 'nobody_joined' || said.why === 'not_in_hit' || said.why === 'too_late') { actions.tieLiveSession?.({}); open(); return; }
      onStay?.();
      showToast({ title: 'That didn’t save', body: 'Your time is kept. Try again.', icon: 'alert-circle-outline', long: true });
    });
    return;
  }
  open();
}
