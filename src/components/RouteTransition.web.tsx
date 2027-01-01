import React, { useLayoutEffect, useRef } from 'react';
import { usePathname, useGlobalSearchParams } from 'expo-router';

import { isDesktopBrowser } from '@/lib/browserDevice';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';
import { reduceMotionNow } from '@/lib/useReducedMotion';
import { takeSwipeLanding } from '@/features/navigation/swipeLanding';

/** The four tab roots. Moving between them is a swipe, so they only fade. */
const TABS = new Set(['/', '/discuss', '/coaches', '/profile']);
/** Splash → sign-in → setup → home: a fade in and out, never a slide (setup's pages fade into one another on the phone too). */
const AUTH = new Set(['/sign-in', '/onboarding', '/birthday', '/agree', '/username', '/photo', '/look', '/auto-log', '/first-move', '/day-one', '/three', '/need-group', '/groups-welcome']);
/** Sign-up's pages (ASK_PAGES): the page stays where it is from one to the next, and only its words change. */
const COURT = new Set(ASK_PAGES ? ['/birthday', '/onboarding', '/username', '/photo', '/look', '/auto-log', '/first-move'] : []);
// "Let your watch log it" before a session (features/activity/sessionNudge) fades as setup's own watch page does.
AUTH.add('/watch-nudge');
/**
 * See-through sheets over the current page. The page underneath stays put,
 * so animating the content here would make it flash behind the sheet.
 */
const SHEETS = new Set(['/compose', '/share', '/pick-group', '/find-groups', '/group-form', '/group-invite', '/pick-court', '/set-court', '/edit-hit', '/lesson', '/lesson-hours', '/add-lesson', '/ask', '/ask-coach', '/comments', '/session-stats', '/who-played', '/post-menu', '/edit-post', '/log-session', '/pick-session', '/pick-photo', '/bank-photo', '/player-photo', '/session-tag', '/hit-request/new', '/health-share', '/schedule-practice']);
/** New message comes up over the inbox by itself: a box on a computer, the whole page on a phone (app/messages/new.tsx). */
SHEETS.add('/messages/new');
// A court's own two sheets ("Add what you know", "How is it right now?") sit over its page or card the same way.
SHEETS.add('/court-report');
SHEETS.add('/court-now');
// Start a session, and the live session's page, sit over the page they came from the same way.
SHEETS.add('/start-session');
SHEETS.add('/live-session');
// A hit's own small sheet (Did you hit with Mira?) sits over the page the same way.
SHEETS.add('/hit-sheet');
// The Session sheet (+ → Session) sits over the page the same way.
SHEETS.add('/new-session');
// "Who can see you on the map?" sits over the map or Find Players the same way.
SHEETS.add('/map-visibility');
// A piece in the Shop sits over the Shop page the same way.
SHEETS.add('/shop-item');
// So does "Show your tennis to friends?", the same small card.
SHEETS.add('/auto-log-ask');
// So does Open to hit's hold-to-edit sheet, over Find Players.
SHEETS.add('/open-to-hit');
SHEETS.add('/hit-filter');
SHEETS.add('/free-times');
// And the short note while you're up to hit, yours or someone's.
SHEETS.add('/hit-note');
// The Tennis profile's sheets (an injury or limit, a goal, every achievement) sit over the page the same way.
SHEETS.add('/tennis-sheet');
// Invite, Flyby's list of who is at the park and "Ask for a review" are sheets over the page too.
SHEETS.add('/invite');
SHEETS.add('/share-app');
SHEETS.add('/flyby');
SHEETS.add('/review-request');

/**
 * How long each move takes (Dec 28, owner: "The animations between the screens need to be even more optimal"): a page
 * opening, a page closing (a little quicker: you know where you are going), tab to tab, and sign-in's fade.
 */
const OPEN_MS = 240;
const BACK_MS = 210;
const TAB_MS = 140;
const AUTH_MS = 280;
/** The pages that fill the screen with the dark (a clip, an Instant, your year, photos): each one's own ground. */
const darkOf = (path: string): string | null =>
  path.endsWith('/reel') || path === '/post-photos' || path === '/group-memory' ? '#000'
    : path.startsWith('/story/') ? '#0B0F0C'
      : path === '/wrapped' ? '#0B120E'
        : null;

/**
 * Leaving a dark page, its dark lifts off the one that takes its place: the screen went from black to white between one
 * frame and the next (the animation sweep, Dec 29). Takes no taps; gone by itself.
 */
function liftDark(host: HTMLElement | null | undefined, dark: string): (() => void) | undefined {
  if (!host) return undefined;
  const veil = document.createElement('div');
  Object.assign(veil.style, { position: 'absolute', inset: '0', zIndex: '5', pointerEvents: 'none', backgroundColor: dark });
  veil.setAttribute('aria-hidden', 'true');
  host.appendChild(veil);
  const gone = () => veil.remove();
  const lift = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OPEN_MS, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards' });
  lift.onfinish = gone;
  lift.oncancel = gone;
  return gone;
}

/** How long a page just opened takes no taps: its slide in, and a little over. */
const ARRIVING_MS = 300;

/**
 * A page just opened takes no taps while it slides in (sweep Dec 15): the second tap of a double tap on a face (in a
 * list, on the map's sheet) landed on the page as it opened, and opened another one from it. While it waits the box
 * says so (data-arriving), so the auto-tester waits for it too. Returns what gives the taps back at once (a slide
 * cut short by the next page); otherwise they come back by themselves.
 */
function holdTaps(box: HTMLDivElement | null): (() => void) | undefined {
  if (!box) return undefined;
  box.style.pointerEvents = 'none';
  box.dataset.arriving = '';
  let given = false;
  const give = () => {
    if (given) return;
    given = true;
    clearTimeout(timer);
    box.style.pointerEvents = '';
    delete box.dataset.arriving;
  };
  const timer = setTimeout(give, ARRIVING_MS);
  return give;
}

/**
 * Animate the content without remounting the router or moving navigation.
 *
 * Opening something — a profile, a post, a thread from a chat — slides the
 * new page in from the right the way native does; stepping back slides it in
 * from the left. Whether a change is a push or a pop comes from a small
 * history of where you have been, not from how deep the URL looks, because a
 * chat and a thread sit at the same depth and still deserve the slide.
 */
export function RouteTransition({ children }: { children: React.ReactNode }) {
  const content = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const { section, from, grow, add } = useGlobalSearchParams<{ section?: string; from?: string; grow?: string; add?: string }>();
  // A setup page opened from inside the app (?from=profile, ?from=settings) is an ordinary page,
  // not setup: it slides in like one (found in review, Oct 20).
  // The full map opened by the Community card growing into it (the check-in zoom, mapGrow) brings its own move: no slide.
  // A chat's Add people is its Group page over again (?add=1): a page of its own, so it slides in as one.
  const key = `${pathname}:${section ?? ''}${add ? '+add' : ''}:${from ? 'in' : ''}:${grow ? 'grow' : ''}`;
  const trail = useRef<string[]>([key]);
  useLayoutEffect(() => {
    const trailing = trail.current;
    const before = trailing[trailing.length - 1];
    if (before === key) return;
    const wentBack = trailing.length > 1 && trailing[trailing.length - 2] === key;
    // Never seen before in this trail: a page opened from a sheet, not the page the sheet was over.
    const isNew = !trailing.includes(key);
    if (wentBack) trailing.pop();
    else trailing.push(key);
    if (trailing.length > 30) trailing.shift();
    // Read on every change of page, so a swipe's landing is never left over for a later tap.
    const swiped = takeSwipeLanding();
    const [beforePath, , beforeFrom] = before.split(':');
    const tabToTab = TABS.has(pathname) && TABS.has(beforePath);
    const auth = (AUTH.has(pathname) && !from) || (AUTH.has(beforePath) && !beforeFrom);
    // A page opened (not a tab, setup's fades, a sheet rising over the page or the full map's own move; from a sheet
    // too, and with Reduce Motion) takes no taps while it comes in (holdTaps).
    const opened = !wentBack && !tabToTab && !auth && !SHEETS.has(pathname) && !key.endsWith(':grow');
    const giveTaps = opened ? holdTaps(content.current) : undefined;
    // The app's own answer (lib/useReducedMotion: since Oct 5 every phone gets the same motion), not the browser's.
    if (reduceMotionNow()) return giveTaps;
    if (!wentBack && key.endsWith(':grow')) return giveTaps;
    // "Let your watch log it" takes a session sheet's place before it has shown (sessionNudge): it still fades in.
    // And a chat opened from New message on a phone, where that is a whole page, slides in as any chat does.
    const chatFromNew = beforePath === '/messages/new' && !wentBack && pathname.startsWith('/messages/') && !isDesktopBrowser();
    // A page opened from a sheet (a name in the comments, "Share as a picture") slides in as from anywhere else; the page
    // a sheet was over never left, so it is simply there as the sheet goes.
    const pageFromSheet = SHEETS.has(beforePath) && !SHEETS.has(pathname) && isNew;
    if ((SHEETS.has(pathname) || SHEETS.has(beforePath)) && pathname !== '/watch-nudge' && !chatFromNew && !pageFromSheet) return giveTaps;
    // Back to Community from another tab: its page never left (the map stays built, Oct 19), so it is
    // simply there, with no fade up from 0.65 in front of what is already drawn (Oct 21).
    if (tabToTab && pathname === '/discuss') return giveTaps;
    // Swiped to: the page has already slid into place, and a fade on top played after it had landed (Dec 15 sweep).
    // A tap on the bar still fades.
    if (tabToTab && swiped) return giveTaps;
    if (COURT.has(pathname) && COURT.has(beforePath) && !from && !beforeFrom) return giveTaps;
    const box = content.current?.parentElement;
    const leftDark = darkOf(beforePath);
    const intoDark = darkOf(pathname);
    const unveil = leftDark && !intoDark ? liftDark(box, leftDark) : undefined;
    const slide = tabToTab || auth || (pageFromSheet && TABS.has(pathname)) ? 0 : wentBack ? -24 : 36;
    // Like the phone (Oct 20 sweep: "pages fade in from blank and sign-in fades more slowly than
    // on the phone"): a page slides in from a light fade (0.65, as tab to tab), never from blank,
    // on the app's own ease-out; sign-in fades in 280 ms as the phone's does. The glass tab bar sits outside this box (AppShell), so it never fades with a page.
    // A dark page (the clip player, an Instant, your year) slides in over its own dark, not the white the page before left
    // behind it: no pale strip down its left edge, no washed-out start (sweep Dec 15). Only while it comes in.
    const host = intoDark && box ? box : null;
    const hostWas = host?.style.backgroundColor ?? '';
    if (host && intoDark) host.style.backgroundColor = intoDark;
    const animation = content.current?.animate(
      slide
        ? [{ opacity: 0.65, transform: `translate3d(${slide}px,0,0)` }, { opacity: 1, transform: 'translate3d(0,0,0)' }]
        : [{ opacity: auth ? 0 : 0.65 }, { opacity: 1 }],
      { duration: auth ? AUTH_MS : tabToTab ? TAB_MS : wentBack ? BACK_MS : OPEN_MS, easing: 'cubic-bezier(.22,.61,.36,1)' },
    );
    const unblack = () => { if (host) host.style.backgroundColor = hostWas; };
    if (host && animation) { animation.onfinish = unblack; animation.oncancel = unblack; } else unblack();
    return () => { animation?.cancel(); unblack(); unveil?.(); giveTaps?.(); };
  }, [key, pathname]);
  // A page slid in from the right sticks out past the screen's edge as it comes: clipped by the box round it, the website
  // is never wider than the screen for that moment (it widened the page, so a phone's browser could slide sideways,
  // sweep Dec 15). `clip`, not `hidden`: it makes no scroller, so nothing inside scrolls or sticks any differently.
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0, overflowX: 'clip', position: 'relative' }}>
      <div ref={content} style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 }}>{children}</div>
    </div>
  );
}
