import { useEffect } from 'react';

import { pageAddresses } from '@/features/navigation/webPages';
import { setCrashRelease } from '@/lib/crashReporting';
import { networkQuiet } from '@/lib/networkQuiet';
import { restartWouldLose } from '@/lib/restartWouldLose';
import { storedLoginNow } from '@/lib/supabase';

/**
 * The website opens from the device for someone who has been here before (public/sw.js says how, docs/kept-copy.md how to
 * turn it off). Off here: every browser puts its kept copy away at its next visit.
 */
const KEEPS_A_COPY = true;
/** The real website only: never a test build, the auto-tester's, or a developer's own. */
const SITE = 'app.courtsidebase.com';

/** Away at least this long, and a newer version that is ready goes on as the tab is looked at again. */
const AWAY_MS = 5 * 60_000;
/** How often a tab that is left open and come back to looks for a newer version, as the phone app does. */
const CHECK_EVERY_MS = 10 * 60_000;
/** A visitor who is not signed in may never come back: the copy is only made for one who stays this long. */
const STAYS_MS = 15_000;

/** The code file this page runs. Its name says which version it is. */
const running = () => {
  const script = document.querySelector<HTMLScriptElement>('script[src*="/_expo/static/js/web/entry-"]');
  return script ? new URL(script.src).pathname : '';
};

/** Anything the phone app would wait for, a box with words or the cursor in it, or a clip in a window of its own. */
function inTheMiddle(): boolean {
  const boxes = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')];
  return restartWouldLose() || !!document.pictureInPictureElement || !!document.fullscreenElement || boxes.some((box) => box === document.activeElement || box.value.trim() !== '');
}

/** Whether a newer version than this page's is here, whole. No answer is a no. */
function newerIsReady(worker: ServiceWorker, script: string, since: number): Promise<boolean> {
  return new Promise((answer) => {
    const line = new MessageChannel();
    line.port1.onmessage = (event) => answer(event.data === true);
    worker.postMessage({ say: 'newer?', script, since }, [line.port2]);
    setTimeout(answer, 3000, false);
  });
}

async function putAway() {
  for (const kept of await navigator.serviceWorker.getRegistrations()) await kept.unregister();
  for (const name of await caches.keys()) if (/^courtside-(app-|kept$|pictures$)/.test(name)) await caches.delete(name);
}

/**
 * The website's instant updates. Each opening, once the first page is up and the connection is quiet, has the newest
 * version fetched for the next opening. A tab left open takes it on when it is looked at again after a while, unless
 * something would be lost. A browser that can't keep a copy (or a private window that won't) goes on as it always did.
 */
export function useInstantUpdates() {
  useEffect(() => {
    if (__DEV__ || window.location.hostname !== SITE || window.top !== window || !('serviceWorker' in navigator) || !('caches' in window)) return undefined;
    if (!KEEPS_A_COPY) { void putAway().catch(() => undefined); return undefined; }
    const script = running();
    // Players no longer all run the newest version: a crash report says which one it came from.
    setCrashRelease(`site ${/-([a-f0-9]{8})[a-f0-9]*\.js$/.exec(script)?.[1] ?? '?'}`);
    const opened = Date.now();
    let here = true;
    let lastLook = opened;
    let leftAt = 0;

    const start = async () => {
      // The first page is up, so the version it came from is a good one. (Taken down by a crash, this never says so.)
      const up = { say: 'up', pages: pageAddresses() };
      const kept = navigator.serviceWorker.controller;
      kept?.postMessage(up);
      if (!kept && !storedLoginNow()) await new Promise((done) => { setTimeout(done, STAYS_MS); });
      await networkQuiet(() => here);
      if (!here) return;
      await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      const { active } = await navigator.serviceWorker.ready;
      if (!kept) active?.postMessage(up);
      active?.postMessage({ say: 'look' });
    };
    const shown = setInterval(() => {
      if (document.getElementById('cs-launch')) return;
      clearInterval(shown);
      void start().catch(() => undefined);
    }, 200);

    const seen = async () => {
      if (document.visibilityState === 'hidden') { leftAt = Date.now(); return; }
      const wasAway = !!leftAt && Date.now() - leftAt >= AWAY_MS;
      const due = Date.now() - lastLook >= CHECK_EVERY_MS;
      leftAt = 0;
      if (!wasAway && !due) return;
      const worker = (await navigator.serviceWorker.getRegistration())?.active;
      if (!worker) return;
      if (wasAway && script && !inTheMiddle() && await newerIsReady(worker, script, opened) && !inTheMiddle()) { window.location.reload(); return; }
      if (!due) return;
      lastLook = Date.now();
      worker.postMessage({ say: 'look' });
    };
    const onSeen = () => { void seen().catch(() => undefined); };
    document.addEventListener('visibilitychange', onSeen);
    return () => {
      here = false;
      clearInterval(shown);
      document.removeEventListener('visibilitychange', onSeen);
    };
  }, []);
}

/** Nothing to wait for on opening: a newer version is for the next one (see the phone's version). */
export function useLaunchUpdate(): { holding: boolean; downloading: boolean } {
  return { holding: false, downloading: false };
}
