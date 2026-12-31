# The website's kept copy

What it is for: someone who has opened app.courtsidebase.com before gets it from their own phone or computer, at once,
instead of downloading over 2 MB again after every publish. Built Dec 30 (owner: "Do huge sweep for latency improvements
so faster response time and more quick app overall").

- `public/sw.js` is the small program the browser keeps (a "service worker"). It is asked before the network is.
- `src/lib/instantUpdates.web.ts` starts it, tells it which addresses are the app's, and puts a newer version on in a tab
  left open. Only on app.courtsidebase.com: never in development, in a test build or in the auto-tester.
- `npm run kept-copy-check` (`scripts/kept-copy-check.mjs`) runs the program through a made-up site: opening, publishing, a
  file missing, no connection, a version that never comes up, the plain pages. No browser, a second or two.

## What people see

- An opening shows the version from the last visit and fetches the newest one on the side; the next opening shows that.
- A tab left open and come back to after five minutes takes the newest by itself, if it is ready and nothing is being
  written, sent or watched (the same list of pages the phone app's updates wait for: `src/lib/restartWouldLose.ts`).
- A reload has the newest at once in Chrome. Safari may not say that it was a reload, so there it can take a second one.
  **To look at a change just published: reload, wait a few seconds, and reload once more if it is not there.**

## Turning it off for everyone

Never just delete `public/sw.js`: browsers would go on using the one they have. Instead:

1. `cp scripts/kept-copy-off.js public/sw.js`
2. In `src/lib/instantUpdates.web.ts` set `KEEPS_A_COPY` to `false`, so nobody is given it again.
3. Commit, and publish as usual (a push to `main`).

Each browser fetches the new `sw.js` by itself the next time the site is opened there, even if the one it has is broken.
That one opening may still be the kept version; from the next one on it is the site as before. (GitHub can hand out the old file
for ten more minutes.) Leave both in place for a few months: someone may come back late. To turn it on again, put
`public/sw.js` back from git and set `KEEPS_A_COPY` to `true`.

On one iPhone only: Settings → Apps → Safari → Advanced → Website Data → courtsidebase.com → swipe left, Delete (it signs
that browser out too).

## When changing things

- `sw.js` reaches everyone at their next opening, the app's own code one opening later. What the two say to each other
  (`up`, `look`, `newer?`) has to go on working both ways round.
- A new plain page in `public/` needs nothing done, unless it has the same address as a page of the app: the check fails then.
- Fonts keep their names when they change, so each version keeps its own. Anything else without a mark of its contents in
  its name is not kept, and must not be.
- Safari empties a site's storage after seven days of use without a visit to it (not for the site on the home screen):
  that visit is a first one again. Instagram's own browser on the iPhone keeps nothing: as before.
