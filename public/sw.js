/*
 * The website's kept copy (Dec 30, owner: "Do huge sweep for latency improvements so faster response time and more quick
 * app overall"): someone who has been here before opens CourtSide from their own device, at once.
 *
 * Why. The site is told to keep its files for ten minutes only, and every publish gives the code files new names, so a
 * player who came back once a day downloaded all of it again (over 2 MB) before anything showed. A browser lets a site
 * leave one small program with it, which is asked before the network is: this file. It keeps one whole version of the
 * app (the page, every code file it can ask for, its fonts), opens that, and fetches a newer one quietly for next time.
 *
 * The rules it keeps:
 *  - A version is used only when all of it is here. Until its last file is in, the one before it is what opens, so
 *    nobody is ever left with half an old and half a new one. A page left open finds its own files here after a publish.
 *  - Never old for long: every opening looks for a newer version, which is what opens next time
 *    (src/lib/instantUpdates.web.ts asks for the look, and puts a new one on when a tab is looked at again). A reload
 *    asks the site first.
 *  - It answers for the app's own pages (the list comes from the app itself: pageAddresses in webPages.tsx), its code
 *    files, fonts and built-in pictures. Everything else goes by as if this were not here: the server's answers, people's
 *    photos and clips, anything sent, and the plain pages beside the app (terms, privacy, the waitlist…).
 *  - Whatever goes wrong or takes too long in here, the site is asked, as before. A version that was opened and never came
 *    up is not trusted: the site is asked first the next time, and the time after that the copy is thrown away.
 *
 * To turn it off for everyone: docs/kept-copy.md. Never just delete this file: browsers would go on using the one they have.
 */

/**
 * What is kept, in one small note. now: the version in use; next: a newer one, all here, for the next opening; before: the
 * one a page left open may still be running. pages: the app's addresses. tries: openings since one last came up, the last
 * of them at tried. passing: the page on show came from the site, so its fonts do too. looked: the last look for a newer one.
 */
const NOTE = 'courtside-kept';
/** One version each: "courtside-app-" and its mark. */
const APP = 'courtside-app-';
const PICTURES = 'courtside-pictures';
const MOST_PICTURES = 60;

/** Asking the site first (a reload, a version in doubt) waits this long at most, then the kept one opens after all. */
const ASK_MS = 4000;
/** An opening that has not come up after this long did not. */
const TRY_MS = 15_000;
/** Not looked for a newer one in this long: the site is asked first. */
const TOO_OLD_MS = 14 * 86_400_000;

/** Files with a mark of what is in them in their name: the same name is always the same file. */
const CODE = /^\/_expo\/static\/js\/web\/[\w.-]+-[a-f0-9]{32}\.js$/;
const CODE_NAMES = /\/_expo\/static\/js\/web\/[\w.-]+?-[a-f0-9]{32}\.js/g;
const PICTURE = /^\/assets\/.+\.[a-f0-9]{32}(?:@\dx)?\.(?:png|jpe?g|webp|gif|svg)$/;
/** The fonts keep their names when they change (a new icon), so each version has its own. */
const FONT = /^\/fonts\/[\w.-]+\.woff2$/;

const addressOf = (request) => new URL(request.url).pathname;

/** Read once, then held here: only this program ever writes it. */
let held = null;
function read() {
  held ??= (async () => {
    try {
      const kept = await (await caches.open(NOTE)).match('/courtside-kept.json');
      return kept ? await kept.json() : {};
    } catch { return {}; }
  })();
  return held;
}
/** Changes the note: true at once for whoever reads it next, and written down in its turn. */
let turn = Promise.resolve();
async function change(edit) {
  const note = await read();
  edit(note);
  const words = JSON.stringify(note);
  turn = turn.catch(() => {}).then(async () => (await caches.open(NOTE)).put('/courtside-kept.json', new Response(words)));
  return turn;
}

/** The version coming in right now, if one is. */
let coming = null;
/** Puts away every version that is neither in the note nor coming in. */
async function tidy() {
  const { now, next, before } = await read();
  const wanted = new Set([now?.id, next?.id, before?.id, coming].map((id) => APP + id));
  for (const name of await caches.keys()) if (name.startsWith(APP) && !wanted.has(name)) await caches.delete(name);
}
async function forget() {
  await change((note) => { note.now = note.next = note.before = null; note.tries = note.tried = 0; });
  await tidy();
}

/** Whether an address is one of the app's own pages ("/user/*" is anybody's profile). Not told yet: none is. */
const steps = (address) => address.replace(/\/+$/, '').split('/');
function isPage(pages, path) {
  const at = steps(path);
  return (pages ?? []).some((page) => { const parts = steps(page); return parts.length === at.length && parts.every((part, i) => part === '*' || part === at[i]); });
}

/** The site's page as it is now, with its mark, the code files it names, and when it was published. Null when it can't be had. */
async function askSite(ms) {
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), ms);
  try {
    // Never followed elsewhere: a hotel's wifi answers any address with its own page.
    const got = await fetch('/', { cache: 'no-cache', redirect: 'error', signal: stop.signal });
    if (got.status !== 200) return null;
    const html = await got.text();
    const scripts = [...new Set(html.match(CODE_NAMES))];
    if (!scripts.length || !html.includes('id="root"')) return null;
    const mark = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(html)));
    return { id: [...mark.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join(''), scripts, made: Date.parse(got.headers.get('last-modified')) || 0, html };
  } catch { return null; } finally { clearTimeout(late); }
}
/** One corner of the site's network can still hand out the last version for some minutes: never step back to it. */
const isOlder = (one, than) => !!one.made && !!than?.made && one.made < than.made;
const pageOf = (html) => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });

/** Brings a whole version in. Throws when a file can't be had: what did arrive waits for the next try. */
async function bring({ html, ...version }, last) {
  const cache = await caches.open(APP + version.id);
  const files = [];
  const get = async (path) => {
    let file = await cache.match(path);
    if (!file) {
      const marked = CODE.test(path);
      const got = (marked && await caches.match(path)) || await fetch(path, { cache: marked ? 'force-cache' : 'no-cache', redirect: 'error', priority: 'low' });
      if (got.status !== 200 || !(marked ? /javascript/ : /font|octet-stream/).test(got.headers.get('content-type'))) throw new Error(`could not be had: ${path}`);
      await cache.put(path, got);
      file = await cache.match(path);
    }
    files.push(path);
    return file;
  };
  // Every code file it names, and every one those name (the map, the video shrinker): one that is not here could be gone
  // from the site by the time a page of this version asks for it.
  const scripts = [...version.scripts];
  for (const path of scripts) for (const name of (await (await get(path)).text()).match(CODE_NAMES) ?? []) if (!scripts.includes(name)) scripts.push(name);
  for (const [, font] of html.matchAll(/<link rel="preload" href="(\/fonts\/[\w.-]+\.woff2)"/g)) await get(font);
  // The other weights, if this device has ever drawn them. Without one, the page asks the site as before.
  const drawn = last ? (await (await caches.open(APP + last.id)).keys()).map(addressOf).filter((path) => FONT.test(path) && !files.includes(path)) : [];
  for (const font of drawn) await get(font).catch(() => {});
  await cache.put('/', pageOf(html));
  return { ...version, files: [...files, '/'] };
}

/** Looks for a newer version and brings it in, for the next opening. One look at a time. */
let looking = null;
function look() {
  looking ??= (async () => {
    const site = await askSite(30_000);
    if (!site) return;
    const { now, next, full } = await read();
    const newest = next ?? now;
    if (site.id !== newest?.id && !isOlder(site, newest)) {
      // No room on this device a moment ago: not tried again today.
      if (Date.now() - (full ?? 0) < 86_400_000) return;
      coming = site.id;
      await tidy();
      try {
        const version = await bring(site, newest);
        await change((note) => { note.next = version.id === note.now?.id ? null : version; });
      } catch (error) {
        if (error?.name !== 'QuotaExceededError') return;
        coming = null;
        await change((note) => { note.full = Date.now(); });
        await tidy();
        return;
      }
    }
    await change((note) => { note.looked = Date.now(); });
  })().catch(() => {}).finally(() => { looking = coming = null; });
  return looking;
}

/** The kept page for an address of the app; null when it should come from the site. */
async function keptPage(event, path) {
  const note = await read();
  const kept = note.next ?? note.now;
  if (!kept || !isPage(note.pages, path)) return null;
  // Several tabs opening together are one try: they are all still coming up.
  const failed = Date.now() - (note.tried ?? 0) > TRY_MS ? note.tries ?? 0 : 0;
  // Opened twice and never came up: whatever is wrong with it, it goes.
  if (failed > 1) { await forget(); return null; }
  const again = event.request.isReloadNavigation || event.request.cache === 'reload' || event.request.cache === 'no-cache';
  if (again || failed || Date.now() - (note.looked ?? 0) > TOO_OLD_MS) {
    const site = await askSite(ASK_MS);
    // Its files come from the site too; the look that follows keeps them.
    if (site && site.id !== kept.id && !isOlder(site, kept)) { event.waitUntil(change((now) => { now.passing = true; }).catch(() => {})); return pageOf(site.html); }
  }
  const cache = await caches.open(APP + kept.id);
  const here = new Set((await cache.keys()).map(addressOf));
  if (!kept.files.every((file) => here.has(file))) { await forget(); return null; }
  const page = await cache.match('/');
  event.waitUntil(change((now) => {
    if (Date.now() - (now.tried ?? 0) > TRY_MS) now.tries = (now.tries ?? 0) + 1;
    now.tried = Date.now();
    now.passing = false;
    if (now.next?.id === kept.id) { now.before = now.now; now.now = now.next; now.next = null; }
  }).catch(() => {}));
  return page;
}
async function openPage(event, path) {
  const page = await keptPage(event, path).catch(() => null);
  if (!page) event.waitUntil(change((note) => { note.passing = true; }).catch(() => {}));
  return page;
}

/** A code file, a font or a built-in picture that is here; one that is not is kept as it comes, where that is of use. */
async function openFile(event, path) {
  // The browser's own copy of a code file first, if it still has one, which asks the site for nothing: Chrome keeps the file
  // ready to run beside it, all of it, and beside the one kept here only a part. The same name is always the same file.
  if (CODE.test(path)) return await fetch(path, { cache: 'only-if-cached', mode: 'same-origin' }).then((own) => (own.status === 200 ? own : null), () => null) ?? caches.match(path, { ignoreVary: true });
  const font = FONT.test(path);
  const { now, passing } = font ? await read() : {};
  if (font && (!now || passing)) return null;
  const cache = await caches.open(font ? APP + now.id : PICTURES);
  const kept = await cache.match(path, { ignoreVary: true });
  if (kept) return kept;
  const got = await fetch(event.request);
  if (got.status === 200 && got.type === 'basic') {
    const copy = got.clone();
    event.waitUntil((async () => {
      await cache.put(path, copy);
      if (!font) for (const old of (await cache.keys()).slice(0, -MOST_PICTURES)) await cache.delete(old);
    })().catch(() => {}));
  }
  return got;
}

/** What is kept, or what the page would have had without this file: also when something here fails, or takes too long. */
async function orTheSite(request, kept, ms) {
  let late;
  const found = await Promise.race([kept.catch(() => null), new Promise((done) => { late = setTimeout(done, ms, null); })]);
  clearTimeout(late);
  return found ?? fetch(request);
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // The server's answers, people's photos and clips never come by here at all, where the browser can be told so.
  try {
    const { protocol, hostname, port } = self.location;
    const ours = new URLPattern({ protocol: protocol.slice(0, -1), hostname, port, pathname: '/*' });
    event.addRoutes({ condition: { not: { urlPattern: ours } }, source: 'network' }).catch(() => {});
  } catch { /* an older browser: they are let by below */ }
});

self.addEventListener('activate', (event) => { event.waitUntil(tidy().catch(() => {})); });

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(`${self.location.origin}/`)) return;
  const path = addressOf(request);
  if (request.mode === 'navigate') {
    // A page inside another page, or a file's own address (/terms.html), is never the app opening.
    if (!/frame|embed|object/.test(request.destination) && !/\.[^/]*$/.test(path)) event.respondWith(orTheSite(request, openPage(event, path), ASK_MS + 2000));
  } else if (CODE.test(path) || FONT.test(path) || PICTURE.test(path)) event.respondWith(orTheSite(request, openFile(event, path), 8000));
});

/** What the app says (src/lib/instantUpdates.web.ts). */
self.addEventListener('message', (event) => {
  const { say, pages, script, since } = event.data ?? {};
  // The page on show came up whole. With no other tab open, the version before it is not needed any more.
  if (say === 'up') {
    event.waitUntil((async () => {
      const alone = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length <= 1;
      await change((note) => { note.tries = 0; note.pages = pages; if (alone) note.before = null; });
      await tidy();
    })().catch(() => {}));
  } else if (say === 'look') event.waitUntil(look());
  // Whether a newer version than the page's own is here, ready.
  else if (say === 'newer?') event.waitUntil(read().then(({ now, next, looked }) => { const newest = next ?? now; event.ports[0].postMessage(!!newest && !newest.scripts.includes(script) && looked > since); }));
});
