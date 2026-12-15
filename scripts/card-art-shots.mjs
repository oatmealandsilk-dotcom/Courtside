#!/usr/bin/env node
/**
 * Pictures of the profile cards' art (Dec 15): every card, as an iPhone 16 Pro draws it (402 points wide, 3x), from a
 * demo web build, plus one picture of them all with their names, and a check that every word on every card reads.
 *
 *   node scripts/card-art-shots.mjs --dist <demo build> --art today --out <folder>
 *        [--courts clean,night | all]   which courts (default Clean and Night; all = every court)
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
 * small words, 3:1 for large ones (24 pt, or 18.66 pt bold). A card that fails is listed; the run then exits 1.
 * Results also go to <out>/contrast.json.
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
if (!DIST || !OUT || !fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('usage: node scripts/card-art-shots.mjs --dist <demo build with index.html> --art <today|A|B|C|D> --out <folder> [--courts clean,night|all] [--sheet file.png] [--title "..."] [--no-check]');
  process.exit(2);
}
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
const W = 402, H = 874, DPR = 3;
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
await send('Page.navigate', { url: `${origin}/?cards=all&cardart=${encodeURIComponent(ART)}&courts=${encodeURIComponent(ids)}&still=1` });
const t0 = Date.now();
while (!(await run('!!document.querySelector(\'[data-testid="card-gallery-ready"]\')').catch(() => false))) {
  if (Date.now() - t0 > 60000) { console.error('The gallery never showed (is this a demo build of a branch with src/features/cards?).'); end(1); }
  await wait(250);
}
await run('document.fonts ? document.fonts.ready.then(() => true) : true');
await wait(1200);
const artShown = await run('(document.body.innerText.match(/^(Today|[A-D]):.*$/m) || [""])[0]');
console.log(`art: ${ART}${artShown ? ` (the page says "${artShown.split('.')[0]}")` : ''}`);

const box = (testId) => run(`(() => { const el = document.querySelector('[data-testid="${testId}"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
const shoot = async (r) => Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } })).data, 'base64');

// Every line of words on a card: where it is (in the card's own points), its colour, size and weight.
const wordsIn = (testId) => run(`(() => {
  const host = document.querySelector('[data-testid="${testId}"]'); const card = host.getBoundingClientRect(); const out = [];
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const text = t.data.replace(/\\s+/g, ' ').trim(); if (!text) continue; const el = t.parentElement; const cs = getComputedStyle(el);
    if (/ionicons/i.test(cs.fontFamily) || cs.visibility !== 'visible') continue;
    let op = 1; for (let p = el; p && p !== host; p = p.parentElement) op *= parseFloat(getComputedStyle(p).opacity);
    const c = cs.color.match(/[\\d.]+/g).map(Number);
    // The words themselves: a space at either end would reach into what sits beside them (a swatch, a divider).
    const range = document.createRange();
    range.setStart(t, t.data.length - t.data.trimStart().length); range.setEnd(t, t.data.trimEnd().length);
    for (const q of range.getClientRects()) {
      if (q.width < 2 || q.height < 2) continue;
      out.push({ text, x: q.left - card.left, y: q.top - card.top, w: q.width, h: q.height, rgb: c.slice(0, 3), a: (c[3] ?? 1) * op, size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || 400 });
    }
  }
  return out;
})()`);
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
const shots = []; const report = []; const fails = [];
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
      await hideWords(true); await wait(120);
      const bg = readPng(await shoot(await box(testId)));
      await hideWords(false); await wait(60);
      for (const word of words) {
        const c = contrastOf(word, bg); if (!c) continue;
        const large = word.size >= 24 || (word.size >= 18.66 && word.weight >= 700);
        const need = large ? 3 : 4.5;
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
}

// ---------------------------------------------------------------- the picture of them all, with their names
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const title = opt('title', `Profile cards: ${ART === 'today' ? "today's art" : `direction ${ART}`}`);
const cols = courts.map(([court, name, label]) => `<section><h2>${esc(label)}</h2>${shots.filter((s) => s.court === court).map((s) => `<figure><figcaption><b>${esc(s.tierName)}</b><span>${esc(TIERS.find((t) => t[0] === s.tier)[2])}</span></figcaption><img src="${new URL(`file://${path.resolve(s.file)}`).href}"></figure>`).join('')}</section>`).join('');
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
  * { box-sizing: border-box; margin: 0; }
  body { background: #ECEAE4; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif; color: #22241F; padding: 28px 28px 36px; width: max-content; }
  h1 { font-size: 26px; font-weight: 600; letter-spacing: -0.4px; } p { font-size: 14px; color: #5D584C; margin: 4px 0 18px; }
  main { display: flex; gap: 24px; align-items: flex-start; } section { width: 402px; } h2 { font-size: 17px; font-weight: 600; margin: 0 0 6px; }
  figure { margin: 0 0 10px; } figcaption { display: flex; justify-content: space-between; font-size: 13px; padding: 6px 2px 5px; } figcaption span { color: #5D584C; }
  img { width: 402px; display: block; border-radius: 6px; box-shadow: 0 0 0 1px rgba(0,0,0,0.08); }
</style></head><body><h1>${esc(title)}</h1><p>Every card at an iPhone's width (402 pt). The same words on every card; only the picture changes.</p><main>${cols}</main></body></html>`;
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
end(problems.some((p) => p.startsWith('page error') || p.startsWith('no card')) || fails.length ? 1 : 0);
