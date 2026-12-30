/*
 * The way out of the website's kept copy (docs/kept-copy.md). Published in the place of public/sw.js, it is fetched by every
 * browser that has the kept copy the next time the site is opened there (the browser does that itself, however broken the
 * one it has may be), takes its place at once, throws everything it kept away and removes itself. The opening after that
 * comes from the site, as before there was a kept copy.
 */
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister();
    for (const name of await caches.keys()) if (/^courtside-(app-|kept$|pictures$)/.test(name)) await caches.delete(name);
  })());
});
