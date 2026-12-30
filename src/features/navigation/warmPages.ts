/**
 * The website runs a page's code the first time the page opens, inside the very tap that opens it: the first tap on the +
 * took twice as long as the second. So the pages a tap opens most have their code run ahead of it, one page at a time,
 * and only while nobody is doing anything: never with a finger down or a page moving, nor within a moment of either.
 * Only run, not drawn: nothing is asked for and nothing shows.
 */
const OFTEN = [
  './messages/index.tsx', './messages/[id].tsx', './compose.tsx', './notifications.tsx', './search.tsx', './comments.tsx',
  './user/[id].tsx', './hit-request/new.tsx', './question/[id].tsx', './post/[id].tsx', './settings.tsx', './hit-request/[id].tsx', './g/[id].tsx',
];
/** How long nothing must have been touched, typed or scrolled. */
const STILL_MS = 500;
const TOUCHES = ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown', 'scroll'];

export function warmPages(run: (name: string) => unknown) {
  const left = [...OFTEN];
  let touched = performance.now();
  const touch = () => { touched = performance.now(); };
  TOUCHES.forEach((name) => window.addEventListener(name, touch, { capture: true, passive: true }));
  const later = () => {
    if (!left.length) { TOUCHES.forEach((name) => window.removeEventListener(name, touch, true)); return; }
    // Safari has no idle time to ask for: a short pause between two pages does.
    if (typeof requestIdleCallback === 'function') requestIdleCallback(next, { timeout: 3000 });
    else setTimeout(next, 200);
  };
  const next = () => {
    if (performance.now() - touched < STILL_MS) { setTimeout(later, STILL_MS); return; }
    // A page that cannot start says so when it is opened, as before.
    try { run(left.shift()!); } catch { /* opened later */ }
    later();
  };
  later();
}
