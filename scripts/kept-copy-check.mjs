#!/usr/bin/env node
/**
 * The kept copy check: the website's kept copy (public/sw.js, docs/kept-copy.md) run through a made-up browser and a
 * made-up site, since a mistake in it would reach everyone who has been before and is slow to take back.
 *
 *   npm run kept-copy-check
 *
 * It opens, publishes and opens again, and checks: a version is used only when all of it is here; the next opening after a
 * publish has the new one; a page left open still finds its own files; a file missing, no connection, a full device or a
 * version that never comes up all end where they did before there was a kept copy; the plain pages, the server's answers and
 * anything sent are never touched; and the way out (scripts/kept-copy-off.js) leaves nothing behind.
 * No browser and nothing random: the same run gives the same answer every time. Exit code 0 is a pass, 1 a failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const HOME = 'https://app.courtsidebase.com';

let failures = 0;
const check = (what, right, more = '') => { if (!right) failures += 1; console.log(`${right ? '  ok  ' : '  FAIL'}  ${what}${right || !more ? '' : ` (${more})`}`); };

// ---------------------------------------------------------------- the made-up site

let clock = Date.parse('2026-12-30T12:00:00Z');
class Clock extends Date { constructor(...given) { super(...(given.length ? given : [clock])); } static now() { return clock; } }
const later = (minutes) => { clock += minutes * 60_000; };

const mark = (name, version) => [...`${name}${version}`].reduce((all, letter) => (all * 33 + letter.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, '0').repeat(4);
const code = (name, version) => `/_expo/static/js/web/${name}-${mark(name, version)}.js`;
const PICTURE = `/assets/assets/courts/hard.${mark('hard', 1)}.webp`;
/** Every file of one version: the first script names the second and the map, and the second names the share pictures. */
function publish(version, without = []) {
  const files = {
    '/': [`<html><link rel="preload" href="/fonts/icons.woff2" as="font"><div id="root"></div>version ${version}<script src="${code('entry', version)}"></script></html>`, 'text/html; charset=utf-8'],
    [code('entry', version)]: [`run ${version}, later "${code('webPagesLater', version)}" "${code('WebMap', version)}"`, 'application/javascript'],
    [code('webPagesLater', version)]: [`later pages ${version} "${code('pictures', version)}"`, 'application/javascript'],
    [code('WebMap', version)]: [`map ${version}`, 'application/javascript'],
    [code('pictures', version)]: [`share pictures ${version}`, 'application/javascript'],
    '/fonts/icons.woff2': [`icons ${version}`, 'font/woff2'], '/fonts/bold.woff2': [`bold ${version}`, 'font/woff2'], [PICTURE]: ['a court', 'image/webp'], '/terms': ['the terms', 'text/html'],
  };
  for (const name of without) delete files[name];
  site = { files, made: new Date(clock).toUTCString() };
}
let site = null;
let offline = false;
let asked = [];

// ---------------------------------------------------------------- the made-up browser

const pathOf = (what) => new URL(typeof what === 'string' ? what : what.url, HOME).pathname;
let stores = new Map();
let full = false;
const kept = (got) => new Response(got.body, { status: got.status, headers: got.headers });
const caches = {
  open: async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const files = stores.get(name);
    return {
      match: async (what) => { const got = files.get(pathOf(what)); return got && kept(got); },
      put: async (what, answer) => { if (full && name.startsWith('courtside-app-')) throw Object.assign(new Error('no room'), { name: 'QuotaExceededError' }); files.set(pathOf(what), { body: await answer.text(), status: answer.status, headers: [...answer.headers] }); },
      keys: async () => [...files.keys()].map((file) => ({ url: HOME + file })),
      delete: async (what) => files.delete(pathOf(what)),
    };
  },
  match: async (what) => { for (const files of stores.values()) if (files.has(pathOf(what))) return kept(files.get(pathOf(what))); return undefined; },
  keys: async () => [...stores.keys()],
  delete: async (name) => stores.delete(name),
};
/** What the browser itself still has of the site's files, apart from what is kept here. */
let own = new Map();
const fetchFromSite = async (what, how = {}) => {
  const file = pathOf(what);
  if (how.cache === 'only-if-cached') { if (own.has(file)) return new Response(own.get(file)); throw new TypeError('not in the cache'); }
  asked.push(file);
  if (offline) throw new TypeError('no connection');
  const [body, type] = site.files[file] ?? ['404', 'text/html'];
  return Object.defineProperty(new Response(body, { status: site.files[file] ? 200 : 404, headers: { 'content-type': type, 'last-modified': site.made } }), 'type', { value: 'basic' });
};

let windows = 1;
let removed = false;
/** Starts the program as the browser does: afresh each time, with only what was kept to go by. */
function start(source) {
  const heard = {};
  const self = { addEventListener: (name, answer) => { heard[name] = answer; }, location: new URL(`${HOME}/sw.js`), skipWaiting: () => {}, clients: { matchAll: async () => Array(windows).fill({}) }, registration: { unregister: async () => { removed = true; } } };
  new Function('self', 'caches', 'fetch', 'Date', source)(self, caches, fetchFromSite, Clock);
  return async (name, event = {}) => {
    let answer = null;
    const waits = [];
    heard[name]?.({ waitUntil: (work) => waits.push(work), respondWith: (given) => { answer = given; }, ...event });
    const got = await answer;
    for (let i = 0; i < waits.length; i++) await waits[i];
    return got;
  };
}
const PROGRAM = read('public/sw.js');
const PAGES = ['/', '/settings', '/user/*'];
/** An address opened: what shows, and what the site was asked for. Null: left to the browser. */
async function open(address, more = {}) {
  asked = [];
  const got = await start(PROGRAM)('fetch', { request: { method: 'GET', url: HOME + address, mode: 'navigate', destination: 'document', cache: 'default', ...more } });
  return got ? (await got.text()).match(/version (\d+)/)?.[1] ?? 'something else' : null;
}
async function file(address, more = {}) {
  asked = [];
  const got = await start(PROGRAM)('fetch', { request: { method: 'GET', url: new URL(address, HOME).href, mode: 'no-cors', destination: 'script', ...more } });
  return got ? got.text() : null;
}
const say = (words) => start(PROGRAM)('message', { data: words });
const cameUp = () => say({ say: 'up', pages: PAGES });
const look = async () => { asked = []; await say({ say: 'look' }); };
async function newer(version, since) { let said; await start(PROGRAM)('message', { data: { say: 'newer?', script: code('entry', version), since }, ports: [{ postMessage: (answer) => { said = answer; } }] }); return said; }
const versions = () => [...stores.keys()].filter((name) => name.startsWith('courtside-app-')).length;

// ---------------------------------------------------------------- the checks

console.log('A first visit, and coming back');
publish(1);
check('nothing is kept yet: the site is asked', await open('/') === '1' && asked.includes('/'));
await cameUp(); await look();
check('the whole version is kept, down to what its second file names', [...stores.values()].some((files) => files.has(code('pictures', 1)) && files.has('/fonts/icons.woff2')));
later(60);
check('the next opening asks the site for nothing', await open('/user/someone?ref=blick') === '1' && asked.length === 0, asked.join(' '));
check('nor do its files', await file(code('entry', 1)) === `run 1, later "${code('webPagesLater', 1)}" "${code('WebMap', 1)}"` && await file('/fonts/icons.woff2') === 'icons 1' && asked.length === 0);
await cameUp();
own.set(code('entry', 1), 'the browser’s own');
check('a code file the browser still has itself is that one', await file(code('entry', 1)) === 'the browser’s own' && asked.length === 0); own = new Map();
check('a font drawn later is asked for once', await file('/fonts/bold.woff2') === 'bold 1' && asked.length === 1 && await file('/fonts/bold.woff2') === 'bold 1' && asked.length === 0);
check('a built-in picture too', await file(PICTURE) === 'a court' && asked.length === 1 && await file(PICTURE) === 'a court' && asked.length === 0);

console.log('What is never touched');
check('a page beside the app comes from the site', await open('/terms') === 'something else' && asked.includes('/terms'));
check('so does an address the app does not know', await open('/wp-login') === 'something else' && asked.includes('/wp-login'));
for (const [what, more, address] of [['a file’s own address', {}, '/terms.html'], ['something sent', { method: 'POST' }, '/'], ['a page inside another page', { destination: 'iframe' }, '/']]) check(`${what} is left to the browser`, await open(address, more) === null);
for (const address of ['https://auth.courtsidebase.com/rest/v1/posts', '/sw.js', '/waitlist/og.png', '/look.js', '/.well-known/apple-app-site-association']) check(`${address} is left to the browser`, await file(address) === null);

console.log('A publish');
await open('/'); await cameUp(); later(60); publish(2);
check('the kept version opens first', await open('/') === '1' && asked.length === 0);
await cameUp(); const before = clock; later(1);
check('no newer one is said to be ready before it is', await newer(1, before) === false);
await look();
check('then it is', await newer(1, before) === true && await newer(2, before) === false);
check('the font of its own time comes with it, and the one drawn before', [...stores.values()].filter((files) => files.get('/fonts/icons.woff2')?.body === 'icons 2' && files.get('/fonts/bold.woff2')?.body === 'bold 2').length === 1);
windows = 2; later(60);
check('the next opening has it', await open('/settings') === '2' && asked.length === 0 && await file('/fonts/icons.woff2') === 'icons 2');
await cameUp(); publish(3); publish(4);
check('a page left open on the old one still finds its files', await file(code('WebMap', 1)) === 'map 1' && asked.length === 0);
windows = 1; await cameUp();
check('they go once no page is left on it', versions() === 1);
check('a reload has what was published a moment ago', await open('/', { cache: 'no-cache' }) === '4');
check('with its own fonts, not the kept ones', await file('/fonts/icons.woff2') === 'icons 4');
await cameUp(); await look(); later(60);
check('and it is kept for the next time', await open('/') === '4' && asked.length === 0);
await cameUp();

console.log('When something is wrong');
later(60); publish(5, [code('webPagesLater', 5)]); await look(); later(1);
check('a publish with a file missing is not taken', await open('/') === '4'); await cameUp();
later(1); publish(5); await look(); later(1);
check('and is once the file is there', await open('/') === '5'); await cameUp();
const live = site; site = { ...live, made: new Date(clock - 5 * 86_400_000).toUTCString(), files: { ...live.files, '/': [live.files['/'][0].replaceAll('version 5', 'version 0'), 'text/html'] } }; await look(); later(1);
check('an old page still handed out somewhere is not gone back to', await open('/') === '5'); await cameUp(); site = live;
offline = true; later(60);
check('no connection: it opens all the same', await open('/') === '5' && await open('/', { cache: 'no-cache' }) === '5'); await cameUp(); offline = false;
site = { ...site, files: { ...site.files, '/': ['<html>Welcome to the hotel. Room number?</html>', 'text/html'] } }; await look(); later(1);
check('a hotel’s sign-in page is not taken for the app', await open('/') === '5'); await cameUp();
later(1); publish(6); full = true; await look(); later(1);
check('a full device keeps what it has', await open('/') === '5' && versions() === 1); await cameUp(); full = false;
later(25 * 60); await look(); later(1);
check('and tries again another day', await open('/') === '6'); await cameUp();
later(60); await open('/'); later(1); publish(7);
check('a version that did not come up: the site is asked first', await open('/') === '7' && asked[0] === '/'); await cameUp(); await look(); later(1);
await open('/'); later(1); await open('/'); later(1);
check('twice over: the kept copy is thrown away', await open('/') === '7' && asked.includes('/') && versions() === 0); await cameUp(); await look(); later(1);
check('and kept anew once it does come up', await open('/') === '7' && asked.length === 0); await cameUp();
await open('/'); await open('/');
check('several tabs opened together are not a failure', await open('/') === '7' && asked.length === 0); await cameUp();
later(15 * 24 * 60); publish(8);
check('weeks away: the site is asked first', await open('/') === '8'); await cameUp(); await look();
const lost = [...stores.keys()].find((name) => name.startsWith('courtside-app-')); stores.get(lost).delete(code('webPagesLater', 8)); [...stores.keys()].filter((name) => name.startsWith('courtside-app-') && name !== lost).forEach((name) => stores.get(name).delete(code('webPagesLater', 8))); later(1);
check('a file gone from the device: the site, not half a version', await open('/') === '8' && asked.includes('/'));
const works = caches.open; caches.open = async () => { throw new Error('not allowed'); };
check('a browser that keeps nothing (a private window): the site', await open('/') === '8' && await file('/fonts/icons.woff2') === 'icons 8'); caches.open = works;

console.log('The way out');
await cameUp(); await look(); stores.set('courtside-court-maps', new Map());
await start(read('scripts/kept-copy-off.js'))('activate');
check('everything kept is gone, the program too, and nothing of anyone else’s', removed && [...stores.keys()].join() === 'courtside-court-maps', [...stores.keys()].join());

console.log('Addresses');
const names = fs.readdirSync(path.join(ROOT, 'app'), { recursive: true }).map((name) => `./${name.split(path.sep).join('/')}`).filter((name) => name.endsWith('.tsx') && !/\/[_+][^/]*$/.test(name));
const address = new Function('name', `return (${/const address = \(name: string\) => (`[^\n]*);/.exec(read('src/features/navigation/webPages.tsx'))[1]})`);
const pages = names.map(address);
const plain = fs.readdirSync(path.join(ROOT, 'public')).filter((name) => name.endsWith('.html') && name !== 'index.html').map((name) => `/${name.replace(/\.html$/, '')}`);
check(`none of the ${plain.length} plain pages has the address of one of the app’s ${pages.length}`, pages.length > 100 && plain.length > 3 && !plain.some((name) => pages.includes(name)), plain.filter((name) => pages.includes(name)).join(' '));

console.log(failures ? `\n${failures} failed` : '\nKept copy check passed');
process.exit(failures ? 1 : 0);
