import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { useNavigation } from 'expo-router/build/react-navigation/core/useNavigation';
import { usePreventRemove } from 'expo-router/build/react-navigation/core/usePreventRemove';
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
interface NavState { index?: number; routes?: { name: string; params?: unknown; state?: unknown }[] }
interface RootNavigation { isReady: () => boolean; getRootState: () => unknown; addListener?: (type: 'state', callback: () => void) => () => void; dispatch?: (action: { type: string; payload?: object; target?: string }) => void }
let rootNavigation: RootNavigation | null = null;

/** The shell hands over the app's navigation once it is up (see AppShell), so the helpers below can look at it. */
export function setRootNavigation(navigation: RootNavigation | null) {
  rootNavigation = navigation;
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
  'group-form', 'group-invite', 'pick-court', 'set-court', 'edit-hit', 'pick-session', 'pick-photo', 'bank-photo', 'player-photo', 'ask-coach', 'messages/new', 'likes',
  'shop-item',
]);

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
    rootNavigation.dispatch({ type: 'RESET', payload: { ...state, routes, index: routes.length - 1 }, target: state.key });
  } catch { /* Left where it was: Back still gets there. */ }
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
 * When the app last went back itself (goBack). In a browser that Back reaches the address bar as a browser Back a moment
 * later, once the page under is in front again: it is the app's own, never one for useBrowserBack to hold (a picker
 * closing over the post page put the picker's address back, sweep Dec 15).
 */
let inAppBackAt = -Infinity;
const IN_APP_BACK_MS = 500;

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
        inAppBackAt = Date.now();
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
 * Back, with somewhere to go. The router's own back does nothing when this
 * page is the first one opened — after a reload, or from a shared link — so
 * a back arrow would sit there dead. This falls through to a sensible page:
 * Home unless the page names another.
 */
export function goBack(fallback: Href = HOME) {
  // A theme just picked: the tab this may uncover is on it as it shows (catchUp), from the Theme page
  // too, since Profile is under it (Oct 24: Theme lives in Profile's ☰). A tab already caught up costs nothing.
  noteOwnBack();
  inAppBackAt = Date.now();
  if (!router.canGoBack()) catchUpNow('all');
  else catchUpNow('active');
  if (router.canGoBack()) router.back();
  // '/' is the splash screen's address too (see HOME): Home is meant.
  else router.replace(fallback === '/' ? HOME : fallback);
}

/**
 * Set while a page with something unsaved is up in a browser: asked first about every Back there, and true keeps it from the
 * router. Listened for from the app's first code, since the router's own listener, once it is there, is told before any later one.
 */
let browserBackHeld: (() => boolean) | null = null;
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => { if (browserBackHeld?.()) e.stopImmediatePropagation(); }, true);
}

/**
 * The browser's own Back (Android's back gesture on the website, Safari's edge swipe) for a page with steps of its own,
 * as useAndroidBack is for Android's: while the page is in front, `handle` is asked first and, when it takes one step
 * back itself (returning true), the address is put forward again and the page stays. False lets Back leave as usual.
 * `handle` is the latest one, so it reads the page's current state; it must not move the router itself. Nothing on an
 * iPhone or Android, which have their own.
 */
export function useBrowserBack(handle: () => boolean, enabled = true): void {
  const navigation = useNavigation();
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled) return undefined;
    let undoing: ReturnType<typeof setTimeout> | null = null;
    const hold = () => {
      // The address coming forward again, our own doing.
      if (undoing) { clearTimeout(undoing); undoing = null; return true; }
      // The app's own Back (a page over this one closing), not the browser's.
      if (Date.now() - inAppBackAt < IN_APP_BACK_MS) return false;
      // Only while this page is the one showing: Back from a page opened over it is that page's.
      if (!navigation.isFocused() || !latest.current()) return false;
      undoing = setTimeout(() => { undoing = null; }, 400);
      window.history.go(1);
      return true;
    };
    browserBackHeld = hold;
    return () => { if (undoing) clearTimeout(undoing); if (browserBackHeld === hold) browserBackHeld = null; };
  }, [navigation]);
}

/**
 * "Discard changes?" before an edit page with something typed and not saved goes away, whichever way it is left: its back
 * arrow, the iPhone's edge swipe, Android's or the browser's Back, a tap on a tab. Keep editing (or a tap outside) leaves
 * everything as it was; Discard carries on to wherever that tap was going.
 *
 * Drawn only while there is something to lose (`{unsaved ? <AskBeforeLeaving … /> : null}`), never with the page: telling the
 * stack of pages about it redraws the stack, which a page sliding in must not wait for. `saved` is set true just before the
 * page saves and goes back, so leaving after Save asks nothing.
 */
export function AskBeforeLeaving({ saved }: { saved: { current: boolean } }) {
  const navigation = useNavigation();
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
    if (saved.current) go(); else ask(go);
  });
  // The browser's own Back changes the address first and never asks the stack (see browserBackHeld): it is put forward again,
  // so the address stays this page's while the question is up and after Keep editing.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    let undoing: ReturnType<typeof setTimeout> | null = null;
    const hold = () => {
      // Only while this page is the one showing: Back from a page opened over it (Change handle, Game details) is that page's.
      if (saved.current || !navigation.isFocused()) return false;
      // The address coming forward again, our own doing.
      if (undoing) { clearTimeout(undoing); undoing = null; return true; }
      undoing = setTimeout(() => { undoing = null; }, 400);
      window.history.go(1);
      ask(() => goBack());
      return true;
    };
    browserBackHeld = hold;
    return () => { if (undoing) clearTimeout(undoing); if (browserBackHeld === hold) browserBackHeld = null; };
  }, [ask, navigation, saved]);
  return null;
}

/** The tutorial's way back in a browser. Nothing on an iPhone or Android, which have their own (this version is only for phones). */
export function useWindowBack(_open: boolean, _close: () => void): void {}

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
