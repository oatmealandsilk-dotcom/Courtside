#!/usr/bin/env node
/**
 * Pictures of the profile cards' art (Dec 15): every card, as an iPhone 16 Pro draws it (402 points wide, 3x), from a
 * demo web build, plus one picture of them all with their names, and a check that every word on every card reads.
 *
 *   node scripts/card-art-shots.mjs --dist <demo build> --art B --out <folder>
 *        [--courts clean,night | all]   which courts (default Clean and Night; all = every court)
 *        [--width 375]                  the phone's width in points (default 402, an iPhone 16 Pro; 375 is the
 *                                       narrowest iPhone the app runs on: SE, 13 mini)
 *        [--days 9]                     a sample player's last 30 days with this many played (the gallery's
 *                                       ?carddays); default: the demo player's own log, signed in as them (?as=you)
 *        [--surface indoor]             the demo player's court swapped (the longest line of how they play)
 *        [--text-scale 1.235]           an iPhone's larger Text Size, as the app's caps allow it (see TEXT_CAPS):
 *                                       xxLarge is 1.235, the Accessibility sizes 1.647 and up
 *        [--min 4.5]                    every word needs this contrast or more, large ones too
 *        [--sheet <file.png>]           the picture of them all (default: <out>.png beside the folder)
 *        [--title "..."]                the sheet's heading
 *        [--no-check]                   skip the words check
 *
 * The build is the demo website (no Supabase): build it with the project's usual demo settings (see
 * ~/Desktop/CourtSide-Card-Art-Dec15/how-to-render.md). This serves it on a free port, opens a headless Chrome of its
 * own (and closes only that one), loads ?cards=all&cardart=<art>&courts=<courts>&still=1 (src/features/cards), and
 * photographs each card's box: <out>/<court>-<n>-<card>.png, 1206 pixels wide. Light is Clean; the other courts go
 * by their Theme page names (courtside, night, melbourne, paris, london, new-york).
 *
 * The words check: each card is photographed a second time with its words hidden, and every line of words is
 * measured against the picture under it, pixel by pixel: the 5th-percentile contrast must be 4.5:1 or more for
 * small words, 3:1 for large ones (24 pt, or 18.66 pt bold), or --min for every word. A card that fails is listed;
 * the run then exits 1. Results also go to <out>/contrast.json.
 *
 * The stadium check (art B): a card's stadium is its "card-stadium" box; every word outside it is measured against
 * the stadium's own shape (a superellipse filling that box), and one nearer than TOUCH points fails the run. Base must
 * have none. Each card's stadium size, its nearest word and its screen reader's words go to <out>/stadium.json.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { inflateSync } from 'node:zlib';

const args = process.argv.slice(2);
const opt = (name, fallback = null) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback; };
const flag = (name) => args.includes(`--${name}`);
const DIST = opt('dist');
const ART = opt('art', 'today');
const OUT = opt('out');
const COURTS_ASKED = opt('courts', 'clean,night');
const CHECK = !flag('no-check');
const WIDTH = Number(opt('width', '402'));
const DAYS = opt('days');
const SURFACE = opt('surface');
const TEXT_SCALE = Number(opt('text-scale', '1'));
const MIN = Number(opt('min', '0'));
if (!DIST || !OUT || !fs.existsSync(path.join(DIST, 'index.html')) || !(WIDTH >= 320 && WIDTH <= 1000) || !(TEXT_SCALE >= 1 && TEXT_SCALE <= 4) || !(MIN >= 0) || (DAYS !== null && !/^\d{1,2}$/.test(DAYS))) {
  console.error('usage: node scripts/card-art-shots.mjs --dist <demo build with index.html> --art <B|today> --out <folder> [--courts clean,night|all] [--width 402] [--days 9] [--surface indoor] [--text-scale 1.235] [--min 4.5] [--sheet file.png] [--title "..."] [--no-check]');
  process.exit(2);
}
/** A word nearer the stadium than this (in points) is touching it. The card itself keeps 8 (art/B.tsx CLEAR). */
const TOUCH = 4;
/**
 * The most each of the card's words may grow with an iPhone's Text Size (theme/textScale: a Text naming no cap gets
 * DEFAULT, 1.3), told apart by size and weight, for --text-scale. A browser ignores the setting, so this plays it:
 * each word's size, line height and spacing times the smaller of the setting and its cap, as iOS does.
 */
const TEXT_CAPS = [
  [17, 600, 1.3, 'Tennis profile (DEFAULT)'], [44, 700, 1.3, 'the rating'], [11, 600, 1.3, 'its system'],
  [13, 400, 1.3, 'how they play (DEFAULT)'], [20, 600, 1.25, 'the numbers'], [16, 600, 1.25, 'a number as a word'],
  [12, 500, 1.25, "a number's unit (its number's cap)"], [12, 400, 1.3, 'the labels under the numbers'],
  [10, 700, 1.3, 'the WELCOME ribbon (DEFAULT)'], [10, 600, 1.25, 'the head row stamps (TITLE)'], [9, 600, 1.25, "the Welcome card's JOINED and month (TITLE)"],
];
const SHEET = path.resolve(opt('sheet', `${path.resolve(OUT)}.png`));
fs.mkdirSync(OUT, { recursive: true });

// The courts, as the app names them (ThemeProvider themeList), and the names their pictures go by.
const COURTS = [
  ['clean', 'light', 'Clean (light)'], ['default', 'courtside', 'CourtSide'], ['night', 'night', 'Night'], ['ao', 'melbourne', 'Melbourne'],
  ['roland-garros', 'paris', 'Paris'], ['wimbledon', 'london', 'London'], ['us-open', 'new-york', 'New York'],
];
const squash = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
const courts = COURTS_ASKED.trim().toLowerCase() === 'all' ? COURTS : COURTS_ASKED.split(',').map((w) => COURTS.find((c) => c.some((n) => squash(n) === squash(w)) || (squash(w) === 'clean' && c[0] === 'clean'))).filter(Boolean);
if (!courts.length) { console.error(`No court in "${COURTS_ASKED}"`); process.exit(2); }
const TIERS = [['base', 'Base', 'Everyone starts here'], ['pastel', 'Pastel', 'Play 4 days in a month'], ['full', 'Full colour', 'Play 8 days in a month'], ['foil', 'Foil', 'Play 16 days in a month'],
  ['welcome', 'Welcome to CourtSide', 'Finish the tutorial'], ['streak', 'Streak', 'Keep a 30-day streak'], ['platinum', 'Platinum', 'Play 20 days in a month']];

// ---------------------------------------------------------------- serve the build (a page's address falls back to index.html)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.mp4': 'video/mp4' };
const root = path.resolve(DIST);
const server = http.createServer((req, res) => {
  let file = path.join(root, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!file.startsWith(root)) file = path.join(root, 'index.html');
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { if (path.extname(file)) { res.writeHead(404).end(); return; } file = path.join(root, 'index.html'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- a headless Chrome of its own
const W = WIDTH, H = 874, DPR = 3;
const BIN = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-art-shots-'));
const chrome = spawn(BIN, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
  '--disable-background-networking', '--disable-component-update', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files', '--password-store=basic', '--use-mock-keychain',
  `--window-size=${W},${H}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let ended = false;
const end = (code) => {
  if (!ended) {
    ended = true;
    try { process.kill(chrome.pid, 'SIGKILL'); } catch { /* gone already */ }
    server.closeAllConnections?.(); server.close();
    for (let i = 0; i < 5; i += 1) { try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { /* still letting go */ } }
  }
  process.exit(code);
};
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((s) => process.on(s, () => end(130)));
const guard = setTimeout(() => { console.error('Took over 4 minutes: stopped.'); end(1); }, 240000);

let seq = 0; const waiting = new Map(); const listeners = []; let buf = Buffer.alloc(0);
chrome.stdio[4].on('data', (d) => {
  buf = Buffer.concat([buf, d]); let i;
  while ((i = buf.indexOf(0)) >= 0) {
    const m = JSON.parse(buf.subarray(0, i).toString()); buf = buf.subarray(i + 1);
    if (m.id && waiting.has(m.id)) { const { ok, no } = waiting.get(m.id); waiting.delete(m.id); if (m.error) no(new Error(m.error.message)); else ok(m.result); } else listeners.forEach((fn) => fn(m));
  }
});
chrome.stdio[3].on('error', () => {});
chrome.on('exit', () => { if (!ended) { console.error('Chrome closed by itself.'); end(1); } });
const raw = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); chrome.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`); });
const { targetInfos } = await raw('Target.getTargets');
const { sessionId } = await raw('Target.attachToTarget', { targetId: targetInfos.find((t) => t.type === 'page').targetId, flatten: true });
const send = (method, params) => raw(method, params, sessionId);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const problems = [];
listeners.push((m) => {
  if (m.method === 'Runtime.exceptionThrown') problems.push(`page error: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300)}`);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    const text = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    if (!/EXPO_PUBLIC_SUPABASE_URL|supabase\] /i.test(text)) problems.push(`console error: ${text.slice(0, 300)}`);
  }
});
for (const domain of ['Page', 'Runtime', 'Network']) await send(`${domain}.enable`);
await send('Network.setBlockedURLs', { urls: ['*supabase.co*', '*supabase.in*', '*courtsidebase.com*'] });
const metrics = (width, height, scale) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: width < 700 });
await metrics(W, H, DPR);

// ---------------------------------------------------------------- the gallery
const ids = courts.map((c) => c[0]).join(',');
// Signed in as the demo player (?as=you), so their own whole log is what the cards count (cardDays.ts).
const extra = `${DAYS !== null ? `&carddays=${DAYS}` : ''}${SURFACE ? `&surface=${encodeURIComponent(SURFACE)}` : ''}`;
await send('Page.navigate', { url: `${origin}/?cards=all&cardart=${encodeURIComponent(ART)}&courts=${encodeURIComponent(ids)}&still=1&as=you${extra}` });
const t0 = Date.now();
while (!(await run('!!document.querySelector(\'[data-testid="card-gallery-ready"]\')').catch(() => false))) {
  if (Date.now() - t0 > 60000) { console.error('The gallery never showed (is this a demo build of a branch with src/features/cards?).'); end(1); }
  await wait(250);
}
await run('document.fonts ? document.fonts.ready.then(() => true) : true');
await wait(1200);
// The page as wide as the phone before the first picture: the demo app under the gallery can still be moving for a
// moment after it starts, which widens the page (and every card with it) by a few points.
for (const t = Date.now(); Date.now() - t < 6000;) {
  if (await run('document.documentElement.scrollWidth <= window.innerWidth')) break;
  await wait(100);
}
const artShown = await run('(document.body.innerText.match(/^(Today|[A-Z]):.*$/m) || [""])[0]');
console.log(`art: ${ART}${artShown ? ` (the page says "${artShown.split('.')[0]}")` : ''}`);
const daysShown = await run('(document.querySelector(\'[data-testid="card-gallery-days"]\') || {}).innerText || ""');
if (CHECK) {
  // The words check finds words cut short ("…") by their own width past their box's: make sure this browser shows it,
  // for words a tenth of a point too wide, and not for words that just fit.
  const sees = await run(`(() => {
    const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:600 11.25px sans-serif;letter-spacing:1px';
    d.textContent = 'OCT 2025'; document.body.appendChild(d);
    const r = document.createRange(); r.selectNodeContents(d);
    const whole = (() => { d.style.width = 'auto'; d.style.display = 'inline-block'; return r.getBoundingClientRect().width; })();
    d.style.display = 'block';
    const at = (w) => { d.style.width = w + 'px'; return r.getBoundingClientRect().width > d.getBoundingClientRect().width + 0.02; };
    const sees = at(whole - 0.1) && at(24) && !at(whole + 0.05);
    d.remove(); return sees;
  })()`);
  if (!sees) { console.error('This browser hides how wide cut-short words are: the words check could not see them.'); end(1); }
}
console.log(`days: ${daysShown || '(the page does not say)'}; ${W} points wide${SURFACE ? `; court: ${SURFACE}` : ''}${TEXT_SCALE > 1 ? `; text size x${TEXT_SCALE} within the caps` : ''}`);
if (TEXT_SCALE > 1) {
  const grown = await run(`(() => {
    const caps = ${JSON.stringify(TEXT_CAPS.map(([size, weight, cap]) => [size, weight, cap]))};
    const capOf = (size, weight) => (caps.find(([s, w]) => Math.abs(s - size) < 0.6 && Math.abs(w - weight) < 60) || [0, 0, 1.3])[2];
    const todo = [];
    for (const host of document.querySelectorAll('[data-testid^="cardshot-"]')) {
      for (const el of host.querySelectorAll('*')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
        const cs = getComputedStyle(el);
        if (/ionicons/i.test(cs.fontFamily)) continue;
        const size = parseFloat(cs.fontSize); const k = Math.min(${TEXT_SCALE}, capOf(size, parseInt(cs.fontWeight, 10) || 400));
        todo.push([el, size * k, cs.lineHeight === 'normal' ? null : parseFloat(cs.lineHeight) * k, cs.letterSpacing === 'normal' ? null : parseFloat(cs.letterSpacing) * k]);
      }
    }
    for (const [el, size, lh, ls] of todo) { el.style.fontSize = size + 'px'; if (lh !== null) el.style.lineHeight = lh + 'px'; if (ls !== null) el.style.letterSpacing = ls + 'px'; }
    return todo.length;
  })()`);
  console.log(`  ${grown} lines of words grown`);
  // The cards measure their words again and place their stadiums to suit (CollectibleCard, art/B.tsx).
  await wait(1500);
  // A line of the stadium's own words (the Welcome card's coin) is one of the app's one-line words (textScale
  // oneLine): too wide for its place, a phone shrinks it to fit, down to 3/4. A browser cuts it with "…" instead.
  const fitted = await run(`(() => {
    let n = 0;
    for (const el of document.querySelectorAll('[data-testid="card-stadium"] *')) {
      if (![...el.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) || el.closest('[aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el); const size = parseFloat(cs.fontSize); const spacing = cs.letterSpacing === 'normal' ? null : parseFloat(cs.letterSpacing);
      const words = () => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect().width; };
      // Its place: the box it is held to while too wide for it. A phone shrinks the words until they fit inside it
      // (not a hair over, or the browser cuts them), never below 3/4 of their size.
      const room = el.getBoundingClientRect().width;
      let k = 1;
      for (let i = 0; i < 8 && k > 0.75 && words() > room; i += 1) {
        k = Math.max(0.75, k * (room / words()) * 0.998);
        el.style.fontSize = size * k + 'px';
        if (spacing !== null) el.style.letterSpacing = spacing * k + 'px';
      }
      if (k < 1) n += 1;
    }
    return n;
  })()`);
  if (fitted) console.log(`  ${fitted} line${fitted === 1 ? '' : 's'} of the stadiums' own words shrunk to fit, as a phone does`);
  await wait(600);
}

const box = (testId) => run(`(() => { const el = document.querySelector('[data-testid="${testId}"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
const shoot = async (r) => Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } })).data, 'base64');

// Every line of words on a card: where it is (in the card's own points), its colour, size and weight.
const wordsIn = (testId) => run(`(() => {
  const host = document.querySelector('[data-testid="${testId}"]'); const card = host.getBoundingClientRect(); const out = [];
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const text = t.data.replace(/\\s+/g, ' ').trim(); if (!text) continue; const el = t.parentElement; const cs = getComputedStyle(el);
    // Hidden from everyone (a card's unseen copy of a line, read only for its size): not words anyone sees.
    if (/ionicons/i.test(cs.fontFamily) || cs.visibility !== 'visible' || el.closest('[aria-hidden="true"]')) continue;
    let op = 1; for (let p = el; p && p !== host; p = p.parentElement) op *= parseFloat(getComputedStyle(p).opacity);
    const inStadium = !!el.closest('[data-testid="card-stadium"]');
    const c = cs.color.match(/[\\d.]+/g).map(Number);
    // The words themselves: a space at either end would reach into what sits beside them (a swatch, a divider).
    const range = document.createRange();
    range.setStart(t, t.data.length - t.data.trimStart().length); range.setEnd(t, t.data.trimEnd().length);
    for (const q of range.getClientRects()) {
      if (q.width < 2 || q.height < 2) continue;
      out.push({ text, x: q.left - card.left, y: q.top - card.top, w: q.width, h: q.height, rgb: c.slice(0, 3), a: (c[3] ?? 1) * op, size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || 400, inStadium });
    }
  }
  return out;
})()`);
// The stadium's box on a card (art B), with what it says to a screen reader; null for none.
const stadiumIn = (testId) => run(`(() => {
  const host = document.querySelector('[data-testid="${testId}"]'); const card = host.getBoundingClientRect();
  const el = host.querySelector('[data-testid="card-stadium"]'); if (!el) return null; const r = el.getBoundingClientRect();
  return { x: r.left - card.left, y: r.top - card.top, w: r.width, h: r.height, role: el.getAttribute('role'), label: el.getAttribute('aria-label') };
})()`);
/** Whether a box grown by `e` meets the stadium's shape (|x/a|^3 + |y/b|^3 <= 1 in its box): its point nearest the middle decides. */
const meets = (r, st, e) => {
  const cx = st.x + st.w / 2; const cy = st.y + st.h / 2;
  const x = Math.min(Math.max(cx, r.x - e), r.x + r.w + e) - cx; const y = Math.min(Math.max(cy, r.y - e), r.y + r.h + e) - cy;
  return Math.abs(x / (st.w / 2)) ** 3 + Math.abs(y / (st.h / 2)) ** 3 <= 1;
};
/** How far a line of words is from the stadium, in points (0: on it). */
const gapTo = (r, st) => {
  if (meets(r, st, 0)) return 0;
  let lo = 0; let hi = 80;
  for (let i = 0; i < 24; i += 1) { const mid = (lo + hi) / 2; if (meets(r, st, mid)) hi = mid; else lo = mid; }
  return lo;
};

const hideWords = (on) => run(`(() => { let s = document.getElementById('cards-hide-words'); if (${on}) { if (!s) { s = document.createElement('style'); s.id = 'cards-hide-words'; s.textContent = '[data-testid^="cardshot-"] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }'; document.head.appendChild(s); } } else if (s) s.remove(); return true; })()`);

// ---------------------------------------------------------------- a small PNG reader (Chrome's own pictures)
function readPng(b) {
  let p = 8; let w = 0; let h = 0; let ch = 4; const parts = [];
  while (p < b.length) { const n = b.readUInt32BE(p); const type = b.toString('latin1', p + 4, p + 8); const d = b.subarray(p + 8, p + 8 + n); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; } else if (type === 'IDAT') parts.push(d); p += 12 + n; }
  const data = inflateSync(Buffer.concat(parts)); const stride = w * ch; const px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y += 1) {
    const f = data[y * (stride + 1)]; const at = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x += 1) {
      const a = x >= ch ? px[y * stride + x - ch] : 0; const u = y ? px[(y - 1) * stride + x] : 0; const c = x >= ch && y ? px[(y - 1) * stride + x - ch] : 0; let v = data[at + x];
      if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const q = a + u - c; const pa = Math.abs(q - a); const pb = Math.abs(q - u); const pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      px[y * stride + x] = v & 255;
    }
  }
  return { w, h, ch, px };
}
const lin = (v) => { const u = v / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** A line of words against the picture under it (the words hidden): the 5th-percentile and the lowest contrast. */
function contrastOf(word, bg) {
  const s = DPR; const x0 = Math.max(0, Math.floor(word.x * s)); const y0 = Math.max(0, Math.floor(word.y * s));
  const x1 = Math.min(bg.w, Math.ceil((word.x + word.w) * s)); const y1 = Math.min(bg.h, Math.ceil((word.y + word.h) * s));
  const n = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  if (!n) return null;
  const found = new Float64Array(n); let k = 0;
  const [tr, tg, tb] = word.rgb; const a = word.a;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * bg.w + x) * bg.ch; const r = bg.px[i]; const g = bg.px[i + 1]; const b = bg.px[i + 2];
      // The words as they land on this pixel (their own see-through blended over it).
      found[k] = ratio(lum(tr * a + r * (1 - a), tg * a + g * (1 - a), tb * a + b * (1 - a)), lum(r, g, b));
      k += 1;
    }
  }
  found.sort();
  return { p5: found[Math.floor(n * 0.05)], min: found[0] };
}

// ---------------------------------------------------------------- every card
const shots = []; const report = []; const fails = []; const stadiums = []; const touching = [];
for (const [court, name, label] of courts) {
  for (const [n, [tier, tierName]] of TIERS.entries()) {
    const testId = `cardshot-${court}-${tier}`;
    const r = await box(testId);
    if (!r) { problems.push(`no card ${testId} on the page`); continue; }
    await wait(150);
    const at = await box(testId);
    const png = await shoot(at);
    const file = path.join(OUT, `${name}-${n + 1}-${tier}.png`);
    fs.writeFileSync(file, png);
    shots.push({ court, name, label, tier, tierName, file });
    if (CHECK) {
      const words = await wordsIn(testId);
      const st = await stadiumIn(testId);
      // Words cut short ("…"): their own width past their box's (a one-line box clips them).
      // A one-line box that cuts its words with "…" does so the moment they are a hair too wide (a 64th of a point).
      const cut = await run(`[...document.querySelectorAll('[data-testid="${testId}"] *')].filter((el) => {
        if (![...el.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) || el.closest('[aria-hidden="true"]')) return false;
        const cs = getComputedStyle(el); const clips = cs.textOverflow === 'ellipsis' && cs.overflow !== 'visible';
        const range = document.createRange(); range.selectNodeContents(el);
        return range.getBoundingClientRect().width > el.getBoundingClientRect().width + (clips ? 0.02 : 0.5);
      }).map((el) => [el.textContent.trim(), !!el.closest('[data-testid="card-stadium"]')])`);
      for (const [text, inStadium] of cut) (inStadium ? touching : problems).push(`${name} ${tier}: "${text}" cut short`);
      if (tier === 'base' ? st : !st && ART === 'B') touching.push(`${name} ${tier}: ${st ? 'a stadium on Base' : 'no stadium'}`);
      if (st) {
        let nearest = null;
        // Words of the picture's own (the Welcome card's coin) must sit inside the field, clear of the stands: their
        // capitals (the middle three fifths of the line) inside the field's wall (art/B.tsx STANDS).
        const k = st.w / 108; const fa = (54 - 9.9) * k; const fb = (33 - 9.9) * k;
        const mx = st.x + st.w / 2; const my = st.y + st.h / 2;
        for (const word of words.filter((x) => x.inStadium)) {
          const top = word.y + word.h * 0.2; const foot = word.y + word.h * 0.8;
          const corners = [[word.x, top], [word.x + word.w, top], [word.x, foot], [word.x + word.w, foot]];
          if (corners.some(([x, y]) => Math.abs((x - mx) / fa) ** 3 + Math.abs((y - my) / fb) ** 3 > 1)) touching.push(`${name} ${tier}: "${word.text}" runs over the stands`);
        }
        for (const word of words) {
          if (word.inStadium) continue;
          const gap = gapTo(word, st);
          if (!nearest || gap < nearest.gap) nearest = { gap: +gap.toFixed(1), text: word.text };
        }
        const row = { court: name, card: tier, width: W, size: +(st.w / 108).toFixed(2), box: { x: +st.x.toFixed(1), y: +st.y.toFixed(1), w: +st.w.toFixed(1), h: +st.h.toFixed(1) }, nearest, role: st.role, label: st.label };
        stadiums.push(row);
        if (nearest && nearest.gap < TOUCH) touching.push(`${name} ${tier}: "${nearest.text}" ${nearest.gap} pt from the stadium`);
        if (st.role !== 'img' || !st.label) touching.push(`${name} ${tier}: the stadium has no picture label`);
      }
      await hideWords(true); await wait(120);
      const bg = readPng(await shoot(await box(testId)));
      await hideWords(false); await wait(60);
      for (const word of words) {
        const c = contrastOf(word, bg); if (!c) continue;
        const large = word.size >= 24 || (word.size >= 18.66 && word.weight >= 700);
        const need = Math.max(large ? 3 : 4.5, MIN);
        const row = { court: name, card: tier, text: word.text, size: word.size, weight: word.weight, need, p5: +c.p5.toFixed(2), min: +c.min.toFixed(2), ok: c.p5 >= need };
        report.push(row);
        if (!row.ok) fails.push(row);
      }
    }
  }
}
console.log(`${shots.length} cards → ${path.resolve(OUT)}`);
if (CHECK) {
  fs.writeFileSync(path.join(OUT, 'contrast.json'), JSON.stringify(report, null, 1));
  const worst = new Map();
  for (const row of report) { const k = `${row.court} ${row.card}`; const s = row.p5 / row.need; if (!worst.has(k) || s < worst.get(k).s) worst.set(k, { s, row }); }
  for (const [k, { row }] of worst) console.log(`  ${row.ok ? 'ok  ' : 'FAIL'} ${k.padEnd(22)} lowest: "${row.text}" ${row.p5}:1 (needs ${row.need}:1, ${row.size}pt ${row.weight})`);
  if (fails.length) console.log(`${fails.length} line${fails.length === 1 ? '' : 's'} of words below their contrast (contrast.json has every line).`);
  fs.writeFileSync(path.join(OUT, 'stadium.json'), JSON.stringify(stadiums, null, 1));
  for (const row of stadiums) console.log(`  stadium ${`${row.court} ${row.card}`.padEnd(22)} size ${row.size.toFixed(2)}, nearest word ${row.nearest ? `"${row.nearest.text}" ${row.nearest.gap} pt` : 'none'}; says "${row.label}"`);
  if (touching.length) { console.log(`${touching.length} stadium problem${touching.length === 1 ? '' : 's'}:`); touching.forEach((t) => console.log(`  ${t}`)); }
}

// ---------------------------------------------------------------- the picture of them all, with their names
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const title = opt('title', `Profile cards: ${ART === 'today' ? "today's art" : `art ${ART}`}`);
const cols = courts.map(([court, name, label]) => `<section><h2>${esc(label)}</h2>${shots.filter((s) => s.court === court).map((s) => `<figure><figcaption><b>${esc(s.tierName)}</b><span>${esc(TIERS.find((t) => t[0] === s.tier)[2])}</span></figcaption><img src="${new URL(`file://${path.resolve(s.file)}`).href}"></figure>`).join('')}</section>`).join('');
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
  * { box-sizing: border-box; margin: 0; }
  body { background: #ECEAE4; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif; color: #22241F; padding: 28px 28px 36px; width: max-content; }
  h1 { font-size: 26px; font-weight: 600; letter-spacing: -0.4px; } p { font-size: 14px; color: #5D584C; margin: 4px 0 18px; }
  main { display: flex; gap: 24px; align-items: flex-start; } section { width: ${W}px; } h2 { font-size: 17px; font-weight: 600; margin: 0 0 6px; }
  figure { margin: 0 0 10px; } figcaption { display: flex; justify-content: space-between; font-size: 13px; padding: 6px 2px 5px; } figcaption span { color: #5D584C; }
  img { width: ${W}px; display: block; border-radius: 6px; box-shadow: 0 0 0 1px rgba(0,0,0,0.08); }
</style></head><body><h1>${esc(title)}</h1><p>Every card at an iPhone's width (${W} pt). The same words on every card; only the picture changes.</p><main>${cols}</main></body></html>`;
const page = path.join(profile, 'sheet.html');
fs.writeFileSync(page, html);
// A desktop-sized window for the sheet (a phone's would scale its words up and leave a gap at the foot).
const SHEET_SCALE = Number(opt('sheet-scale', '2'));
await metrics(1400, 1000, SHEET_SCALE);
await send('Page.navigate', { url: `file://${page}` });
await wait(600);
await run('Promise.all([...document.images].map((i) => i.decode().catch(() => null))).then(() => true)');
const size = await run('(() => { const r = document.body.getBoundingClientRect(); return { w: Math.ceil(r.width), h: Math.ceil(r.height) }; })()');
await metrics(size.w, size.h, SHEET_SCALE);
await wait(400);
const sheet = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 }, captureBeyondViewport: true });
fs.writeFileSync(SHEET, Buffer.from(sheet.data, 'base64'));
console.log(`sheet → ${SHEET} (${size.w * SHEET_SCALE} x ${size.h * SHEET_SCALE})`);

clearTimeout(guard);
if (problems.length) { console.log(`page problems (${problems.length}):`); problems.slice(0, 12).forEach((p) => console.log(`  ${p}`)); }
end(problems.some((p) => p.startsWith('page error') || p.startsWith('no card')) || fails.length || touching.length ? 1 : 0);
