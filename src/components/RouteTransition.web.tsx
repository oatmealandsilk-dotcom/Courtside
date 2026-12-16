import React, { useLayoutEffect, useRef } from 'react';
import { usePathname, useGlobalSearchParams } from 'expo-router';

import { isDesktopBrowser } from '@/lib/browserDevice';
import { reduceMotionNow } from '@/lib/useReducedMotion';

/** The four tab roots. Moving between them is a swipe, so they only fade. */
const TABS = new Set(['/', '/discuss', '/coaches', '/profile']);
/** Splash → sign-in → setup → home: a fade in and out, never a slide (setup's pages fade into one another on the phone too). */
const AUTH = new Set(['/sign-in', '/onboarding', '/birthday', '/agree', '/auto-log', '/first-move']);
/**
 * See-through sheets over the current page. The page underneath stays put,
 * so animating the content here would make it flash behind the sheet.
 */
const SHEETS = new Set(['/compose', '/share', '/pick-group', '/find-groups', '/group-form', '/group-invite', '/pick-court', '/set-court', '/ask', '/ask-coach', '/comments', '/session-stats', '/who-played', '/post-menu', '/edit-post', '/log-session', '/pick-session', '/session-tag', '/hit-request/new', '/health-share']);
/** On a computer, New message is a box over the inbox too (on a phone it is a page, and slides). */
if (isDesktopBrowser()) SHEETS.add('/messages/new');
// A court's own two sheets ("Add what you know", "How is it right now?") sit over its page or card the same way.
SHEETS.add('/court-report');
SHEETS.add('/court-now');
// Start a session, and the live session's page, sit over the page they came from the same way.
SHEETS.add('/start-session');
SHEETS.add('/live-session');
// The Session sheet (+ → Session) sits over the page the same way.
SHEETS.add('/new-session');
// "Who can see you on the map?" sits over the map or Find Players the same way.
SHEETS.add('/map-visibility');
// So does "Show your tennis to friends?", the same small card.
SHEETS.add('/auto-log-ask');
// So does Open to hit's hold-to-edit sheet, over Find Players.
SHEETS.add('/open-to-hit');
// The Tennis profile's sheets (an injury or limit, a goal, every achievement) sit over the page the same way.
SHEETS.add('/tennis-sheet');
// Invite, Flyby's list of who is at the park and "Ask for a review" are sheets over the page too.
SHEETS.add('/invite');
SHEETS.add('/flyby');
SHEETS.add('/review-request');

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
  const { section, from, grow } = useGlobalSearchParams<{ section?: string; from?: string; grow?: string }>();
  // A setup page opened from inside the app (?from=profile, ?from=settings) is an ordinary page,
  // not setup: it slides in like one (found in review, Oct 20).
  // The full map opened by the Community card growing into it (the check-in zoom, mapGrow) brings its own move: no slide.
  const key = `${pathname}:${section ?? ''}:${from ? 'in' : ''}:${grow ? 'grow' : ''}`;
  const trail = useRef<string[]>([key]);
  useLayoutEffect(() => {
    const trailing = trail.current;
    const before = trailing[trailing.length - 1];
    if (before === key) return;
    const wentBack = trailing.length > 1 && trailing[trailing.length - 2] === key;
    if (wentBack) trailing.pop();
    else trailing.push(key);
    if (trailing.length > 30) trailing.shift();
    // The app's own answer (lib/useReducedMotion: since Oct 5 every phone gets the same motion), not the browser's.
    if (reduceMotionNow()) return;
    if (!wentBack && key.endsWith(':grow')) return;
    const [beforePath, , beforeFrom] = before.split(':');
    if (SHEETS.has(pathname) || SHEETS.has(beforePath)) return;
    const tabToTab = TABS.has(pathname) && TABS.has(beforePath);
    // Back to Community from another tab: its page never left (the map stays built, Oct 19), so it is
    // simply there, with no fade up from 0.65 in front of what is already drawn (Oct 21).
    if (tabToTab && pathname === '/discuss') return;
    const auth = (AUTH.has(pathname) && !from) || (AUTH.has(beforePath) && !beforeFrom);
    const slide = tabToTab || auth ? 0 : wentBack ? -24 : 36;
    // Like the phone (Oct 20 sweep: "pages fade in from blank and sign-in fades more slowly than
    // on the phone"): a page slides in from a light fade (0.65, as tab to tab), never from blank,
    // over the phone's 280 ms on the app's own ease-out; sign-in fades in 280 ms as the phone's
    // does. The glass tab bar sits outside this box (AppShell), so it never fades with a page.
    // The clip player (/reel, a court's reels) slides in over a clip's black, not the white the Feed left behind it: no
    // pale strip down its left edge, no washed-out start (sweep Dec 15). Only while it comes in; going back is as it was.
    const host = !wentBack && pathname.endsWith('/reel') ? content.current?.parentElement ?? null : null;
    const hostWas = host?.style.backgroundColor ?? '';
    if (host) host.style.backgroundColor = '#000';
    const animation = content.current?.animate(
      slide
        ? [{ opacity: 0.65, transform: `translate3d(${slide}px,0,0)` }, { opacity: 1, transform: 'translate3d(0,0,0)' }]
        : [{ opacity: auth ? 0 : 0.65 }, { opacity: 1 }],
      { duration: slide || auth ? 280 : 170, easing: 'cubic-bezier(.22,.61,.36,1)' },
    );
    const unblack = () => { if (host) host.style.backgroundColor = hostWas; };
    if (host && animation) { animation.onfinish = unblack; animation.oncancel = unblack; } else unblack();
    return () => { animation?.cancel(); unblack(); };
  }, [key, pathname]);
  return <div ref={content} style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 }}>{children}</div>;
}
