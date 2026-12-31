import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { router, usePathname } from 'expo-router';

import { isBusy } from '@/components/HitFollowUp';
import type { HitPlay, HitRequest, ID } from '@/data/types';
import { liveState, plannedEnd } from '@/features/activity/liveSession';
import { liveCovers, markAsked, readAsked } from '@/features/hits/followUp';
import { clockFor, clockGoing, clockOpen, goodHit, hitOnNow, hitSheet, inHit, leftClock, notMine, toldLogged } from '@/features/hits/plays';
import { useOpenSettled } from '@/features/feed/warmup';
import { useTourBusy } from '@/features/tour/tourStore';
import { isShowing as toastShowing, show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';

/** While a hit of yours is on, how often the app asks whether someone started (or stopped) its clock. */
const LOOK_MS = 60_000;
/** A moment after the way is clear, as "How was the hit?" waits. */
const SETTLE_MS = 2500;
/** Away this long, coming back counts as opening the app; and for this long after it, its clock may open by itself. */
const AWAY_MS = 60_000;
const CAME_MS = 20_000;
const TABS = new Set(['/', '/discuss', '/coaches', '/profile']);
/** A hit logged for you longer ago than this is old news: no note. */
const NEWS_MS = 48 * 3_600_000;

/**
 * Keeps this phone in step with your hits (features/hits/plays; migration 309). One clock for a hit: someone else's is
 * picked up here, one you started without saying so is tied to the hit it runs in, one that was stopped elsewhere goes,
 * and one with a length stops by itself. And when someone said you both played, it says so, once: "Your hit is logged".
 * Draws nothing itself, the same on a phone and in a browser.
 */
export function HitClock({ enabled }: { enabled: boolean }) {
  const { currentUserId: me, hitRequests, myPastHits, hitPlays, hitPlaysOn, liveSession, liveSessionRead, sessions, users, actions } = useApp();
  const pathname = usePathname();
  const touring = useTourBusy();
  const settled = useOpenSettled();
  const hits = [...hitRequests, ...myPastHits.filter((p) => !hitRequests.some((h) => h.id === p.id))];
  const [marks, setMarks] = useState<Set<string> | null>(null);
  useEffect(() => { setMarks(null); if (me) void readAsked(me).then(setMarks); }, [me]);

  // Asked on opening, on coming back, and each minute while a hit of yours is on.
  const [, setTick] = useState(0);
  const on = hits.some((h) => inHit(h, me) && clockOpen(h));
  useEffect(() => {
    if (!enabled || !me) return undefined;
    void actions.loadHitPlays();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void actions.loadHitPlays(); });
    return () => sub.remove();
  }, [enabled, me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!enabled || !me) return undefined;
    const t = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      setTick((n) => n + 1);
      if (on && hitPlaysOn) void actions.loadHitPlays();
    }, LOOK_MS);
    return () => clearInterval(t);
  }, [enabled, me, on, hitPlaysOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // One logged on someone's word, and your log changed: looked at again, in case yours took its place.
  const count = sessions.length;
  const auto = sessions.some((s) => s.hitAuto);
  useEffect(() => { if (enabled && auto) void actions.loadHitPlays(); }, [count, auto]); // eslint-disable-line react-hooks/exhaustive-deps

  // This phone's clock and the hit's, one and the same.
  const live = liveSession && liveSession.userId === me ? liveSession : null;
  const state = live ? liveState(live) : null;
  const tying = useRef<ID | null>(null);
  useEffect(() => {
    if (!enabled || !me || !hitPlaysOn || !liveSessionRead || !marks) return;
    if (live?.hitId) {
      const play: HitPlay | undefined = hitPlays[live.hitId];
      if (!play) { if (live.startedBy) actions.endLiveSession(); return; }
      // Finished by someone else, or ended by you on another device (your session of it is in your log), or its starter threw it away.
      // (Finished without you in it: your time stays on your own clock, for you to log.)
      if (state !== 'finished' && (((play.finished || play.said === 'yes') && play.sessionId) || (live.startedBy && (!play.clock || notMine(play))))) {
        // Ended for all of you while its page is up: straight on to "Good hit".
        if ((play.finished || play.said === 'yes') && play.sessionId && pathname === '/hit-clock') {
          const id = live.hitId;
          setMarks((was) => new Set([...(was ?? []), toldLogged(id)]));
          void markAsked(me, [toldLogged(id)]);
          router.replace(goodHit(id));
        }
        actions.endLiveSession();
        return;
      }
      if (clockGoing(play) && state !== 'finished') actions.tieLiveSession({ hitId: live.hitId, plannedMinutes: play.clock?.minutes, startedBy: live.startedBy });
      return;
    }
    if (live && state !== 'finished') {
      const h = live.notHit ? undefined : hitOnNow(hits, hitPlays, me);
      if (!h || !liveCovers(h, live, me) || tying.current === h.id) return;
      tying.current = h.id;
      // (Its length stays as it was: none, unless the hit's own clock has one.)
      void actions.startHitClock(h.id, null);
      return;
    }
    if (live) return;
    const h = hits.find((x) => inHit(x, me) && clockGoing(hitPlays[x.id]) && !notMine(hitPlays[x.id]) && !marks.has(leftClock(x.id)));
    if (h) void readAsked(me).then((now) => { if (!now?.has(leftClock(h.id))) void actions.startLiveSession(clockFor(h, hitPlays[h.id].clock!, me)); });
  }); // Every pass: each of these is a no-op once done.

  // The app opened, or come back to after a minute away, with your hit still on: its clock fills the screen, with End on it
  // (Dec 31, Robert: "when you finish and open the app the timer still running and it says end"). Once each time, and only
  // over one of the tabs: anywhere else you came back to something, and the timer is one tap away.
  const cameAt = useRef<number | null>(Date.now());
  const leftAt = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') { if (!leftAt.current) leftAt.current = Date.now(); return; }
      if (leftAt.current && Date.now() - leftAt.current > AWAY_MS) { cameAt.current = Date.now(); setTick((n) => n + 1); }
      leftAt.current = 0;
    });
    return () => sub.remove();
  }, []);
  const showClock = enabled && settled && !touring && TABS.has(pathname) && !!live?.hitId;
  useEffect(() => {
    if (pathname === '/hit-clock') cameAt.current = null;
    if (!showClock || cameAt.current === null || Date.now() - cameAt.current > CAME_MS) return;
    cameAt.current = null;
    router.push('/hit-clock');
  });

  // A clock with a length stops by itself, whenever the app is next open.
  const ends = plannedEnd(live);
  const stopping = useRef(false);
  const clear = enabled && settled && !touring && !isBusy(pathname);
  useEffect(() => {
    if (!enabled || ends === null || !live?.hitId || !hitPlaysOn) return undefined;
    const hitId = live.hitId;
    const minutes = live.plannedMinutes!;
    const stop = async () => {
      if (stopping.current) return;
      stopping.current = true;
      try {
        // Asked first: someone may have added time, or finished it, since this phone last looked.
        const now = ((await actions.loadHitPlays()) ?? playsRef.current)[hitId];
        const length = now?.clock ? now.clock.minutes : minutes;
        if (now?.finished) {
          // Finished without you in it: your own time stops at its length and waits for you to log it.
          if (!now.sessionId && !(live.startedBy && notMine(now))) actions.finishLiveSession(new Date(ends).toISOString());
          return;
        }
        // You ended yours on another device: nothing more to log, and nobody else's to stop.
        if (now?.said === 'yes') { actions.endLiveSession(); return; }
        if (length !== minutes) return;
        if (live.startedBy) {
          // Someone else's clock says nothing about you: it stops here, and you are asked.
          if (me) await markAsked(me, [leftClock(hitId), hitId]);
          actions.endLiveSession();
          if (clearRef.current || pathRef.current === '/hit-clock') (pathRef.current === '/hit-clock' ? router.replace : router.push)(hitSheet(hitId, 'ask'));
          else showToast({ title: 'That’s time', body: 'Did you play? Tap to log it.', icon: 'hit', look: 'hit', href: hitSheet(hitId, 'ask'), action: { label: 'Log it', onPress: () => router.push(hitSheet(hitId, 'ask')) } });
          return;
        }
        actions.finishLiveSession(new Date(ends).toISOString());
        const said = await actions.playHit(hitId, { minutes });
        // (Not saved: the clock is stopped at its length, and "Log it" on its bar tries again.)
        if (said.ok && me) {
          await markAsked(me, [toldLogged(hitId)]);
          if (pathRef.current === '/hit-clock') router.replace(goodHit(hitId));
          else if (clearRef.current) router.push(goodHit(hitId));
          else showToast({ title: 'That’s time. Good hit', body: 'Your hit is logged.', icon: 'hit', look: 'hit', href: goodHit(hitId), action: { label: 'See it', onPress: () => router.push(goodHit(hitId)) } });
        }
      } finally { stopping.current = false; }
    };
    const t = setTimeout(() => { void stop(); }, Math.max(0, Math.min(ends - Date.now(), 2_147_000_000)));
    return () => clearTimeout(t);
  }, [enabled, ends, live?.hitId, hitPlaysOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const playsRef = useRef(hitPlays);
  playsRef.current = hitPlays;
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const clearRef = useRef(clear);
  clearRef.current = clear;

  // "Your hit is logged · Mira said you both played", once.
  const news = marks && hits.find((h: HitRequest) => hitPlays[h.id]?.said === 'logged' && hitPlays[h.id]?.sessionId && !marks.has(toldLogged(h.id)) && Date.now() - Date.parse(h.startsAt) < NEWS_MS);
  const newsId = news ? news.id : undefined;
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!clear || !newsId || !me || pathname === '/good-hit' || pathname === '/hit-sheet') return undefined;
    const t = setTimeout(() => {
      if (toastShowing()) { setRetry((n) => n + 1); return; }
      const by = users.find((u) => u.id === hitPlays[newsId]?.by);
      const h = hits.find((x) => x.id === newsId)!;
      const more = h.joinedIds.length + (h.hiddenJoins ?? 0) > 1;
      const see = () => router.push(goodHit(newsId));
      showToast({
        title: 'Your hit is logged', body: `${by?.name.split(' ')[0] ?? 'Someone in it'} said you ${more ? 'all' : 'both'} played`, look: 'hit', icon: 'hit',
        ...(by ? { person: { name: by.name, seed: by.avatarSeed, uri: by.avatarUrl } } : {}),
        href: goodHit(newsId), action: { label: 'See it', onPress: see }, holdMs: 6000,
        onClosed: (how) => {
          if (how === 'replaced') { setRetry((n) => n + 1); return; }
          setMarks((was) => new Set([...(was ?? []), toldLogged(newsId)]));
          void markAsked(me, [toldLogged(newsId)]);
        },
      });
    }, SETTLE_MS);
    return () => clearTimeout(t);
  }, [clear, newsId, me, retry, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
