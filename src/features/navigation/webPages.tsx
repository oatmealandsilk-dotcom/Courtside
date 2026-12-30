import React, { useSyncExternalStore } from 'react';

import type * as Coming from '@/components/PageComing';
import { networkQuiet } from '@/lib/networkQuiet';
import { siteAnswers } from '@/lib/siteAnswers';
import { warmPages } from './warmPages';

/**
 * The website's pages, in two files (Dec 29, Robert: "continue to optimize and find places to improve").
 *
 * The whole app used to come as one file, and nothing showed until all of it was in: 13 seconds of the logo on a weak
 * signal. Now the first file holds the tabs, sign-in and the pages a shared link opens (FIRST, below). Every other page
 * waits in a second file (webPagesLater), fetched quietly once the first page is up, so a tap finds it there already.
 * Asked for sooner, it is fetched at once and the page shows the wheel until it is in (PageComing).
 *
 * The router reads its list of pages from here instead of its own (patches/expo-router: `_ctx.web.js`). The phone apps
 * don't come this way: all their pages are inside the app.
 *
 * A new page needs nothing done: it goes in the second file by itself. Only one that people land on from outside the
 * app belongs in FIRST. A page that is a frame for others (`_layout`), or that exports more than itself
 * (ErrorBoundary), has to be there too.
 *
 * Nothing of the app is loaded at the top of this file (networkQuiet and warmPages are clocks and siteAnswers one question, no more): it runs before app/_layout.tsx,
 * whose own first lines have to be the first of the app to run.
 */
const FIRST = require.context('../../../app', true, /^\.\/(_layout|index|\+not-found|\(tabs\)\/(_layout\.web|index|discuss|coaches|profile)|\(auth\)\/(_layout|sign-in)|user\/\[id\]|post\/\[id\]|question\/\[id\]|hit-request\/\[id\]|hits\/\[id\]|g\/\[id\]|coach\/\[id\]|join|peek)\.tsx$/, 'sync');

/** Every page's name. Only the names: 'lazy-once' is never used elsewhere, and scripts/page-names.js takes the pages themselves out of such a list. */
const NAMES = require.context('../../../app', true, /^(?:\.\/)(?!(?:(?:(?:.*\+api)|(?:\+middleware)|(?:\+(html|native-intent))))\.[tj]sx?$).*(?:\.android|\.ios|\.native)?\.[tj]sx?$/, 'lazy-once').keys();

type Page = { default: React.ComponentType<Record<string, unknown>> };
type Pages = (name: string) => Page;

const first = new Set(FIRST.keys());

/** The second file's pages, once it is in. */
let later: Pages | null = null;
let fetching: Promise<void> | null = null;
/** It could not be had (no connection), and a page is waiting for it. */
let failed = false;
const waiting = new Set<() => void>();
const tell = () => waiting.forEach((draw) => draw());
const pause = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });

/**
 * A page opened before a new version of the site went out asks for a file that may be gone by now. The address is then
 * opened again, which brings the new version, once and never in a loop. Offline, nothing is opened: it would lose the page.
 */
async function openNewVersion(): Promise<boolean> {
  const KEY = 'courtside-later-pages';
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false;
    if (!(await siteAnswers())) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
    location.reload();
    return true;
  } catch { return false; }
}

/** Fetches the second file, once. A failed try is made again by itself: soon while a page is waiting, else later. */
export function bringLaterPages(): Promise<void> {
  if (later) return Promise.resolve();
  if (fetching) return fetching;
  // Asked again from the page that said it couldn't be had: back to the wheel.
  if (failed) { failed = false; tell(); }
  fetching = (async () => {
    for (let go = 0; !later; go++) {
      try {
        const pages = (later = (await import('./webPagesLater')).PAGES as Pages);
        warmPages((name) => (first.has(name) ? FIRST(name) : pages(name)));
      } catch (error) {
        if (go < 2) { await pause(go ? 2500 : 700); continue; }
        if (waiting.size && await openNewVersion()) return;
        failed = waiting.size > 0;
        console.warn('The rest of the pages could not be fetched', error);
        break;
      }
    }
    fetching = null;
    tell();
  })();
  return fetching;
}

/**
 * On a connection that has stalled neither the file nor an error may ever come. A page that has waited this long says it
 * couldn't be loaded, with Try again; should the file arrive after all, the page opens by itself.
 */
const STALLED_MS = 25_000;
let stall: ReturnType<typeof setTimeout> | undefined;
function bringForPage() {
  void bringLaterPages();
  clearTimeout(stall);
  stall = setTimeout(() => { if (fetching && waiting.size) { failed = true; tell(); } }, STALLED_MS);
}
let waitedAgain = false;
/**
 * "Try again". A file still on its way can't be asked for a second time from here. It is given as long once more (on a slow
 * line, opening the address again only started it from nothing); after that the address is opened again, if the site can be
 * reached: with no connection that would lose the page, so it waits once more instead.
 */
function tryAgain() {
  if (fetching && waitedAgain) void siteAnswers().then((there) => { if (there && !later && waiting.size) location.reload(); });
  waitedAgain = !!fetching;
  failed = false;
  tell();
  bringForPage();
}

/** Hears when the second file is in, or could not be had. Hearing asks for it. */
function hear(draw: () => void): () => void {
  if (later) return () => {};
  waiting.add(draw);
  bringForPage();
  return () => {
    waiting.delete(draw);
    // The next page to wait starts with the wheel, not with what this one was told.
    if (!waiting.size) failed = false;
  };
}
/** The second file's pages; until they are in, whether they could not be had. */
const heard = (): Pages | boolean => later ?? failed;

/** One page of the second file: itself once the file is in, the wheel until then. */
function laterPage(name: string): Page {
  function LaterPage(props: Record<string, unknown>) {
    const pages = useSyncExternalStore(hear, heard);
    if (typeof pages !== 'boolean') return React.createElement(pages(name).default, props);
    // Loaded here, not at the top (see above); it is in the first file, so it is always there.
    const { PageComing } = require('@/components/PageComing') as typeof Coming;
    return <PageComing name={name.slice(2).replace(/(\/index)?\.tsx$/, '')} failed={pages} onAgain={tryAgain} />;
  }
  return { default: LaterPage };
}

const made = new Map<string, Page>();
function page(name: string): Page {
  if (first.has(name)) return FIRST(name);
  // Each page's stand-in is made once: another one would be another page to React, and what was on it would be lost.
  let one = made.get(name);
  if (!one) made.set(name, (one = laterPage(name)));
  return one;
}

/** What the router asks for: a page by its file's name, and the names of all of them. */
export const ctx = Object.assign(page, { keys: () => [...NAMES], resolve: (name: string) => name, id: 'courtside-pages' });

/** A page's address, by its file's name: "/court/*" is app/court/[id]/index.tsx. */
const address = (name: string) => `/${name.slice(2).replace(/\.tsx$/, '').replace(/\([^)]*\)\//g, '').replace(/(^|\/)index$/, '').replace(/\[[^\]]*\]/g, '*')}`;

/** Every address of the app, for the kept copy of the site (public/sw.js), which answers for these and for nothing else. */
export const pageAddresses = () => NAMES.filter((name) => !/\/[_+][^/]*$/.test(name)).map(address);

/** Whether an address is one of the second file's pages. */
function isLater(path: string): boolean {
  const at = (name: string) => new RegExp(`^${address(name).replace(/\*/g, '[^/]+')}/?$`);
  return !NAMES.some((name) => first.has(name) && at(name).test(path)) && NAMES.some((name) => !first.has(name) && at(name).test(path));
}

if (typeof window !== 'undefined') {
  // The connection is back, and a page is waiting.
  window.addEventListener('online', () => { if (waiting.size) bringForPage(); });
  // A link straight to one of them: at once, beside the first page's own start.
  if (isLater(location.pathname)) void bringLaterPages();
  else {
    // Quietly, once the logo is off the first page (lib/webLoader) and what that page needs has come in.
    const shown = setInterval(() => {
      if (document.getElementById('cs-launch')) return;
      clearInterval(shown);
      void networkQuiet(() => !later && !fetching).then(bringLaterPages);
    }, 250);
    // Or at the first tap on anything that may open a page, if that is sooner.
    const tapped = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest('a, button, [role="button"], [role="link"], [role="tab"]')) return;
      window.removeEventListener('pointerdown', tapped, true);
      // A page already waiting for it has asked, and has its own Try again.
      if (!waiting.size) void bringLaterPages();
    };
    window.addEventListener('pointerdown', tapped, { capture: true, passive: true });
  }
}
