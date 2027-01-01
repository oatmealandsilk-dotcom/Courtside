import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { useNavigation } from 'expo-router/build/react-navigation/core/useNavigation';
import { usePreventRemove } from 'expo-router/build/react-navigation/core/usePreventRemove';
import { useRoute } from 'expo-router/build/react-navigation/core/useRoute';
import { useScopedConfirm } from '@/lib/confirm';
import { holdsWords } from '@/features/navigation/writing';
import { catchUpNow, noteOwnBack, setCatchUpNav } from '@/theme/catchUp';

/**
 * Home's own address. Not '/': that address is also the splash screen's
 * (app/index.tsx), and going to it from a page opened on top of the tabs
 * replays the logo and then builds a whole second copy of the app on top of
 * the first — two feeds, two sets of video players, and no bottom bar while
 * the logo is up. '/(tabs)' only ever means the tabs that are already there.
 */
export const HOME: Href = '/(tabs)';

/** Just enough of the app's navigation to see which page is on show. */
interface NavState { index?: number; routes?: { key?: string; name: string; params?: unknown; state?: unknown }[] }
interface RootNavigation { isReady: () => boolean; getRootState: () => unknown; addListener?: (type: 'state', callback: () => void) => () => void; dispatch?: (action: { type: string; payload?: object; target?: string }) => void }
let rootNavigation: RootNavigation | null = null;

/** The shell hands over the app's navigation once it is up (see AppShell), so the helpers below can look at it. */
export function setRootNavigation(navigation: RootNavigation | null) {
  rootNavigation = navigation;
  notePlace();
}

/**
 * Whether the tabs themselves are the page on show, with nothing opened over
 * them. Not the same as "nothing to close": a page can sit *under* the tabs
 * — the app opened on a shared link, an invite or a reloaded page, and a
 * tab was reached from there — and then the router says there is something
 * to close even on a tab. Asked to close down to the tabs from the tabs, it
 * sent the request to the tab row, which has no idea how to close anything,
 * and the bar's Feed button did nothing at all (Oct 5, owner: "sometimes I
 * can't tap the feed button").
 */
export function tabsOnShow(): boolean {
  try {
    if (!rootNavigation?.isReady()) return false;
    let state = rootNavigation.getRootState() as NavState | undefined;
    // Down the pages on show, from the outside in, until the tabs or the end.
    for (let depth = 0; state?.routes?.length && depth < 8; depth++) {
      const route = state.routes[state.index ?? state.routes.length - 1];
      if (!route) return false;
      if (route.name === '(tabs)') return true;
      state = route.state as NavState | undefined;
    }
  } catch { /* Not up yet: go by the router alone. */ }
  return false;
}

/**
 * The see-through sheets: pages that open over the one you were on and leave
 * it showing underneath (the `transparentModal` screens in app/_layout.tsx,
 * keep the two lists together), plus Likes, which hides the bottom bar over
 * the Feed the way those sheets do.
 */
const SEE_THROUGH = new Set([
  'compose', 'ask', 'comments', 'session-stats', 'who-played', 'health-share', 'post-menu', 'invite', 'share-app', 'log-session',
  'session-tag', 'court-report', 'court-now', 'start-session', 'new-session', 'live-session', 'hit-sheet', 'flyby', 'map-visibility', 'auto-log-ask',
  'open-to-hit', 'hit-filter', 'free-times', 'hit-note', 'tennis-sheet', 'review-request', 'hit-request/new', 'edit-post', 'share', 'pick-group', 'find-groups',
  'group-form', 'group-invite', 'pick-court', 'set-court', 'edit-hit', 'schedule-practice', 'lesson', 'lesson-hours', 'add-lesson', 'pick-session', 'pick-photo', 'bank-photo', 'player-photo', 'ask-coach', 'messages/new', 'likes',
  'shop-item',
]);

/** Whether an address is a see-through sheet's (see SEE_THROUGH). */
export const isSheetPath = (pathname: string): boolean => SEE_THROUGH.has(pathname.replace(/^\//, ''));

/** Whether the page on top is a see-through sheet (see SEE_THROUGH): the page under it is still the one you are on. */
export function sheetOnTop(): boolean {
  try {
    if (!rootNavigation?.isReady()) return false;
    let state = rootNavigation.getRootState() as NavState | undefined;
    for (let depth = 0; state?.routes?.length && depth < 8; depth++) {
      const route = state.routes[state.index ?? state.routes.length - 1];
      if (!route) return false;
      if (SEE_THROUGH.has(route.name)) return true;
      if (route.name === '(tabs)') return false;
      state = route.state as NavState | undefined;
    }
  } catch { /* Not up yet. */ }
  return false;
}

/**
 * Whether setup is what the page on show was opened from: down from the top page, a setup or sign-in page (the (auth)
 * ones) comes before the tabs. Find friends from the last setup page, and the guidelines from "I agree", are ordinary
 * pages over setup; the bottom bar must not offer the app from them before setup is done. It stops at the tabs, so a
 * setup page left under the app never counts.
 */
export function openedFromSetup(): boolean {
  try {
    if (!rootNavigation?.isReady()) return false;
    const look = (state: NavState | undefined, depth: number): boolean | null => {
      if (!state?.routes || depth > 8) return null;
      for (let i = state.index ?? state.routes.length - 1; i >= 0; i--) {
        const route = state.routes[i];
        if (route.name === '(tabs)') return false;
        if (route.name === '(auth)') return true;
        const inner = look(route.state as NavState | undefined, depth + 1);
        if (inner !== null) return inner;
      }
      return null;
    };
    return look(rootNavigation.getRootState() as NavState | undefined, 0) ?? false;
  } catch { /* Not up yet. */ }
  return false;
}

/** A page's address in its parts: the path with its id in place ("/question/q-12"), and what came after the "?". */
export interface PageAt { path: string; params: Record<string, string> }

/** One route, and the ones showing inside it, as an address. */
function addressOf(route: { name: string; params?: unknown; state?: unknown }): PageAt {
  const parts: string[] = [];
  let params: Record<string, unknown> = {};
  let on: { name: string; params?: unknown; state?: unknown } | undefined = route;
  for (let depth = 0; on && depth < 8; depth++) {
    params = (on.params as Record<string, unknown> | undefined) ?? {};
    // A group's name ("(tabs)") and "index" are no part of an address; neither is the router's own outer holder.
    parts.push(...on.name.split('/').filter((part) => part && part !== 'index' && part !== '__root' && !/^\(.*\)$/.test(part)));
    const inner = on.state as NavState | undefined;
    on = inner?.routes?.length ? inner.routes[inner.index ?? inner.routes.length - 1] : undefined;
  }
  const said: Record<string, string> = {};
  const ids = new Set<string>();
  const path = parts.map((part) => {
    const name = /^\[(.+)\]$/.exec(part)?.[1];
    if (!name) return part;
    ids.add(name);
    return encodeURIComponent(String(params[name] ?? ''));
  });
  for (const [key, value] of Object.entries(params)) {
    if (ids.has(key) || value === undefined || value === null || typeof value === 'object') continue;
    said[key] = String(value);
  }
  return { path: `/${path.join('/')}`, params: said };
}

/** The app's own stack of pages (app/_layout): the tabs and everything opened over them. */
function pageStack(): NavState | undefined {
  if (!rootNavigation?.isReady()) return undefined;
  let state = rootNavigation.getRootState() as NavState | undefined;
  // It sits inside the router's outer holder, which has that one route.
  while (state?.routes?.length === 1 && state.routes[0].name === '__root' && state.routes[0].state) state = state.routes[0].state as NavState;
  return state;
}

/**
 * The page in front, as an address, so a tapped notification knows when the
 * page it is about is the one already on show (features/notifications/goTo).
 * Null while the app's navigation is not up. A page asked for a moment ago is
 * not counted until the router has it.
 */
export function pageInFront(): PageAt | null {
  try {
    const state = pageStack();
    const route = state?.routes?.[state.index ?? state.routes.length - 1];
    return route ? addressOf(route) : null;
  } catch { return null; }
}

/** A chat's own pages (the chat, its Details), by the chat's id. */
export const isChatPageOf = (conversationId: string) => (r: { name: string; params?: unknown }) =>
  (r.name === 'messages/[id]' || r.name === 'messages/group') && (r.params as { id?: string } | undefined)?.id === conversationId;

/** A hit's own page, by the hit's id. */
export const isHitPageOf = (hitId: string) => (r: { name: string; params?: unknown }) =>
  r.name === 'hit-request/[id]' && (r.params as { id?: string } | undefined)?.id === hitId;

/**
 * Takes pages off the app's stack from under the one in front (never that one), without moving it: a chat you just
 * left from the hit's page (Can't make it) used to wait underneath as "This chat is gone" and then "Conversation not
 * found" on the way back (sweep Dec 15, round 2), the way Leave group already avoids (app/messages/group.tsx toInbox).
 */
export function dropPagesUnder(match: (route: { name: string; params?: unknown }) => boolean): void {
  try {
    const state = pageStack() as (NavState & { key?: string }) | undefined;
    const all = state?.routes;
    if (!state?.key || !all?.length || !rootNavigation?.dispatch) return;
    const top = state.index ?? all.length - 1;
    // Only with the page in front on top of the stack (it always is, but nothing is guessed).
    if (top !== all.length - 1) return;
    const routes = all.filter((r, i) => i === top || !match(r));
    if (routes.length === all.length) return;
    leavePlaces(all, routes, top);
    rootNavigation.dispatch({ type: 'RESET', payload: { ...state, routes, index: routes.length - 1 }, target: state.key });
  } catch { /* Left where it was: Back still gets there. */ }
}

/*
 * On the website a page taken from under others leaves its place in the browser's list of pages behind. The router takes
 * one step back in that list and writes the page in front there, and that is all: with two pages or more over the one taken
 * away, the places from its own up to there still hold what they held. Back from a player opened from Notifications landed
 * on New post, already sent, instead of on Notifications (sweep Dec 30). A browser lets nobody take a place out of its list,
 * so these places are remembered, by the mark the router puts on each (history.state's id), and a step onto one is not
 * handed to the router (see the popstate listener below): Back is done the way the app's own back arrow does it, which
 * writes the right page there, and Forward goes on past it. A place written anew is an ordinary one again.
 */
/** Each place's mark, and the page (its route's key) it was written for. */
const places = new Map<string, string>();
/** The marks of the places left behind like that, each with the pages under the one taken away. */
const leftPlaces = new Map<string, Set<string | undefined>>();
/** Where the page in front stood before that one step back: the same page once more, the one taken away under it again. Nothing is ahead. */
const doublePlaces = new Set<string>();
/** The marks of the taken pages' own places, kept for the browser tab: after a reload they are only stepped over. */
const LEFT_KEY = 'courtside.leftPlaces';
const takenPlaces = new Set<string>();
const keepTaken = () => { try { window.sessionStorage.setItem(LEFT_KEY, JSON.stringify([...takenPlaces])); } catch { /* A private window: only a reload forgets them. */ } };
/** The mark on the place the browser is at now; '' when it has none. */
const markHere = (): string => { const id = (window.history.state as { id?: unknown } | null)?.id; return typeof id === 'string' ? id : ''; };
/** The page in front, by its route's key. */
const frontKey = (): string | undefined => { try { const state = pageStack(); return state?.routes?.[state.index ?? state.routes.length - 1]?.key; } catch { return undefined; } };
/** The place the browser is at was just written: it is the page in front's. */
function notePlace() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const mark = markHere();
  const page = frontKey();
  if (!mark || !page) return;
  places.set(mark, page);
  leftPlaces.delete(mark);
  doublePlaces.delete(mark);
  if (takenPlaces.delete(mark)) keepTaken();
}
/** Pages about to be taken from under the one in front (`all`: as they are; `stay`: the ones that stay; `top`: the one in front). */
function leavePlaces(all: { key?: string }[], stay: { key?: string }[], top: number) {
  if (Platform.OS !== 'web') return;
  const lowest = all.findIndex((r) => !stay.includes(r));
  const under = new Set(all.slice(0, lowest).map((r) => r.key));
  const from = all.slice(lowest, top);
  for (const [mark, page] of places) {
    const route = from.find((r) => r.key === page);
    if (!route) continue;
    leftPlaces.set(mark, under);
    if (!stay.includes(route)) takenPlaces.add(mark);
  }
  if (markHere()) doublePlaces.add(markHere());
  keepTaken();
}

/** A page's route, by what it is (see isChatPageOf, isHitPageOf, isProfilePageOf). */
type RouteMatch = (route: { name: string; params?: unknown }) => boolean;

/** A one-to-one chat's own page (not its Details), by the chat's id. */
export const isChatOf = (conversationId: string) => (r: { name: string; params?: unknown }) =>
  r.name === 'messages/[id]' && (r.params as { id?: string } | undefined)?.id === conversationId;

/** A player's profile page, by their id. */
export const isProfilePageOf = (userId: string) => (r: { name: string; params?: unknown }) =>
  r.name === 'user/[id]' && (r.params as { id?: string } | undefined)?.id === userId;

/**
 * Goes back to the page `isIt` picks out when it is the one right under this one (or under it past pages `through`
 * allows), and says whether it did. Any doubt, nothing moves and it says false.
 */
export function backToPage(isIt: RouteMatch, through?: RouteMatch): boolean {
  try {
    const state = pageStack();
    const all = state?.routes ?? [];
    const top = state?.index ?? all.length - 1;
    for (let i = top - 1; i >= 0 && top === all.length - 1; i--) {
      const route = all[i];
      if (route.name === '(tabs)') break;
      if (isIt(route)) {
        const count = top - i;
        // As goBack does it, so a theme picked meanwhile is on the page it uncovers.
        noteOwnBack();
        catchUpNow('active');
        if (count === 1) router.back(); else router.dismiss(count);
        return true;
      }
      if (!through?.(route)) break;
    }
  } catch { /* Left where it is. */ }
  return false;
}

/**
 * Opens `href`, unless that same page is the one right under this one (or under it past pages `through` allows, such
 * as a hit's chat between its Details and the hit): then it goes back to it. Message on a profile opened from that
 * chat, a chat's name opening the profile it came from, and a hit's chat and page used to pile up copies, so Back went
 * round in circles through pages already left (sweep Dec 15, round 4). Any doubt, it opens the page as before.
 */
export function openOrReturn(href: Href, isIt: RouteMatch, through?: RouteMatch): void {
  if (!backToPage(isIt, through)) router.push(href);
}

/** Any page but one holding something half-written (features/navigation/writing), which is never closed unasked. */
export const nothingHalfWritten: RouteMatch = (route) => !holdsWords(`/${route.name}`);

/**
 * The chat a see-through sheet is open over (the court picker, Forward, Set court): the sheet is the page in front and
 * that chat is right under it, still on screen, so you are still in that chat (components/MessageBanner). Else null.
 */
export function chatUnderSheet(): string | null {
  try {
    const state = pageStack();
    const all = state?.routes ?? [];
    const top = state?.index ?? all.length - 1;
    const front = all[top];
    const under = all[top - 1];
    if (!front || !under || !SEE_THROUGH.has(front.name) || under.name !== 'messages/[id]') return null;
    const id = (under.params as { id?: unknown } | undefined)?.id;
    return typeof id === 'string' && id ? id : null;
  } catch { return null; }
}

/** Every page open over the tabs, from the one just above them up to the one in front, as addresses. None on a tab. */
export function pagesOpen(): PageAt[] {
  try {
    const state = pageStack();
    const routes = (state?.routes ?? []).slice(0, (state?.index ?? (state?.routes?.length ?? 0) - 1) + 1);
    const tabs = routes.map((route) => route.name).lastIndexOf('(tabs)');
    return routes.slice(tabs + 1).map(addressOf);
  } catch { return []; }
}

/**
 * Where the birthday page and the terms lead, for someone signing up: straight to what comes next (the terms, then the
 * first setup question), without the logo screen playing again in between. Anyone else, and any doubt, goes by '/':
 * only that page decides whether an account is set up, and it waits for the server to say (Oct 20).
 */
export function pageAfterGate({ known, agreed, setUp }: { known: boolean; agreed: boolean; setUp: boolean }): Href {
  if (!known) return '/';
  if (!agreed) return '/agree';
  return setUp ? '/' : '/onboarding';
}

/** Calls `onChange` after each change of page, once the screens have redrawn for it; returns the way to stop. */
export function onPageChange(onChange: () => void): () => void {
  return rootNavigation?.addListener?.('state', onChange) ?? (() => undefined);
}

/** Whether a page of this name ("map-visibility") is open, in front or under another. */
const pageIsOpen = (name: string): boolean => {
  try { return !!pageStack()?.routes?.some((route) => route.name === name); } catch { return false; }
};
/** A page asked for is on the stack well within this, on the slowest phone too. */
const NEVER_CAME_MS = 4000;
/**
 * For whoever opens a page and waits for what it answers ("Who can see you on the map?"): `gone` is called once that page
 * is no longer open, however it went, or never opened at all. The page says so itself as it closes, but one left before its
 * code was in (the website's second file, features/navigation/webPages) was never drawn and can't: the asker waited for
 * good, and every later tap did nothing (sweep Dec 29). It comes a moment later, so a page's own answer is always the first.
 */
export function whenPageGone(name: string, gone: () => void): void {
  let came = false;
  let over = false;
  let stop = () => {};
  const end = () => {
    if (over || pageIsOpen(name)) return;
    over = true;
    stop();
    gone();
  };
  stop = onPageChange(() => { if (pageIsOpen(name)) came = true; else if (came) setTimeout(end, 50); });
  setTimeout(end, NEVER_CAME_MS);
}

/** Whether the page on show (down the pages on top, from the outside in) is the one named. */
function pageOnShow(name: string): boolean {
  try {
    if (!rootNavigation?.isReady()) return false;
    let state = rootNavigation.getRootState() as NavState | undefined;
    for (let depth = 0; state?.routes?.length && depth < 8; depth++) {
      const route = state.routes[state.index ?? state.routes.length - 1];
      if (!route) return false;
      if (route.name === name) return true;
      state = route.state as NavState | undefined;
    }
  } catch { /* Not up yet. */ }
  return false;
}

/** The tab the tabs are on ('/discuss', '/', '/coaches', '/profile'), whatever is open over them; null if unknown. */
function currentTab(): string | null {
  try {
    if (!rootNavigation?.isReady()) return null;
    // The tabs' route, wherever it sits (the root's own route holds the stack of pages).
    const find = (state: NavState | undefined, depth: number): NavState | undefined => {
      if (!state?.routes || depth > 8) return undefined;
      for (const route of state.routes) {
        if (route.name === '(tabs)') return route.state as NavState | undefined;
        const inner = find(route.state as NavState | undefined, depth + 1);
        if (inner) return inner;
      }
      return undefined;
    };
    const tabs = find(rootNavigation.getRootState() as NavState | undefined, 0);
    const route = tabs?.routes?.[tabs.index ?? 0];
    if (!route) return null;
    return route.name === 'index' ? '/' : `/${route.name}`;
  } catch { return null; }
}

// The theme's catch-up (src/theme/catchUp.ts) asks which tab is on and when the tabs come back into view.
setCatchUpNav({ currentTab, tabsOnShow, pageOnShow, onPageChange });

/**
 * Whether going to a tab means closing pages first: something is open on
 * top of the tabs. On a tab itself the tabs simply move across.
 */
export function mustCloseToReachTabs(): boolean {
  return !tabsOnShow() && router.canDismiss();
}

/**
 * To Home, from anywhere: every page opened on top of the tabs is closed (a
 * Create box, a challenge page, a profile two pages deep), and the tabs move
 * across to Home. Already on a tab, the tabs simply move across.
 */
export function goHome() {
  // A theme just picked: Home and the tab now on show are on it as they show (catchUp).
  catchUpNow(['active', '/']);
  if (mustCloseToReachTabs()) router.dismissTo(HOME);
  else router.navigate(HOME);
}

/**
 * To Home from a menu whose page goes with it, with nothing under that page: Home takes its place. For a post opened by its
 * link and deleted from its "⋯": Home on top of it left "This post isn’t available" to come back to (sweep Dec 30).
 */
export function homeInstead() {
  catchUpNow(['active', '/']);
  router.back();
  router.replace(HOME);
}

/**
 * Back, with somewhere to go. The router's own back does nothing when this
 * page is the first one opened — after a reload, or from a shared link — so
 * a back arrow would sit there dead. This falls through to a sensible page:
 * Home unless the page names another.
 */
export function goBack(fallback: Href = HOME) {
  // A theme just picked: the tab this may uncover is on it as it shows (catchUp), from the Theme page
  // too, since Profile is under it (Oct 24: Theme lives in Profile's ☰). A tab already caught up costs nothing.
  noteOwnBack();
  if (!router.canGoBack()) catchUpNow('all');
  else catchUpNow('active');
  if (router.canGoBack()) router.back();
  // '/' is the splash screen's address too (see HOME): Home is meant.
  else router.replace(fallback === '/' ? HOME : fallback);
}

/*
 * The browser's own Back: its button, Android's back swipe on the website, Safari's swipe from the edge. The browser goes
 * back first and tells the page after, so it is heard here before the router hears it (from the app's first code: the
 * router's own listener, once it is there, is told before any later one). The first of these that is up keeps it, the
 * page stays, and the address is put forward again:
 *
 *  1. the window in front of everything: a photo full screen, a "⋯" menu, a question. It used to stay up while the whole
 *     page went from under it (sweep Dec 29). A React Native Modal is found by itself; a window the app draws itself says
 *     so with useWindowBack.
 *  2. a page with something unsaved, or steps of its own (useBrowserBack, AskBeforeLeaving), the newest first: more than
 *     one can be up (a form's sheet over New post), and the one under is still asked once the one over it has gone.
 *
 * On the very first page of a visit there is nothing to go back to, so Back leaves the site and nothing here is asked. The
 * one exception is Android, whose browsers can be asked to close a window before they go back at all (see askAndroid).
 */
const backHolds: (() => boolean)[] = [];
/** A step through the browser's pages is there within this long; most take a few hundredths of a second. */
const STEP_MS = 1000;
/** The windows the app draws itself over its pages, the newest last: what closes each. */
const windows: (() => void)[] = [];
/** A page's or a window's place in its line; returns the way to take it out again. */
const inLine = <T,>(line: T[], one: T) => {
  line.push(one);
  return () => { const at = line.indexOf(one); if (at >= 0) line.splice(at, 1); };
};

/** Whether a Modal is hearing Escape because the browser's Back closes it (see closeModal). */
let closingByBack = false;
/** For a Modal that doesn't close on Escape's keyup in a browser (ConfirmHost): Back closes it all the same. */
export const closedByBrowserBack = (): boolean => closingByBack;
/** Closes the front one of react-native-web's Modals, the way it closes itself: as Escape is let go. */
const closeModal = () => {
  closingByBack = true;
  try { document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' })); } finally { closingByBack = false; }
};
/** What closes the window in front of everything; null with none up. */
function windowInFront(): (() => void) | null {
  // react-native-web draws each Modal in a place of its own straight under <body>, beside the app's (#root) and over all of it.
  const modal = Array.from(document.body.children).some((el) => el.id !== 'root' && !!el.querySelector('[aria-modal="true"]'));
  if (modal) return closeModal;
  const close = windows[windows.length - 1];
  // (Closed meanwhile: nothing left to do.)
  return close ? () => { if (windows.includes(close)) close(); } : null;
}

/** Whether a window is open over the page (a menu, a question, a photo full screen, the visitors' Join sheet): the keys are its own then. Website only. */
export const windowOpen = (): boolean => !!windowInFront();

/** A browser's own "close what is open" listener: it is told of Android's Back in place of the page (Chrome 126 and later). */
interface CloseWatcher { onclose: (() => void) | null; destroy: () => void }
/** Told each time a window has come or gone, so Android's browser is asked while one is up. Nothing anywhere else. */
let windowsChanged = () => {};
/**
 * Android's browsers hand Back to an open window before they go back at all, so there a window closes even on the first page
 * of a visit: a photo opened from a shared link, or the first post's in the Feed, used to take the whole site away with it.
 * Only on Android: on a computer the same listener is for Escape, which every window hears by itself. Without one (an older
 * browser, Instagram's) it goes as everywhere else.
 */
function askAndroid() {
  const Watcher = (window as { CloseWatcher?: new () => CloseWatcher }).CloseWatcher;
  if (!Watcher || !/Android/i.test(navigator.userAgent)) return;
  let asked: CloseWatcher | null = null;
  windowsChanged = () => {
    const up = !!windowInFront();
    if (up && !asked) {
      try { asked = new Watcher(); } catch { return; }
      // It is told once. Another window still up under this one gets a new one as this one goes.
      asked.onclose = () => { asked = null; windowInFront()?.(); };
    } else if (!up && asked) {
      const over = asked;
      asked = null;
      over.onclose = null;
      over.destroy();
    }
  };
  // A Modal comes and goes inside a place of its own under <body>, which stays there while it is shut.
  const places = new MutationObserver((changes) => {
    for (const { target, addedNodes } of changes) {
      if (target === document.body) addedNodes.forEach((el) => { if (el instanceof HTMLElement && el.id !== 'root') places.observe(el, { childList: true }); });
    }
    windowsChanged();
  });
  places.observe(document.body, { childList: true });
}

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  // The app's own steps back (an arrow, a page closing itself) reach the address the same way, a moment after the page has
  // gone. The router asks for every one of them here, so each is marked as it is asked for, and none is taken for the person's.
  const go = window.history.go.bind(window.history);
  let ownStepAt = -Infinity;
  window.history.go = (by?: number) => { if (by) ownStepAt = Date.now(); go(by); };
  // Which page each place in the browser's list is for, as the router writes it (see leftPlaces).
  try { for (const mark of JSON.parse(window.sessionStorage.getItem(LEFT_KEY) ?? '[]') as string[]) takenPlaces.add(mark); } catch { /* None kept. */ }
  for (const how of ['pushState', 'replaceState'] as const) {
    const write = window.history[how].bind(window.history);
    window.history[how] = (data: unknown, unused: string, url?: string | URL | null) => { write(data, unused, url); notePlace(); };
  }
  // A Back that was kept: the address on its way forward again, and what closes the window once it is there. Not before:
  // a page changing its own address in between would write it over the page before.
  let undoing: { gone: ReturnType<typeof setTimeout>; then: (() => void) | null; back: boolean } | null = null;
  const undone = () => {
    if (!undoing) return;
    const { gone, then } = undoing;
    undoing = null;
    clearTimeout(gone);
    then?.();
  };
  const keep = (then: (() => void) | null, by = 1) => { undoing = { gone: setTimeout(undone, STEP_MS), then, back: by < 0 }; go(by); };
  // The browser's Forward is heard here just the same, and is no Back: kept like one, with a menu open it left the address of
  // the page ahead over the page still showing (sweep Dec 29). A browser that counts the pages of a visit says which way a
  // step went (the router's own marks have no order), and one going on is the router's alone; an older browser can't, and
  // there every step is taken for Back, as it was.
  const visit = (window as unknown as { navigation?: EventTarget & { currentEntry?: { index: number } | null } }).navigation;
  const pageNow = () => visit?.currentEntry?.index ?? -1;
  let pageAt = pageNow();
  // A page opened, or put in another's place: counted as it happens. A step along them is counted below, as it is heard.
  visit?.addEventListener?.('currententrychange', (e) => { if ((e as Event & { navigationType?: string | null }).navigationType !== 'traverse') pageAt = pageNow(); });
  window.addEventListener('popstate', (e) => {
    const from = pageAt;
    pageAt = pageNow();
    if (undoing) {
      e.stopImmediatePropagation();
      // Back off the last place (doublePlaces), on to the page in front's own: with two pages taken away at once (a hit's chat
      // and its Details) the ones between are left places too, and the address stayed on the chat just left (sweep Dec 30).
      const at = markHere();
      if (undoing.back && (doublePlaces.has(at) || leftPlaces.has(at) || takenPlaces.has(at))) go(-1); else undone();
      return;
    }
    const own = Date.now() - ownStepAt < STEP_MS;
    ownStepAt = -Infinity;
    if (own) return;
    const mark = markHere();
    const under = leftPlaces.get(mark);
    // A place a page was taken from (leftPlaces), or the last one, which only says the page in front again.
    if (doublePlaces.has(mark)) { e.stopImmediatePropagation(); keep(null, -1); return; }
    if (from >= 0 ? pageAt > from : under?.has(frontKey())) {
      if (under || takenPlaces.has(mark)) { e.stopImmediatePropagation(); go(1); }
      return;
    }
    const close = windowInFront();
    if (close || [...backHolds].reverse().some((hold) => hold())) { e.stopImmediatePropagation(); keep(close); return; }
    if (under) {
      e.stopImmediatePropagation();
      const by = from > pageAt && pageAt >= 0 ? from - pageAt : 1;
      keep(() => { if (by > 1) router.dismiss(by); else goBack(); }, by);
    } else if (takenPlaces.has(mark)) { e.stopImmediatePropagation(); go(-1); }
  }, true);
  askAndroid();
}

/**
 * The browser's own Back closes this window while `open`, rather than leaving the page under it (see above). For a window
 * the app draws itself over every page (the visitors' "Join CourtSide" sheet, the tutorial): a React Native Modal needs
 * nothing, and what a page opens on itself is a step of its own (useBrowserBack). `close` is the latest one. Nothing on an
 * iPhone or Android, which have their own.
 */
export function useWindowBack(open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return undefined;
    const out = inLine(windows, () => latest.current());
    windowsChanged();
    return () => { out(); windowsChanged(); };
  }, [open]);
}

/**
 * The browser's own Back (Android's back gesture on the website, Safari's edge swipe) for a page with steps of its own,
 * as useAndroidBack is for Android's: while the page is in front, `handle` is asked first and, when it takes one step
 * back itself (returning true), the address is put forward again and the page stays. False lets Back leave as usual.
 * `handle` is the latest one, so it reads the page's current state; it must not move the router itself. Nothing on an
 * iPhone or Android, which have their own, nor while `enabled` is false. `firstPage`: this page may be the first one the
 * site opened on (back from Google's sign-in, say), where Back would leave the site before anything is asked, so the same
 * address is put on once more for it to go back to.
 */
export function useBrowserBack(handle: () => boolean, enabled = true, firstPage = false): void {
  const navigation = useNavigation();
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    if (Platform.OS !== 'web' || !firstPage || (window.history.state as { again?: boolean } | null)?.again) return;
    window.history.pushState({ ...window.history.state, again: true }, '', window.location.href);
  }, [firstPage]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled) return undefined;
    // Only while this page is the one showing: Back from a page opened over it is that page's.
    return inLine(backHolds, () => navigation.isFocused() && latest.current());
  }, [navigation, enabled]);
}

/** The pages holding something half-made: what asks before a tab closes each (useTabLeave), and which page it is. */
const tabAsks: { page: string; ask: (go: () => void) => boolean }[] = [];
/**
 * The pages a click on a tab closes, the one in front first: those open over the tabs. One under the tabs stays where it is
 * (the site opened on its address), and with no tabs there yet only the page in front makes way for them.
 */
function closedByTab(): (string | undefined)[] {
  try {
    const state = pageStack();
    const open = (state?.routes ?? []).slice(0, (state?.index ?? (state?.routes?.length ?? 0) - 1) + 1);
    const tabs = open.map((route) => route.name).lastIndexOf('(tabs)');
    return (tabs < 0 ? open.slice(-1) : open.slice(tabs + 1)).map((route) => route.key).reverse();
  } catch { return []; }
}
/**
 * For the side menu (AppShell), before a click on a tab closes the pages open over the tabs: whether one of them took the
 * click, having something to ask first. The page in front is asked, then each one under it (words typed in Ask the room,
 * with Messages opened over it, went with no question: sweep Dec 29), one question at a time: a yes to one goes on to the
 * next, and past the last it calls `go`, which is never asked about again. A no to any of them leaves every page as it was.
 */
export const askBeforeTab = (go: () => void): boolean => {
  const asks = closedByTab().flatMap((page) => tabAsks.filter((one) => one.page === page));
  const from = (at: number): boolean => at < asks.length && (asks[at].ask(() => { if (!from(at + 1)) go(); }) || from(at + 1));
  return from(0);
};
/**
 * On a computer the side menu stays bright and in reach beside an open form, and a click on Feed or Community there used to
 * throw away everything typed in it, with no question (sweep Dec 29). While the form's page is open, in front or under
 * another, `ask` is told of such a click first: true and it waits, for its question or for good, with `go` to carry on to
 * the tab. The same question as its × asks. Pages with AskBeforeLeaving hear the click by themselves and must not use this too. Nothing on a phone,
 * where the bar is under the form.
 */
export function useTabLeave(ask: (go: () => void) => boolean): void {
  const page = useRoute().key;
  const latest = useRef(ask);
  latest.current = ask;
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    return inLine(tabAsks, { page, ask: (go: () => void) => latest.current(go) });
  }, [page]);
}

/**
 * For a page that goes back once the server has answered: whether it is still the one in front by then. Left, or covered by
 * another page, while the answer was on its way, its late step back closed the page the person had gone to (sweep Dec 29).
 */
export function useStillInFront(): () => boolean {
  const navigation = useNavigation();
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  return useCallback(() => here.current && navigation.isFocused(), [navigation]);
}

/**
 * For what a page does to itself once an answer is in (its step back, the page that takes its place): run at once when the
 * page is the one in front, else as soon as it is again. Another page opened over it meanwhile (an alert tapped, a page
 * picked in the side menu) was closed or replaced in its place (sweep Dec 30). A page that has gone by then does nothing.
 */
export function useOnceInFront(run: () => void): () => void {
  const navigation = useNavigation();
  const latest = useRef(run);
  latest.current = run;
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => { stop.current?.(); }, []);
  return useCallback(function once() {
    stop.current?.();
    stop.current = null;
    if (navigation.isFocused()) { latest.current(); return; }
    stop.current = navigation.addListener('focus', () => {
      if (Platform.OS !== 'web') { once(); return; }
      // Back on it by the browser's own Back, the page hears so before the router has written that step down: moved right
      // there, the router took the two for one, and the browser went a place too far, past a page or off the website (sweep
      // Dec 30). The router is done by the next turn, well within the same frame or the one after.
      stop.current?.();
      const next = setTimeout(once, 0);
      stop.current = () => clearTimeout(next);
    });
  }, [navigation]);
}

/**
 * The same for a sheet (components/DragSheet, both of it): asked to close while another page is over it, it waits, and
 * slides away once it is in front again. Asked here, so no sheet can forget it.
 */
export function useSheetClose(closeSignal: number, onDismissed: () => void): { closeSignal: number; onDismissed: () => void } {
  const navigation = useNavigation();
  const passed = useRef(closeSignal);
  const [, look] = useState(0);
  const waits = closeSignal !== passed.current && !navigation.isFocused();
  if (!waits) passed.current = closeSignal;
  useEffect(() => {
    if (!waits) return undefined;
    const again = () => look((n) => n + 1);
    if (navigation.isFocused()) again();
    return navigation.addListener('focus', again);
  }, [waits, navigation]);
  return { closeSignal: passed.current, onDismissed: useOnceInFront(onDismissed) };
}

/** For a page that is done while another is open over it: taken from under that one, which stays as it is. Nothing when it is in front itself, or has gone. */
export function useDropFromUnder(): () => void {
  const page = useRoute().key;
  return useCallback(() => dropPagesUnder((route) => (route as { key?: string }).key === page), [page]);
}

/** The page in front that has a step of its own for Escape (useEscapeStep). */
let escapeStep: (() => boolean) | null = null;
/** For the app's own Escape (AppShell): whether the page took it as one step back, a question included. */
export const takeEscape = (): boolean => !!escapeStep?.();
/** Escape on a computer for a page with steps of its own, as useAndroidBack is for Android's Back. Nothing on a phone. */
export function useEscapeStep(handle: () => boolean): void {
  const navigation = useNavigation();
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const step = () => navigation.isFocused() && latest.current();
    escapeStep = step;
    return () => { if (escapeStep === step) escapeStep = null; };
  }, [navigation]);
}

/**
 * "Discard changes?" before an edit page with something typed and not saved goes away, whichever way it is left: its back
 * arrow, the iPhone's edge swipe, Android's or the browser's Back, a tap on a tab. Keep editing (or a tap outside) leaves
 * everything as it was; Discard carries on to wherever that tap was going.
 *
 * Drawn only while there is something to lose (`{unsaved ? <AskBeforeLeaving … /> : null}`), never with the page: telling the
 * stack of pages about it redraws the stack, which a page sliding in must not wait for. `saved` is set true just before the
 * page saves and goes back, so leaving after Save asks nothing. `saving`: Save was tapped and has not gone through yet.
 */
export function AskBeforeLeaving({ saved, saving = false }: { saved: { current: boolean }; saving?: boolean }) {
  const navigation = useNavigation();
  // Save was tapped and its words are being looked at: leaving waits for the answer, as Edit post's and Ask the room's do.
  // Asked then, "Discard" was answered and the words saved all the same (sweep Dec 29).
  const waits = useRef(saving);
  waits.current = saving;
  const confirm = useScopedConfirm();
  const ask = useCallback((discard: () => void) => confirm({
    title: 'Discard changes?',
    confirmLabel: 'Discard',
    cancelLabel: 'Keep editing',
    destructive: true,
    onConfirm: () => { saved.current = true; discard(); },
  }), [confirm, saved]);
  usePreventRemove(true, ({ data }) => {
    const go = () => navigation.dispatch(data.action);
    if (saved.current) go(); else if (!waits.current) ask(go);
  });
  // The browser's own Back changes the address first and never asks the stack (see backHolds): it is put forward again,
  // so the address stays this page's while the question is up and after Keep editing.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    return inLine(backHolds, () => {
      // Only while this page is the one showing: Back from a page opened over it (Change handle, Game details) is that page's.
      if (saved.current || !navigation.isFocused()) return false;
      if (!waits.current) ask(() => goBack());
      return true;
    });
  }, [ask, navigation, saved]);
  return null;
}
