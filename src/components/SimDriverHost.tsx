import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { simAction, simCheckIn, simLog, simThreadFetch, startSimPolling } from '@/lib/simDriver';
import { startJsGapWatch } from '@/lib/simTrace';
import { forceBarLook } from '@/features/navigation/barLens';
import { forceCourtActionsLook } from '@/features/places/courtActionsLook';
import { forceTapFast } from '@/features/navigation/pressV2';
import { useApp } from '@/store/AppContext';
import { setAutoDark, themes, useTheme, type ThemeName } from '@/theme/ThemeProvider';
import { launchLookAtOpen, launchLookNow, launchLookStatus } from '@/lib/launchLook';
import { learned } from '@/features/tips/tips';
import { lastTourRect, nextStep, replayTour, skipTour } from '@/features/tour/tourStore';
import { allowSimBanners } from '@/features/topAlert/simBanner';

/**
 * The simulator proof harness's app-wide commands (simDriver: demo builds with EXPO_PUBLIC_SIM_DRIVER only; AppShell mounts
 * this only then): sign in to the demo, go to a page, go back, say yes to "Who can see you on the map?" ahead, so the
 * recording shows the move and nothing else, and set how slow Up to hit's check-in is (simCheckIn). The card's own "uth"
 * (a tap of Up to hit) is NearbyMap's. Nov 2: a court or Match phone picked, and the launch-look module's report.
 */
export function SimDriverHost() {
  const { actions } = useApp();
  const now = useRef(actions);
  now.current = actions;
  // "fwatch ms=3000": the animation thread's and the app's own thread's frames for that long, every gap of 25 ms or more
  // as start+length (wall clock), into sim-log.txt ([fwatch] ui ... / js ...). For timing a move against a recording.
  const ui = useSharedValue({ end: 0, last: 0, n: 0, gaps: [] as number[][] });
  const frame = useFrameCallback(() => {
    'worklet';
    const st = ui.value;
    if (!st.end) return;
    const t = Date.now();
    const g = st.last ? t - st.last : 0;
    const gaps = g >= 25 && st.gaps.length < 60 ? [...st.gaps, [st.last, g]] : st.gaps;
    ui.value = { end: st.end, last: t, n: st.n + 1, gaps };
  }, false);
  const fwatch = (ms: number) => {
    const end = Date.now() + ms;
    ui.value = { end, last: 0, n: 0, gaps: [] };
    frame.setActive(true);
    const js: number[][] = [];
    let last = 0;
    let n = 0;
    const step = () => {
      const t = Date.now();
      if (last && t - last >= 25) js.push([last, t - last]);
      last = t;
      n += 1;
      if (t < end) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => {
      frame.setActive(false);
      const st = ui.value;
      ui.value = { end: 0, last: 0, n: 0, gaps: [] };
      simLog(`[fwatch] ui ${st.n}f ${st.gaps.map(([a, g]) => `${a}+${g}`).join(',')}`);
      simLog(`[fwatch] js ${n}f ${js.map(([a, g]) => `${a}+${g}`).join(',')}`);
    }, ms + 50);
  };
  const fwatchNow = useRef(fwatch);
  fwatchNow.current = fwatch;
  const { setTheme } = useTheme();
  const pick = useRef(setTheme);
  pick.current = setTheme;
  useEffect(() => {
    const off = [
      simAction('signin', () => { void now.current.signIn('you').then(() => router.replace('/')); }),
      simAction('go', (q) => { if (q.to) router.navigate(q.to as never); }),
      simAction('fwatch', (q) => fwatchNow.current(Number(q.ms) || 3000)),
      // How long the live app's reply fetch takes when a thread opens (simThreadFetch): ms=0 never, as the demo always was.
      simAction('threadfetch', (q) => { simThreadFetch.ms = Number(q.ms) || 0; simLog(`[sim] threadfetch ${simThreadFetch.ms}`); }),
      simAction('back', () => { if (router.canGoBack()) router.back(); }),
      // A tip put away, as its Got it does (key=activities), so a picture shows the page under it.
      simAction('tipdone', (q) => { if (q.key) learned(q.key as Parameters<typeof learned>[0]); }),
      simAction('mapvis', (q) => { void now.current.setMapVisibility(q.v === 'none' ? 'none' : 'mutuals'); }),
      // Taps answering sooner (pressV2's TAP_FAST) off or on for this build, whoever is signed in, so the tap timing
      // (tapTiming) can time the same build both ways: on=0, on=1, or on=switch (back to the switch and the admin flag).
      simAction('tapfast', (q) => {
        forceTapFast(q.on === '1' ? true : q.on === '0' ? false : null);
        simLog(`[sim] tapfast ${q.on ?? 'switch'}`);
      }),
      // The admin bar look (barLens: the lens and the new bar) off or on for this build, or back to the switch.
      // The map court card's buttons (COURT_ACTIONS_LOOK), for its pictures: look=today|A|B|C, none for the switch's own.
      simAction('courtactions', (q) => {
        forceCourtActionsLook(q.look === 'today' || q.look === 'A' || q.look === 'B' || q.look === 'C' ? q.look : null);
        simLog(`[sim] courtactions ${q.look ?? 'switch'}`);
      }),
      simAction('barlook', (q) => {
        forceBarLook(q.on === '1' ? true : q.on === '0' ? false : null);
        simLog(`[sim] barlook ${q.on ?? 'switch'}`);
      }),
      // Location off (Settings' "Use my location"): the Community card goes back to the profile's city.
      simAction('locoff', () => { void now.current.setLocationEnabled(false); }),
      // Location on, as Settings' switch turns it on (the demo's account starts with it off): the card goes where you are.
      simAction('locon', () => { void now.current.setLocationEnabled(true); }),
      // How Up to hit's check-in behaves from now on (simCheckIn): fix=ms, server=ms, shift=m, fail=1.
      simAction('checkin', (q) => {
        if (q.fix !== undefined) simCheckIn.fixMs = Number(q.fix) || 0;
        if (q.server !== undefined) simCheckIn.serverMs = Number(q.server) || 0;
        if (q.shift !== undefined) simCheckIn.shiftM = Number(q.shift) || 0;
        if (q.fail !== undefined) simCheckIn.fail = q.fail === '1';
        simLog(`[sim] checkin fix ${simCheckIn.fixMs} server ${simCheckIn.serverMs} shift ${simCheckIn.shiftM} fail ${simCheckIn.fail}`);
      }),
      // The launch screen in the look picked (Nov 2, src/lib/launchLook.ts): pick a court (name=night, clean, us-open …)
      // or Match phone (on=1/0) as the Theme page would, then read what the launch-look module did (sync=1: put iOS's
      // saved pictures right first) into sim-log.txt.
      // "banner kind=one|group|pile": the message banner may show from now on, and a demo message (or a group's, or a
      // pile of chats) arrives a moment later, for the top alert's video (TOP_ALERT_LOOK, features/topAlert).
      simAction('banner', (q) => {
        allowSimBanners();
        const kind = q.kind === 'group' || q.kind === 'pile' ? q.kind : 'one';
        setTimeout(() => now.current.demoIncoming(kind), Number(q.after) || 400);
      }),
      simAction('theme', (q) => { if (q.name && q.name in themes) pick.current(q.name as ThemeName); }),
      simAction('matchphone', (q) => { setAutoDark(q.on === '1'); }),
      // The tutorial (Nov 28, Apple's bar's check): from the start, its next step, or put away; "tourrects" writes where the
      // bar's targets were last measured into sim-log.txt.
      simAction('tour', (q) => { if (q.do === 'next') nextStep(); else if (q.do === 'skip') skipTour(); else replayTour(); }),
      simAction('tourrects', () => {
        for (const id of ['tab-discuss', 'tab-home', 'tab-coaches', 'tab-profile', 'create'] as const) simLog(`[tour] ${id} ${JSON.stringify(lastTourRect(id))}`);
      }),
      simAction('launchlook', (q) => {
        void launchLookStatus(q.sync === '1').then((status) => {
          simLog(`[sim] launchlook atOpen ${launchLookAtOpen() ?? 'phone'} now ${launchLookNow() ?? 'phone'} ${JSON.stringify(status)}`);
        });
      }),
    ];
    startSimPolling();
    startJsGapWatch();
    return () => off.forEach((f) => f());
  }, []);
  return null;
}
