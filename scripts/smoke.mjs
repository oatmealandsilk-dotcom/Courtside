#!/usr/bin/env node
/**
 * The auto-tester ("smoke test"): opens the web app the way a person would and
 * clicks through the main screens, so a change that breaks one shows up as a
 * red cross instead of on the live site.
 *
 *   npm run smoke                       build the web app, then test it
 *   npm run smoke -- --dist dist        test a build that already exists
 *   npm run smoke -- --serve            build and serve it, no test (to look around)
 *   npm run smoke -- --headed           watch the browser while it runs
 *   npm run smoke -- --out shots        put the screenshots in shots/ (only the
 *                                       tester's own NN-step.png files there are
 *                                       ever replaced; nothing else is deleted)
 *
 * What it does:
 *   1. Builds the web app in demo mode: no Supabase settings, so the app runs
 *      on its built-in sample data and never talks to the live database. Any
 *      request to Supabase is blocked as well, and fails the run. Each run
 *      builds into a fresh folder of its own (removed when it ends), so runs
 *      in several worktrees at once never trip over each other.
 *   2. Serves the build on a free port on this machine.
 *   3. Drives headless Chrome at a phone's width (390px) through sign-in, every
 *      tab and the main pages, over Chrome's own debugging connection (no
 *      extra packages).
 *   4. Fails on an uncaught error, a console error that is not on the known-
 *      harmless list, a blank screen, or a screen missing what it should show.
 *   5. Saves a screenshot of every step (smoke-screenshots/ by default) and
 *      prints a one-line summary.
 *
 * Exit code 0 is a pass, 1 a failure, 2 a problem with the tester itself
 * (no Chrome, the build failed).
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Which look the website's Activities ships with (ACTIVITIES_LOOK_WEB in src/features/activity/feedLooks/activitiesLook.ts;
// this tester drives the website): the gallery step runs for 'gallery' and 'gallery-rollup', the friends-played step for
// 'gallery-rollup' only, neither for 'now'. A line it cannot read stops the run rather than quietly skipping steps.
const ACTIVITIES_LOOK = /ACTIVITIES_LOOK_WEB: ActivitiesLook = '([\w-]+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/activity/feedLooks/activitiesLook.ts'), 'utf8'))?.[1];
if (!['now', 'gallery', 'gallery-rollup'].includes(ACTIVITIES_LOOK)) {
  console.error(`smoke: cannot read ACTIVITIES_LOOK_WEB in src/features/activity/feedLooks/activitiesLook.ts (got ${ACTIVITIES_LOOK})`);
  process.exit(2);
}
const ACTIVITIES_GALLERY = ACTIVITIES_LOOK === 'gallery' || ACTIVITIES_LOOK === 'gallery-rollup';
// Which Feed the website ships with (WEB_NEW_FEED in src/features/feed/webNewFeed.ts; Dec 6, owner: "Website should look
// like new feed"): 'on', the Feed is the iPhone's Discover with Activities in front ("Activities | Posts | Discussions",
// the gallery's cards, "Your groups" at the top of Posts); 'today', For you's pages with the groups in its top row.
const WEB_FEED = /WEB_NEW_FEED: 'today' \| 'on' = '(\w+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/feed/webNewFeed.ts'), 'utf8'))?.[1];
if (!['today', 'on'].includes(WEB_FEED)) {
  console.error(`smoke: cannot read WEB_NEW_FEED in src/features/feed/webNewFeed.ts (got ${WEB_FEED})`);
  process.exit(2);
}
const NEW_FEED = WEB_FEED === 'on';
// Where the website keeps Discussions (WEB_COMMUNITY_DISCUSSIONS in src/features/feed/webNewFeed.ts; Dec 14, owner, asked
// "On the website, take Discussions out of Community?": Yes): 'off', under the Feed alone, and Community is one page, the
// map's, with no row over it; 'today', in Community as well ("Find Players | Discussions"), as it is with the old Feed.
const COMMUNITY_THREADS = /WEB_COMMUNITY_DISCUSSIONS = '(\w+)' as 'today' \| 'off'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/feed/webNewFeed.ts'), 'utf8'))?.[1];
if (!['today', 'off'].includes(COMMUNITY_THREADS)) {
  console.error(`smoke: cannot read WEB_COMMUNITY_DISCUSSIONS in src/features/feed/webNewFeed.ts (got ${COMMUNITY_THREADS})`);
  process.exit(2);
}
const ONE_COMMUNITY = NEW_FEED && COMMUNITY_THREADS === 'off';
// Whether the website's Community has the iPhone's order under its map (WEB_COMMUNITY_ORDER in
// src/features/community/communityMapLook.ts; Dec 17, owner: "when you scroll from under the map, you should see a couple
// pictures and then the leaderboard and then etc., which is the exact same as a phone"): 'iphone', Open hits is a row
// among the friends' activity showing two hits, the rest behind "See all N open hits", with no "Schedule a hit" box (a
// hit is scheduled from a court, as on the iPhone), and the city board a row further down; 'off', as before.
const COMMUNITY_ORDER = /WEB_COMMUNITY_ORDER = '(\w+)' as WebCommunityOrder/.exec(fs.readFileSync(path.join(ROOT, 'src/features/community/communityMapLook.ts'), 'utf8'))?.[1];
if (!['iphone', 'off'].includes(COMMUNITY_ORDER)) {
  console.error(`smoke: cannot read WEB_COMMUNITY_ORDER in src/features/community/communityMapLook.ts (got ${COMMUNITY_ORDER})`);
  process.exit(2);
}
const PHONE_COMMUNITY = COMMUNITY_ORDER === 'iphone';
/** Community on its map page, signed in: its search box (one page, nothing over it), or "Find Players" in its row. */
const ON_COMMUNITY = ONE_COMMUNITY ? { label: 'Search players, courts or places' } : { text: 'Find Players' };
// Several photos on a session's post too, with "Add more photos" from the first one on (SEVERAL_PHOTOS_EVERYWHERE in
// src/features/compose/carousel.ts; Dec 14): the step that makes such a post runs only while it is on.
const SEVERAL_PHOTOS = /SEVERAL_PHOTOS_EVERYWHERE: boolean = (true|false)/.exec(fs.readFileSync(path.join(ROOT, 'src/features/compose/carousel.ts'), 'utf8'))?.[1];
if (!SEVERAL_PHOTOS) {
  console.error('smoke: cannot read SEVERAL_PHOTOS_EVERYWHERE in src/features/compose/carousel.ts');
  process.exit(2);
}
// Posting as steps (POST_FLOW in src/features/compose/postFlow.ts; owner, Dec 14): a session with no photo has "Add photos";
// more photos are added in step 1 (a carousel, "Photo N of M. Crop it"), and step 2 is the post with "Edit photo N" on it.
const POST_STEPS = /POST_FLOW: 'page' \| 'steps' = 'steps'/.test(fs.readFileSync(path.join(ROOT, 'src/features/compose/postFlow.ts'), 'utf8'))
  && /POST_FLOW_FOR: Reach = 'everyone'/.test(fs.readFileSync(path.join(ROOT, 'src/features/compose/postFlow.ts'), 'utf8'));
// Your Tennis profile as your month, with All your days behind it (MONTH_PAGE in src/features/players/month/monthLook.ts;
// owner, Dec 14): where it is off, the page is the one with tabs and a bar a day, and the steps written for that run.
const MONTH_PAGE = /MONTH_PAGE: Reach = '(off|admins|everyone)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/players/month/monthLook.ts'), 'utf8'))?.[1];
if (!MONTH_PAGE) {
  console.error('smoke: cannot read MONTH_PAGE in src/features/players/month/monthLook.ts');
  process.exit(2);
}
const MONTH = MONTH_PAGE === 'everyone';
// The Tennis profile makeover (TENNIS_PROFILE_LOOK in src/features/players/makeover/tennisProfileLook.ts; owner, Dec 16:
// "Your play is best"): the demo shows the admins' look to everyone, so with 'B' your page is Your play, not the month.
const TP_LOOK = /TENNIS_PROFILE_LOOK: TennisProfileLook = '(today|A|B|C)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/players/makeover/tennisProfileLook.ts'), 'utf8'))?.[1];
if (!TP_LOOK || TP_LOOK === 'A' || TP_LOOK === 'C') {
  console.error(`smoke: TENNIS_PROFILE_LOOK in src/features/players/makeover/tennisProfileLook.ts is ${TP_LOOK ?? 'unreadable'} (the steps know 'today' and 'B')`);
  process.exit(2);
}
// Your own court (COURT_PAGE in src/features/players/court/courtLook.ts; owner, Dec 30: "Days land on your court"): in
// place of both of those while it is 'everyone'.
const COURT_PAGE = /COURT_PAGE: 'everyone' \| 'off' = '(everyone|off)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/players/court/courtLook.ts'), 'utf8'))?.[1];
if (!COURT_PAGE) {
  console.error('smoke: cannot read COURT_PAGE in src/features/players/court/courtLook.ts');
  process.exit(2);
}
const COURT = MONTH && COURT_PAGE === 'everyone';
const PLAY = MONTH && TP_LOOK === 'B';
// Clips on posts show their first frame and play by themselves (POST_VIDEOS in src/features/feed/postVideos.ts; Dec 14,
// owner: "Videos on post should not display thumbnail they should display first frame and immediately play"): the step
// that watches one runs only while it is on.
const POST_VIDEOS = /POST_VIDEOS: 'today' \| 'on' = '(\w+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/feed/postVideos.ts'), 'utf8'))?.[1];
if (!['today', 'on'].includes(POST_VIDEOS)) {
  console.error(`smoke: cannot read POST_VIDEOS in src/features/feed/postVideos.ts (got ${POST_VIDEOS})`);
  process.exit(2);
}
// The tabs' top (TOP_FADE in src/features/topBar/topFade.ts; the demo build draws it for everyone). With '7', the floating
// top (Dec 15), a tab's title and the line under it (Profile's @handle) are part of the page and take no touch, so a
// finger on them scrolls the page: the browser never reports them as what is on top there, and they count when drawn.
const TOP_FADE = /export const TOP_FADE: TopFadeVersion = '(\w+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/topBar/topFade.ts'), 'utf8'))?.[1];
if (!TOP_FADE) {
  console.error('smoke: cannot read TOP_FADE in src/features/topBar/topFade.ts');
  process.exit(2);
}
const FLOAT_TOP = TOP_FADE === '7' || TOP_FADE === '7b';
/** A post's like button on the Feed: a gallery card's ("Like", "Like, 3"), or For you's clip page's. */
const FEED_LIKE = NEW_FEED ? /^Like(, \d+)?$/ : /^Like( clip|\. Hold to see who liked it)$/;
/** A post's comments button on the Feed: a gallery card's ("Comments, 2"), or For you's clip page's. */
const FEED_COMMENTS = NEW_FEED ? /^Comments(, \d+)?$/ : 'Clip comments';
/** The Feed's own first section, where the steps after Activities go back to. */
const FEED_HOME = NEW_FEED ? 'Posts' : 'For you';
/**
 * One of the Feed's sections by its word in the row ("Activities", "Posts"). On the new Feed a tapped word slides the
 * pages across as a swipe does, and a tap that lands while the last slide is still under way can be taken over by it:
 * so the word is tapped until its section is the one on show and stays so. The old Feed's words switch at once.
 */
async function pickFeedSection(page, label, timeout) {
  if (!NEW_FEED) { await page.tap({ label }, timeout); return; }
  const on = () => page.eval(`!!document.querySelector('[role="tab"][aria-label="${label}"][aria-selected="true"]')`);
  let taps = 0;
  for (let i = 0; i < 4; i++) {
    if (!(await on())) { await page.tap({ label }, timeout); taps += 1; }
    await sleep(700);
    if (await on()) {
      // A person taps once: a word that needed more than one tap is written down with the result (and on GitHub's
      // summary), so a section row that stops taking a single tap shows up rather than hiding behind the retries.
      if (taps > 1) page.warnings.push(`the Feed's "${label}" took ${taps} taps to stay on show (a person taps once)`);
      log(`Feed section ${label}: ${taps} tap${taps === 1 ? '' : 's'}`);
      return;
    }
  }
  throw new Error(`the Feed's ${label} would not stay on show (${taps} taps)`);
}
/**
 * Opens an address the demo reads as it opens (?admin=1, ?board=none, ?new=1, ?clips=1) and goes on to Community.
 * Still signed in from the steps above, it goes straight there (it can show the sign-in page for a moment first);
 * signed out, it signs in to the demo first. A page that has gone to neither 20s after Log in (on GitHub's machines,
 * Dec 17, three runs in four at "Connect your watch", never on a Mac) is written down, with what it showed, and the
 * address opened once more: a second time is a failure.
 */
async function openSignedIn(page, address) {
  for (let attempt = 1; ; attempt += 1) {
    await page.goto(address);
    const opened = await page.waitForAny([ON_COMMUNITY, { label: 'Log in' }], 45000);
    if (opened.index === 0) break;
    try { await page.tap({ label: 'Log in' }, 5000); } catch { /* it went on to the app by itself */ }
    let next;
    try {
      next = await page.waitForAny([{ text: /^Demo build — no accounts, no database/ }, ON_COMMUNITY], attempt === 1 ? 20000 : 45000);
    } catch (err) {
      if (attempt > 1) throw err;
      let seen = '';
      try { const h = await page.health(); seen = `${h.path}, showing "${h.words}"`; } catch { /* the page is gone */ }
      page.warnings.push(`${address}: neither the demo's sign-in nor Community 20s after Log in (${seen}), so it was opened again`);
      continue;
    }
    // (Still signed in, the demo's sheet can show for a moment and the app go on by itself: Enter is then gone.)
    if (next.index === 0) { try { await page.tap({ text: 'Enter' }, 5000); } catch { /* it went on to the app by itself */ } }
    break;
  }
  await page.waitFor(ON_COMMUNITY, 45000);
}
/**
 * Opens the Schedule a hit sheet ("Ready to go", filled in). Community's "Schedule a hit" box; with Community in the iPhone's
 * order (PHONE_COMMUNITY), which has none, from a court's page as on the iPhone: your open hit's court (Bellwood, the demo's),
 * then its "Schedule a hit here" (Dec 17: the map card's buttons, COURT_ACTIONS_LOOK; "Find someone to play" before). The
 * steps then open Where themselves.
 */
async function openHitSheet(page) {
  if (!PHONE_COMMUNITY) {
    await page.reveal({ label: 'Schedule a hit' }, 20000);
    await page.tap({ label: 'Schedule a hit' });
    return;
  }
  await page.tap({ label: 'Community' });
  await page.reveal({ label: /^Bellwood Recreation Center, [\d.]+ mi\. See the court$/ }, 20000);
  await page.tap({ label: /^Bellwood Recreation Center, [\d.]+ mi\. See the court$/ });
  await page.tap({ label: 'Schedule a hit at Bellwood Recreation Center' }, 20000);
}
/**
 * Waits for the open sheet to stop changing size: its own height and its contents' (Schedule a hit's lines). A pick that
 * folds a line (a court picked under Where) shrinks the sheet to fit, but only once the fold has measured, a moment later:
 * the lines above it hold still for that moment (about 170ms) and then slide down. A tap timed by stillness alone (two
 * looks) could land in that pause and lift after the line had moved, on the blank strip above it, so When never opened
 * (Dec 17, step "Schedule a hit: Flexible, no court yet", red on main). Still for three looks in a row, it has settled.
 */
async function sheetSettled(page) {
  let last = null;
  let same = 0;
  await page.waitUntil(async () => {
    const now = await page.call(() => {
      const sheet = [...document.querySelectorAll('[role="dialog"]')].pop();
      if (!sheet) return 'none';
      const scroller = [...sheet.querySelectorAll('div')].find((e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowY));
      const contents = scroller?.firstElementChild?.getBoundingClientRect().height ?? 0;
      return `${Math.round(sheet.getBoundingClientRect().height)}:${Math.round(contents)}`;
    });
    same = now === last ? same + 1 : 0;
    last = now;
    return same >= 2;
  }, TIMEOUT, 'the sheet to stop changing size');
}
/** Taps one of Schedule a hit's lines (When, Where, Level…) once the sheet has settled (sheetSettled). */
async function tapLine(page, spec) {
  await sheetSettled(page);
  await page.tap(spec);
}
/**
 * Community's city board ("Cities this month"…). With Community in the iPhone's order (PHONE_COMMUNITY) it is a row well
 * down the friends' activity, which draws only the rows near the screen: the page is scrolled down, as a thumb would,
 * until the board is drawn, then brought into view.
 */
async function revealCities(page) {
  const CITIES = /^Cities( this month| in [A-Z][a-z]+)?$/;
  const scrollToIt = async () => {
    await page.waitUntil(() => page.call((source) => {
      // At the end without it: passed on the way down (the list takes what is far off the screen away), so from the top again.
      const re = new RegExp(source);
      const drawn = [...document.querySelectorAll('div, span, h1, h2, h3')].some((e) => e.childElementCount === 0 && re.test((e.textContent || '').trim()) && e.getBoundingClientRect().height > 0);
      if (drawn) return true;
      let scroller = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 20 && ['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
      if (scroller) scroller.scrollTop = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2 ? 0 : scroller.scrollTop + Math.round(innerHeight * 0.7);
      return false;
    }, CITIES.source), 20000, 'the city board, Community scrolled down to it');
  };
  // Seen, then gone again before it could be brought into view (a slow machine still drawing the last step down, Dec 31): looked for once more.
  if (PHONE_COMMUNITY) {
    await scrollToIt();
    try { await page.reveal({ text: CITIES }, 5000); return; } catch { await scrollToIt(); }
  }
  await page.reveal({ text: CITIES }, 20000);
}
/** Community as one page (ONE_COMMUNITY) has no row of sections over its map, and no Discussions in it (the Feed's own row may still sit under it, out of sight). */
async function communityIsOnePage(page) {
  for (const word of ['Find Players', 'Discussions']) {
    const at = await page.find({ text: word });
    if (at && !at.covered) throw new Error(`Community still shows "${word}"`);
  }
}
/** The Activities list's scroller: the new Feed's section (found by the mark at its head), or the old Feed's own list (its label). */
const ACTIVITIES_SCROLLER = NEW_FEED
  ? `(() => { let el = [...document.querySelectorAll('[data-testid="activities-head"]')].find((x) => x.getBoundingClientRect().width > 0); while (el && !(el.scrollHeight > el.clientHeight + 20)) el = el.parentElement; return el; })()`
  : `[...document.querySelectorAll('[aria-label="Activities"]')].find((el) => el.scrollHeight > el.clientHeight + 20)`;

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const option = (name, fallback) => {
  const at = argv.indexOf(`--${name}`);
  return at >= 0 && argv[at + 1] && !argv[at + 1].startsWith('--') ? argv[at + 1] : fallback;
};
const OPTS = {
  dist: option('dist', process.env.SMOKE_DIST || ''),
  out: path.resolve(ROOT, option('out', process.env.SMOKE_OUT || 'smoke-screenshots')),
  serve: flag('serve'),
  headed: flag('headed'),
  verbose: flag('verbose') || !!process.env.SMOKE_VERBOSE,
  // Block every other site (map tiles, weather), to check the app copes without them.
  offline: flag('offline') || !!process.env.SMOKE_OFFLINE,
  // Make the page's processor this many times slower, to try out a slow machine.
  slowdown: Number(option('slowdown', process.env.SMOKE_SLOWDOWN || '1')) || 1,
  // Draw in software, as on a machine with no graphics chip (always so on Linux).
  softwareGl: flag('software-gl') || !!process.env.SMOKE_SOFTWARE_GL || process.platform === 'linux',
  timezone: option('timezone', process.env.SMOKE_TIMEZONE || 'America/Los_Angeles'),
  width: 390,
  height: 844,
};

/** The phone the browser pretends to be: a touch screen, so the app lays itself out as it does on a phone. */
const PHONE_AGENT = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
/** The phone the steps run on, said in full; a step that says it is another one puts this back. */
const PHONE_BROWSER = { userAgent: PHONE_AGENT, platform: 'Linux armv8l', userAgentMetadata: { mobile: true, platform: 'Android', platformVersion: '14', architecture: '', model: 'Pixel 8', brands: [{ brand: 'Chromium', version: '129' }, { brand: 'Google Chrome', version: '129' }] } };

/**
 * Console errors known to be harmless. Each is a pattern on the message text;
 * anything else logged as an error fails the run. Add to this list only for a
 * message that is expected in the demo build, with a line saying why.
 */
const HARMLESS = [
  // The demo build says so, on purpose (src/lib/supabase.ts).
  /\[supabase\] EXPO_PUBLIC_SUPABASE_URL \/ _KEY are not set/,
];

/**
 * The live backend: Supabase itself and its own address (auth.courtsidebase.com).
 * A test must never reach it, so the browser blocks it outright and the run
 * fails if the app even tries.
 */
const LIVE_BACKEND = /^https?:\/\/([^/]*\.)?(supabase\.(co|in)|courtsidebase\.com)(\/|:|$)/i;
const LIVE_BACKEND_PATTERNS = ['*supabase.co*', '*supabase.in*', '*courtsidebase.com*'];

/** How long to wait for any one thing to show up. GitHub's machines are slower than a Mac. */
const TIMEOUT = Number(process.env.SMOKE_TIMEOUT_MS) || (process.env.CI ? 30000 : 15000);

/**
 * The Community map card's name: "Map of courts and open hits" while people on the map are off (src/features/players/mapPeople.ts,
 * Dec 6, Apple 5.1.2(i)), "Map of courts, open hits and friends up to hit" with them on.
 */
const MAP_CARD = /^Map of courts(, open hits and friends up to hit| and open hits)$/;

/** The map draws with the graphics chip; on a machine without one (GitHub's) it is drawn in software, slowly. */
const MAP_TIMEOUT = TIMEOUT * 2;

const started = Date.now();
const log = (...parts) => { if (OPTS.verbose) console.log(`[smoke ${((Date.now() - started) / 1000).toFixed(1)}s]`, ...parts); };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** A deadline to race against, which never keeps the script running by itself. */
const deadline = (ms) => new Promise((resolve) => setTimeout(resolve, ms).unref());

class SetupError extends Error {}

/**
 * Keeps this Mac awake while the tester runs. With its lid shut and nothing
 * holding it awake, a Mac sleeps and wakes only in 10-second spells, and the
 * run freezes with it: on Nov 3 five runs in a row failed at random steps that
 * way (every wait ran out across a sleep, and a screenshot asked for just
 * before one never came). caffeinate -w lets go by itself when this run ends.
 * It works on mains power; on battery a shut lid still sleeps (see `frozen`).
 */
function keepAwake() {
  if (process.platform !== 'darwin' || OPTS.serve) return;
  try {
    const caffeinate = spawn('/usr/bin/caffeinate', ['-ims', '-w', String(process.pid)], { stdio: 'ignore' });
    caffeinate.on('error', () => { /* no caffeinate: the run goes on, and `frozen` reports any sleep */ });
    caffeinate.unref();
  } catch { /* as above */ }
}

/**
 * Times this run stood still (the machine asleep, or the process stopped):
 * { at, seconds }. A failure after one is the machine's doing, so the report
 * says so; it still fails.
 */
const frozen = [];
function watchForFreezes() {
  let last = Date.now();
  setInterval(() => {
    const now = Date.now();
    if (now - last > 5000) frozen.push({ at: Math.round((last - started) / 1000), seconds: Math.round((now - last) / 1000) });
    last = now;
  }, 1000).unref();
}

// ---------------------------------------------------------------------------
// 1. Build (demo mode)
// ---------------------------------------------------------------------------

/** How long the build may take before the run gives up on it, rather than hanging until GitHub stops the job. */
const BUILD_TIMEOUT = Number(process.env.SMOKE_BUILD_TIMEOUT_MS) || 5 * 60 * 1000;

/** Build folders this run made, removed again when it ends (however it ends). */
const madeBuilds = new Set();
function removeBuilds() {
  for (const dist of madeBuilds) {
    try { fs.rmSync(dist, { recursive: true, force: true }); } catch { /* best effort */ }
    madeBuilds.delete(dist);
  }
}
process.on('exit', removeBuilds);

/**
 * Build folders left behind by a run that was killed outright (nothing gets
 * to tidy up then). Only ones over a day old: a run that old is not running.
 */
function removeStaleBuilds(scratch) {
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  for (const entry of fs.readdirSync(scratch, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('dist-')) continue;
    const folder = path.join(scratch, entry.name);
    try { if (fs.statSync(folder).mtimeMs < dayAgo) fs.rmSync(folder, { recursive: true, force: true }); } catch { /* another run's, or gone */ }
  }
}

function buildDemo() {
  // Its own scratch folder, so its own Metro cache (Metro keeps it in the
  // system's temp folder). Metro's shared cache does not notice the Supabase
  // settings changing, so sharing it would hand this build the real settings
  // from an earlier real build, or hand a later real build the empty ones.
  // Every smoke run shares this one (it is demo-only), so later builds are quick.
  // SMOKE_CACHE_DIR moves it (GitHub keeps it between runs from there).
  const scratch = path.resolve(process.env.SMOKE_CACHE_DIR || path.join(os.tmpdir(), 'courtside-smoke'));
  fs.mkdirSync(scratch, { recursive: true });
  removeStaleBuilds(scratch);
  // The build itself goes in a folder of its own for this run: several
  // worktrees may run the tester at once, and a shared folder would be wiped
  // or replaced by another run halfway through this one.
  const dist = fs.mkdtempSync(path.join(scratch, 'dist-'));
  madeBuilds.add(dist);
  log('building the web app in demo mode →', dist);
  const expo = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'expo.cmd' : 'expo');
  if (!fs.existsSync(expo)) throw new SetupError('node_modules is missing: run `npm install --legacy-peer-deps` first.');
  const result = spawnSync(expo, ['export', '--platform', 'web', '--output-dir', dist], {
    cwd: ROOT,
    maxBuffer: 64 * 1024 * 1024,
    timeout: BUILD_TIMEOUT,
    killSignal: 'SIGKILL',
    stdio: OPTS.verbose ? 'inherit' : 'pipe',
    encoding: 'utf8',
    env: {
      ...process.env,
      // Demo mode: no Supabase settings at all, and the .env file is not read,
      // so a Mac with the real settings in .env still tests the demo build.
      EXPO_NO_DOTENV: '1',
      EXPO_PUBLIC_SUPABASE_URL: '',
      EXPO_PUBLIC_SUPABASE_KEY: '',
      EXPO_BASE_URL: '',
      CI: '1',
      TMPDIR: scratch,
      TMP: scratch,
      TEMP: scratch,
    },
  });
  if (result.error?.code === 'ETIMEDOUT') {
    if (!OPTS.verbose) process.stderr.write(`${result.stdout ?? ''}\n${result.stderr ?? ''}\n`);
    throw new SetupError(`the web build took longer than ${(BUILD_TIMEOUT / 60000).toFixed(0)} minutes, so it was stopped (SMOKE_BUILD_TIMEOUT_MS sets the limit)`);
  }
  if (result.status !== 0) {
    if (!OPTS.verbose) process.stderr.write(`${result.stdout ?? ''}\n${result.stderr ?? ''}\n`);
    throw new SetupError(`the web build failed (expo export exited ${result.status ?? result.signal ?? result.error?.message})`);
  }
  return dist;
}

/**
 * What has to arrive before the first page can show, squeezed as the site sends it: the scripts index.html names. Every
 * page but the first ones waits in a file of its own (src/features/navigation/webPages.tsx, Dec 29: the logo stayed 13
 * seconds on a weak signal). An import from a first page can pull half the app back in without anyone noticing: this
 * notices. 1,590 KB when it was written. If it is over, look at what the change made the tabs, sign-in or app/_layout
 * import; raise the number only for something the first page really needs.
 */
const FIRST_DOWNLOAD_KB = 1800;
function firstDownload(dist) {
  const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const files = [...page.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => path.join(dist, m[1]));
  return Math.round(files.reduce((sum, file) => sum + zlib.gzipSync(fs.readFileSync(file)).length, 0) / 1024);
}

// ---------------------------------------------------------------------------
// 2. Serve
// ---------------------------------------------------------------------------

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.map': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8', '.pbf': 'application/x-protobuf',
};

/** The demo's clips with real video in them (src/data/mock/demoClips.ts, ?clips=1): files of a few kilobytes each, never in a build. */
const CLIP_FILES = path.join(ROOT, 'scripts', 'smoke-clips');

/** One of them, whole or the part asked for (a browser asks for parts, to start a clip further in). */
function sendClipFile(req, res, pathname) {
  const file = path.join(CLIP_FILES, path.basename(pathname));
  if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
  const all = fs.readFileSync(file);
  const asked = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  const from = asked ? Number(asked[1]) : 0;
  const to = asked && asked[2] ? Math.min(Number(asked[2]), all.length - 1) : all.length - 1;
  res.writeHead(asked ? 206 : 200, {
    'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes', 'content-length': to - from + 1,
    ...(asked ? { 'content-range': `bytes ${from}-${to}/${all.length}` } : {}),
  });
  res.end(all.subarray(from, to + 1));
}

/** A tiny static server with the same fallback as the live site: an unknown page gets the app, which routes it. */
function serve(dist) {
  const index = path.join(dist, 'index.html');
  const server = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname); } catch { pathname = '/'; }
    if (pathname.startsWith('/demo-clips/')) { sendClipFile(req, res, pathname); return; }
    let file = path.join(dist, pathname);
    if (!file.startsWith(dist)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) {
      // A page of the app (no file extension): hand over the app. A missing file is a real 404.
      if (path.extname(pathname) && !pathname.endsWith('.html')) { res.writeHead(404).end(); return; }
      file = index;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

// ---------------------------------------------------------------------------
// 3. Chrome, over its debugging pipe
// ---------------------------------------------------------------------------

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].filter(Boolean);
  for (const candidate of candidates) if (fs.existsSync(candidate)) return candidate;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const found = spawnSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' }).stdout.trim();
    if (found) return found;
  }
  throw new SetupError('Chrome was not found: install Google Chrome, or set CHROME_PATH to it.');
}

/** A minimal Chrome DevTools Protocol client over --remote-debugging-pipe (JSON messages ending in a zero byte). */
class Cdp {
  constructor(input, output) {
    this.input = input;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    this.closed = null;
    input.on('error', () => {}); // Chrome gone: reported through close() instead
    let buffer = Buffer.alloc(0);
    output.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      let end;
      while ((end = buffer.indexOf(0)) >= 0) {
        const message = JSON.parse(buffer.subarray(0, end).toString('utf8'));
        buffer = buffer.subarray(end + 1);
        if (message.id && this.pending.has(message.id)) {
          const { resolve, reject, method, timer } = this.pending.get(message.id);
          clearTimeout(timer);
          this.pending.delete(message.id);
          if (message.error) reject(new Error(`${method}: ${message.error.message}`));
          else resolve(message.result);
        } else if (message.method) {
          for (const listener of this.listeners) listener(message);
        }
      }
    });
  }
  /**
   * Sends one command. A page stuck in an endless loop never answers, so
   * every command gives up after a minute rather than hanging the run.
   */
  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new Error(`${method}: ${this.closed}`));
    const id = this.nextId++;
    const message = { id, method, params, ...(sessionId ? { sessionId } : {}) };
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method}: Chrome did not answer within 60s (the page may be frozen)`));
      }, 60000);
      this.pending.set(id, { resolve, reject, method, timer });
      this.input.write(`${JSON.stringify(message)}\0`);
    });
  }
  /** Chrome has gone: everything still waiting fails now instead of hanging. */
  close(reason) {
    this.closed = reason;
    for (const { reject, method, timer } of this.pending.values()) { clearTimeout(timer); reject(new Error(`${method}: ${reason}`)); }
    this.pending.clear();
  }
  on(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
}

async function launchChrome() {
  const bin = findChrome();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'courtside-smoke-chrome-'));
  const args = [
    '--remote-debugging-pipe',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-sync',
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required',
    '--password-store=basic',
    '--use-mock-keychain',
    // The page's early "preconnect" (public/index.html) opens a line to the live server before any request is made, which
    // the block below never sees: here its name leads nowhere.
    '--host-resolver-rules=MAP *.courtsidebase.com ~NOTFOUND, MAP *.supabase.co ~NOTFOUND',
    `--window-size=${OPTS.width},${OPTS.height}`,
    ...(OPTS.headed ? [] : ['--headless=new']),
    // The map needs WebGL; with no graphics chip, Chrome only offers it in software when asked.
    ...(OPTS.softwareGl ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
    '--lang=en-US',
    // GitHub's Ubuntu 24.04 runners do not allow Chrome's sandbox.
    ...(process.env.CI && process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank',
  ];
  log('starting Chrome:', bin);
  const chrome = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  let stderr = '';
  chrome.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
  const cdp = new Cdp(chrome.stdio[3], chrome.stdio[4]);
  const exited = new Promise((resolve) => chrome.on('exit', (code, signal) => {
    cdp.close(`Chrome quit (${signal ?? `exit ${code}`})`);
    resolve(code ?? signal);
  }));
  const version = await Promise.race([
    cdp.send('Browser.getVersion'),
    exited.then((code) => { throw new SetupError(`Chrome quit on start (exit ${code}): ${stderr.trim().split('\n').slice(-3).join(' ')}`); }),
    new Promise((_, reject) => setTimeout(() => reject(new SetupError('Chrome did not answer within 30s')), 30000).unref()),
  ]);
  log('Chrome', version.product);
  const close = async () => {
    try { await Promise.race([cdp.send('Browser.close'), deadline(3000)]); } catch { /* already gone */ }
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGKILL');
    await Promise.race([exited, deadline(3000)]);
    for (const stream of chrome.stdio) stream?.destroy();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* best effort */ }
  };
  return { cdp, close, product: version.product };
}

// ---------------------------------------------------------------------------
// The page: driving it, and watching it for trouble
// ---------------------------------------------------------------------------

/**
 * Runs inside the page. `find` looks for what a step names, on screen:
 *   text:  the visible words (a string is an exact match after trimming, a
 *          { re } a regular expression)
 *   label: the accessibility label (aria-label), same matching
 *   placeholder, testId (data-testid), css (a CSS selector)
 *   any:   counts it even when something else lies over it
 *   index: the nth match (0 is the first)
 */
const PAGE_HELPERS = String.raw`
(() => {
  if (window.__smoke) return;
  const matches = (value, want) => {
    if (value == null) return false;
    const text = String(value).replace(/\s+/g, ' ').trim();
    if (typeof want === 'string') return text === want;
    return new RegExp(want.re, want.flags || '').test(text);
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return null;
    // Hidden itself, or inside something hidden or see-through (a page fading out).
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    return r;
  };
  const ownText = (el) => {
    // The element's own words: what it says, without counting a large container as a match.
    let text = '';
    for (const node of el.childNodes) if (node.nodeType === 3) text += node.textContent;
    return text;
  };
  const candidates = (spec) => {
    if (spec.css) return [...document.querySelectorAll(spec.css)];
    if (spec.testId) return [...document.querySelectorAll('[data-testid]')].filter((el) => matches(el.getAttribute('data-testid'), spec.testId));
    if (spec.label) return [...document.querySelectorAll('[aria-label]')].filter((el) => matches(el.getAttribute('aria-label'), spec.label));
    if (spec.placeholder) return [...document.querySelectorAll('[placeholder]')].filter((el) => matches(el.getAttribute('placeholder'), spec.placeholder));
    if (spec.text) return [...document.body.querySelectorAll('*')].filter((el) => matches(ownText(el), spec.text) || (el.children.length === 0 && matches(el.textContent, spec.text)));
    return [];
  };
  // Inside something still on its way (Dec 27): on a slow machine a page's slide starts late and outlasts data-arriving,
  // so "6 days", aimed at 36 px to the right, landed on 7. An endless one (a spinner, a pulse) never counts.
  const moving = (el) => {
    for (let e = el; e; e = e.parentElement) {
      if (e.getAnimations().some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))) return true;
    }
    return false;
  };
  // Where a note ("How was the hit? · Log it") is dropping in along the top. For its first half second (LANDS_MS in
  // components/Toast) taps go through it to the page, so what is under it looks free; a tap begun just before it lands
  // ends on the note (☰ on Profile opened Log it, Dec 29). Its place on the page, not where its slide has got to.
  const underNote = (r) => {
    const y = r.top + r.height / 2;
    return [...document.querySelectorAll('[data-testid="note"]')].some((note) => {
      const dropping = !!note.firstElementChild && getComputedStyle(note.firstElementChild).pointerEvents === 'none';
      return dropping && y >= note.offsetTop && y <= note.offsetTop + note.offsetHeight;
    });
  };
  const topAt = (r) => document.elementFromPoint(
    Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)),
    Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)),
  );
  const onTop = (el, r) => {
    const hit = topAt(r);
    return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
  };
  const name = (el) => {
    if (!el) return 'nothing';
    const labelled = el.closest('[aria-label]');
    if (labelled) return labelled.getAttribute('aria-label').slice(0, 80);
    return el.tagName.toLowerCase() + ' "' + (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) + '"';
  };
  window.__smoke = {
    /**
     * The match on screen and on top: { x, y, … }. When every match on
     * screen is under something else: { covered: true, by }. None: null.
     */
    find(spec) {
      const found = [];
      let covered = null;
      for (const el of candidates(spec)) {
        const r = visible(el);
        if (!r) continue;
        if (!spec.any && !onTop(el, r)) { covered = covered || { covered: true, by: name(topAt(r)) }; continue; }
        // arriving: on a page just opened, which takes no taps until it has slid in (RouteTransition.web's data-arriving),
        // or with a note about to land on it.
        found.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, label: el.getAttribute('aria-label'), text: (el.textContent || '').trim().slice(0, 80), arriving: !!el.closest('[data-arriving]') || moving(el) || underNote(r) });
      }
      return found[spec.index || 0] || covered;
    },
    /** Scrolls the first drawn match into the middle of the screen, as a thumb would; false while there is none. */
    reveal(spec) {
      const drawn = candidates(spec).filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width >= 2 && r.height >= 2 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      });
      // The same words in a tab kept drawn under the one on show (Community's friends' activity has the Feed's
      // Activities' posts too, Dec 17): the match in the page on show first, the one whose scroller is on top.
      const inShownPage = (e) => {
        let s = e.parentElement;
        while (s && !(s.scrollHeight > s.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
        if (!s) return true;
        const hit = topAt(s.getBoundingClientRect());
        return !!hit && (s.contains(hit) || hit.contains(s));
      };
      const el = drawn.find(inShownPage) || drawn[0];
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      return true;
    },
    /** Tips ("Tip: … Tap to close.") that sit over what we want to tap. */
    tips() {
      return candidates({ label: { re: '^Tip: .*Tap to close' } })
        .map((el) => [el, visible(el)])
        .filter(([el, r]) => r && onTop(el, r))
        .map(([, r]) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 }));
    },
    /**
     * What is on screen right now: the topmost element at points spread over
     * the whole screen. A blank page (or a stuck curtain) hits only one or two
     * things; a real screen hits dozens. Rows every ~26 px (Nov 27): at every
     * ~53 px, a settled sheet over a dimmed page (the guest's "Like a post
     * to cheer them on.") put most of its rows in the gaps between its lines and
     * read as blank, so the step passed only while the sheet was still rising.
     */
    health() {
      const seen = new Set();
      let words = '';
      for (let gx = 1; gx < 8; gx++) {
        for (let gy = 1; gy < 32; gy++) {
          const el = document.elementFromPoint((innerWidth * gx) / 8, (innerHeight * gy) / 32);
          if (!el || seen.has(el)) continue;
          seen.add(el);
          if (el.childElementCount === 0) words += ' ' + (el.textContent || '');
        }
      }
      const root = document.getElementById('root');
      const all = (root ? root.innerText : '').replace(/\s+/g, ' ').trim();
      return {
        distinct: seen.size,
        words: words.replace(/\s+/g, ' ').trim().slice(0, 160),
        mounted: !!root && root.childElementCount > 0 && all.length > 0,
        crashed: (all.match(/Something went wrong|Unmatched Route|This screen doesn.t exist|This page isn.t here|Page could not be found/) || [null])[0],
        path: location.pathname + location.search,
      };
    },
  };
})();
`;

class Page {
  constructor(cdp, sessionId, origin) {
    this.cdp = cdp;
    this.sessionId = sessionId;
    this.origin = origin;
    this.problems = []; // { kind, text } — anything that fails the run
    this.notes = [];    // harmless noise, kept for --verbose
    this.blockedSupabase = [];
    this.elsewhere = new Set(); // other sites the app loaded something from (map tiles, weather)
    this.requests = new Map(); // request id → address, to name a failed download
    this.failedElsewhere = []; // downloads from other sites that failed: the network's doing, not the app's
    this.warnings = []; // shown with the result, but not a failure
  }
  send(method, params) { return this.cdp.send(method, params, this.sessionId); }

  async start() {
    this.cdp.on((message) => { if (message.sessionId === this.sessionId) this.onEvent(message); });
    await Promise.all([
      this.send('Page.enable'),
      this.send('Runtime.enable'),
      this.send('Log.enable'),
      this.send('Network.enable'),
    ]);
    // The live database must never be reached from a test.
    await this.send('Network.setBlockedURLs', { urls: LIVE_BACKEND_PATTERNS });
    // --offline: every request to another site fails, as with no network beyond this machine.
    if (OPTS.offline) await this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    if (OPTS.slowdown > 1) await this.send('Emulation.setCPUThrottlingRate', { rate: OPTS.slowdown });
    await this.send('Emulation.setLocaleOverride', { locale: 'en-US' });
    // The same clock everywhere (GitHub's machines run on UTC): the demo's players are in Los Angeles.
    await this.send('Emulation.setTimezoneOverride', { timezoneId: OPTS.timezone });
    await this.send('Emulation.setDeviceMetricsOverride', { width: OPTS.width, height: OPTS.height, deviceScaleFactor: 2, mobile: true });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await this.send('Emulation.setUserAgentOverride', PHONE_BROWSER);
    await this.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HELPERS });
    // A light screen, whatever this machine's own setting: a fresh browser is a new player, whose app
    // follows the screen's light or dark mode (Match phone, on for new players since Oct 25), and the
    // steps expect the light courts. matchPhoneCheck turns its own pages dark.
    await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  }

  onEvent({ method, params }) {
    if (method === 'Fetch.requestPaused') {
      const local = params.request.url.startsWith(this.origin);
      this.send(local ? 'Fetch.continueRequest' : 'Fetch.failRequest', local ? { requestId: params.requestId } : { requestId: params.requestId, errorReason: 'InternetDisconnected' }).catch(() => {});
    } else if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails;
      const text = d.exception?.description || d.exception?.value || d.text || 'unknown exception';
      this.problems.push({ kind: 'uncaught exception', text: String(text).split('\n').slice(0, 4).join(' | ') });
    } else if (method === 'Runtime.consoleAPICalled' && (params.type === 'error' || params.type === 'assert')) {
      const text = params.args.map((a) => a.value ?? a.description ?? a.unserializableValue ?? `[${a.type}]`).join(' ');
      if (HARMLESS.some((re) => re.test(text))) this.notes.push(`console.error (harmless): ${text}`);
      else this.problems.push({ kind: 'console error', text: text.slice(0, 400) });
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      const { text, url = '' } = params.entry;
      const local = url.startsWith(this.origin);
      if (LIVE_BACKEND.test(url)) this.blockedSupabase.push(url);
      // The browser asks every site for /favicon.ico on its own; the app has none.
      else if (/\/favicon\.ico$/.test(url)) this.notes.push(`no favicon: ${url}`);
      else if (local || !url) this.problems.push({ kind: 'browser error', text: `${text}${url ? ` (${url.replace(this.origin, '')})` : ''}`.slice(0, 400) });
      // Another site's picture or map tile failing to load is the network's doing, not the app's.
      else this.notes.push(`external load failed: ${text} ${url}`);
    } else if (method === 'Network.loadingFailed' && !params.canceled) {
      const url = this.requests.get(params.requestId) ?? '';
      if (/^https?:/.test(url) && !url.startsWith(this.origin) && !LIVE_BACKEND.test(url)) this.failedElsewhere.push({ url, error: params.errorText });
    } else if (method === 'Network.requestWillBeSent') {
      this.requests.set(params.requestId, params.request.url);
      const url = params.request.url;
      if (LIVE_BACKEND.test(url)) this.blockedSupabase.push(url);
      else if (/^https?:/.test(url) && !url.startsWith(this.origin)) this.elsewhere.add(new URL(url).host);
    }
  }

  async eval(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(`in-page: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
    return result.result.value;
  }
  async call(fn, ...args) {
    return this.eval(`${PAGE_HELPERS}\n(${fn})(...${JSON.stringify(args)})`);
  }

  async goto(pathname) {
    await this.send('Page.navigate', { url: this.origin + pathname });
    await this.waitUntil(async () => (await this.eval('document.readyState')) === 'complete', 30000, `page ${pathname} to load`);
  }

  /** Waits until `check` returns something truthy, and returns it. `what` names it in the error (a function is asked at the end). */
  async waitUntil(check, timeout, what) {
    const until = Date.now() + timeout;
    let last;
    while (Date.now() < until) {
      try { last = await check(); if (last) return last; } catch (err) { last = err; if (this.cdp.closed) throw err; }
      await sleep(150);
    }
    const named = typeof what === 'function' ? what() : what;
    throw new Error(`timed out after ${(timeout / 1000).toFixed(0)}s waiting for ${named}${last instanceof Error ? ` (${last.message})` : ''}`);
  }

  find(spec) { return this.call((s) => window.__smoke.find(s), normalise(spec)); }
  /** Scrolls down (or up) to something further along the page, once it is there. */
  async reveal(spec, timeout = TIMEOUT) {
    await this.waitUntil(() => this.call((s) => window.__smoke.reveal(s), normalise(spec)), timeout, `${describe(spec)} to scroll into view`);
    await sleep(300);
  }

  /**
   * Waits for something to be on screen and on top, and returns where it is.
   * With `still`, also waits for it to stop moving (a page sliding in), so a
   * tap lands on it. A tip lying over it is closed, the way a person would.
   */
  async waitFor(spec, timeout = TIMEOUT, { still = false } = {}) {
    let before = null;
    let coveredBy = null;
    return this.waitUntil(async () => {
      let at = await this.find(spec);
      if (at?.covered) {
        coveredBy = at.by;
        if (/^Tip: /.test(at.by)) await this.closeTips();
        at = null;
      }
      if (!still) return at;
      // Still, and on a page that takes taps: one just opened takes none while it slides in (RouteTransition.web).
      const settled = at && !at.arriving && before && Math.abs(at.x - before.x) < 1 && Math.abs(at.y - before.y) < 1;
      before = at;
      if (settled) return at;
      // Looked at again only once the page has drawn: on a slow machine a sheet on its way up stood on one frame for
      // longer than the wait between two looks, read as still, and "9:00am" was tapped where another time then came to
      // rest ("When works?" stayed open, Dec 29).
      if (at) await this.drawn();
      return null;
    }, timeout, () => `${describe(spec)}${coveredBy ? ` (it is there, but under "${coveredBy}")` : ''}`);
  }
  /** Two more frames drawn (or a page drawing none, after 2 s). */
  drawn() {
    return this.call(() => new Promise((done) => {
      const none = setTimeout(done, 2000);
      requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(none); done(); }));
    }));
  }
  waitForStill(spec, timeout) { return this.waitFor(spec, timeout, { still: true }); }

  /** Waits for the first of several things to show, and says which (its place in the list). */
  async waitForAny(specs, timeout = TIMEOUT) {
    return this.waitUntil(async () => {
      for (const [index, spec] of specs.entries()) {
        const at = await this.find(spec);
        if (at && !at.covered) return { index, at };
      }
      return null;
    }, timeout, `any of ${specs.map(describe).join(', ')}`);
  }

  async gone(spec, timeout = TIMEOUT) {
    return this.waitUntil(async () => !(await this.find(spec)), timeout, `${describe(spec)} to go away`);
  }

  /** Closes the app's tips (each says "Tap to close"), the way a person would. */
  async closeTips() {
    const tips = await this.call(() => window.__smoke.tips());
    for (const tip of tips) { log('closing a tip'); await this.tapAt(tip.x, tip.y); await sleep(250); }
  }

  /** A finger tap: touch down and up on the spot. */
  async tapAt(x, y) {
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 2, radiusY: 2, force: 1, id: 1 }] });
    await sleep(50);
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  async tap(spec, timeout) {
    const at = await this.waitForStill(spec, timeout);
    log('tap', describe(spec), `@${Math.round(at.x)},${Math.round(at.y)}`);
    await this.tapAt(at.x, at.y);
    return at;
  }
  /** A finger's flick sideways across something (-1 to the left, 1 to the right), as a photo is turned to the next. `held` looks at the page with the finger still down, part of the way. */
  async flick(spec, way, timeout, held) {
    const at = await this.waitForStill(spec, timeout);
    log('flick', describe(spec), way < 0 ? 'left' : 'right');
    const touch = (type, x) => this.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: at.y, radiusX: 2, radiusY: 2, force: 1, id: 1 }] });
    const from = at.x - way * 110;
    await touch('touchStart', from);
    for (let i = 1; i <= 12; i += 1) { await sleep(14); await touch('touchMove', from + way * i * 18); }
    try { await held?.(); } finally { await touch('touchEnd'); }
  }
  /** A finger's slow drag sideways (`by` pixels, less than 0 to the left), held still for a moment and let go: never a flick. */
  async drag(spec, by, timeout) {
    const at = await this.waitForStill(spec, timeout);
    log('drag', describe(spec), by);
    const touch = (type, x) => this.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: at.y, radiusX: 2, radiusY: 2, force: 1, id: 1 }] });
    const from = at.x - by / 2;
    await touch('touchStart', from);
    for (let i = 1; i <= 15; i += 1) { await sleep(20); await touch('touchMove', from + (by * i) / 15); }
    await sleep(300);
    await touch('touchEnd');
  }
  /** Picks these files in the file box that `open` brings up, as a person would (Chrome hands the box to the tester instead of showing it). */
  async chooseFiles(files, open) {
    let box = null;
    const stop = this.cdp.on(({ sessionId, method, params }) => { if (sessionId === this.sessionId && method === 'Page.fileChooserOpened') box = params; });
    await this.send('Page.setInterceptFileChooserDialog', { enabled: true });
    try {
      await open();
      await this.waitUntil(() => box, TIMEOUT, 'the file box to open');
      log('choose', files.length, 'file(s)');
      await this.send('DOM.setFileInputFiles', { files, backendNodeId: box.backendNodeId });
    } finally {
      stop();
      await this.send('Page.setInterceptFileChooserDialog', { enabled: false });
    }
  }
  /** A press held down (a long-press), for the menus that open on a hold. */
  async hold(spec, ms = 900, timeout) {
    const at = await this.waitForStill(spec, timeout);
    log('hold', describe(spec));
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y, radiusX: 2, radiusY: 2, force: 1, id: 1 }] });
    await sleep(ms);
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return at;
  }
  /** Types into whatever has the keyboard, as a phone's keyboard would. */
  async type(text) { await this.send('Input.insertText', { text }); }
  /** A key on a computer's keyboard (Escape), pressed and let go. */
  async key(key) {
    const code = { Escape: 27, Tab: 9, Enter: 13, End: 35, Home: 36, ArrowUp: 38, ArrowDown: 40 }[key];
    const k = { key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code };
    log('key', key);
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  }

  async health() { return this.call(() => window.__smoke.health()); }

  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  }
}

const normalise = (spec) => {
  if (typeof spec === 'string' || spec instanceof RegExp) spec = { text: spec };
  const out = { ...spec };
  for (const key of ['text', 'label', 'testId', 'placeholder']) {
    if (out[key] instanceof RegExp) out[key] = { re: out[key].source, flags: out[key].flags };
  }
  return out;
};
const describe = (spec) => {
  if (typeof spec === 'string' || spec instanceof RegExp) return `"${spec}"`;
  const key = ['label', 'text', 'testId', 'placeholder', 'css'].find((k) => spec[k]);
  return `${key} ${spec[key] instanceof RegExp ? spec[key] : `"${spec[key]}"`}`;
};

// ---------------------------------------------------------------------------
// The flows: what a person does, in order. Each step ends on a screen that
// must show what `expect` lists; each is photographed.
// ---------------------------------------------------------------------------

/** Waits for every one of `specs` to be on screen. */
async function expectAll(page, specs) {
  for (const spec of specs) { await page.waitFor(spec); log('saw', describe(spec)); }
}


/**
 * Your sessions opens with the week's summary and To do above the sessions
 * (Oct 6), so the first session can sit below the fold: brought
 * into view the way a person would scroll to it.
 */
const showFirstSession = (page) => page.waitUntil(() => page.call(() => {
  const el = document.querySelector('[aria-label^="Share to Instagram: "]');
  if (!el) return false;
  el.scrollIntoView({ block: 'center' });
  return true;
}), 15000, 'a session in Your sessions');

/** The page colour of the default court (Clean since Oct 24), as the browser writes it (src/theme). */
// Clean's page is #FFFFFE (one step off pure white, so it never reads as "white over a picture": ThemeProvider cleanColors).
const DEFAULT_BG = 'rgb(255, 255, 254)';
/** The Night court's page colour (src/theme/ThemeProvider.tsx darkColors.bg). */
const NIGHT_BG = 'rgb(15, 20, 18)';

/**
 * Runs inside the page, just before a theme card is tapped: from the tap on,
 * notes how many milliseconds until that card says it is chosen and until the
 * screen's own page colour is `bg`, in window.__themeTiming.
 */
function watchThemeChange(label, bg) {
  const timing = { ring: null, page: null };
  window.__themeTiming = timing;
  let tapped = null;
  const card = () => document.querySelector(`[aria-label="${label}"]`);
  // The screen's own page: the first wall-to-wall, coloured box the card sits on.
  const pageColour = () => {
    for (let el = card(); el && el !== document.body; el = el.parentElement) {
      const colour = getComputedStyle(el).backgroundColor;
      if (el.getBoundingClientRect().width >= innerWidth - 1 && colour !== 'rgba(0, 0, 0, 0)') return colour;
    }
    return null;
  };
  addEventListener('touchend', () => { if (tapped == null) tapped = performance.now(); }, { capture: true, once: true });
  const frame = () => {
    if (tapped != null) {
      const now = Math.round(performance.now() - tapped);
      if (timing.ring == null && card()?.getAttribute('aria-checked') === 'true') timing.ring = now;
      if (timing.page == null && pageColour() === bg) timing.page = now;
    }
    if (timing.ring == null || timing.page == null) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/**
 * Waits out a theme change: the Theme page's fade (its old look's copies fading off) and the tabs
 * catching up out of sight (src/theme/catchUp.ts), as the app reports them.
 */
const themeFadeDone = (page) => page.waitUntil(() => page.call(() => window.__courtsideTheme?.settled?.() ?? true), 5000, 'the theme change to settle');

/**
 * The Profile page's own colour (the first wall-to-wall coloured box under "Edit profile"): a tab
 * left on an old court after a theme change would show here.
 */
const profilePageColour = (page) => page.call(() => {
  const el = [...document.querySelectorAll('div,h1')].find((d) => d.childElementCount === 0 && d.textContent === 'Edit profile' && d.getBoundingClientRect().height > 0);
  for (let x = el; x && x !== document.body; x = x.parentElement) {
    const colour = getComputedStyle(x).backgroundColor;
    if (x.getBoundingClientRect().width >= innerWidth - 1 && colour !== 'rgba(0, 0, 0, 0)') return colour;
  }
  return null;
});

/** From the profile to Your sessions, the way a player goes: the Tennis profile's card, then See all. */
const toYourSessions = async (page) => {
  await page.tap({ label: /tennis profile\./ });
  if (COURT) {
    await page.reveal({ label: 'All your days' });
    await page.tap({ label: 'All your days' });
    await page.tap({ label: 'Your sessions' });
    return;
  }
  if (PLAY) {
    await page.reveal({ label: 'See all your sessions' });
    await page.tap({ label: 'See all your sessions' });
    await page.tap({ label: 'Your sessions' });
    return;
  }
  if (MONTH) {
    await page.tap({ label: 'See all your days' });
    await page.tap({ label: 'Your sessions' });
    return;
  }
  await page.reveal({ label: 'See all your sessions' });
  await page.tap({ label: 'See all your sessions' });
};

/** A day's bar in the This week chart, named by its weekday ("Thursday, 1 hour 20 minutes"); today's says "Today". */
const WEEKDAY_BAR = /^(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day, /;

// Which sign-up ask the website shows a guest (JOIN_LOOK in src/features/guest/joinLook.ts): the plain letter
// (Nov 28, owner: "i think d is solid") or, rolled back, X's prompt before it. Its words, for the guest steps.
const JOIN_LOOK = /JOIN_LOOK: JoinLook = '(\w+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/features/guest/joinLook.ts'), 'utf8'))?.[1];
if (!['plain', 'x'].includes(JOIN_LOOK)) {
  console.error(`smoke: cannot read JOIN_LOOK in src/features/guest/joinLook.ts (got ${JOIN_LOOK})`);
  process.exit(2);
}
const BACK_HERE = 'It’s free. Once you’re in, we’ll bring you straight back here.';
const ASK_WORDS = JOIN_LOOK === 'plain'
  ? {
    // "Kai posted this. / Join to like it.", by the clip's author.
    like: /^\S+ posted this\. Join to like it\.$/, likeLine: BACK_HERE, join: 'Join CourtSide',
    menu: 'Join CourtSide to save or report this.', reply: /^Join to reply to \S+\.$/, replyLine: BACK_HERE, report: 'Join CourtSide to report this.',
  }
  : {
    like: 'Like a post to cheer them on.', likeLine: /^Join CourtSide to let (?!the player).+ know you liked it\.$/, join: 'Create account',
    menu: 'Save or report this post.', reply: 'Join the conversation.', replyLine: null, report: 'Report this.',
  };

/** Guest mode shows nobody but public adults: none of the demo's teens, private or no-age players appear anywhere on the page. */
async function guestShowsOnlyAdults(page) {
  const words = await page.eval('document.body.innerText');
  const seen = ['Ella', 'Leo Tanaka', 'Mira', 'June Park', 'Dev Sharma', 'Nadia', '@junevolley'].filter((n) => String(words).includes(n));
  if (seen.length) throw new Error(`a guest sees ${seen.join(', ')} (only public adults may show)`);
}

/**
 * The website's "straight to the app" link (Oct 18, owner: "so how will we tell if courtside is
 * coming from Facebook"): public/waitlist.html?ref=fb&go=app notes an app tap for fb, then goes on
 * to the iPhone app, the same address as the app's own IPHONE_APP_URL with the link's own campaign
 * (Apple's campaign link, Dec 17: ct=fb where the app's says ct=webapp). Tried in a tab of its own,
 * so the app's tab is left as it was. Nothing leaves this machine: the note to the database is
 * blocked (and only looked at), and the iPhone app's page is answered here, never loaded.
 */
async function checkAppHop(page) {
  const joinAsk = fs.readFileSync(path.join(ROOT, 'src/features/guest/joinAsk.ts'), 'utf8');
  const appUrl = /IPHONE_APP_URL = '([^']+)'/.exec(joinAsk)?.[1];
  if (!appUrl) throw new Error('could not find IPHONE_APP_URL in src/features/guest/joinAsk.ts');
  const { cdp } = page;
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  const seen = { hop: null, notes: [], errors: [] };
  const stop = cdp.on(({ sessionId: from, method, params }) => {
    if (from !== sessionId) return;
    if (method === 'Fetch.requestPaused') {
      if (!seen.hop) seen.hop = params.request.url;
      const body = Buffer.from('<!doctype html><title>iPhone app</title><p>(the iPhone app’s page, answered by the auto-tester)</p>').toString('base64');
      send('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body }).catch(() => {});
    } else if (method === 'Network.requestWillBeSent' && LIVE_BACKEND.test(params.request.url)) {
      seen.notes.push(params.request.postData ?? '');
    } else if (method === 'Runtime.exceptionThrown') {
      seen.errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    }
  });
  try {
    await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Network.enable')]);
    await send('Network.setBlockedURLs', { urls: LIVE_BACKEND_PATTERNS });
    await send('Fetch.enable', { patterns: [{ urlPattern: `${new URL(appUrl).origin}/*` }] });
    await send('Page.navigate', { url: `${page.origin}/waitlist.html?ref=fb&go=app` });
    await page.waitUntil(async () => seen.hop, TIMEOUT, 'the link to go on to the iPhone app');
    const want = appUrl.replace(/([?&]ct=)[^&]*/, '$1fb');
    if (seen.hop !== want) throw new Error(`the link went to ${seen.hop}, not the app's IPHONE_APP_URL with ct=fb (${want}); keep public/waitlist.html's APP_URL the same`);
    const kinds = seen.notes.map((n) => { try { const b = JSON.parse(n); return `${b.p_label}:${b.p_kind}`; } catch { return '?'; } });
    if (!kinds.includes('fb:app') || !kinds.includes('fb:visit')) throw new Error(`the link did not note a visit and an app tap for fb (noted: ${kinds.join(', ') || 'nothing'})`);
    if (seen.errors.length) throw new Error(`the link's page threw: ${seen.errors[0]}`);
  } finally {
    stop();
    await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
  }
}

/**
 * Match phone's start (Oct 25): the app opened in a browser of its own (its own storage, nothing
 * shared with the run's page) with the screen dark, `seed` saved there first as if from an earlier
 * visit (null: a fresh browser). Gives back what the app saved for Match phone, the court it shows,
 * the court after a reload, and (fresh only) the court once the screen turns light. Any error in
 * that page fails the step. Photographed to `shot`.
 */
async function matchPhoneCheck(page, seed, shot) {
  const { cdp, origin } = page;
  const { browserContextId } = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true });
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const other = new Page(cdp, sessionId, origin);
    await other.start();
    await other.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    if (seed) {
      // Saved before the app's first line runs, on the first load only (a reload must find what the app saved).
      const source = `if (location.origin === ${JSON.stringify(origin)} && !sessionStorage.getItem('smoke-seeded')) { sessionStorage.setItem('smoke-seeded', '1'); const seed = ${JSON.stringify(seed)}; for (const k in seed) localStorage.setItem(k, seed[k]); }`;
      await other.send('Page.addScriptToEvaluateOnNewDocument', { source });
    }
    // The court the app shows, read only from a page loaded since the last reload (the old one is marked).
    const court = () => other.waitUntil(() => other.eval('window.__smokeOld ? null : window.__courtsideTheme?.live?.() ?? null'), 45000, 'the app to draw its court');
    // The peek (open hits, signed out): a page of the app's own, drawn in the court it opens on.
    await other.goto('/peek');
    const theme = await court();
    const saved = await other.eval(`localStorage.getItem('courtside-theme-auto-dark')`);
    const savedCourt = await other.eval(`localStorage.getItem('courtside-theme')`);
    await other.waitFor({ text: 'Open hits near you' }, 45000);
    const pageBg = await other.call(() => {
      const el = [...document.querySelectorAll('div,h1')].find((d) => d.childElementCount === 0 && d.textContent === 'Open hits near you' && d.getBoundingClientRect().height > 0);
      for (let x = el; x && x !== document.body; x = x.parentElement) {
        const colour = getComputedStyle(x).backgroundColor;
        if (x.getBoundingClientRect().width >= innerWidth - 1 && colour !== 'rgba(0, 0, 0, 0)') return colour;
      }
      return null;
    });
    await sleep(300);
    await other.screenshot(shot);
    await other.eval('window.__smokeOld = true');
    await other.send('Page.reload', {});
    const afterReload = await court();
    let inLight = null;
    let fade = null;
    if (!seed) {
      await other.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
      inLight = await other.waitUntil(async () => { const now = await other.eval('window.__courtsideTheme?.live?.() ?? null'); return now === 'night' ? null : now; }, 10000, 'the app to leave Night as the screen turns light').catch(() => 'night');
      // How that change played (src/theme/screenFade.web.tsx): the browser's own cross-fade, not a jump.
      fade = await other.eval('window.__courtsideScreenFade ? { ...window.__courtsideScreenFade } : null');
      await sleep(500);
    }
    if (other.problems.length) throw Object.assign(new Error(`${other.problems.length} error(s) in the Match phone page`), { problems: other.problems });
    if (other.blockedSupabase.length) throw new Error(`the app tried to reach the live backend: ${other.blockedSupabase[0]}`);
    log(`match phone (${seed ? 'used before' : 'new'}): saved ${saved}, ${theme} (page ${pageBg}), after reload ${afterReload}${inLight ? `, light ${inLight}` : ''}${fade ? `, faded by ${fade.way}` : ''}`);
    return { saved, savedCourt, theme, page: pageBg, afterReload, inLight, fade };
  } finally {
    await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined);
  }
}

/**
 * Watches the demo's clips (p-demo-clip-1..3) in their cards, every frame the browser draws, from now on: what each
 * one's still was, whether a play mark sat on it, and what its player showed. A clip's ground is one plain colour from
 * its first kept frame to its last, red in the part cut off its start, and its cover is another colour still
 * (scripts/smoke-clips). Read with clipsSeen.
 */
const WATCH_CLIPS = `(() => {
  const seen = window.__smokeClips = { most: 0, cards: {} };
  const name = (url) => (url || '').split('?')[0].split('/').pop();
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const look = () => {
    if (window.__smokeClips !== seen) return;
    let playing = 0;
    for (const card of document.querySelectorAll('[aria-label*="s clip, Demo clip "]')) {
      const box = card.getBoundingClientRect();
      if (!box.width || box.right <= 0 || box.left >= innerWidth || box.bottom <= 0 || box.top >= innerHeight) continue;
      const n = card.getAttribute('aria-label').slice(-1);
      const c = seen.cards[n] ??= { stills: [], marked: 0, frames: 0, moving: 0, ground: [] };
      const still = name(card.querySelector('img')?.src);
      if (still && !c.stills.includes(still)) c.stills.push(still);
      if ([...card.querySelectorAll('*')].some((e) => !e.childElementCount && /ionicons/i.test(getComputedStyle(e).fontFamily))) c.marked += 1;
      c.frames += 1;
      const v = card.querySelector('video');
      c.time = v ? v.currentTime : null;
      c.silent = v ? v.muted : null;
      // Its speaker button (ActivitiesList's CardSound), beside the card's own button, never inside it.
      let near = card; let speaker = null;
      for (let up = 0; near && up < 5 && !speaker; up += 1, near = near.parentElement) speaker = near.querySelector('[aria-label="Mute video"], [aria-label="Unmute video"]');
      c.speaker = speaker ? speaker.getAttribute('aria-label') : null;
      c.up = !!v && Number(getComputedStyle(v).opacity) > 0.99;
      c.playing = c.up && !v.paused && !v.ended;
      if (!v || v.paused) continue;
      playing += 1;
      if (!c.up) continue;
      if (c.last !== undefined && v.currentTime !== c.last) c.moving += 1;
      c.last = v.currentTime;
      // A spot near its foot, away from the bar that moves across it.
      dot.drawImage(v, v.videoWidth * 0.06, v.videoHeight * 0.94, 2, 2, 0, 0, 1, 1);
      const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
      const ground = r > g && r > b ? (b > 110 ? 'its cover' : 'the part cut off') : b > g ? 'blue' : g > 60 ? 'green' : 'black';
      if (!c.ground.includes(ground)) c.ground.push(ground);
    }
    seen.most = Math.max(seen.most, playing);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})()`;

/** Waits for a demo clip to be playing in its card, then says what was wrong on the way there (nothing: null). */
async function clipPlaysByItself(page, n, want) {
  const read = () => page.eval(`({ ...window.__smokeClips.cards[${n}], most: window.__smokeClips.most, players: document.querySelectorAll('video').length })`);
  // (Half a second of it moving: a clip that starts and stops again is standing still.)
  try { await page.waitUntil(async () => { const c = await read(); return c.playing && c.moving >= 8; }, 10000, 'it to play'); } catch {
    const c = await read();
    throw new Error(`Demo clip ${n} is on screen and stands still (${JSON.stringify(c)}): a clip on a post plays by itself (src/features/activity/feedLooks/WebCardClip.web.tsx)`);
  }
  const c = await read();
  log(`demo clip ${n}: ${JSON.stringify(c)}`);
  if (c.stills.join() !== want.still) throw new Error(`Demo clip ${n} showed ${c.stills.join(', ') || 'no picture'} before it moved (want its first frame, ${want.still}: startPicture)`);
  if (c.marked) throw new Error(`Demo clip ${n} plays by itself and still had a play mark on it (${c.marked} of ${c.frames} frames)`);
  // Its sound is Instagram's: the one switch every clip shares, shown by the speaker in its corner (silent only while a
  // browser will not yet start it with sound, and then the speaker says so).
  if (!c.speaker) throw new Error(`Demo clip ${n} plays by itself with no speaker button in its corner (ActivitiesList's CardSound)`);
  if (c.silent !== (c.speaker === 'Unmute video')) throw new Error(`Demo clip ${n}'s sound is ${c.silent ? 'off' : 'on'} but its speaker button says "${c.speaker}"`);
  if (c.ground.join() !== want.ground) throw new Error(`Demo clip ${n}'s player showed ${c.ground.join(', ')} (want only ${want.ground}, its kept part)`);
  if (c.most > 1) throw new Error(`${c.most} clips played at once`);
  if (c.players > 2) throw new Error(`${c.players} players on the page (the one that plays and the next: two at most)`);
}

const STEPS = [
  {
    // Oct 17: Apple turned down build 17 under 5.1.1(v) for requiring a date of birth. The birthday
    // page (opened here before signing in, as the demo never sends anyone to it) must say the
    // birthday is optional and offer Skip for now, which asks only "Are you 13 or older?" with two
    // answers. Nothing is answered here: the sign-in step below starts the app afresh.
    name: 'birthday-optional',
    title: 'Birthday page: optional, with Skip',
    async run(page) {
      await page.goto('/birthday');
      // The date picker (a wheel, or three boxes) is named "Birthday (optional)" (Oct 17 redesign).
      await page.waitFor({ label: 'Birthday (optional)' }, 45000);
      await page.waitFor({ text: /^Optional\. It keeps younger players safe/ });
      // A long, slow drag, past the rows drawn when the finger lands, must still pick (Dec 28: Continue stayed grey on it).
      const day = await page.eval(`(() => { const b = document.querySelector('[aria-label="Day"]').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.bottom - 20 }; })()`);
      const touch = (type, y) => page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: day.x, y, radiusX: 2, radiusY: 2, force: 1, id: 1 }] });
      await touch('touchStart', day.y);
      for (let up = 8; up <= 288; up += 8) { await touch('touchMove', day.y - up); await sleep(16); }
      // Picked before the finger is even lifted: a real iPhone's Safari can keep that to itself.
      await page.waitUntil(() => page.eval(`/^\\d+$/.test(document.querySelector('[aria-label="Day"]').getAttribute('aria-valuetext') ?? '')`), 5000, 'the day picked by a long drag');
      await touch('touchEnd');
      await page.tap({ text: 'Skip for now' });
    },
    expect: [{ text: 'Are you 13 or older?' }, { label: 'I’m 13 or older' }, { label: 'I’m under 13' }, { text: 'Add my birthday' }],
  },
  {
    // A friend's invite link in an iPhone's browser (Dec 31): the iPhone app, and the name to type there.
    name: 'invited-on-iphone',
    title: 'An invite link on an iPhone: the app, or the website',
    async run(page) {
      await page.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', platform: 'iPhone' });
      try {
        await page.goto('/join?ref=miraplays');
        await page.waitFor({ text: 'Get CourtSide to play with @miraplays' }, 45000);
        await page.waitFor({ label: 'Get the iPhone app' });
        await page.waitFor({ label: 'Copy miraplays' });
        await page.tap({ label: 'Use the website instead' });
        await page.waitUntil(() => page.call(() => location.pathname === '/sign-in'), 15000, 'the website’s sign-up');
      } finally {
        await page.send('Emulation.setUserAgentOverride', PHONE_BROWSER);
        await page.eval("['courtside-ref', 'courtside-ref-court', 'courtside-campaign'].forEach((k) => localStorage.removeItem(k)); true");
      }
    },
    expect: [{ text: 'Create your account' }],
  },
  {
    // A friend's group link there (Dec 31, owner: "We can show the invite two friends to a group page"): the App Store tells
    // the app nothing about the link, so the page has the group's short code, for "Who invited you?".
    name: 'group-link-on-iphone',
    title: 'A group’s link on an iPhone: its code, then the app',
    async run(page) {
      await page.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', platform: 'iPhone' });
      try {
        await page.goto('/g/g-silverlake?ref=samhits&gc=k7q2m');
        await page.waitFor({ text: 'Join Sam’s hitting group' }, 45000);
        await page.waitFor({ label: 'Copy K7Q2M' });
        await page.waitFor({ label: 'Get the iPhone app' });
        await page.tap({ label: 'Use the website instead' });
        await page.waitUntil(() => page.call(() => location.pathname === '/sign-in'), 15000, 'the website’s sign-up');
      } finally {
        await page.send('Emulation.setUserAgentOverride', PHONE_BROWSER);
        await page.eval("['courtside-ref', 'courtside-ref-court', 'courtside-campaign', 'courtside-share-target'].forEach((k) => localStorage.removeItem(k)); true");
      }
    },
    expect: [{ text: 'Create your account' }],
  },
  // The peek (Oct 17, owner: "Build the peek"): open hits before an account.
  // Only public adults' hits: never Ella's (a teen) or Tomás's (no age on file).
  {
    name: 'peek',
    title: 'The peek: open hits, signed out',
    async run(page) {
      await page.goto('/peek');
      await page.waitFor({ text: 'Open hits near you' }, 45000);
      await page.waitFor({ text: 'Sam' });
      if (await page.find({ text: /Ella/ })) throw new Error('the peek shows a teen’s hit (Ella)');
      if (await page.find({ text: /Tomás|Harbor View/ })) throw new Error('the peek shows a hit by someone with no age on file (Tomás)');
    },
    expect: [{ text: 'Use my location' }, { text: 'Marcus' }, { label: 'I’m in' }, { text: 'Create a free account' }],
  },
  {
    name: 'peek-join',
    title: 'The peek: I\'m in asks for an account',
    async run(page) {
      await page.tap({ label: 'I’m in' });
      await page.waitFor({ text: /^Make a free account to join Sam’s hit/ });
      // No boxes, spot 10 (Nov 29, owner: "do login"): "Log in" as words beside the ink button, the two answers
      // on one row at this 390 width, as on his board. The bar's own pair under the dim is covered, so these are the
      // sheet's, read once the sheet has finished rising.
      const logIn = await page.waitForStill({ label: 'Log in' });
      const create = await page.waitForStill({ label: 'Create a free account' });
      if (Math.abs(logIn.y - create.y) > 4) throw new Error(`the join sheet's Log in and Create a free account are not on one row (Log in at ${Math.round(logIn.y)}, Create at ${Math.round(create.y)})`);
    },
    expect: [{ label: 'Create a free account' }, { label: 'Log in' }, { label: 'Not now' }],
  },
  {
    name: 'peek-empty',
    title: 'The peek: nothing near yet',
    async run(page) {
      await page.goto('/peek?peek=empty');
      await page.waitFor({ text: 'No open hits near you yet' }, 45000);
      // No boxes (owner, Nov 29: "Ship all others"; src/features/noBoxes): the note's way on is the ink button,
      // filled in the theme's own text colour (the headline's), not a green box.
      const ink = await page.eval(`(() => {
        const button = [...document.querySelectorAll('[role="button"]')].find((e) => e.getAttribute('aria-label') === 'Schedule the first hit');
        const heading = [...document.querySelectorAll('[role="heading"]')].find((e) => e.textContent.trim() === 'No open hits near you yet');
        if (!button || !heading) return 'the button or the heading is missing';
        // The fill is on a layer of its own under the word (it eases from waiting to ready), the button's first child.
        const fill = getComputedStyle(button.firstElementChild || button).backgroundColor, text = getComputedStyle(heading).color;
        return fill === text ? 'ink' : 'filled ' + fill + ', the words are ' + text;
      })()`);
      if (ink !== 'ink') throw new Error(`"Schedule the first hit" is not the no-boxes ink button (${ink}; NO_BOXES_LIVE in src/features/noBoxes/noBoxes.ts)`);
    },
    expect: [{ text: /^Be the first to schedule one/ }, { label: 'Schedule the first hit' }, { text: 'Create a free account' }],
  },
  // Guest mode (Oct 17, owner: "we still want people to be able to read discussions etc, or even
  // view videos ... it's just when you want to actually do something that requires profile it will
  // make you sign up"). Signed out on the web the app opens read-only on the Feed. Only public
  // adults' posts, threads and replies show: never Ella or Leo (teens, private), never Tomás, Mira,
  // June, Dev or Nadia (no age on file).
  // A thread link opened straight away, signed out (found in review, Oct 17): the guest's first
  // page lands after the thread and used to wipe its replies. Tomás's reply must still be there
  // once that page is in (the demo's two delays, with room to spare).
  {
    name: 'guest-thread-link',
    title: 'Guest mode: a thread link, opened straight away',
    async run(page) {
      await page.goto('/question/q1');
      await page.waitFor({ text: /^Tomás/ }, 45000);
      await sleep(2500);
      await page.waitFor({ text: /^Tomás/ }, 2000);
      if (await page.find({ text: 'Join CourtSide to see this' })) throw new Error('the thread fell back to the locked card');
      await guestShowsOnlyAdults(page);
    },
    expect: [{ text: /^Full poly at 4\.0/ }, { label: 'Reply to this thread' }],
  },
  // A clip from a link (owner, Oct 17: "if someone clicked a Reddit link ... view videos") opens in
  // the app's own feed page, the clip in place with its like button, not a still card.
  {
    name: 'guest-post-link',
    title: 'Guest mode: a clip link plays in the feed page',
    async run(page) {
      await page.goto('/post/p-court-1');
      await page.waitFor({ text: /^Inside-out forehand drill/ }, 45000);
      await page.waitFor({ label: /^Like( clip|\. Hold to see who liked it)$/ }, 30000);
      if (await page.find({ text: 'Join CourtSide to see this' })) throw new Error('a guest got the locked card for a public adult’s clip');
      await guestShowsOnlyAdults(page);
    },
    expect: [{ label: /^Like( clip|\. Hold to see who liked it)$/ }],
  },
  {
    name: 'guest-feed',
    title: 'Guest mode: the Feed, signed out',
    async run(page) {
      await page.goto('/');
      await page.waitFor({ label: 'CourtSide for iPhone' }, 45000);
      await page.waitFor({ label: FEED_LIKE }, 45000);
      await guestShowsOnlyAdults(page);
      // The new Feed: a guest's has Posts and Discussions (no friends, so no Activities), and Log in at its top.
      if (NEW_FEED && await page.find({ label: 'Activities' })) throw new Error('a guest’s Feed shows Activities');
    },
    // The tester is an Android phone: the strip says the iPhone app is there and Android is coming,
    // with no "Get the app" button (that is for iPhones and iPads only, Oct 22 sweep item 50).
    expect: [{ text: 'iPhone app · Android coming soon' }, { label: 'Create' }, { label: 'Feed' }, ...(NEW_FEED ? [{ label: 'Posts' }, { label: 'Discussions' }, { label: 'Sign up' }, { label: 'Log in' }] : [])],
    // Sign up beside Log in (sweep Dec 15, owner: "All of these are good") opens the form on Create your account.
    after: async (page) => {
      if (!NEW_FEED) return;
      await page.tap({ label: 'Sign up' });
      await page.waitUntil(() => page.call(() => location.pathname === '/sign-in'), 15000, 'Sign up to open the sign-in page');
      await page.waitFor({ text: 'Create your account' }, 15000);
      await page.goto('/');
      await page.waitFor({ label: FEED_LIKE }, 45000);
    },
  },
  {
    name: 'guest-like',
    title: 'Guest mode: a like asks to join',
    async run(page) {
      await page.tap({ label: FEED_LIKE });
      // The plain letter (Nov 28, owner: "i think d is solid"): the clip's author first, then the ask.
      await page.waitFor({ text: ASK_WORDS.like });
      await page.waitFor({ text: ASK_WORDS.likeLine });
      // The focus goes into the prompt when it opens (review, Nov 28: the entering animation used to swallow it).
      await page.waitUntil(() => page.call(() => !!document.activeElement?.closest('[role=dialog]')), 3000, 'the focus to go into the join prompt');
    },
    expect: [{ label: ASK_WORDS.join }, { label: 'Log in' }, { label: 'Get the iPhone app' }, { label: 'Close' }],
    after: async (page) => {
      await page.tap({ label: 'Close' });
      await page.gone({ text: ASK_WORDS.like });
      // The heart never fills for a guest: the like did not count.
      if (await page.find({ label: /^Unlike/ })) throw new Error('a guest’s like filled the heart');
      // A post's ••• menu asks to join too, and (found in review, Oct 17) still offers the no-account report.
      // It comes back to the Feed's own page, whose clip is not in its address: so no "we'll bring you straight back".
      await page.tap({ label: 'More options' });
      await page.waitFor({ text: ASK_WORDS.menu });
      await page.waitFor({ text: 'Email us about it' });
      if (JOIN_LOOK === 'plain') await page.waitFor({ text: 'It’s free.' });
      if (await page.find({ text: /bring you straight back/ })) throw new Error('the Feed’s ••• ask promises to bring them back, with no post to bring them back to');
      await page.tap({ label: 'Close' });
      await page.gone({ text: ASK_WORDS.menu });
      if (JOIN_LOOK !== 'plain') return;
      // "We'll bring you straight back here" is true: either button remembers the clip's own page (the Feed
      // keeps no clip in its address), which the app opens once they are in (useShareLanding).
      await page.tap({ label: FEED_LIKE });
      await page.waitFor({ text: ASK_WORDS.like });
      await page.tap({ label: 'Log in' });
      await page.waitUntil(() => page.call(() => location.pathname === '/sign-in'), 15000, 'Log in to open the sign-in page');
      const back = await page.call(() => { try { return JSON.parse(localStorage.getItem('courtside-share-target') || 'null')?.href ?? null; } catch { return null; } });
      if (!/^\/post\/[^/?#]+$/.test(back ?? '')) throw new Error(`Log in did not remember the clip to come back to (remembered ${back ?? 'nothing'})`);
      // Back to the Feed as a guest, with nothing waiting, for the steps after this one.
      await page.call(() => { localStorage.removeItem('courtside-share-target'); });
      await page.goto('/');
      await page.waitFor({ label: FEED_LIKE }, 45000);
    },
  },
  // A coach's link opened signed out (Dec 30): the open times to read, the ask at Book, and the picked time kept through it.
  {
    name: 'guest-lesson',
    title: 'Guest mode: a coach’s open times, and Book asks to join',
    async run(page) {
      await page.goto('/coach/co-tomas');
      await page.waitFor({ label: /^Book \w+, \w+ \d+ at / }, 45000);
      await page.reveal({ label: /^Book \w+, \w+ \d+ at / });
      await page.tap({ label: /^Book \w+, \w+ \d+ at / });
      await page.waitFor({ text: 'Pick a day' });
      if (await page.find({ text: 'It’s for my child' })) throw new Error('a guest sees the questions for the coach');
      await page.tap({ label: /^Book it, / });
    },
    expect: [{ label: ASK_WORDS.join }, { label: 'Log in' }, { label: 'Close' }],
    after: async (page) => {
      await page.tap({ label: 'Log in' });
      await page.waitUntil(() => page.call(() => location.pathname === '/sign-in'), 15000, 'Log in to open the sign-in page');
      const back = await page.call(() => { try { return JSON.parse(localStorage.getItem('courtside-share-target') || 'null')?.href ?? null; } catch { return null; } });
      if (!/^\/book-lesson\?coach=.+&start=.+&minutes=\d+&people=1$/.test(back ?? '')) throw new Error(`Log in did not remember the lesson time (remembered ${back ?? 'nothing'})`);
      await page.call(() => { localStorage.removeItem('courtside-share-target'); });
      await page.goto('/');
      await page.waitFor({ label: FEED_LIKE }, 45000);
    },
  },
  // The plain letter over a clip's comments (review, Nov 28). Only while it is the look: X's prompt, rolled back, is as it was.
  ...(JOIN_LOOK === 'plain' ? [{
    name: 'guest-comments-ask',
    title: 'Guest mode: a comment asks to join over the comments, and Esc closes only the ask',
    async run(page) {
      await page.tap({ label: FEED_COMMENTS });
      await page.waitFor({ text: /^Comments( · \d+)?$/ });
      await page.tap({ label: /^Add a comment/ });
      await page.waitFor({ text: /^\S+ posted this\. Join to comment\.$/ });
      await page.waitUntil(() => page.call(() => !!document.activeElement?.closest('[role=dialog]')), 3000, 'the focus to go into the join prompt');
      // Esc is heard by the ask before the comments underneath: it closes the ask and leaves the comments up.
      await page.key('Escape');
      await page.gone({ text: /Join to comment\.$/ });
    },
    expect: [{ text: /^Comments( · \d+)?$/ }, { label: /^Add a comment/ }],
    after: async (page) => {
      // From the comments, either button remembers the clip's own page: the comments' own address, opened
      // once they are in, would sit beside whichever clip the Feed starts on, not this one.
      await page.tap({ label: /^Add a comment/ });
      await page.waitFor({ text: /Join to comment\.$/ });
      await page.tap({ label: 'Log in' });
      await page.waitUntil(() => page.call(() => location.pathname === '/sign-in'), 15000, 'Log in to open the sign-in page');
      const back = await page.call(() => { try { return JSON.parse(localStorage.getItem('courtside-share-target') || 'null')?.href ?? null; } catch { return null; } });
      if (!/^\/post\/[^/?#]+$/.test(back ?? '')) throw new Error(`Log in from the comments did not remember the clip's own page (remembered ${back ?? 'nothing'})`);
      await page.call(() => { localStorage.removeItem('courtside-share-target'); });
      await page.goto('/');
      await page.waitFor({ label: FEED_LIKE }, 45000);
    },
  }] : []),
  {
    name: 'guest-thread',
    title: 'Guest mode: Discussions and a thread',
    async run(page) {
      if (ONE_COMMUNITY) await pickFeedSection(page, 'Discussions');
      else {
        await page.tap({ label: 'Community' });
        await page.tap({ text: 'Discussions' });
      }
      await page.tap({ text: /^Full poly at 4\.0/ });
      await page.waitFor({ text: /^Tomás/ }, 30000);
      await guestShowsOnlyAdults(page);
      await page.tap({ label: 'Reply to this thread' });
      await page.waitFor({ text: ASK_WORDS.reply });
      // The thread has its own address, so coming back to it once they are in is true here.
      if (ASK_WORDS.replyLine) await page.waitFor({ text: ASK_WORDS.replyLine });
      await page.tap({ label: 'Close' });
      await page.gone({ text: ASK_WORDS.reply });
      // Share is the one icon at the top; Report is in the "⋯" menu (Oct 29, owner), and still asks a guest to join.
      await page.tap({ label: 'More options' });
      await page.tap({ label: 'Report this thread' });
      await page.waitFor({ text: ASK_WORDS.report });
      await page.waitFor({ text: 'Email us about it' });
      await page.tap({ label: 'Close' });
      await page.gone({ text: ASK_WORDS.report });
    },
    expect: [{ text: 'Replies' }, { label: 'Share this thread' }, { label: 'More options' }],
  },
  {
    name: 'guest-community',
    title: 'Guest mode: Community is a courts-only map and open hits, no players map, no people',
    async run(page) {
      if (ONE_COMMUNITY) {
        // One page: Back is the Feed's Discussions, where the thread was opened. By the browser's own Back here: the
        // router used to lose its place after one, and Community, tapped next, left the site for a blank page
        // (patches/expo-router+57.0.24.patch, which an older node_modules does not have yet).
        await page.eval('void history.back()');
        await page.waitFor({ text: /^\d+ threads?$/ });
        await page.eval('window.smokeSameVisit = true');
        await page.tap({ label: 'Community' });
        await sleep(1000);
        if (!await page.eval('window.smokeSameVisit === true')) throw new Error('after the browser’s own Back, tapping Community left the site (if this folder’s packages are older than patches/, run npx patch-package and try again)');
      } else {
        await page.tap({ label: 'Go back' });
        await page.tap({ text: 'Find Players' });
      }
      // The courts-only map (Oct 29): its own label, and one small round locate button on it that asks for Location
      // only on a tap (Nov 28: the 'Show courts near me' row under the map is gone; no 'Use my location' button either).
      await page.waitFor({ label: 'Map of courts near you', any: true });
      await page.waitFor({ label: 'Show courts near me' });
      if (ONE_COMMUNITY) await communityIsOnePage(page);
      if (await page.find({ text: 'Show courts near me' }) || await page.find({ text: 'Nobody sees where you are' })) throw new Error('the guest Community screen still shows the row under the map');
      await page.waitFor({ text: 'Open hits' });
      if (await page.find({ text: 'Use my location' })) throw new Error('the guest Community screen still shows a second Use my location button');
      if (await page.find({ label: MAP_CARD, any: true })) throw new Error('a guest sees the players map');
      if (await page.find({ label: 'Up to hit', any: true }) || await page.find({ text: 'Up to hit', any: true })) throw new Error('a guest sees Up to hit');
      if (await page.find({ text: 'Up to hit', any: true })) throw new Error('a guest sees who is up to hit');
      await guestShowsOnlyAdults(page);
      // The first open hit sits under the map now: scrolled up to it, as a thumb would.
      await page.reveal({ label: 'I’m in' });
    },
    expect: [{ label: 'I’m in' }, { label: 'Log in' }],
  },
  // What a guest's swipe from the Feed slides in is a copy of Community as it last stood: its map and its hits are there from
  // the first moment, not only once it has landed (Oct 22, owner: "Nothing framing in or out"). Looked at with the finger
  // still down, so nothing here hangs on timing.
  ...(ONE_COMMUNITY ? [{
    name: 'guest-community-swipe',
    title: 'Guest mode: a swipe from the Feed brings Community in whole, map and hits',
    async run(page) {
      const shows = `(() => {
        // Part of the way, the copy is at the left; the page itself goes right with the Feed, out of sight under it.
        const card = [...document.querySelectorAll('[aria-label="Map of courts near you"]')].filter((e) => e.getBoundingClientRect().width > 0).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)[0];
        if (!card) return null;
        const copy = card.closest('[aria-hidden="true"]');
        const drawing = card.querySelector('canvas');
        let up = 1;
        for (let el = drawing; el && el !== card; el = el.parentElement) up *= Number(getComputedStyle(el).opacity);
        const hits = [...(copy ?? document).querySelectorAll('[role="button"]')].filter((e) => e.textContent.trim() === 'I’m in' && e.getBoundingClientRect().width > 0).length;
        // (The copy's drawing is a still, so its picture can be read: a blank one has a single colour.)
        const ctx = copy && drawing ? drawing.getContext('2d') : null;
        const px = ctx && drawing.width ? new Uint32Array(ctx.getImageData(0, 0, drawing.width, drawing.height).data.buffer) : null;
        return { copy: !!copy, words: card.innerText.replace(/\\s+/g, ' ').trim(), hits, map: !!drawing && drawing.getBoundingClientRect().width > 0 && up > 0.99, blank: px ? px.every((v) => v === px[0]) : null };
      })()`;
      await page.reveal({ label: 'Show courts near me' });
      let here = null;
      await page.waitUntil(async () => { here = await page.eval(shows); return here?.map; }, MAP_TIMEOUT, 'the map').catch(() => log('the guest’s map did not draw (its server out of reach?): only the hits are checked'));
      if (!here?.hits) throw new Error('Community shows no open hits before the swipe');
      await page.tap({ label: 'Feed' });
      await pickFeedSection(page, 'Posts');
      let copied = null;
      await page.flick({ label: /^Kai's clip/ }, 1, undefined, async () => { await sleep(120); copied = await page.eval(shows); });
      log(`Community: ${JSON.stringify(here)}; the copy a swipe brings in: ${JSON.stringify(copied)}`);
      if (!copied?.copy) throw new Error('a swipe right from the Feed’s Posts does not bring Community in');
      if (copied.hits !== here.hits || !/open hits?/.test(copied.words)) throw new Error(`a guest’s swipe brings Community in without its hits (${copied.hits} of ${here.hits}; its map says "${copied.words}")`);
      if (here.map && (!copied.map || copied.blank)) throw new Error('a guest’s swipe brings Community in with an empty map');
      await page.waitForStill({ label: 'Show courts near me' });
    },
    expect: [{ label: 'Log in' }],
  }] : []),
  // An old link or bookmark to Community's Discussions, or to one of its topics, opens the Feed's, on that topic.
  ...(ONE_COMMUNITY ? [{
    name: 'guest-old-address',
    title: 'Guest mode: an old address of Community’s Discussions opens the Feed’s, on its topic',
    async run(page) {
      const onDiscussions = async (what) => {
        const tab = await page.eval(`document.querySelector('[role="tab"][aria-label="Discussions"]')?.getAttribute('aria-selected')`);
        if (tab !== 'true') throw new Error(`${what} did not open the Feed’s Discussions (its word says selected: ${tab})`);
      };
      // The guest's one thread is about Gear: on Mental there is none. Mental is the last topic in the row, off a phone's
      // screen until the row slides to it.
      const onMental = async (what) => {
        await page.waitFor({ label: 'Log in' }, 45000);
        await page.waitFor({ text: 'No questions here' });
        await sleep(1500);
        if (await page.find({ text: /^Full poly at 4\.0/ })) throw new Error(`${what} opened Discussions on every topic, not the one it names`);
        const topic = await page.find({ text: 'Mental' });
        if (!topic || topic.covered) throw new Error(`${what} opened Discussions with the topic it names out of sight in the row of topics`);
        await onDiscussions(what);
      };
      await page.goto('/discuss?section=discussions&topic=mental');
      await onMental('the old address');
      // The address names them now, so a refresh opens them again (a page loaded since the refresh: the old one is marked).
      const address = await page.eval('window.smokeBefore = 1, location.pathname + location.search');
      if (address !== '/?section=discussions&topic=mental') throw new Error(`after an old address of Discussions the browser's address is ${address}`);
      await page.send('Page.reload', {});
      await page.waitUntil(() => page.eval('!window.smokeBefore && document.readyState === "complete"'), 30000, 'the page to load again');
      await onMental('a refresh');
      // One with its topic left empty opens them too, on All: the thread about Gear is there.
      await page.goto('/discuss?section=discussions&topic=');
      await page.waitFor({ label: 'Log in' }, 45000);
      await page.waitFor({ text: /^Full poly at 4\.0/ });
      await onDiscussions('an old address with its topic left empty');
    },
    expect: [{ label: 'Posts' }, { label: 'Discussions' }, { text: /^\d+ threads?$/ }],
  }] : []),
  {
    name: 'guest-profile',
    title: 'Guest mode: Profile shows the empty profile with the way in; the app bar closes',
    async run(page) {
      await page.tap({ label: 'Profile' });
      await page.waitFor({ text: /^Make a free account to post your clips/ });
      await page.tap({ label: 'Close the app banner' });
      await page.gone({ label: 'CourtSide for iPhone' });
    },
    expect: [{ text: 'Create a free account' }],
  },
  {
    name: 'sign-in',
    title: 'Log in to the demo',
    async run(page) {
      // Signed out on the web is guest mode now (Oct 17): sign-in is its own page.
      await page.goto('/sign-in');
      await page.tap({ label: 'Log in' }, 45000);
      // The demo form, not the real one: proof this build has no database behind it.
      await page.waitFor({ text: /^Demo build — no accounts, no database/ });
      await page.tap({ text: 'Enter' });
    },
    expect: [{ label: 'Community' }, ON_COMMUNITY],
  },
  {
    name: 'community-map',
    title: 'Community: the map card',
    async run(page) {
      await page.waitFor({ label: MAP_CARD });
      // Either the map draws (its canvas appears), or the app shows its own
      // "Map didn’t load" card. Never stuck on "Loading map…".
      const { index } = await page.waitForAny([{ css: 'canvas.maplibregl-canvas', any: true }, { text: 'Map didn’t load', any: true }], MAP_TIMEOUT);
      const mapDownload = page.failedElsewhere.find((f) => /tile|style|sprite|glyph|font|map/i.test(f.url));
      if (index === 0) {
        await page.gone({ label: 'Loading map' }, MAP_TIMEOUT);
      } else if (mapDownload) {
        // The map server could not be reached (GitHub's network, or theirs): the
        // card is the app doing the right thing, so it is noted, not failed.
        page.warnings.push(`the map server could not be reached (${new URL(mapDownload.url).host}: ${mapDownload.error}), so the map card showed "Map didn’t load"`);
      } else {
        throw new Error('the map card says "Map didn’t load", though the map server answered');
      }
      // Oct 28: with People you may know and the city board for everyone, Open hits sits further down: check what is
      // on screen first (the Up to hit row, the card's Up to hit), then scroll to Open hits.
      await page.waitFor({ text: 'Up to hit' }, 20000);
      await page.waitFor({ label: /^Up to hit\. Friends who follow you back see you / }, 20000);
      await page.reveal({ text: 'Open hits' }, 20000);
    },
    // Open hits sits further down since the map card grew to 400 (Oct 25): on the page, maybe below the bar.
    // Up to hit (was Check in, then Light up; migration 189, Apple 5.1.2(i)): the card's own button; never shared on its own.
    expect: [{ text: 'Open hits' }],
  },
  {
    // Oct 22, owner: "The map blips in". A search hides the map card rather than taking it down, so
    // clearing the search finds the very same map, already drawn, not a new one drawing in front of you.
    name: 'community-search-keeps-map',
    title: 'Community: a search keeps the map card',
    async run(page) {
      const marked = await page.eval(`(() => { const c = document.querySelector('canvas.maplibregl-canvas'); if (!c) return false; c.dataset.smokeKept = '1'; return true; })()`);
      // The step before scrolled down to Open hits: back up to the search box first.
      await page.reveal({ label: 'Search players, courts or places' }, 20000);
      await page.tap({ label: 'Search players, courts or places' });
      await page.type('zz');
      await page.tap({ label: 'Cancel search' });
      await page.waitFor({ label: MAP_CARD });
      // The card shows its map, its picture or its own "didn't load": never an empty box.
      const shown = await page.eval(`(() => { const c = document.querySelector('canvas.maplibregl-canvas'); return { canvas: !!c, kept: !!(c && c.dataset.smokeKept === '1'), failed: document.body.innerText.includes('Map didn’t load') }; })()`);
      if (!shown.canvas && !shown.failed) throw new Error('after a search, the map card has neither its map nor "Map didn’t load"');
      if (marked && !shown.kept) throw new Error('clearing the search built a new map instead of keeping the one already drawn');
    },
    expect: [{ text: 'Up to hit' }],
  },
  {
    // Jan 1, owner, of a search for "Jjk" that listed a school, a hamlet and a road in three other states: "Has to be better".
    name: 'community-search',
    title: 'Community: the search opens on a tap, lists one kind under another, and says when there is nothing',
    async run(page) {
      const box = { label: 'Search players, courts or places' };
      await page.reveal(box, 20000);
      await page.tap(box);
      await page.waitFor({ label: 'Cancel search' });
      await page.waitFor({ text: 'Players to find' });
      await page.type('park');
      await page.waitFor({ text: 'Courts' });
      const order = await page.eval(`['Players', 'Courts'].map((t) => [...document.querySelectorAll('[role="heading"]')].find((e) => e.textContent === t && e.getBoundingClientRect().height > 0)?.getBoundingClientRect().top ?? null)`);
      if (order.some((y) => y === null) || order[0] >= order[1]) throw new Error(`players should be listed over courts (${JSON.stringify(order)})`);
      await page.tap({ label: 'Clear search' });
      await page.type('zzqx');
    },
    // (Its button, Invite a friend, waits for the world's map to answer, which a test machine may not reach.)
    expect: [{ text: 'Nothing for “zzqx”' }],
    after: async (page) => { await page.tap({ label: 'Cancel search' }); await page.waitFor({ label: MAP_CARD }); },
  },
  // (Only while Community has its two sections: with Discussions under the Feed alone, community-one-page below.)
  ...(ONE_COMMUNITY ? [] : [{
    name: 'community-discussions',
    title: 'Community: Discussions',
    async run(page) {
      await page.tap({ text: 'Discussions' });
    },
    expect: [{ text: /^\d+ threads?$/ }],
    after: async (page) => { await page.tap({ text: 'Find Players' }); },
  },
  {
    // Oct 22, owner: "It should be a fucking smooth swipe. Nothing framing in or out". Each section is its
    // own scroller under a row that stays put: a tab tap and a finger's swipe between them move only the
    // two pages sideways. Every frame is measured: the header, the section row and the bottom bar never
    // move by even a pixel, neither section scrolls or changes height, the section beside the page is laid
    // out the whole time (never display:none), and Find Players is back exactly where it was left.
    name: 'community-swipe-still',
    title: 'Community: a swipe and a tab tap move nothing but the sections',
    async run(page) {
      await page.waitForStill({ text: 'Find Players' });
      const players = '[data-testid="pane-discuss:players"]';
      const threads = '[data-testid="pane-discuss:discussions"]';
      // Find Players well down its page (as far as it goes, up to 600), Discussions a little way down its own.
      const left = await page.waitUntil(() => page.eval(`(() => {
        const el = document.querySelector('${players}');
        if (!el || el.scrollHeight - el.clientHeight < 100) return false;
        el.scrollTop = Math.min(600, el.scrollHeight - el.clientHeight);
        return Math.round(el.scrollTop) || false;
      })()`), 15000, 'Find Players to scroll');
      const threadsLeft = await page.eval(`(() => { const el = document.querySelector('${threads}'); el.scrollTop = Math.min(120, el.scrollHeight - el.clientHeight); return Math.round(el.scrollTop); })()`);
      await sleep(900);
      // At rest the section beside the page is hidden from view and from taps, never taken out of the layout.
      const rest = await page.eval(`(() => {
        const pane = document.querySelector('${threads}');
        let n = pane; while (n && !(n.parentElement && n.parentElement.children.length === 2 && getComputedStyle(n).position === 'absolute')) n = n.parentElement;
        return n ? getComputedStyle(n).visibility + ',' + (n.inert ? 'inert' : 'live') + ',' + getComputedStyle(n).display : 'missing';
      })()`);
      if (rest !== 'hidden,inert,flex') throw new Error(`Discussions at rest beside the page is "${rest}", not hidden, inert and laid out`);
      // From here on, every frame is noted.
      await page.eval(`(() => {
        const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 2) / 2).join(','); };
        const title = [...document.querySelectorAll('div,span,h1')].find((el) => el.childElementCount === 0 && el.textContent === 'Community' && el.getBoundingClientRect().height > 0);
        const row = document.querySelector('[role="tab"]')?.parentElement;
        const bar = document.querySelector('[aria-label="Feed"]');
        const panes = ['${players}', '${threads}'].map((s) => document.querySelector(s));
        // Each section's own content: the column inside its scroller, and the blocks in it.
        const bodies = panes.map((p) => p?.firstElementChild?.firstElementChild ?? null);
        const look = (el) => { const cs = getComputedStyle(el); return cs.opacity + '|' + cs.transform + '|' + cs.display + '|' + cs.visibility; };
        // Every element's look before anything moves: anything that later looks different is a change.
        const before = new Map();
        panes.forEach((p) => p && p.querySelectorAll('*').forEach((el) => before.set(el, look(el))));
        const touched = new Set();
        const changes = [];
        const added = [];
        const watch = new MutationObserver((list) => list.forEach((m) => {
          if (m.type === 'attributes') touched.add(m.target);
          else m.addedNodes.forEach((n) => { if (n.nodeType === 1) added.push((n.textContent || n.tagName).slice(0, 40)); });
        }));
        panes.forEach((p) => p && watch.observe(p, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true }));
        const canvas = panes[0]?.querySelector('canvas');
        const frames = [];
        window.__still = { frames, changes, added, on: true, watch };
        const tick = () => {
          if (!window.__still.on) return;
          touched.forEach((el) => {
            const was = before.get(el);
            const now = look(el);
            if (was !== undefined && was !== now) changes.push((el.getAttribute('aria-label') || el.textContent || el.tagName).slice(0, 40) + ': ' + was + ' -> ' + now);
          });
          touched.clear();
          // What is drawn in the middle of the screen: some of a section's content, never a blank.
          // (The section most in view, by where it sits; a visible element of it inside the screen's middle band.)
          const shown = panes.filter(Boolean).sort((a, b) => Math.abs(a.getBoundingClientRect().left) - Math.abs(b.getBoundingClientRect().left))[0];
          let drawn = false;
          if (shown && getComputedStyle(shown).visibility === 'visible') {
            for (const el of shown.querySelectorAll('div,span,img,canvas')) {
              const r = el.getBoundingClientRect();
              if (r.width > 0 && r.height > 0 && r.bottom > 250 && r.top < 650 && r.right > 0 && r.left < innerWidth && el.childElementCount === 0) { drawn = true; break; }
            }
          }
          frames.push({
            title: rect(title), row: rect(row), bar: rect(bar),
            tops: panes.map((p) => (p ? Math.round(p.scrollTop) : -1)).join(','),
            heights: panes.map((p) => (p ? p.scrollHeight : -1)).join(','),
            // Each section's first content block, how far down the screen: a vertical jump shows here.
            firstTop: bodies.map((b) => (b?.firstElementChild ? Math.round(b.firstElementChild.getBoundingClientRect().top * 2) / 2 : 'none')).join(','),
            blocks: bodies.map((b) => (b ? [...b.children].map((c) => Math.round(c.getBoundingClientRect().height)).join('/') : 'none')).join(' ; '),
            canvas: canvas ? canvas.width + 'x' + canvas.height : 'none',
            drawn,
            hidden: panes.map((p) => { let n = p; while (n && n !== document.body) { if (getComputedStyle(n).display === 'none') return 'none'; n = n.parentElement; } return 'ok'; }).join(','),
            x: panes.map((p) => (p ? Math.round(p.getBoundingClientRect().left) : 0)).join(','),
          });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        return true;
      })()`);
      const drag = async (y, from, step, startHold = 16) => {
        await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y, radiusX: 2, radiusY: 2, force: 1, id: 1 }] });
        await sleep(startHold);
        for (let i = 1; i <= 14; i += 1) {
          await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + i * step, y, radiusX: 2, radiusY: 2, force: 1, id: 1 }] });
          await sleep(16);
        }
        await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await sleep(900);
      };
      // A tab tap to Discussions; a finger's swipe back to Find Players, begun on a thread's card;
      // a tap to Discussions again and one back to Find Players.
      const tabAt = async (text) => page.waitForStill({ text });
      let tab = await tabAt('Discussions');
      await page.tapAt(tab.x, tab.y);
      await sleep(800);
      const card = await page.eval(`(() => {
        const pane = document.querySelector('${threads}');
        const el = [...pane.querySelectorAll('[tabindex="0"]')].find((e) => { const r = e.getBoundingClientRect(); return r.top > 250 && r.top < 650 && r.width > 200 && r.left >= 0 && r.left < 60; });
        if (!el) return null; const r = el.getBoundingClientRect(); return { y: Math.round(r.top + Math.min(40, r.height / 2)) };
      })()`);
      await drag(card ? card.y : 520, 40, 22);
      tab = await tabAt('Discussions');
      await page.tapAt(tab.x, tab.y);
      await sleep(800);
      tab = await tabAt('Find Players');
      await page.tapAt(tab.x, tab.y);
      await sleep(800);
      const report = await page.eval(`(() => { window.__still.on = false; window.__still.watch.disconnect(); return JSON.stringify(window.__still); })()`);
      const { frames, changes, added } = JSON.parse(report);
      if (frames.length < 40) throw new Error(`only ${frames.length} frames were measured`);
      const moves = new Set(frames.map((f) => f.x)).size;
      for (const key of ['title', 'row', 'bar', 'tops', 'heights', 'firstTop', 'blocks', 'canvas']) {
        const seen = [...new Set(frames.map((f) => f[key]))];
        if (seen.length > 1) throw new Error(`${key} changed during the taps and the swipe (${seen.slice(0, 4).join(' | ')})`);
        if (seen[0] == null) throw new Error(`could not find the ${key} to measure`);
      }
      if (frames.some((f) => f.hidden.includes('none'))) throw new Error('a section was taken out of the layout (display:none) during the swipe');
      const blank = frames.filter((f) => !f.drawn).length;
      if (blank) throw new Error(`${blank} frame(s) showed no section content mid-screen`);
      if (changes.length) throw new Error(`${changes.length} element(s) in the sections changed look mid-move: ${changes.slice(0, 3).join(' ; ')}`);
      if (added.length) throw new Error(`${added.length} element(s) were added to the sections mid-move: ${added.slice(0, 3).join(' ; ')}`);
      if (moves < 20) throw new Error(`the sections only took ${moves} places across the moves: the tab taps did not slide`);
      const back = await page.eval(`Math.round(document.querySelector('${players}').scrollTop)`);
      if (Math.abs(back - left) > 1) throw new Error(`Find Players came back at ${back}, not where it was left (${left})`);
      const threadsBack = await page.eval(`Math.round(document.querySelector('${threads}').scrollTop)`);
      if (Math.abs(threadsBack - threadsLeft) > 1) throw new Error(`Discussions came back at ${threadsBack}, not where it was left (${threadsLeft})`);
      log(`still: ${frames.length} frames, ${moves} section places, header/row/bar/scroll/blocks/canvas unchanged, ${changes.length} look changes`);
      if (process.env.SMOKE_STILL_OUT) fs.writeFileSync(process.env.SMOKE_STILL_OUT, JSON.stringify({ frames: frames.length, moves, left, threadsLeft, back, threadsBack, changes, added, sample: frames.filter((_, i) => i % 10 === 0) }, null, 1));
      // Back to their tops for the steps after.
      await page.eval(`(() => { document.querySelector('${players}').scrollTop = 0; document.querySelector('${threads}').scrollTop = 0; return true; })()`);
      await sleep(400);
    },
    // Oct 28: with People you may know and the city board for everyone, Open hits is below the screen at the top of
    // Find Players; Up to hit (just under the map) shows the page came back.
    expect: [{ text: 'Find Players' }, { text: 'Up to hit', any: true }],
  }]),
  {
    name: 'feed',
    title: 'Feed tab',
    async run(page) {
      await page.tap({ label: 'Feed' });
      if (NEW_FEED) {
        // The new Feed (Dec 6): the gallery's cards, never For you's pages (their blurred sides and boxed stats), and
        // no group words in a top row: the groups are "Your groups" at the top of Posts, as on the iPhone.
        await page.waitFor({ label: FEED_COMMENTS }, 20000);
        if (await page.find({ label: 'For you' }) || await page.find({ label: 'Clip comments' })) throw new Error('the website’s Feed still shows For you’s pages');
        if (await page.find({ label: /^Find or start a group/ })) throw new Error('the website’s Feed still has the groups’ top row');
      }
    },
    // The demo is in 2 groups: the top row's "+" (Find groups) must still be on screen (Oct 7); on the new Feed, the
    // "Your groups" row at the top of Posts.
    expect: NEW_FEED
      ? [{ label: 'Activities' }, { label: 'Posts' }, { label: 'Discussions' }, { label: FEED_COMMENTS }, { label: /^Your groups: / }]
      : [{ label: 'Clip comments' }, { label: 'For you' }, { label: /^Find or start a group/ }],
  },
  {
    // Oct 22 (owner: "You should be able to invite to a group too, also ppl should get notification
    // for that"): the demo's invites wait at the top of the Groups sheet (the Feed's "+"), with Join / Not now.
    name: 'group-invites-sheet',
    title: 'Groups sheet: invites first',
    // (The new Feed: "Your groups" at the top of Posts opens Groups, invites first, as on the iPhone.)
    async run(page) {
      await page.tap(NEW_FEED ? { label: /^Your groups: / } : { label: /^Find or start a group, 2 invites/ });
    },
    expect: [{ text: 'Invites' }, { label: 'Join Silver Lake sunrise' }, { label: 'Not now, Silver Lake sunrise' }],
    after: async (page) => { await page.tap({ label: NEW_FEED ? 'Go back' : 'Close' }); await page.gone({ label: 'Not now, Silver Lake sunrise' }); },
  },
  {
    name: 'clip-comments',
    title: 'A clip’s comments',
    async run(page) {
      // The first card's, scrolled clear of the tab bar (a new post leads Posts since Dec 19, its picture tall).
      await page.reveal({ label: FEED_COMMENTS });
      await page.tap({ label: FEED_COMMENTS });
      // Post one: it settles into the list (Oct 26: a short rise and fade, no coloured flash).
      await page.tap({ label: /^Add a comment/ });
      await page.type('Smoke test: nice rally');
      await page.tap({ label: 'Post comment' });
      await page.waitFor({ text: 'Smoke test: nice rally', any: true });
    },
    // The header counts it now ("Comments · 1").
    expect: [{ text: /^Comments( · \d+)?$/ }, { label: /^Add a comment/ }],
    after: async (page) => {
      await page.tap({ label: 'Close' });
      await page.gone({ label: /^Add a comment/ });
      // Back to the top (its tab again, as a person does), where the section words are.
      if (NEW_FEED) { await page.tap({ label: 'Feed' }); await page.waitFor({ label: 'Activities' }); }
    },
  },
  // Only while the website's Activities is a gallery (ACTIVITIES_LOOK_WEB in activitiesLook.ts): rolled back to 'now', the old pages have no such cards.
  ...(ACTIVITIES_GALLERY ? [{
    // Nov 28 (owner: "1 gallery is better"): Activities is one continuous list. Other people's sessions show only
    // with a photo or clip; a clip opens the full-screen reel (videos only) and back lands on the list where it was.
    // Later the same day (owner: "why are non activity stuff showing up on activity", "you should be able to tap into
    // photos too which will show a full screen version"): sessions only, and a photo opens full screen on one tap.
    name: 'activities-gallery',
    title: 'Activities: sessions only, a clip full screen and back to the same spot, a photo full screen',
    async run(page) {
      await pickFeedSection(page, 'Activities');
      await page.waitFor({ label: /^June's photo/ }, 20000);
      // Scrolled well down first, so a list that started over (back at the top) cannot pass for one that stayed.
      // The list itself (its aria-label; the tab button shares the name but does not scroll).
      const scrollerOf = ACTIVITIES_SCROLLER;
      const picked = await page.waitUntil(() => page.eval(`(() => {
        const list = ${scrollerOf};
        if (!list) return false;
        // A clip at least 500px down the list, put a third of the way down the screen; none drawn yet, scroll on and look again.
        const box = list.getBoundingClientRect();
        const clips = [...list.querySelectorAll('[aria-label*="s clip"]')];
        const far = clips.find((c) => c.getBoundingClientRect().top - box.top + list.scrollTop > 500);
        if (!far) { list.scrollTop = Math.min(list.scrollTop + 400, list.scrollHeight - list.clientHeight); return false; }
        list.scrollTop += far.getBoundingClientRect().top - window.innerHeight / 3;
        const r = far.getBoundingClientRect();
        if (list.scrollTop < 300 || r.top < 120 || r.bottom > window.innerHeight - 60) return false;
        return JSON.stringify({ label: far.getAttribute('aria-label'), top: Math.round(list.scrollTop) });
      })()`), 20000, 'a clip on screen with the list scrolled down');
      const { label, top } = JSON.parse(picked);
      await page.tap({ label });
      await page.waitFor({ label: 'Go back' }, 20000);
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label }, 20000);
      // Back on the list exactly where it was (the list did not jump or start over).
      const after = await page.waitUntil(() => page.eval(`(() => { const list = ${scrollerOf}; return list ? String(Math.round(list.scrollTop)) : false; })()`), 10000, 'the Activities list after back').then(Number);
      if (Math.abs(after - top) > 4) throw new Error(`back from the reel the Activities list moved: scrollTop ${top} before the clip, ${after} after`);
      // Sessions only: the whole list, top to bottom (it draws only what is near the screen, so it is read as it
      // scrolls), never shows the demo's posts that are not sessions (Mira's highlights clip, Sam's drill clip, your
      // own carousel of the park), and still shows the sessions with a picture.
      await page.eval(`(() => { const list = ${scrollerOf}; if (list) list.scrollTop = 0; return true; })()`);
      const seen = new Set();
      for (let i = 0, last = -1; i < 80; i++) {
        const at = JSON.parse(await page.eval(`(() => {
          const list = ${scrollerOf};
          if (!list) return JSON.stringify({ top: -1, labels: [] });
          const labels = [...list.querySelectorAll('[aria-label]')].map((el) => el.getAttribute('aria-label')).filter((l) => /'s (clip|photo)/.test(l));
          const top = Math.round(list.scrollTop);
          list.scrollTop = top + Math.round(list.clientHeight * 0.7);
          return JSON.stringify({ top, labels });
        })()`));
        at.labels.forEach((l) => seen.add(l));
        if (at.top === last) break;
        last = at.top;
        await sleep(200);
      }
      const notSessions = [...seen].filter((l) => /Match highlights|Clip · 0:24|Saturday at the park/.test(l));
      if (notSessions.length) throw new Error(`Activities shows posts that are not sessions: ${notSessions.join('; ')}`);
      if (![...seen].some((l) => /^June's photo/.test(l)) || ![...seen].some((l) => /'s clip/.test(l))) throw new Error(`Activities lost its sessions with a picture (saw: ${[...seen].join('; ') || 'nothing'})`);
      // A photo, tapped once: full screen (after the double-tap window), with who and when; × puts it back, and the
      // list is where it was.
      await page.reveal({ label: /^June's photo/ });
      const listTop = () => page.eval(`(() => { const list = ${scrollerOf}; return list ? Math.round(list.scrollTop) : -1; })()`);
      const beforePhoto = await listTop();
      await page.tap({ label: /^June's photo/ });
      // (The who-and-when line lets touches through to the photo under it: found by its words, not as the top element.)
      await page.waitFor({ text: /^June · /, any: true }, 10000);
      await page.waitFor({ label: 'Close' });
      await page.tap({ label: 'Close' });
      await page.gone({ text: /^June · /, any: true }, 10000);
      const afterPhoto = await listTop();
      if (Math.abs(afterPhoto - beforePhoto) > 4) throw new Error(`closing the full-screen photo moved the Activities list: scrollTop ${beforePhoto} before, ${afterPhoto} after`);
    },
    expect: [{ label: /^June's photo/ }, { label: 'Save this post', any: true }],
    // Scrolled back up the top row comes back in (it rides away with a scroll down), then For you again for the steps after.
    after: async (page) => { await page.reveal({ label: /^June's photo/ }); await pickFeedSection(page, FEED_HOME, 20000); await page.waitFor({ label: FEED_COMMENTS }); },
  }] : []),
  // Only for 'gallery-rollup' (Nov 28, owner: "Gallaty+ friends played"): the demo's friends with a session and no
  // photo (Tomás and Nadia, a few hours ago) are one "who played" row for their day; a tap opens their sessions in
  // place, another closes them. Read by its label's shape, not its exact words: after midnight the day's words (and
  // which day each session falls on) change.
  ...(ACTIVITIES_LOOK === 'gallery-rollup' ? [{
    name: 'activities-friends-played',
    title: 'Activities: the friends-played row opens in place, a session in it opens its stats, the row closes',
    async run(page) {
      await pickFeedSection(page, 'Activities');
      await page.waitFor({ label: /^June's photo/ }, 20000);
      await page.reveal({ testId: 'who-played' }, 20000);
      const { label } = await page.waitFor({ testId: 'who-played' });
      const m = /^(.+ played (?:today|yesterday|on .+)), show sessions$/.exec(label ?? '');
      if (!m) throw new Error(`the friends-played row reads "${label}"`);
      if (!/Tomás|Nadia/.test(m[1])) throw new Error(`the friends-played row names neither of the demo's friends: "${m[1]}"`);
      // Closed, its sessions are not drawn.
      if (await page.find({ testId: 'who-item', any: true })) throw new Error('the friends-played row shows its sessions before it is tapped');
      await page.tap({ label });
      // Opened in place: the same row says so (its words, aria-expanded), and the day's sessions sit under it.
      await page.waitFor({ label: `${m[1]}, hide sessions` });
      const state = await page.eval(`[...document.querySelectorAll('[data-testid="who-played"]')].map((el) => el.getAttribute('aria-expanded')).join(',')`);
      if (!/\btrue\b/.test(state)) throw new Error(`the opened friends-played row is not marked expanded (aria-expanded: ${state || 'none'})`);
      await page.waitFor({ label: /^(Tomás|Nadia) .*, .+\. .+ on court/ });
      page.whoPlayed = m[1];
      // A session in it opens its stats straight away (Nov 28, owner: "it will just open the stats instead of taking
      // to nother screen"), not the post; closed, the row is still open where it was.
      await page.tap({ label: /^(Tomás|Nadia) .*, .+\. .+ on court/ });
      // Its words standing still first: a tap in the sheet's first third of a second is the second half of a double tap to
      // the app, and closes nothing (DragSheet.web, OPEN_TAP_GUARD_MS). The page comes up fast enough now to be that quick.
      await page.waitForStill({ text: /^(PRACTICE|Practice) · / }, 15000);
      await sleep(400);
      await page.tap({ label: 'Close' });
      await page.gone({ text: /^(PRACTICE|Practice) · / }, 15000);
      await page.waitFor({ label: `${m[1]}, hide sessions` });
    },
    expect: [{ testId: 'who-item' }, { label: /played .+, hide sessions$/ }],
    // A second tap closes it again; then back to the top and For you for the steps after.
    after: async (page) => {
      await page.tap({ label: `${page.whoPlayed}, hide sessions` });
      await page.waitFor({ label: `${page.whoPlayed}, show sessions` });
      await page.gone({ testId: 'who-item' }, 10000);
      await page.reveal({ label: /^June's photo/ });
      await pickFeedSection(page, FEED_HOME, 20000);
      await page.waitFor({ label: FEED_COMMENTS });
    },
  }] : []),
  ...(ONE_COMMUNITY ? [{
    // Discussions, signed in, where it is now: the Feed's third section, a thread from it, and the thread's topic, which
    // comes back to it on that topic.
    name: 'feed-discussions',
    title: 'Feed: Discussions, a thread from it, and its topic’s threads',
    async run(page) {
      await pickFeedSection(page, 'Discussions');
      await page.waitFor({ text: /^\d+ threads?$/ });
      const all = (await page.find({ text: /^\d+ threads?$/ })).text;
      await page.tap({ text: /^Full poly at 4\.0/ });
      await page.waitFor({ label: 'Reply to this thread' });
      await page.tap({ label: 'Gear threads' });
      await page.gone({ label: 'Reply to this thread' });
      await page.waitFor({ text: /^Full poly at 4\.0/ });
      const gear = await page.waitUntil(async () => { const at = await page.find({ text: /^\d+ threads?$/ }); return at && !at.covered && at.text !== all ? at.text : null; }, 10000, `Discussions to show Gear's threads alone (it says "${all}" for every topic)`);
      log(`Discussions: ${all}; on Gear, ${gear}`);
      await page.tap({ text: 'All' });
    },
    expect: [{ label: 'Activities' }, { label: 'Posts' }, { label: 'Discussions' }, { text: /^\d+ threads?$/ }],
  }, {
    // Dec 14 (owner: take Discussions out of Community on the website): Community is the map's page alone, with no row of
    // sections over it. A finger's swipe goes from it straight on to the Feed's first section, and the swipe back brings
    // in the same map, already drawn (Oct 22, owner: "The map blips in").
    name: 'community-one-page',
    title: 'Community: one page with no Discussions, a swipe to the Feed, and the same map on the swipe back',
    async run(page) {
      await page.tap({ label: 'Community' });
      await page.waitForStill(ON_COMMUNITY);
      await communityIsOnePage(page);
      const marked = await page.eval(`(() => { const c = document.querySelector('canvas.maplibregl-canvas'); if (!c) return false; c.dataset.smokeSwiped = '1'; return true; })()`);
      // A slow drag let go short of half way stays on the map; the next page is another tab, and those turn sooner (Dec 14).
      await page.drag({ label: MAP_CARD }, -150);
      await sleep(700);
      const stayed = await page.eval('location.pathname');
      if (stayed !== '/discuss') throw new Error(`a slow drag over the map, let go well short of half way, turned the page (${stayed})`);
      await page.flick({ label: MAP_CARD }, -1);
      await page.waitFor({ label: 'Activities' }, 20000);
      const section = await page.eval(`document.querySelector('[role="tab"][aria-selected="true"][aria-label="Activities"]') ? 'Activities' : [...document.querySelectorAll('[role="tab"][aria-selected="true"]')].map((e) => e.getAttribute('aria-label')).join(', ')`);
      if (section !== 'Activities') throw new Error(`a swipe from Community landed on the Feed's ${section || 'nothing'}, not its first section, Activities`);
      // Where the finger goes down for the swipe back (the flick starts 110 px left of the photo's middle), written down
      // first, so a swipe that never turns the page says what it began on.
      const june = await page.waitForStill({ label: /^June's photo/ });
      const startedOn = await page.eval(`(() => { const x = ${june.x - 110}, y = ${june.y}; const el = document.elementFromPoint(x, y); if (!el) return 'nothing'; const named = el.closest('[aria-label]'); const surface = el.closest('[data-swipe-surface="true"]'); const ignored = el.closest('input,textarea,select,video,#topic-filter-strip,#who-to-follow,#stories-rail,#courts-near-strip,[data-swipe-ignore="true"]'); return (named ? named.getAttribute('aria-label').slice(0, 60) : el.tagName) + ' at ' + Math.round(x) + ',' + Math.round(y) + (ignored ? ', inside a strip the page swipe ignores (' + ignored.tagName + ')' : '') + (surface ? '' : ', outside every swipe surface'); })()`);
      await page.flick({ label: /^June's photo/ }, 1);
      let onPath = '?';
      await page.waitUntil(async () => (onPath = await page.eval('location.pathname')) === '/discuss', 20000,
        () => `the swipe back from the Feed to Community to turn the page (still on ${onPath}; the finger went down on ${startedOn})`);
      await page.waitForStill(ON_COMMUNITY, 20000);
      await communityIsOnePage(page);
      const kept = await page.eval(`!!document.querySelector('canvas.maplibregl-canvas[data-smoke-swiped]')?.checkVisibility()`);
      if (marked && !kept) throw new Error('the swipe back to Community built a new map instead of showing the one already drawn');
    },
    expect: [{ text: 'Up to hit' }, { label: 'Community' }],
  }] : []),
  {
    name: 'coaching',
    title: 'Coaching tab',
    async run(page) {
      await page.tap({ label: 'Coaching' });
    },
    // The coaches first (Dec 14): their faces, the box to ask in, the AI coach, then the questions.
    expect: [{ label: /^Tomás Herrera, / }, { label: 'Ask a coach a question' }, { label: 'AI coach' }, { text: 'Questions' }],
  },
  {
    name: 'coach-page',
    title: 'Coaching: a coach’s page',
    async run(page) {
      await page.tap({ label: /^Tomás Herrera, / });
    },
    expect: [{ label: 'Ask for free' }, { label: 'Message Tomás' }, { text: /^Teaches / }, { text: 'Book a lesson' }],
    // Their results stand under the lesson times: a scroll down, as a thumb would.
    after: async (page) => { await page.reveal({ text: 'Results' }); await page.tap({ label: 'Go back' }); await page.waitFor({ label: 'Ask a coach a question' }); },
  },
  {
    // Private lessons (migration 290): a free time on the coach's page, then the page it is booked on (that time picked
    // already, said back beside Book), booked, then the lesson itself.
    name: 'lesson-book',
    title: 'Coaching: book a lesson',
    async run(page) {
      await page.tap({ label: /^Tomás Herrera, / });
      await page.reveal({ label: /^Book \w+, \w+ \d+ at / });
      await page.tap({ label: /^Book \w+, \w+ \d+ at / });
      await page.waitFor({ text: 'Pick a day' });
      await page.tap({ text: 'With a friend' });
      await page.waitFor({ text: /in all, in person/ });
      await page.tap({ label: /^Book it, / });
      await page.waitFor({ text: 'Add to calendar' });
    },
    expect: [{ text: 'You’re booked' }, { text: 'Message Tomás' }],
    // Then the lesson's own sheet, from the coach's page: it can be cancelled there.
    after: async (page) => {
      await page.tap({ label: 'Go back' });
      await page.gone({ text: 'You’re booked' });
      await page.reveal({ label: /^Lesson, / });
      await page.tap({ label: /^Lesson, / });
      await page.waitFor({ text: 'Cancel lesson' });
      await page.tap({ label: 'Close' });
      await page.gone({ text: 'Cancel lesson' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'Ask a coach a question' });
    },
  },
  {
    name: 'coach-ask',
    title: 'Coaching: ask a question',
    async run(page) {
      await page.tap({ label: 'Ask a coach a question' });
      await page.waitFor({ label: 'Post to coaches', any: true });
    },
    expect: [{ placeholder: 'Ask a real coach, free' }, { label: 'Add a clip' }],
    after: async (page) => { await page.tap({ label: 'Go back' }); await page.waitFor({ label: 'Ask a coach a question' }); },
  },
  {
    name: 'coach-question',
    title: 'Coaching: a question and its answer',
    async run(page) {
      await page.reveal({ label: /^Second serve collapses under pressure/ });
      await page.tap({ label: /^Second serve collapses under pressure/ });
    },
    expect: [{ text: /^Neither, usually/ }],
    after: async (page) => { await page.tap({ label: 'Go back' }); await page.waitFor({ label: /^Second serve collapses under pressure/ }); },
  },
  {
    name: 'profile',
    title: 'Profile tab',
    async run(page) {
      await page.tap({ label: 'Profile' });
    },
    expect: [{ text: 'Edit profile' }, { text: '@you', any: FLOAT_TOP }],
  },
  {
    // Share CourtSide (Dec 31, owner: "there should be an easy way to share the app itself"): one tap from Profile.
    name: 'share-app',
    title: 'Profile: Share CourtSide, your code and link',
    async run(page) {
      await page.tap({ label: /^Share CourtSide/ });
      await page.waitFor({ label: /^Your code\./ });
      await page.waitFor({ label: 'Send your link' });
      await page.waitFor({ label: 'Copy your link' });
      await page.tap({ label: 'Close' });
      await page.waitUntil(() => page.call(() => location.pathname === '/profile'), 10000, 'Profile again once it is closed');
    },
    expect: [{ text: 'Edit profile' }, { text: 'Share profile' }],
  },
  {
    // Activity on a profile (owner, Dec 28: "All three, with a switch"): a list, a calendar and photos first, from the
    // switch beside the month (src/components/profile/ActivityPane.tsx). Ends on the list, back on Posts, for the next step.
    name: 'profile-activity',
    title: 'Profile, Activity: list, calendar, photos',
    async run(page) {
      await page.reveal({ label: /^Activity, \d/ });
      await page.tap({ label: /^Activity, \d/ });
      await page.waitFor({ text: /^\d+ sessions?, / });
      await page.reveal({ label: 'Show as a calendar' });
      await page.tap({ label: 'Show as a calendar' });
      await page.waitFor({ label: /^\w+, \w+ \d+, / });
      await page.reveal({ label: 'Show photos first' });
      await page.tap({ label: 'Show photos first' });
      await page.waitFor({ text: /^\w{3}, \w{3} \d+$/ });
      await page.reveal({ label: 'Show as a list' });
      await page.tap({ label: 'Show as a list' });
    },
    expect: [{ label: /^Open .+, \w+, \w+ \d+, \d+ (hour|minute)/ }],
    after: async (page) => { await page.reveal({ label: /^Posts, \d/ }); await page.tap({ label: /^Posts, \d/ }); await page.reveal({ text: 'Edit profile' }); await page.waitFor({ text: 'Edit profile' }); },
  },
  {
    // Carousel posts (Oct 15): the demo's three-photo post, opened from your grid, moves to its second photo.
    // Since Dec 1 (features/posts/newPostLook) it opens in the posts page, as a gallery card: the photos are turned
    // by moving the card's own sideways scroller one photo along (lands the same way every run), and the card's
    // dots say so. The old post page (its "Add a comment…" line, its boxed stats card) must be nowhere.
    name: 'carousel',
    title: 'A carousel post: on to photo 2',
    async run(page) {
      await page.reveal({ label: /^Open photo: Saturday at the park/ });
      await page.tap({ label: /^Open photo: Saturday at the park/ });
      await page.waitFor({ label: 'Photo 1 of 3', any: true });
      if (await page.find({ label: /^Add a comment/ })) throw new Error('the old post page (its "Add a comment" line) still opens from the grid');
      if (await page.find({ label: /^Session stats/ })) throw new Error('the old post page (its boxed stats card) still opens from the grid');
      // Asked until the page has slid in: "Photo 1 of 3" above can be the Feed's own card, there before this page is.
      await page.waitUntil(() => page.call(() => {
        // The one on screen: the Feed's Posts (built, out of sight under this page) has the same carousel card.
        const dots = [...document.querySelectorAll('[aria-label="Photo 1 of 3"]')].find((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
        });
        let card = dots?.parentElement ?? null;
        for (let up = 0; card && up < 8; up += 1, card = card.parentElement) {
          const strip = [...card.querySelectorAll('div')].find((el) => el.scrollWidth > el.clientWidth + 10 && /(auto|scroll)/.test(getComputedStyle(el).overflowX));
          if (strip) { strip.scrollLeft = strip.clientWidth; strip.dispatchEvent(new Event('scroll')); return true; }
        }
        return false;
      }), TIMEOUT, 'a sideways photo scroller on the carousel card');
    },
    expect: [{ label: 'Photo 2 of 3', any: true }],
    // Back on Profile, still scrolled down to the grid: up again to Edit Profile (brought to the middle of
    // the screen, clear of a note such as "How was the hit at …?" along the top), as the next step expects.
    after: async (page) => { await page.tap({ label: 'Go back' }); await page.reveal({ text: 'Edit profile' }); await page.waitFor({ text: 'Edit profile' }); },
  },
  {
    name: 'photo-bank',
    title: 'Photo bank (your photos for the big pictures)',
    async run(page) {
      await page.reveal({ label: /^Photo bank/ });
      await page.tap({ label: /^Photo bank/ });
    },
    // The switch that turns your bank off for others leads the page, before any photo is in it.
    expect: [{ label: 'Show on my profile' }, { text: 'Add photos' }, { text: 'From your posts' }],
    after: async (page) => { await page.tap({ label: 'Go back' }); await page.waitFor({ text: 'Edit profile' }); },
  },
  {
    name: 'settings',
    title: 'Settings',
    async run(page) {
      // The ☰ button opens a small menu (Groups, Theme, Settings) since the Tennis profile redesign.
      await page.tap({ label: /^Menu: groups, theme/ });
      await page.tap({ label: 'Settings' });
    },
    expect: [{ label: 'Account center' }, { label: 'Privacy center' }],
  },
  {
    // Settings' own search box: what you typed takes the rows' place, and clearing it brings them back.
    name: 'settings-search',
    title: 'Settings: search for "blocked"',
    async run(page) {
      await page.tap({ label: 'Search settings' });
      await page.type('blocked');
    },
    expect: [{ label: 'Blocked players. Settings, Privacy center' }],
    after: async (page) => { await page.tap({ label: 'Clear search' }); await page.waitFor({ label: 'Account center' }); },
  },
  {
    // No boxes (owner, Nov 29: "Ship all others"; src/features/noBoxes): an are-you-sure question (#2) is a sheet
    // from the foot of a phone's screen, the full width, not a card in the middle. Cancel leaves Settings as it was.
    name: 'no-boxes-confirm',
    title: 'No boxes: "Log out?" rises from the foot',
    async run(page) {
      await page.reveal({ label: 'Log out' });
      await page.tap({ label: 'Log out' });
      await page.waitForStill({ text: 'Log out?' });
      const sheet = await page.eval(`(() => {
        const heading = [...document.querySelectorAll('[role="heading"]')].find((e) => e.textContent.trim() === 'Log out?');
        if (!heading) return 'no heading';
        for (let el = heading.parentElement; el; el = el.parentElement) {
          const r = el.getBoundingClientRect();
          if (r.left <= 1 && r.right >= innerWidth - 1 && Math.abs(r.bottom - innerHeight) <= 2 && r.top > innerHeight * 0.4) return 'foot';
        }
        const r = heading.getBoundingClientRect();
        return 'the question sits at ' + Math.round(r.left) + ',' + Math.round(r.top) + ' with no full-width sheet under it at the foot';
      })()`);
      if (sheet !== 'foot') throw new Error(`"Log out?" is not a sheet from the foot (${sheet}; NO_BOXES_LIVE in src/features/noBoxes/noBoxes.ts)`);
    },
    expect: [{ text: 'You can log back in any time.' }, { label: 'Cancel' }],
    after: async (page) => { await page.tap({ label: 'Cancel' }); await page.gone({ text: 'Log out?' }); },
  },
  {
    // Oct 16, owner: "changing themes in settings has a slight delay in animation, lets make it instant".
    // Profile → ☰ → Theme (Theme left Settings on Oct 24), tap Night: its check moves and the page turns
    // Night's colour. The website offers Clean and Night only (Dec 24). How long each took is written down (--verbose), not judged: a busy test
    // machine is slow, the app is not.
    name: 'theme-pick',
    title: 'Theme: pick Night',
    async run(page) {
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
      await page.tap({ label: /^Menu: groups, theme/ });
      await page.tap({ label: /^Theme, / });
      await page.waitForStill({ label: 'Night theme' });
      if (await page.call(() => !!document.querySelector('[aria-label="Paris theme"]'))) throw new Error('the website offers a city court (want Clean and Night only)');
      await page.call(watchThemeChange, 'Night theme', NIGHT_BG);
      await page.tap({ label: 'Night theme' });
      const took = await page.waitUntil(() => page.call(() => {
        const t = window.__themeTiming;
        return t && t.ring != null && t.page != null ? t : null;
      }), 10000, 'the Night check and the Night page colour');
      log(`theme: check moved ${took.ring} ms after the tap, page colour ${took.page} ms`);
      await themeFadeDone(page);
    },
    // Match phone was on (the website's default); picking Night turns it off, so Night stays whatever the device does.
    expect: [{ css: '[aria-label="Night theme"][aria-checked="true"]' }, { css: '[aria-label="Clean theme"][aria-checked="false"]' }, { css: '[aria-label="Match phone"][aria-checked="false"]' }],
    // Back to the default court, so every later step sees the app as it always was.
    after: async (page) => {
      await page.call(watchThemeChange, 'Clean theme', DEFAULT_BG);
      await page.tap({ label: 'Clean theme' });
      await page.waitUntil(() => page.call(() => window.__themeTiming?.page != null), 10000, 'the CourtSide page colour back');
      await themeFadeDone(page);
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
      // The tabs caught up with the change out of sight: Profile, under the Theme page, is back on the default court.
      const profileBg = await profilePageColour(page);
      if (profileBg !== DEFAULT_BG) throw new Error(`Profile is still drawn in another court after the theme change (${profileBg}, want ${DEFAULT_BG})`);
    },
  },
  {
    // Oct 25, owner: "Match phone. On for new users". Three more browsers of their own (their own
    // storage), each with the screen dark: a fresh one (a new player: Match phone on, so the app
    // opens on Night, still on after a reload, and back on Clean when the screen turns light), one
    // that came through a link (the landing page's marks only: still new, on Night), and one that
    // has used the app before (an old saved thing there, Melbourne picked and Match phone off): the
    // website follows the device for them too (Dec 24, owner: "clean dark or whatever it default phone
    // is"), Melbourne left saved but not shown.
    // The run's own page is not touched.
    name: 'match-phone',
    title: 'Match phone: on for a new player, and for one who used the website before',
    async run(page) {
      const number = String(STEPS.findIndex((s) => s.name === 'match-phone') + 1).padStart(2, '0');
      const fresh = await matchPhoneCheck(page, null, path.join(OPTS.out, `${number}-match-phone-new.png`));
      if (fresh.saved !== '1' || fresh.theme !== 'night' || fresh.page !== NIGHT_BG) throw new Error(`a new player in a dark browser: Match phone saved "${fresh.saved}", app on ${fresh.theme}, page ${fresh.page} (want "1", night, ${NIGHT_BG})`);
      if (fresh.afterReload !== 'night') throw new Error(`a new player, opened again: the app is on ${fresh.afterReload} (want night: decided once, never flipped)`);
      if (fresh.inLight !== 'clean') throw new Error(`a new player, the screen turned light: the app is on ${fresh.inLight} (want clean)`);
      // Oct 25, owner: "It should fade to dark mode not immediately change". Chrome has view transitions.
      if (fresh.fade?.way !== 'transition') throw new Error(`a new player, the screen turned light: the change played as ${fresh.fade?.way || 'a jump'} (want the browser's cross-fade, a view transition: src/theme/screenFade.web.tsx)`);
      // A new player who came through a link: courtsidebase.com's landing page (public/waitlist.html,
      // the same site) saved its visitor id and the link's mark before the app opened. Still new.
      const linked = await matchPhoneCheck(page, { 'courtside-visitor': '00000000-0000-4000-8000-000000000000', 'courtside-seen-fb': new Date().toDateString() }, path.join(OPTS.out, `${number}-match-phone-link.png`));
      if (linked.saved !== '1' || linked.theme !== 'night' || linked.page !== NIGHT_BG) throw new Error(`a new player who came through a link (the landing page's marks saved), in a dark browser: Match phone saved "${linked.saved}", app on ${linked.theme}, page ${linked.page} (want "1", night, ${NIGHT_BG}: keep src/lib/usedBefore.ts LINK_MARKS in step with public/waitlist.html)`);
      if (linked.afterReload !== 'night') throw new Error(`a new player who came through a link, opened again: the app is on ${linked.afterReload} (want night)`);
      const used = await matchPhoneCheck(page, { 'courtside.tips.done.v2': '["theme"]', 'courtside-theme': 'ao', 'courtside-theme-auto-dark': '0' }, path.join(OPTS.out, `${number}-match-phone-used.png`));
      if (used.saved !== '1' || used.savedCourt !== 'ao' || used.theme !== 'night' || used.page !== NIGHT_BG) throw new Error(`someone who used the app before with Melbourne picked, signed out in a dark browser: Match phone saved "${used.saved}", court saved ${used.savedCourt}, app on ${used.theme}, page ${used.page} (want "1", ao kept, night, ${NIGHT_BG}: signed out is Clean or Night by the screen)`);
      if (used.afterReload !== 'night') throw new Error(`someone who used the app before, signed out, opened again: the app is on ${used.afterReload} (want night)`);
    },
    expect: [{ text: 'Edit profile' }],
  },
  ...(COURT ? [{
    // Dec 30 (owner: B, "Days land on your court"): the last four weeks on your own court, a ball for each day played.
    name: 'tennis-court',
    title: 'Tennis profile: your own court',
    async run(page) {
      await page.tap({ label: /tennis profile\./ });
    },
    expect: [{ text: /^\d+ days on court$/ }, { label: /^Today, / }, { label: 'Edit your tennis profile' }],
    // Under the day's rows: with three of them (just after midnight, yesterday is the day shown) it starts below the tab bar.
    after: async (page) => {
      await page.reveal({ label: 'Log a session' });
      await page.eval(`document.querySelectorAll('div').forEach((el) => { if (el.scrollTop > 0 && el.querySelector('[aria-label="Edit your tennis profile"], [aria-label^="Today, "]')) el.scrollTop = 0; }); true`);
    },
  },
  {
    name: 'tennis-court-day',
    title: 'Tennis profile: tap a day on the court',
    async run(page) {
      // A day's part only ever changes what is under the court, never the court.
      const at = () => page.eval(`Math.round([...document.querySelectorAll('[aria-label^="Today, "]')].pop().getBoundingClientRect().top * 10)`);
      const before = await at();
      await page.tap({ label: / A tag to answer$/ });
      await page.waitFor({ label: /^Accept .+ tag$/ });
      const after = await at();
      if (before !== after) throw new Error(`the court moved by ${(after - before) / 10} points when a day was tapped`);
    },
    expect: [{ label: /^Decline .+ tag$/ }],
    after: async (page) => {
      // A day with nothing on it says so, and Log a session opens the log sheet already on that day.
      const day = await page.eval(`[...document.querySelectorAll('[aria-label$=". Nothing logged"]')].find((el) => el.checkVisibility()).getAttribute('aria-label').split('. ')[0]`);
      await page.tap({ label: `${day}. Nothing logged` });
      await page.tap({ label: `Log a session on ${day}` });
      const short = new Date(`${day.split(', ')[1]}, ${new Date().getFullYear()}`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
      await page.waitFor({ label: new RegExp(` ${short}, `) });
      await page.tap({ label: 'Close' });
      await page.waitFor({ label: 'Edit your tennis profile' });
      // Goals has a page of its own, and the way back.
      await page.reveal({ label: 'See all your goals' });
      await page.tap({ label: 'See all your goals' });
      await page.waitFor({ text: 'In progress' });
      await page.tap({ label: 'Go back' });
      await page.gone({ text: 'In progress' });
    },
  },
  {
    name: 'tennis-all-days',
    title: 'All your days, from the court',
    async run(page) {
      await page.reveal({ label: 'All your days' });
      await page.tap({ label: 'All your days' });
      await page.waitFor({ label: 'Your sessions' });
      await page.tap({ label: / A tag to answer$/ });
    },
    expect: [{ text: 'All your days' }, { label: /^Accept .+ tag$/ }],
    after: async (page) => {
      await page.tap({ label: / A tag to answer$/ });
      await page.gone({ label: /^Accept .+ tag$/ });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'Edit your tennis profile' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
    },
  }] : PLAY ? [{
    // Dec 16 (owner: "Your play is best"): this week first, on its soft wash, in a sentence and a bar a day.
    name: 'tennis-play',
    title: 'Tennis profile: your play',
    async run(page) {
      await page.tap({ label: /tennis profile\./ });
    },
    expect: [{ text: 'This week' }, { label: /Today: / }, { text: 'Recent sessions' }, { label: 'Edit your tennis profile' }],
  },
  {
    name: 'tennis-play-goals',
    title: 'Tennis profile: a goal opens',
    async run(page) {
      // Your goals are on the page; one opens its sheet (mark done, change or remove), and closes.
      await page.reveal({ label: /\. Mark done, change or remove$/ });
      await page.tap({ label: /\. Mark done, change or remove$/ });
    },
    expect: [{ text: 'Mark done' }, { label: 'Close' }],
    after: async (page) => {
      await page.tap({ label: 'Close' });
      await page.gone({ text: 'Mark done' });
    },
  },
  {
    name: 'tennis-play-days',
    title: 'Tennis profile: See all opens All your days',
    async run(page) {
      await page.reveal({ label: 'See all your sessions' });
      await page.tap({ label: 'See all your sessions' });
      await page.waitFor({ label: 'Your sessions' });
    },
    expect: [{ text: 'All your days' }, { label: 'Your sessions' }],
    after: async (page) => {
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'Edit your tennis profile' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
    },
  }] : MONTH ? [{
    // Dec 14 (owner: A, "Your month"): the Tennis profile is the last four weeks as a calendar, opened on the last day
    // with something on it, then a line of totals and a plain row for each thing else.
    name: 'tennis-month',
    title: 'Tennis profile: your month',
    async run(page) {
      await page.tap({ label: /tennis profile\./ });
    },
    expect: [{ text: /^\d+ days on court$/ }, { label: 'See all your days' }, { label: /^Today, / }, { label: 'Edit your tennis profile' }],
  },
  {
    name: 'tennis-month-day',
    title: 'Tennis profile: tap a day',
    async run(page) {
      // Where the calendar is before the tap and after it: a day's part only ever changes what is under the calendar.
      const at = () => page.eval(`Math.round([...document.querySelectorAll('[aria-label^="Today, "]')].pop().getBoundingClientRect().top * 10)`);
      const before = await at();
      // The day someone tagged you on: the tag is answered right there.
      await page.tap({ label: / A tag to answer$/ });
      await page.waitFor({ label: /^Accept .+ tag$/ });
      const after = await at();
      if (before !== after) throw new Error(`the calendar moved by ${(after - before) / 10} points when a day was tapped`);
    },
    expect: [{ label: /^Decline .+ tag$/ }, { label: /^Post it: / }],
    after: async (page) => {
      // A day with nothing on it says so, and Log a session opens the log sheet already on that day.
      const day = await page.eval(`[...document.querySelectorAll('[aria-label$=". Nothing logged"]')].find((el) => el.checkVisibility()).getAttribute('aria-label').split('. ')[0]`);
      await page.tap({ label: `${day}. Nothing logged` });
      await page.tap({ label: `Log a session on ${day}` });
      const short = new Date(`${day.split(', ')[1]}, ${new Date().getFullYear()}`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
      await page.waitFor({ label: new RegExp(` ${short}, `) });
      await page.tap({ label: 'Close' });
      await page.waitFor({ label: 'See all your days' });
      // Goals has a page of its own, and the way back.
      await page.reveal({ label: /^Goals\. / });
      await page.tap({ label: /^Goals\. / });
      await page.waitFor({ text: 'In progress' });
      await page.tap({ label: 'Go back' });
      await page.gone({ text: 'In progress' });
    },
  },
  {
    name: 'tennis-all-days',
    title: 'All your days: a day opens under its week, and closes',
    async run(page) {
      await page.reveal({ label: 'See all your days' });
      await page.tap({ label: 'See all your days' });
      await page.waitFor({ label: 'Your sessions' });
      await page.tap({ label: / A tag to answer$/ });
    },
    expect: [{ text: 'All your days' }, { label: /^Accept .+ tag$/ }],
    after: async (page) => {
      await page.tap({ label: / A tag to answer$/ });
      await page.gone({ label: /^Accept .+ tag$/ });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'See all your days' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
    },
  }] : [{
    name: 'week-chart',
    title: 'This week chart',
    async run(page) {
      // The Tennis profile's Activity tab (the first, on a fresh browser): the week's time over a bar a day.
      await page.tap({ label: /tennis profile\./ });
      await page.reveal({ label: /^Today, / });
    },
    expect: [{ text: 'on court in the last 7 days' }, { label: /^Today, / }],
  },
  {
    name: 'week-chart-day',
    title: 'This week chart: tap a day',
    async run(page) {
      // Like the phone's Screen Time: yesterday's bar (the sixth with a weekday's name; today's says "Today")
      // shows that day's time, counting up, and that day's numbers.
      await page.tap({ label: WEEKDAY_BAR, index: 5 });
      await sleep(800); // the count-up, finished before the picture
    },
    expect: [{ text: 'on court yesterday' }],
    after: async (page) => {
      // The same bar again: back to the whole week.
      await page.tap({ label: WEEKDAY_BAR, index: 5 });
      await page.waitFor({ text: 'on court in the last 7 days' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
    },
  }]),
  {
    name: 'your-sessions',
    title: 'Your sessions',
    async run(page) {
      // Your sessions lives behind the Tennis profile: All your days, and Sessions at its top.
      await toYourSessions(page);
      await showFirstSession(page);
    },
    expect: [{ label: /^Share to Instagram: / }],
  },
  {
    name: 'share-session',
    title: 'Share a session (Instagram story picture)',
    async run(page) {
      await page.tap({ label: /^Share to Instagram: / });
    },
    expect: [{ label: 'Share to Instagram Stories' }, { label: 'Save the picture' }, { text: 'Card' }, { label: 'Photo background' }, { label: 'Clear' }, { label: 'Melbourne' }],
    after: async (page) => { await page.tap({ label: 'Go back' }); await showFirstSession(page); await page.waitFor({ label: /^Share to Instagram: / }); },
  },
  {
    name: 'post',
    title: 'Open a post',
    async run(page) {
      await page.tap({ label: /^Posted\. Open the post/ });
    },
    expect: [{ label: /^Comments(, \d+)?$/ }, { label: /^(Send this post to someone|Share your session)$/ }],
  },
  {
    name: 'post-comments',
    title: 'The post’s comments',
    async run(page) {
      await page.tap({ label: /^Comments(, \d+)?$/ });
    },
    // The sheet's own photo button: the post's page has an "Add a comment" line of its own under it.
    expect: [{ label: 'Add a photo' }],
    after: async (page) => {
      await page.tap({ label: 'Close' });
      await page.gone({ label: 'Add a photo' });
      await page.tap({ label: 'Profile' });
      await page.waitFor({ text: 'Edit profile' });
    },
  },
  {
    name: 'messages',
    title: 'Messages',
    async run(page) {
      await page.tap({ label: /^Messages/ });
    },
    // Past hits: the demo's four-day-old hit has its chat put away there (features/hits/pastHits).
    expect: [{ label: /^Open conversation with / }, { label: 'Start a new message' }, { text: 'Past hits' }],
  },
  {
    name: 'chat',
    title: 'Open a chat and send a message',
    async run(page) {
      await page.tap({ label: /^Open conversation with / });
      await page.tap({ label: 'Message text' });
      await page.type('Smoke test: hello from the auto-tester');
      await page.tap({ label: 'Send message' });
      // Sent: it shows in the chat (a tip may lie over it, which is fine).
      await page.waitFor({ text: 'Smoke test: hello from the auto-tester', any: true });
      // A player's profile link is that player's card in a chat, never a bare link.
      await page.tap({ label: 'Message text' });
      await page.type('https://app.courtsidebase.com/user/u-dev');
      await page.tap({ label: 'Send message' });
      await page.waitFor({ label: /^Profile: Dev Sharma, @/, any: true });
      // In a browser the emoji button opens the app's own emoji keyboard (a phone uses its own), and closes it again.
      await page.tap({ label: 'Add an emoji' });
      await page.waitFor({ label: /^Add \p{Extended_Pictographic}/u });
      await page.tap({ label: 'Show the keyboard' });
    },
    expect: [{ label: 'Message text' }, { label: 'Chat details' }],
    after: async (page) => {
      await page.tap({ label: 'Back' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
    },
  },
  {
    name: 'search',
    title: 'Search',
    async run(page) {
      await page.tap({ label: 'Community' });
      await page.tap({ label: ONE_COMMUNITY ? 'Search players' : 'Search discussions and players' });
      await page.tap({ label: 'Search CourtSide' });
      await page.type('serve');
    },
    expect: [{ label: /@\w*serve/ }],
    after: async (page) => { await page.tap({ label: 'Go back' }); await page.waitFor(ON_COMMUNITY); },
  },
  {
    // Dec 31, owner: a first-time player "should be able to find everything": a page of the app's own, asked for in plain
    // words, is found by Search (features/search/appPages), and the row opens it.
    name: 'search-app-page',
    title: 'Search: "how do I change my username" finds the page',
    async run(page) {
      await page.tap({ label: 'Search players' });
      await page.tap({ label: 'Search CourtSide' });
      await page.type('how do I change my username');
      await page.tap({ label: 'Change username. Profile, Edit profile' });
      await page.waitFor({ text: 'Username' });
      await page.tap({ label: 'Go back' });
      await page.tap({ label: 'Clear search' });
      await page.type('dark mode');
    },
    expect: [{ label: 'Theme. Profile, menu' }],
    after: async (page) => { await page.tap({ label: 'Go back' }); await page.waitFor(ON_COMMUNITY); },
  },
  {
    name: 'open-to-hit',
    title: 'Up to hit: hold your ring',
    async run(page) {
      // Your own ring, off ("Up to hit") or on ("You’re up to hit…"); a hold opens its sheet.
      await page.hold({ label: /^Up to hit\. Turn on$|^You’re up to hit.*Turn off$/ });
    },
    // The button says what it does: "Up to hit till …" with your ring off, "Save" with it on.
    expect: [{ text: 'Until' }, { text: /^Save$|^Up to hit till / }],
    after: async (page) => { await page.tap({ label: 'Close' }); await page.gone({ text: 'Until' }); },
  },
  {
    // A short note by your face while you're up (migration 270): written, there by your face, gone once you turn off.
    name: 'hit-note',
    title: 'Up to hit: add a note, then turn off',
    async run(page) {
      const off = { label: /^Up to hit\. Turn on$/ };
      const on = { label: /^You’re up to hit.*Turn off$/ };
      if (await page.find(off)) await page.tap(off);
      await page.tap({ label: 'Add a note' });
      await page.tap({ label: 'Your note' });
      await page.type('After 6, anyone 3.5?');
      await page.tap({ text: 'Add note' });
      await page.waitFor({ label: 'Your note: After 6, anyone 3.5?. Change it' });
      await page.tap(on);
      await page.gone({ label: /^Your note: / });
      // On again: the old note is not back.
      await page.tap(off);
      await page.waitFor({ label: 'Add a note' });
      await page.tap(on);
    },
    expect: [{ label: /^Up to hit\. Turn on$/ }],
  },
  {
    // The same hold with the row high on the screen, the page scrolled: in a browser the lifted
    // finger's click landed on the new sheet's backdrop and closed it at once (Oct 5).
    name: 'open-to-hit-scrolled',
    title: 'Up to hit: hold your ring, page scrolled',
    async run(page) {
      await page.waitUntil(() => page.call(() => {
        const el = document.querySelector('[aria-label^="Up to hit. Turn on"], [aria-label^="You’re up to hit"]');
        if (!el) return false;
        // About a quarter of the way down the screen, clear of the header: where the new sheet's backdrop will be.
        let scroller = el.parentElement;
        while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 20 && ['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
        if (!scroller) return false;
        scroller.scrollTop += el.getBoundingClientRect().top - window.innerHeight * 0.27;
        return true;
      }), 15000, 'your ring in Up to hit');
      await page.hold({ label: /^Up to hit\. Turn on$|^You’re up to hit.*Turn off$/ });
    },
    expect: [{ text: 'Until' }, { text: /^Save$|^Up to hit till / }],
    after: async (page) => { await page.tap({ label: 'Close' }); await page.gone({ text: 'Until' }); },
  },
  {
    // Oct 25, owner: "an option to put like TBD … basically like we don't have to choose a court right now".
    // Find Players lists Rosa's hit with no court yet ("Court flexible · near Glendale", plain words, not a
    // court link); Schedule a hit offers Flexible under the nearest courts, and once it is picked Schedule is ready.
    // Dec 17 (look 1, "Ready to go": owner, "1 is best show all screens in 1 like the drop downs" and "I like the apple
    // dropdown more where you scroll on their thing for time"): the sheet opens filled in, Schedule ready at once. Where
    // opens in place with a search; Cypress Hollow is found by name. When opens the days in a row (Dec 28) and the time wheel: Tomorrow tapped,
    // the time wheel turned to 6pm with the keyboard (End is 10pm, 16 quarter-hours back). Priya's Singles there then is
    // offered with I'm in once the wheel is folded, and not once the game is Doubles (same start, same game). Flexible
    // sits under the courts in Where's list.
    name: 'flexible-hit',
    title: 'Schedule a hit: Flexible, no court yet',
    async run(page) {
      // (Community in the iPhone's order, PHONE_COMMUNITY: two open hits show, Rosa's among the rest behind "See all".)
      if (PHONE_COMMUNITY) {
        await page.reveal({ text: /^See all \d+ open hits$/ }, 20000);
        await page.tap({ text: /^See all \d+ open hits$/ });
      }
      await page.reveal({ text: 'Court flexible · near Glendale' }, 20000);
      if (!(await page.find({ label: /^Court flexible, near Glendale, about \d+ miles?\. You pick the court together in the chat\.$/ }))) throw new Error('the flexible hit’s place line does not say how far it is, or what happens next');
      await openHitSheet(page);
      await page.waitFor({ label: /^When: / });
      await page.waitFor({ text: /^Schedule$/ });
      await tapLine(page, { label: /^Where: / });
      await page.tap({ label: 'Where' });
      await page.type('Cypress');
      await page.tap({ label: /^Cypress Hollow Park, [\d.]+ mi$/ });
      await page.waitFor({ label: /^Where: Cypress Hollow Park/ });
      await tapLine(page, { label: /^When: / });
      await page.waitFor({ label: 'Start time' });
      await page.tap({ label: /^Tomorrow, / });
      await page.waitFor({ label: /^When: Tomorrow at / });
      // The keyboard's way in (Tab, as on a computer), then End and the up arrow.
      await page.call(() => document.querySelector('[role="slider"][aria-label="Start time"]')?.focus());
      await page.key('End');
      await page.waitFor({ label: /^When: Tomorrow at 10:00pm/ });
      for (let i = 0; i < 16; i += 1) await page.key('ArrowUp');
      await page.waitFor({ label: /^When: Tomorrow at 6:00pm/ });
      if (await page.find({ label: /^I’m in: / })) throw new Error('Join instead showed while the wheel was still open');
      await tapLine(page, { label: /^When: Tomorrow at 6:00pm/ });
      await page.reveal({ label: /^I’m in: Priya’s Singles here Tomorrow 6:00pm$/ }, 20000);
      await page.waitFor({ text: /^Schedule mine$/ });
      // Repeat (Dec 28): a line of its own; picking one says how it works under it, and Never takes it back.
      await sheetSettled(page);
      await page.reveal({ label: 'Repeat: Never' }, 20000);
      await tapLine(page, { label: 'Repeat: Never' });
      await tapLine(page, { label: /^Every [A-Z][a-z]+day$/ });
      await sheetSettled(page);
      await page.reveal({ label: /^Repeat: Every [A-Z][a-z]+day$/ }, 20000);
      await page.waitFor({ text: /^After each hit, the next one goes up/ });
      await tapLine(page, { label: /^Repeat: Every [A-Z][a-z]+day$/ });
      await tapLine(page, { label: 'Never' });
      await sheetSettled(page);
      await page.reveal({ label: 'Repeat: Never' }, 20000);
      await page.gone({ text: /^After each hit, the next one goes up/ });
      await tapLine(page, { label: 'Doubles' });
      await page.gone({ label: /^I’m in: / });
      await tapLine(page, { label: /^Where: / });
      await page.reveal({ label: 'Flexible. Pick the court together in the chat' }, 20000);
      await page.tap({ label: 'Flexible. Pick the court together in the chat' });
      await page.waitFor({ text: 'Whoever joins picks the court with you in the chat.' });
      if (await page.find({ text: 'Choose where to play' })) throw new Error('Schedule still waits for a court after Flexible was picked');
    },
    expect: [{ text: 'Flexible' }, { label: /^Where: Flexible/ }, { text: /^Schedule$/ }],
    after: async (page) => { await page.tap({ label: 'Close' }); await page.gone({ text: 'Whoever joins picks the court with you in the chat.' }); },
  },
  {
    // Oct 25, owner: "Flexible is good add set court button". Your own flexible hit, posted, has Set court at
    // the end of its place's line (nobody else's does: Rosa's, checked above, has none).
    name: 'set-court-button',
    title: 'Your flexible hit: Set court',
    async run(page) {
      if (await page.find({ label: 'Set court. Pick the court for this hit' })) throw new Error('Set court shows before you have a flexible hit of your own');
      await openHitSheet(page);
      await page.waitFor({ label: /^When: / });
      await tapLine(page, { label: /^Where: / });
      await page.reveal({ label: 'Flexible. Pick the court together in the chat' }, 20000);
      await page.tap({ label: 'Flexible. Pick the court together in the chat' });
      await page.tap({ text: /^Schedule$/ });
      await page.gone({ text: 'Whoever joins picks the court with you in the chat.' });
      // (Posted from a court's page, PHONE_COMMUNITY: back to Community's Open hits, where your hit is.)
      if (PHONE_COMMUNITY) await page.tap({ label: 'Go back' });
      await page.reveal({ label: 'Set court. Pick the court for this hit' }, 20000);
    },
    expect: [{ label: 'Set court. Pick the court for this hit' }, { text: 'Your hit' }],
  },
  {
    // Set court opens the hit sheet's own court picker (without Flexible); a court picked, Set court is ready.
    name: 'set-court-sheet',
    title: 'Set court: pick a court',
    async run(page) {
      await page.tap({ label: 'Set court. Pick the court for this hit' });
      await page.waitFor({ text: 'Set the court' });
      await page.waitFor({ text: 'Choose a court' });
      if (await page.find({ label: 'Flexible. Pick the court together in the chat' })) throw new Error('Set court offers Flexible again');
      await page.tap({ label: /^.+, (\d+(\.\d)? mi|right here)$/ }, 20000);
      await page.gone({ text: 'Choose a court' });
    },
    expect: [{ text: 'Set the court' }, { text: 'Change' }, { text: 'It goes on the map and the court’s page.' }],
  },
  {
    // Set: the sheet goes, the hit is at that court (a court link now), and Set court is gone from it.
    name: 'set-court-done',
    title: 'Set court: your hit is at that court',
    async run(page) {
      await page.tap({ text: 'Set court' });
      await page.gone({ text: 'Set the court' });
      await page.waitFor({ text: 'Court set' });
      await page.gone({ label: 'Set court. Pick the court for this hit' });
    },
    expect: [{ text: 'Your hit' }],
  },
  {
    // Dec 28, owner: "Should be able to edit a hit". Edit on your own hit opens it filled in; nothing to save until
    // something changes; saved, the sheet goes and a note says so.
    name: 'edit-hit',
    title: 'Your hit: edit it',
    async run(page) {
      await page.reveal({ label: 'Edit this hit' }, 20000);
      await page.tap({ label: 'Edit this hit' });
      await page.waitFor({ label: 'Edit your hit' });
      await page.waitFor({ text: 'Nothing changed yet' });
      // A name (Dec 28): added to here, it leads the card.
      await tapLine(page, { label: /^Name and note: / });
      await page.tap({ label: 'Name of the hit' });
      await page.type(' night');
      await tapLine(page, { label: 'Doubles' });
      await page.tap({ text: 'Save changes' });
      await page.gone({ label: 'Edit your hit' });
    },
    // Which of your two hits is first depends on the time of day: the named one ("Pro league night") or the one just posted.
    expect: [{ text: 'Your hit is changed' }, { text: /(^| )night$/ }, { text: 'No one in yet' }],
    },
    {
    // Dec 31, owner: "You can also delete a hit when you edit it": Delete asks first, and Cancel leaves the hit and the page.
    name: 'edit-hit-delete',
    title: 'Your hit: Delete asks first',
    async run(page) {
      await page.reveal({ label: 'Edit this hit' }, 20000);
      await page.tap({ label: 'Edit this hit' });
      await page.waitFor({ label: 'Edit your hit' });
      await sheetSettled(page);
      await page.reveal({ label: 'Delete this hit' }, 20000);
      await page.tap({ label: 'Delete this hit' });
      await page.waitFor({ text: 'Delete this hit?' });
      await sleep(500); // a tap in the question's first moments is ignored as the second half of a double tap
      await page.tap({ text: 'Cancel' });
      await page.gone({ text: 'Delete this hit?' });
      await page.waitFor({ label: 'Edit your hit' });
      await page.tap({ label: 'Close' });
      await page.gone({ label: 'Edit your hit' });
    },
    expect: [{ text: /(^| )night$/ }],
    },
    {
    // Dec 28, owner: "I have an rrc group I should be able to send a hit to a groupchat": a group whose chat you are not in
    // yet (the demo's JV team) is offered all the same, and the hit goes to its chat.
    name: 'hit-to-group',
    title: 'Your hit: send it to a group',
    async run(page) {
      // The card is short (Dec 29): sending it on is on the hit's own page, a tap away.
      await page.reveal({ text: /(^| )night$/ }, 20000);
      await page.tap({ text: /(^| )night$/ });
      await page.waitFor({ label: 'Send this hit to a chat' }, 20000);
      await page.tap({ label: 'Send this hit to a chat' });
      await page.tap({ label: 'JV team, group' });
      await page.tap({ text: 'Send' });
      await page.gone({ text: 'Send to' });
    },
    expect: [{ text: 'Sent to JV team' }],
    },
    {
    // Dec 29, owner: "Clicking the + should function": an open spot on your own hit's page opens the invite list, and the
    // player picked is invited, their spot saved.
    name: 'hit-open-spot',
    title: 'Your hit: the + on an open spot invites a player',
    async run(page) {
      await page.reveal({ label: 'Open spot. Invite a player' }, 20000);
      await page.tap({ label: 'Open spot. Invite a player' });
      await page.waitFor({ text: 'People you play with' });
      await page.tap({ label: /^Invite Mira Okafor, / });
      await page.tap({ text: 'Invite 1 player' });
      await page.gone({ text: 'People you play with' });
    },
    expect: [{ text: 'Mira invited' }, { text: /^1 spot saved until / }, { label: 'Spot saved for an invited player' }],
    after: async (page) => { await page.reveal({ label: 'Go back' }); await page.tap({ label: 'Go back' }); await page.gone({ label: 'Send this hit to a chat' }); },
    },
    {
    // Dec 28, owner: "to invite ppl it seems kinda hard to find ppl": the likeliest people with Invite in the sheet, and
    // "See everyone" with your groups and a search over it. Closed again, nothing posted.
    name: 'hit-invite',
    title: 'Schedule a hit: invite people',
    async run(page) {
      await openHitSheet(page);
      await page.waitFor({ text: /^Schedule$/ });
      await sheetSettled(page);
      // The open spot across the net (Dec 30, "The court is the form") opens the whole list; picked, she stands on it.
      await page.tap({ label: 'Open spot. Invite a player' });
      await page.waitFor({ text: 'People you play with' });
      await page.tap({ label: /^Invite Mira Okafor, / });
      await page.tap({ text: 'Done · 1 added' });
      await page.gone({ text: 'Done · 1 added' });
      await page.waitFor({ label: 'Mira Okafor, will be invited' });
      await page.waitFor({ text: 'Schedule and invite 1' });
      // Only your group can join (Dec 28), then back to anyone. Mira is in the group, so she stays invited.
      await tapLine(page, { label: /^Who can join: Anyone/ });
      await tapLine(page, { label: /^Only Wakefield crew\. / });
      await page.waitFor({ text: 'Everyone sees it. Only Wakefield crew can join.' });
      await sheetSettled(page);
      await tapLine(page, { label: /^Who can join: Only Wakefield crew/ });
      await tapLine(page, { label: /^Anyone\. / });
      await page.gone({ text: 'Everyone sees it. Only Wakefield crew can join.' });
      await sheetSettled(page);
      await page.waitFor({ text: 'Schedule and invite 1' });
      await page.tap({ label: 'Mira Okafor, will be invited' });
      await page.waitFor({ text: 'People you play with' });
      await page.tap({ label: /^Invite everyone in JV team, / });
      await page.waitFor({ text: 'Done · 3 added' });
      await page.tap({ label: 'Find players to invite' });
      await page.type('marcus');
      await page.gone({ text: 'People you play with' });
      await page.tap({ label: /^Invite Marcus Lee, / });
      await page.tap({ text: 'Done · 4 added' });
      await page.gone({ text: 'Done · 4 added' });
    },
    expect: [{ text: 'Schedule and invite 4' }, { text: /spots? (is|are) held for .+ (until |for 3 hours)/ }],
    after: async (page) => {
      // People picked: closing asks first, as with anything written in it (Dec 29).
      await page.tap({ label: 'Close' });
      await page.waitFor({ text: 'Discard this hit?' });
      await page.tap({ text: 'Discard' });
      await page.gone({ text: 'Schedule and invite 4' });
      if (PHONE_COMMUNITY) await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'Community' });
    },
  },
  {
    // Dec 31, owner: "Yes, plus phone numbers": Look in my contacts, in Invite players. The demo's own made-up contacts: Theo
    // is a player here, Ben isn't and gets a text once the hit is up. Closed again, nothing posted, no text opened.
    name: 'hit-contacts',
    title: 'Schedule a hit: look in my contacts',
    async run(page) {
      await openHitSheet(page);
      await page.waitFor({ text: /^Schedule$/ });
      await sheetSettled(page);
      await page.tap({ label: 'Open spot. Invite a player' });
      await page.tap({ label: 'Look in my contacts' });
      await page.waitFor({ text: 'See who’s already here' });
      await sleep(600); // the page slides in
      await page.tap({ label: 'Check my contacts' });
      await page.waitFor({ text: 'Not on CourtSide yet' });
      await sleep(600);
      await page.tap({ label: /^Invite Theo Park, / });
      await page.tap({ label: 'Invite Ben Holt by text' });
      await page.waitFor({ text: 'Gets your text once it’s up' });
      await page.tap({ text: 'Done · 2 added' });
      await page.gone({ text: 'Done · 2 added' });
    },
    expect: [{ text: 'Schedule and invite 2' }, { text: 'The spot is held. Tap + to add one for Ben.' }, { label: 'Theo Park, will be invited, and 1 more' }],
    after: async (page) => {
      await page.tap({ label: 'Close' });
      await page.waitFor({ text: 'Discard this hit?' });
      await page.tap({ text: 'Discard' });
      await page.gone({ text: 'Schedule and invite 2' });
      if (PHONE_COMMUNITY) await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'Community' });
    },
  },
  {
    // Dec 28, owner: "The plus button should also have another thing which allows you to add a hit or schedule a hit":
    // + → Schedule a hit opens the same sheet, filled in. Closed again, nothing posted.
    name: 'create-hit',
    title: 'Create → Schedule a hit: the hit sheet, 8 players',
    async run(page) {
      await page.tap({ label: 'Create' });
      await page.waitFor({ label: 'Create a post' });
      await page.tap({ label: 'Schedule a hit' });
      // Players needed, in view with nothing opened, goes up to 7 besides you (Dec 28, owner: "So 8 total").
      await page.waitFor({ label: '1 player needed' });
      for (let n = 2; n <= 7; n += 1) {
        await page.tap({ label: 'One more player' });
        await page.waitFor({ label: `${n} players needed` });
      }
    },
    expect: [{ label: /^When: / }, { text: /^Schedule$/ }, { label: '7 players needed' }, { label: /^Who can join: / }],
    after: async (page) => { await page.tap({ label: 'Close' }); await page.gone({ text: /^Schedule$/ }); await page.waitFor({ label: 'Community' }); },
  },
  {
    // Dec 30, owner: "it needs to be in the + where u go to schedule a hit": + → Find a hit lists the hits near you, its filter
    // counts what the choices leave, the players are its other half, and the free times are saved.
    name: 'find-hit',
    title: 'Create → Find a hit: the courts, filter, joining, players, free times',
    async run(page) {
      await page.tap({ label: 'Create' });
      await page.waitFor({ label: 'Create a post' });
      await page.tap({ label: 'Find a hit' });
      await page.waitFor({ text: 'Join a hit near you' }, 20000);
      await page.tap({ text: 'See who’s playing' });
      await page.waitFor({ text: 'I’m in' });
      await page.tap({ label: /Filter hits$/ });
      await page.waitFor({ text: 'Filter hits' });
      await sheetSettled(page);
      await page.tap({ text: '50 mi' });
      await page.tap({ text: /^Show \d+ hits?$/ });
      await page.gone({ text: 'Filter hits' });
      await page.waitFor({ text: 'Within 50 mi' });
      await page.tap({ label: 'Next hit' });
      await page.waitFor({ label: 'The hit before' });
      await page.tap({ label: 'Go back' });
      await page.tap({ text: 'See players near you' });
      await page.waitFor({ text: 'Players near you' });
      await page.waitFor({ text: 'Up to hit' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Say when I’m free' });
      await page.tap({ text: 'Say when I’m free' });
      await page.waitFor({ text: 'When do you like to play?' });
      await sheetSettled(page);
      await page.tap({ label: 'Weekday evenings' });
      await page.tap({ text: 'Find me a hit' });
      await page.gone({ text: 'When do you like to play?' });
    },
    expect: [{ text: 'You’re free' }, { text: /^Weekday evenings\./ }, { text: 'Change my times' }],
    after: async (page) => { await page.tap({ label: 'Go back' }); await page.waitFor({ label: 'Community' }); },
  },
  {
    // The Session sheet (Oct 16, owner: "do a with week strip"): + → Session opens your week, Start a session,
    // the demo's tracker sessions each with its Log it, and Log one yourself. Closed again, nothing logged,
    // so the next step still finds a session to post. Before it, since that one adds a post.
    name: 'session-sheet',
    title: 'Create → Session: the Session sheet',
    async run(page) {
      await page.tap({ label: 'Create' });
      await page.tap({ label: /^Session\. Start one now/ });
    },
    expect: [{ label: /^This week: / }, { label: /^Start a session/ }, { label: /^Log it: / }, { label: 'Log one yourself' }],
    // Back on Community where + was pressed (its section row now stays in view, but a label is the surer find). Then
    // once more, through a session's Log it (Oct 16: the sheet hands over and grows into its "Log it" page), and
    // that page's back slides it away again, nothing logged.
    after: async (page) => {
      await page.tap({ label: 'Close' });
      await page.gone({ label: 'Log one yourself' });
      await page.waitFor({ label: 'Community' });
      await page.tap({ label: 'Create' });
      await page.tap({ label: /^Session\. Start one now/ });
      await page.tap({ label: /^Log it: / });
      // (By its label: the improved New post page, features/compose/newPostPage, says only "Post", in its top corner.)
      await page.waitFor({ label: 'Post session' });
      await page.gone({ label: 'Log one yourself' });
      await page.tap({ label: 'Go back' });
      await page.gone({ label: 'Post session' });
      await page.waitFor({ label: 'Community' });
    },
  },
  {
    // Oct 24 (migration 185): a tracker's tennis the server logged for you. Your sessions says
    // "Logged for you" with a "Not tennis? Remove" (asked first; Cancel here, so nothing is removed), and its
    // Post it opens the post page: "Logged for you · Only you can see it" (the demo's is from an Apple Watch,
    // and nobody chose who sees them yet: Apple Health's stay private until then, migration 193), the kind
    // chips, Keep private and Not tennis? Remove. Closed again, nothing posted.
    name: 'auto-logged',
    title: 'A session logged for you: Not tennis? Remove, and its post page',
    async run(page) {
      await page.tap({ label: 'Profile' });
      await toYourSessions(page);
      await page.reveal({ label: /^Not tennis\? Remove: / });
      await page.waitFor({ text: /Logged for you/ });
      await page.tap({ label: /^Not tennis\? Remove: / });
      await page.waitFor({ text: 'It comes off your streak and totals, and won’t come back.' });
      await page.tap({ label: 'Cancel' });
      await page.gone({ text: 'It comes off your streak and totals, and won’t come back.' });
      // Its own Post it, in the same row as its Not tennis? link.
      await page.tap({ css: 'div:has(> [aria-label^="Not tennis? Remove: "]) [aria-label^="Post it: "]' });
      // Under the photo's portrait place (Dec 19), so scrolled to.
      await page.reveal({ text: /^Logged for you · Only you can see it/ });
      // At the foot of the page, under the buttons until scrolled to.
      await page.reveal({ label: 'Not tennis? Remove this session' });
    },
    expect: [{ text: 'Keep private' }, { text: 'Post session' }],
    after: async (page) => {
      await page.tap({ text: 'Keep private' });
      await page.gone({ text: /^Logged for you · Only you can see it/ });
      await page.waitFor({ label: /^Not tennis\? Remove: / });
      await page.tap({ label: 'Go back' });
      await page.tap({ label: 'Community' });
      await page.waitFor({ label: 'Community' });
    },
  },
  {
    // Strava's share after posting (Oct 15): a session posted from Your sessions ("Post it") opens the Share
    // session screen by itself, and Done goes back to the feed it landed on. Last, since it adds a post.
    name: 'post-session-share',
    title: 'Post a session: its share screen opens',
    async run(page) {
      await page.tap({ label: 'Profile' });
      await toYourSessions(page);
      await page.reveal({ label: /^Post it: / });
      await page.tap({ label: /^Post it: / });
      // "Post session" on a tracker's session ("Log it"), "Share" on one logged by hand: on once your posts have been checked.
      await page.tap({ css: '[aria-label="Post session"]:not([aria-disabled="true"]), [aria-label="Share"]:not([aria-disabled="true"])' });
    },
    expect: [{ text: 'Share your session' }, { text: 'Posted. Add it to your story?' }, { label: 'Done' }, { label: 'Share to Instagram Stories' }],
    // Back on the feed (looked for even under a note along the top, such as "How was the hit at …?").
    after: async (page) => { await page.tap({ label: 'Done' }); await page.gone({ text: 'Share your session' }); await page.waitFor({ label: FEED_HOME, any: true }); },
  },
  {
    // Oct 22: an invite to a group arrives as a notification ("Mira invited you to Silver Lake sunrise");
    // Join on it puts you in the group, whose feed joins the Feed's top row. Late, since it adds a group.
    name: 'group-invite-join',
    title: 'Join a group from its invite',
    async run(page) {
      await page.tap({ label: 'Profile' });
      await page.tap({ label: /^Notifications/ });
      await page.waitFor({ label: /invited you to Silver Lake sunrise$/ });
      // Later in the day the demo's alerts above it (hits today, the week's summary) push its row under the bottom bar
      // (Nov 30: failing on main from about 10:45 am): scrolled up into view first, as a thumb would.
      await page.reveal({ label: 'Join Silver Lake sunrise' });
      await page.tap({ label: 'Join Silver Lake sunrise' });
      await page.gone({ label: 'Join Silver Lake sunrise' });
      await page.tap({ label: 'Go back' });
      await page.tap({ label: 'Feed' });
      // Its tab is in the top row (scrolled out of sight to the right, past the other two groups); on the new Feed, its
      // name in "Your groups" at the top of Posts.
      if (NEW_FEED) {
        await pickFeedSection(page, 'Posts');
        await page.waitUntil(() => page.eval(`!![...document.querySelectorAll('[aria-label^="Your groups: "]')].some((el) => el.getAttribute('aria-label').includes('Silver Lake sunrise'))`), 15000, 'Silver Lake sunrise in Your groups at the top of Posts');
      } else await page.waitUntil(() => page.eval(`!!document.querySelector('[aria-label="Silver Lake sunrise, group feed"]')`), 15000, 'the Silver Lake sunrise tab in the Feed’s top row');
    },
    expect: [{ label: FEED_HOME, any: true }],
  },
  // Dec 14 (owner: "you should be able to post multiple photos like Instagram carousel"): a watch's session posted with
  // two photos, the second added with the "Add more photos" that comes with the first, and both there to swipe in
  // Activities. The photos are two pictures of the app itself, taken on the spot (the repo carries no image files).
  // After the group's invite above, since it adds a post (and its "Your post is live" over that invite); the next step starts afresh.
  ...(SEVERAL_PHOTOS === 'true' && ACTIVITIES_GALLERY ? [{
    name: 'session-two-photos',
    title: 'Post a session with two photos, one added after the other',
    async run(page) {
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'courtside-smoke-photos-'));
      try {
        const [first, second] = ['first.png', 'second.png'].map((name) => path.join(folder, name));
        await page.screenshot(first);
        await page.tap({ label: 'Profile' });
        await toYourSessions(page);
        await page.screenshot(second);
        await page.reveal({ label: /^Log it: / });
        await page.tap({ label: /^Log it: / });
        await page.tap({ label: 'Add a photo or video' });
        await page.chooseFiles([first], () => page.tap({ label: 'Choose from library' }));
        if (POST_STEPS) {
          // Step 1: "Add more" (photos or videos, Dec 22) under the one photo makes it a carousel (Instagram's edit screen), then Next; step 2
          // is the post as the feed will show it, a small Edit on its picture.
          await page.chooseFiles([second], () => page.tap({ label: 'Add more photos or videos' }));
          await page.waitFor({ label: 'Photo 2 of 2. Crop it' });
          await page.tap({ text: 'Next' });
          await page.waitFor({ label: 'Edit photo 1' });
        } else {
          await page.tap({ text: 'Next' });
          await page.chooseFiles([second], () => page.tap({ label: 'Add more photos' }));
          await page.waitFor({ text: '2 photos · swipes like a carousel' });
        }
        await page.tap({ css: '[aria-label="Post session"]:not([aria-disabled="true"])' });
        await page.tap({ label: 'Done' });
        await page.gone({ text: 'Share your session' });
      } finally {
        fs.rmSync(folder, { recursive: true, force: true });
      }
      await pickFeedSection(page, 'Activities');
      // A finger turns to the second photo and back, and no page under it moves with the finger, read at every frame
      // (the Feed's own sideways swipe took part of the flick until Dec 14, and a short one fell back to photo 1).
      await page.eval(`(() => {
        const pages = [...document.querySelectorAll('[data-swipe-surface="true"]')].map((el) => el.firstElementChild).filter(Boolean);
        const at = (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
        const from = pages.map(at);
        window.__slid = 0;
        const look = () => { pages.forEach((el, i) => { window.__slid = Math.max(window.__slid, Math.abs(at(el) - from[i])); }); window.__look = requestAnimationFrame(look); };
        look();
      })()`);
      const photo = { label: /^Alex's photo, .+, 2 photos/ };
      for (const [way, now] of [[-1, 'Photo 2 of 2'], [1, 'Photo 1 of 2']]) {
        await page.flick(photo, way);
        await page.waitFor({ label: now, any: true });
      }
      const slid = await page.eval('(cancelAnimationFrame(window.__look), Math.round(window.__slid))');
      if (slid > 2) throw new Error(`the page under the photos moved ${slid}px with the finger that turned them`);
    },
    expect: [{ label: 'Photo 1 of 2', any: true }, { label: /^Alex's photo, .+, 2 photos/ }],
  }] : []),
  {
    // Dec 14 (owner: "notifications on the app should route you ... Like if u made a post if you rather notification it
    // will take you to the post"): a like, the alert people get most, and "Your post is live" on a photo posted here each
    // open that very post, and Go back is Notifications again. The photo's words start with "Hit", since a row about such
    // a post once said "Your Instant is live" and opened "This Instant has gone". Every other kind of alert is in
    // npm run where-check. The photo is a picture of the app itself, as in the step above, and the next step starts afresh.
    name: 'alerts-open-posts',
    title: 'Notifications: a like, and "Your post is live", each open that very post',
    async run(page) {
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'courtside-smoke-photos-'));
      try {
        const photo = path.join(folder, 'photo.png');
        await page.screenshot(photo);
        await page.tap({ label: 'Create' });
        await page.tap({ label: 'Create a post' });
        // The + menu's Post opens the post first (Dec 19): its place for the picture takes a photo or a video.
        await page.tap({ label: 'Add a photo or video' });
        await page.chooseFiles([photo], () => page.tap({ label: 'Choose from library' }));
        await page.tap({ text: 'Next' });
        await page.tap({ label: 'Caption' });
        await page.type('Hit with Sam on court two');
        await page.tap({ label: 'Share' });
        await page.waitFor({ text: 'Tap to see it.' });
      } finally {
        fs.rmSync(folder, { recursive: true, force: true });
      }
      await page.tap({ label: 'Profile' });
      await page.tap({ label: /^Notifications/ });
      const postOpen = () => page.eval("(/^\\/posts\\//.test(location.pathname) && new URLSearchParams(location.search).get('post')) || ''");
      // The like is on "Serve day", an older post of yours.
      await page.reveal({ label: 'Dev Sharma liked your post' });
      await page.tap({ label: 'Dev Sharma liked your post' });
      await page.waitFor({ text: /^Serve day\. Kept the toss further in front/ });
      const liked = await postOpen();
      if (liked !== 'p2') throw new Error(`a like on "Serve day" opened ${liked || 'no post'}`);
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'Dev Sharma liked your post' });
      // The new post's row, told apart by its words: the steps above posted too.
      const row = { text: 'Hit with Sam on court two' };
      await page.reveal(row);
      const says = await page.eval(`[...document.querySelectorAll('[aria-label$=" is live"]')].filter((el) => el.textContent.includes('Hit with Sam on court two')).map((el) => el.getAttribute('aria-label')).join(', ')`);
      if (says !== 'Your post is live') throw new Error(`the new post's own row says "${says}"`);
      await page.tap(row);
      await page.gone({ label: 'Dev Sharma liked your post' });
      const own = await page.waitUntil(postOpen, TIMEOUT, 'the new post to open from its row');
      if (own === 'p2') throw new Error('"Your post is live" opened another post than the one just made');
    },
    expect: [{ text: 'Hit with Sam on court two' }, { label: 'Go back' }],
  },
  {
    // Dec 31 (owner: "There's a blip of a court before this screen"): the answer to "is there someone to name?" comes
    // late, as on a slow phone. The court must not show, not even for a moment, before that question.
    name: 'invited-by-slow',
    title: 'Setup: no court before "Who invited you?" on a slow connection',
    async run(page) {
      await page.goto('/onboarding?as=you&invite=1&invite-wait=2500');
      const { index: seen } = await page.waitForAny([{ text: 'Pick your court' }, { text: 'Who invited you?' }], 45000);
      if (seen === 0) throw new Error('the court showed before "Who invited you?"');
    },
    expect: [{ text: 'Who invited you?' }, { text: 'No one invited me' }],
  },
  {
    // "Who invited you?" (Dec 22, owner: "a big as screen that says invited by who … super hard to miss who invites
    // them"): a new account that can still say who invited it (the demo's ?invite=1) sees one whole screen first. A
    // code typed lists who it could be, and a tap picks one before anything is saved (Sam Ortiz for "samhits"); Continue
    // saves it and setup opens with "Invited by @samhits". Opened straight from its address, so this starts afresh.
    name: 'invited-by',
    title: 'Setup: "Who invited you?" shows the inviter before saving',
    async run(page) {
      await page.goto('/onboarding?as=you&invite=1');
      await page.waitFor({ text: 'Who invited you?' }, 45000);
      await sleep(700);
      // Passed by, the court has a small way back to it (Dec 30, owner: "Should be small button to go back").
      await page.tap({ text: 'No one invited me' });
      await page.waitFor({ text: 'Pick your court' }, 15000);
      await sleep(900);
      await page.tap({ label: 'Back' });
      await page.waitFor({ text: 'Who invited you?' }, 15000);
      await sleep(900);
      await page.tap({ label: 'Who invited you' });
      await page.type('samhits');
      // A list drops down of who it could be; only a tap picks (owner: "That way randoms won't get credits").
      await page.waitFor({ label: 'Pick Sam Ortiz, @samhits' }, 15000);
      await page.tap({ label: 'Pick Sam Ortiz, @samhits' });
      await page.waitFor({ label: 'Sam Ortiz, @samhits' }, 10000);
    },
    expect: [{ text: 'Continue' }, { text: 'No one invited me' }, { text: '@samhits' }],
    after: async (page) => {
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'You’re in with Sam.' }, 10000);
      // Your court first (ASK_PAGES), then the name's page says who invited them.
      await page.waitFor({ text: 'Pick your court' }, 15000);
      // The page before moves off the court first.
      await sleep(900);
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'What’s your name?' }, 15000);
      await page.waitFor({ text: 'Invited by @samhits' }, 15000);
      // Every step after this one plays an account that has already said.
      await page.eval("sessionStorage.removeItem('courtside-demo-invite'); true");
    },
  },
  // Dec 22 (owner: affiliates see who signed up, tap who they referred, that person is asked yes or no; 5 no's flag the
  // affiliate for the owner; migration 263). The demo account is an affiliate; its list is the demo players, one
  // already said no and one already said yes.
  {
    name: 'referral-claim',
    title: 'Who did you bring?: an affiliate claims a new player',
    async run(page) {
      await page.goto('/invite-claim?as=you');
      await page.waitFor({ text: 'Who did you bring?' }, 45000);
      await page.waitFor({ label: /^I brought / }, 20000);
      await page.tap({ label: /^I brought / });
      await page.waitFor({ text: 'Waiting' }, 10000);
    },
    expect: [{ text: 'Waiting' }, { text: 'Said no' }, { text: 'Yours' }],
  },
  {
    name: 'referral-ask',
    title: 'Notifications: someone says they invited you, with Yes and No',
    async run(page) {
      await page.goto('/notifications?as=you');
      // Scrolled to, not waited for on top: the rows above it can leave it under the tab bar.
      await page.reveal({ label: /^Yes, .+ invited me$/ }, 45000);
    },
    expect: [{ label: /^Yes, .+ invited me$/ }, { label: /^No, .+ didn’t invite me$/ }],
  },
  {
    name: 'referral-answer',
    title: 'Notifications: say yes to someone who says they invited you',
    async run(page) {
      await page.reveal({ label: /^Yes, .+ invited me$/ });
      await page.tap({ label: /^Yes, .+ invited me$/ });
      await page.gone({ label: /^Yes, .+ invited me$/ });
    },
    expect: [{ text: /invited you to CourtSide/, any: true }],
  },
  {
    name: 'admin-referrals',
    title: 'Admin: referral claims, flagged affiliates first',
    async run(page) {
      await page.goto('/admin-referrals?as=you&admin=1');
      await page.waitFor({ text: 'Flagged' }, 45000);
    },
    expect: [{ text: 'Flagged' }, { text: /^Said no: / }],
    after: async (page) => {
      await page.eval("sessionStorage.removeItem('courtside-demo-admin'); true");
    },
  },
  {
    // Oct 18 (owner: "Add the question, as long as it's for the benefit of the app and does not
    // take away"): setup's second page asks "How did you find CourtSide?" as one optional row of
    // chips, and Finish works without an answer. Opened as the demo account straight from its
    // address (?as=you), so this step starts the app afresh.
    name: 'found-via',
    title: 'Setup: "How did you find CourtSide?" is optional',
    async run(page) {
      await page.goto('/onboarding?as=you');
      // One question a page (Dec 25, features/onboarding/ask): the court, the name, the town on a map, the level and the years
      // (four plain answers each, a tap going on to the next), and how they hit it, with this question under it.
      await page.waitFor({ text: 'Pick your court' }, 45000);
      await page.tap({ label: 'Clay' });
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'What’s your name?' });
      await sleep(600);
      // The name box is filled from the account once it loads; typed only if it is still empty.
      if (!(await page.eval("[...document.querySelectorAll('input')].some((i) => i.value.trim().length > 1)"))) { await page.tap({ label: 'Name' }); await page.type('Alex Rivera'); }
      await page.tap({ text: 'Continue' });
      // The town has its own page, on the map (Dec 25, owner: "push the city more in the sign up to show the map").
      // The camera comes down to the scoreboard with the name on it first (Dec 31, features/onboarding/ask/NamePage), about 5 seconds.
      await page.waitFor({ text: /Where do you play\?$|^Your town$/ }, 20000);
      await sleep(600);
      // Asked on the map, typed on a page of its own, then the town takes the question's place with its courts counted under it.
      await page.tap({ label: (await page.eval("!!document.querySelector('[aria-label=\"Change your town\"]')")) ? 'Change your town' : 'Search for a town' });
      await page.waitFor({ label: 'Town' });
      await sleep(400);
      await page.tap({ label: 'Town' }); await page.type('Los Ang'); await page.waitFor({ label: 'Use Los Angeles, CA' }); await page.tap({ label: 'Use Los Angeles, CA' });
      await page.waitFor({ text: /places to play nearby/ }, 15000);
      await sleep(600);
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'What’s your level?' });
      await sleep(900);
      await page.tap({ label: 'Casual. I can rally and play sets' });
      await page.waitFor({ text: 'How long have you played?' });
      await sleep(900);
      await page.tap({ label: '4–9 years' });
      await page.waitFor({ text: 'How do you play?' });
    },
    expect: [{ text: 'How did you find CourtSide?' }, { text: 'Optional' }, { label: 'Instagram' }, { label: 'A friend' }, { label: 'App Store' }, { text: 'Finish' }],
    // Finish with whatever is picked (or nothing): setup closes and the app opens.
    after: async (page) => { await page.tap({ text: 'Finish' }); await page.gone({ text: 'How did you find CourtSide?' }); },
  },
  {
    // Dec 30 (owner: "If you click a friend on sign up, it should be someway to find who"): "A friend" opens a box for who.
    // Part of a name shows nobody; the whole @username shows one player, a tap picks them, and Finish saves them.
    name: 'found-via-friend',
    title: 'Setup: "A friend" asks which one',
    async run(page) {
      await page.goto('/onboarding?as=you&invite=1');
      await page.waitFor({ text: 'Who invited you?' }, 45000);
      await sleep(700);
      await page.tap({ text: 'No one invited me' });
      await page.waitFor({ text: 'Pick your court' }, 15000);
      await sleep(900);
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'What’s your name?' }, 15000);
      await sleep(600);
      if (!(await page.eval("[...document.querySelectorAll('input')].some((i) => i.value.trim().length > 1)"))) { await page.tap({ label: 'Name' }); await page.type('Alex Rivera'); }
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: /Where do you play\?$|^Your town$/ }, 20000);
      await sleep(600);
      // Asked on the map, typed on a page of its own, then the town takes the question's place with its courts counted under it.
      await page.tap({ label: (await page.eval("!!document.querySelector('[aria-label=\"Change your town\"]')")) ? 'Change your town' : 'Search for a town' });
      await page.waitFor({ label: 'Town' });
      await sleep(400);
      await page.tap({ label: 'Town' }); await page.type('Los Ang'); await page.waitFor({ label: 'Use Los Angeles, CA' }); await page.tap({ label: 'Use Los Angeles, CA' });
      await page.waitFor({ text: /places to play nearby/ }, 15000);
      await sleep(600);
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'What’s your level?' });
      await sleep(900);
      await page.tap({ label: 'Casual. I can rally and play sets' });
      await page.waitFor({ text: 'How long have you played?' });
      await sleep(900);
      await page.tap({ label: '4–9 years' });
      await page.waitFor({ text: 'How do you play?' });
      await sleep(700);
      await page.reveal({ label: 'A friend' });
      await page.tap({ label: 'A friend' });
      await page.waitFor({ label: 'Which friend' });
      await sleep(600);
      await page.tap({ label: 'Which friend' });
      await page.type('samh');
      await page.waitFor({ text: 'No one with that username. It has to be the whole one.' });
      if (await page.find({ label: 'Pick Sam Ortiz, @samhits' })) throw new Error('Part of a username showed a player');
      await page.type('its');
      await page.waitFor({ label: 'Pick Sam Ortiz, @samhits' });
      await page.tap({ label: 'Pick Sam Ortiz, @samhits' });
    },
    expect: [{ label: /^Sam Ortiz, @samhits, picked/ }, { text: 'Finish' }],
    after: async (page) => {
      // Saved, and said so with Follow offered (the demo follows nobody by itself); the next Finish goes on.
      await page.tap({ text: 'Finish' });
      await page.waitFor({ text: 'Invited by @samhits' });
      await sleep(600);
      await page.tap({ text: 'Finish' });
      await page.gone({ text: 'How did you find CourtSide?' });
      await page.eval("sessionStorage.removeItem('courtside-demo-invite'); true");
    },
  },
  {
    // Setup's username page (Dec 31, owner: "Why don't we have an option to change username", "Somewhere in the setup"):
    // the one they have is filled in, one that is someone's is refused, and a free one is saved on the way on.
    name: 'setup-username',
    title: 'Setup: pick your username',
    async run(page) {
      await page.goto('/username?as=you');
      await page.waitFor({ text: 'Pick your username' }, 45000);
      await page.waitFor({ text: 'You can change it later in Edit profile.' });
      await page.tap({ label: 'Username' });
      await page.eval("document.querySelector('input').select()");
      await page.type('devbackhand');
      await page.waitFor({ text: '@devbackhand is taken. Try another.' });
      await page.waitFor({ text: /^Keep @/ });
      await page.eval("document.querySelector('input').select()");
      await page.type('Court.Fan 7');
      await page.waitFor({ text: '@courtfan7 is free. You can change it again in 30 days.' });
    },
    expect: [{ text: 'Pick your username' }, { text: 'Continue' }],
    after: async (page) => { await page.tap({ text: 'Continue' }); await page.gone({ text: 'Pick your username' }); },
  },
  {
    // City boards (migration 196; owner, Oct 28: "New rank city sessions is good"), admins first
    // (CITY_BOARD_FOR_EVERYONE is off, so every step above saw Find Players exactly as before). The demo's
    // player made an admin (?admin=1): Find Players shows the month's board in the invite card's place,
    // "See all cities" opens the whole board, and a city on it opens its page with Top players. The demo's
    // numbers come through api.ts in the server's own shapes (city_board, city_page).
    name: 'city-board',
    title: 'City boards (admin): Find Players card, the board and a city page',
    async run(page) {
      // The app opened again as an admin: the demo reads ?admin=1 as it opens. Still signed in from the steps
      // above, it goes straight to Find Players; signed out, it signs in to the demo first.
      await openSignedIn(page, '/sign-in?admin=1');
      // "Cities" (the all-time board, CITY_BOARD_ALL_TIME), "Cities this month" (or, on the 1st, last month's final board: "Cities in October").
      await revealCities(page);
      await page.waitFor({ text: /^Cities( this month| in [A-Z][a-z]+)?$/ }, 20000);
      await page.reveal({ label: /See all cities$/ }, 20000);
      await page.tap({ label: /See all cities$/ });
      // On court (Dec 31): 1st plays 2nd, your city waits on the sideline, and one button; the whole ranking is behind All cities.
      await page.waitFor({ text: /^\d+ sessions? to pass Austin$/ }, 20000);
      await page.waitFor({ label: /^New York, 1st · \d+ sessions$/ });
      await page.waitFor({ label: /^Austin, 2nd · \d+ sessions$/ });
      await page.waitFor({ label: /^Los Angeles, your city, 3rd, \d+ sessions$/ });
      await page.waitFor({ text: 'Log a session' });
      await page.tap({ label: 'All cities' });
      // Every city the boards know, the ones not ranked at 0 under the ranked ones (owner, Oct 28: "Also add the
      // other cities on the list. You can just put them at 0"): "214 cities · 15 ranked".
      await page.waitFor({ text: /^\d+ cities · \d+ ranked$/ }, 20000);
      await page.waitFor({ label: 'Rank, City, Sessions' });
      // The cities at 0 come biggest first (owner, Oct 30: "Let's put like the bigger cities in the country first"):
      // under the demo's ranked ones (New York, Los Angeles, Chicago, Miami, Atlanta… among them), Dallas–Fort Worth.
      const firstZeros = await page.eval(`[...document.querySelectorAll('[aria-label^="Not ranked, "]')].slice(0, 3).map((e) => e.getAttribute('aria-label').split(', ')[1]).join(' · ')`);
      if (firstZeros !== 'Dallas–Fort Worth · Washington · Philadelphia') throw new Error(`the cities at 0 start "${firstZeros}" (want the biggest first: "Dallas–Fort Worth · Washington · Philadelphia", src/features/cityBoard/catalog.ts METRO_POP)`);
      // A city at 0 (the biggest first, owner, Oct 30: Riverside is among them) opens its own quiet page, then back to the board.
      await page.reveal({ label: 'Not ranked, Riverside, 0 sessions' }, 20000);
      await page.tap({ label: 'Not ranked, Riverside, 0 sessions' });
      await page.waitFor({ text: 'Not ranked yet' }, 20000);
      await page.waitFor({ text: 'Visiting Riverside?' }, 20000);
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'Rank, City, Sessions' }, 20000);
      await page.reveal({ label: /^\d+(st|nd|rd|th), Los Angeles(, your city)?, \d+ sessions?(\. .+)?$/ }, 20000);
      await page.tap({ label: /^\d+(st|nd|rd|th), Los Angeles(, your city)?, \d+ sessions?(\. .+)?$/ });
      await page.waitFor({ text: /^of \d+ ranked$/ }, 20000);
      await page.reveal({ text: 'Top players' }, 20000);
      await page.waitFor({ label: 'Rank, Player, Sessions' }, 20000);
      // Most active courts, right under Top players (migration 198; owner, Oct 28: "Under here should be most active courts").
      await page.reveal({ text: 'Most active courts' }, 20000);
    },
    // As court cards (owner, Oct 28: "should be like the rectangles"): the top one says its visits and place.
    expect: [{ text: 'Most active courts' }, { label: /^.+, \d+ visits?( this month)?, number 1\. Open court$/ }],
    after: async (page) => {
      // Admin no more for anything after this: the next visit starts as everyone else does.
      await page.eval("sessionStorage.removeItem('courtside-demo-admin')");
    },
  },
  {
    // A month with no city ranked yet (?board=none: the first days of a month; your city has too few players).
    // Every city is still listed at 0 (owner, Oct 28: "Also add the other cities on the list. You can just put
    // them at 0"): on the Find Players card yours leads them, and the whole board says "214 cities · 0 ranked".
    name: 'city-board-none',
    title: 'City boards: a month with none ranked still lists every city at 0',
    async run(page) {
      await openSignedIn(page, '/sign-in?board=none');
      await revealCities(page);
      // The card: your city first (a dash: not ranked yet), then the biggest at 0 (New York, Chicago…).
      await page.waitFor({ label: /Not ranked, Los Angeles, your city\. Not ranked, New York, 0 sessions\. Not ranked, Chicago, 0 sessions\..* See all cities$/ }, 20000);
      await page.reveal({ label: /See all cities$/ }, 20000);
      await page.tap({ label: /See all cities$/ });
      await page.waitFor({ text: 'Get Los Angeles on the board' }, 20000);
      await page.waitFor({ text: 'Invite a hitting partner' });
      await page.tap({ label: 'All cities' });
      await page.waitFor({ text: /^\d+ cities · 0 ranked$/ }, 20000);
      await page.waitFor({ label: /^Not ranked, Los Angeles, your city\. Needs / }, 20000);
    },
    expect: [{ text: /^\d+ cities · 0 ranked$/ }, { label: 'Rank, City, Sessions' }],
    after: async (page) => {
      // The full month again for anything after this.
      await page.eval("sessionStorage.removeItem('courtside-demo-board')");
    },
  },
  {
    // Health, words first (Dec 31, owner: "don't make stuff look like a spreadsheet"): what happened in a sentence, a tile
    // brings another number up, a day shows that day, and Find a hit stays in sight.
    name: 'health',
    title: 'Health: the night in words, a tile brought up, another day',
    async run(page) {
      await page.goto('/health?as=you');
      await page.waitFor({ text: 'You slept less than usual' }, 20000);
      await page.waitFor({ text: 'Find a hit' });
      await page.tap({ label: /^Recovery: 58%, lower than usual/ });
      await page.waitFor({ text: 'Your recovery is lower than usual' });
      await page.tap({ label: /^Sleep: 6h 6m, less than usual/ });
      await page.tap({ label: /: 8h 24m$/ });
    },
    expect: [{ text: 'You slept more than usual' }, { text: 'Find a hit' }],
  },
  {
    // The Shop (Dec 17, owner: "Can we make a merch section in our store" … "Do A for now"; Dec 18: "Put the shop in
    // the app"; src/features/merch), for everyone signed in: Profile → ☰ → Shop shows the live store's pieces two to
    // a row; a piece opens its sheet, where its pictures are swiped through (the store's own; with --offline each is
    // its court card), the other colour can be picked and Buy waits (it is not tapped: on the website it opens the
    // print partner in a new tab).
    name: 'shop',
    title: 'Shop: ☰ → Shop, a piece\'s sheet, its colours and Buy',
    async run(page) {
      await openSignedIn(page, '/sign-in');
      await page.tap({ label: 'Profile' });
      await page.waitFor({ text: 'Edit profile' });
      await page.tap({ label: /^Menu: groups, theme/ });
      await page.tap({ label: 'Shop' });
      await page.waitFor({ label: 'Hoodie, Green, $67' }, 20000);
      await page.tap({ label: 'Hoodie, Green, $67' });
      await page.waitForStill({ text: 'Buy' });
      // Its four pictures, front first (Dec 19, owner: "Should be able to see front of sweatshirt design"): a dot for
      // each, and the second dot moves the strip to the second picture (the back).
      await page.waitFor({ label: 'Picture 4 of 4' });
      await page.tap({ label: 'Picture 2 of 4' });
      const turned = async () => page.eval(`(() => {
        const on = document.querySelector('[aria-label="Picture 2 of 4"]')?.getAttribute('aria-selected') === 'true';
        const strip = [...document.querySelectorAll('div')].find((d) => d.scrollWidth > d.clientWidth + 20 && getComputedStyle(d).overflowX !== 'visible');
        return on && !!strip && Math.abs(strip.scrollLeft - strip.clientWidth) < 4;
      })()`);
      const until = Date.now() + 8000;
      while (!(await turned())) {
        if (Date.now() > until) throw new Error('the second dot did not move the hoodie to its second picture');
        await new Promise((r) => setTimeout(r, 150));
      }
      await page.tap({ label: 'Cream' });
      // A new colour starts again on its front.
      await page.waitFor({ label: 'Picture 1 of 4' });
      const front = await page.eval(`document.querySelector('[aria-label="Picture 1 of 4"]')?.getAttribute('aria-selected')`);
      if (front !== 'true') throw new Error(`the cream hoodie did not start on its front picture (its first dot says selected: ${front})`);
    },
    expect: [{ label: 'Picture 1 of 4' }, { label: 'Green' }, { text: 'Buy' }, { text: 'Made to order and shipped by our print partner. US shipping only.' }],
    after: async (page) => {
      await page.tap({ label: 'Close' });
      await page.gone({ text: 'Buy' });
      await page.tap({ label: 'Go back' });
      await page.waitFor({ text: 'Edit profile' });
    },
  },
  {
    // "Connect your watch" (Oct 28, owner: "Auto log should be very pushed hard"). A player with nothing connected
    // (?new=1): the card is at the top of Activities; Not now puts it away (for two days, then it comes back).
    name: 'connect-card',
    title: 'Activities: "Connect your watch" for a player with nothing connected, its Not now, and "Let your watch log it" before Log a session',
    async run(page) {
      await openSignedIn(page, '/sign-in?new=1');
      await page.tap({ label: 'Feed' });
      await pickFeedSection(page, 'Activities', 20000);
      // The gallery (Nov 28) opens on pictures: the card sits after the first two items, so it is scrolled to.
      await page.reveal({ label: /^Connect your watch\./ }, 30000);
      // Honest about who sees it: one tap never chooses (migration 193 review).
      await page.waitFor({ label: /^Connect your watch\. Your tennis logs itself from .+\. You choose who sees it\.$/ }, 30000);
    },
    expect: [{ text: 'Connect your watch' }, { label: 'Not now: connect your watch' }, { label: 'Log a session' }],
    after: async (page) => {
      await page.tap({ label: 'Not now: connect your watch' });
      await page.gone({ text: 'Connect your watch' });
      await page.waitFor({ label: 'Log a session' });
      // "Let your watch log it" (Dec 16, owner: "if someone cliciks session they should immediatly get a page that
      // nudges"; features/activity/sessionNudge): with nothing connected, Log a session shows it first, and
      // "Not now, log it myself" goes straight on to the log that was tapped: the Log a session sheet by hand, its
      // length and day asked there (Dec 20, owner: log it, then straight on to its post page; log-session.tsx
      // POST_AFTER_HAND_LOG).
      await page.tap({ label: 'Log a session' });
      await page.waitFor({ text: 'Let your watch log it' }, 20000);
      await page.tap({ label: 'Not now, log it myself' });
      await page.reveal({ text: 'How long' }, 20000);
      await page.reveal({ text: 'When' });
      await page.gone({ text: 'Let your watch log it' });
      await page.tap({ label: 'Close' });
      await page.gone({ text: 'How long' });
      // An ordinary player again for anything after this.
      await page.eval("sessionStorage.removeItem('courtside-demo-new'); true");
    },
  },
  {
    // Hits that log themselves (Dec 31, Robert: "if you do a hit with someone it should automatically log as a session"):
    // after a hit the app asks once (?hits=ask), Yes opens "Good hit", then how long and a note, then its post page.
    name: 'good-hit',
    title: 'After a hit: "Did you hit with Mira?", Yes, "Good hit", how long and a note, then its post page',
    async run(page) {
      // (An earlier step may have been asked about this hit already, and nobody is asked twice on one device.)
      await page.eval("localStorage.removeItem('courtside-hit-asked:u-you'); true");
      // (Not openSignedIn: the question can open before Community is ever the page on top.)
      const ASKED = { text: 'Did you hit with Mira?' };
      await page.goto('/sign-in?hits=ask');
      if ((await page.waitForAny([ASKED, { label: 'Log in' }], 45000)).index === 1) {
        try { await page.tap({ label: 'Log in' }, 5000); } catch { /* it went on to the app by itself */ }
        const next = await page.waitForAny([{ text: /^Demo build — no accounts, no database/ }, ASKED], 45000);
        if (next.index === 0) { try { await page.tap({ text: 'Enter' }, 5000); } catch { /* it went on to the app by itself */ } }
      }
      await page.waitFor(ASKED, 30000);
      await page.tap({ text: 'Yes, we played' });
      await page.waitFor({ text: /^Good hit, / }, 20000);
    },
    expect: [{ text: /^Good hit, / }, { label: /days? on court this week$/ }, { text: 'Continue' }],
    after: async (page) => {
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'How was it?' }, 20000);
      await page.tap({ text: 'Next' });
      await page.waitFor({ label: 'Post session' }, 20000);
      await page.eval("sessionStorage.removeItem('courtside-demo-hits'); true");
    },
  },
  {
    // You against them (Jan 1, 2027, Robert: "Everytime you log a match against someone it will show up"): the record
    // turns over to count the match just logged, Continue goes on to its post page, and it isn't shown twice.
    name: 'head-to-head',
    title: 'A match logged against Mira: the two of them side by side, 2-0 turning to 3-0, then its post page',
    async run(page) {
      await page.goto('/log-session?nudged=1&hand=1&as=you');
      await page.waitFor({ text: 'How long' }, 45000);
      await page.tap({ text: 'Match' });
      await page.tap({ label: /^Score, your games first/ });
      await page.type('6-4 3-6 10-7');
      // The box being typed in is brought back into view a moment after: the list is scrolled to once that is done.
      await sleep(700);
      await page.reveal({ text: 'Mira Okafor' });
      await page.tap({ text: 'Mira Okafor' });
      await page.reveal({ text: 'Save' });
      await page.tap({ text: 'Save' });
      await page.waitFor({ label: 'You 3, Mira 0' }, 20000);
    },
    expect: [{ label: 'You 3, Mira 0' }, { text: /^You won 6–4 3–6/ }, { text: 'Mira will be asked to confirm it.' }, { text: 'Continue' }],
    after: async (page) => {
      await page.tap({ text: 'Continue' });
      await page.waitFor({ label: 'Post session' }, 20000);
    },
  },
  {
    // Finishing a hit is where people look for it (Dec 31, Robert: "is every function intuitive and findable"): over an
    // hour in (?hits=on), it still leads Community's list with Finish hit, and + → Session leads with it too.
    name: 'finish-hit',
    title: 'During a hit: Finish hit on Community, and first in the Session sheet',
    async run(page) {
      await page.goto('/discuss?as=you&hits=on');
      await page.reveal({ text: 'Finish hit' }, 45000);
      await page.tap({ text: 'Finish hit' });
      await page.waitFor({ text: 'Finish your hit with Mira?' }, 20000);
      await page.tap({ text: 'Still playing' });
      await page.gone({ text: 'Finish your hit with Mira?' });
      await page.goto('/new-session?as=you');
      await page.waitFor({ text: 'Your hit with Mira' }, 45000);
    },
    expect: [{ text: 'Finish your hit' }, { text: 'Start something else' }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-demo-hits'); true"); },
  },
  {
    // The clock of a hit fills the screen (Dec 31, Robert: "it should be a big screen ... with the timer in the middle and
    // a small way to go back into the app"), with a way back to it, End, and End for all, which asks first.
    name: 'hit-clock',
    title: 'The full-screen timer of a hit: back to the app, back to the timer, and End for all asks first',
    async run(page) {
      await page.goto('/hit-request/hit-demo-now?as=you&hits=on');
      await page.waitFor({ text: 'Start the clock instead' }, 45000);
      await page.tap({ text: 'Start the clock instead' });
      await page.waitFor({ text: 'Start your hit' }, 20000);
      await page.tap({ text: 'Start the clock' });
      await page.waitFor({ text: 'End for all' }, 20000);
      await page.tap({ label: 'Back to app. The clock keeps going' });
      await page.gone({ text: 'End for all' });
      await page.tap({ label: 'Back to timer' });
      await page.waitFor({ text: 'End for all' }, 20000);
      // Forty minutes in, as a session under five is only ever asked about.
      await page.eval("(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('courtside-live-session')); const s = JSON.parse(localStorage.getItem(k)); const back = (o) => { if (o && typeof o === 'object') for (const f of Object.keys(o)) { if (f === 'startedAt') o[f] = new Date(Date.parse(o[f]) - 2400000).toISOString(); else back(o[f]); } }; back(s); localStorage.setItem(k, JSON.stringify(s)); return true; })()");
      // Opened again: its clock comes up by itself.
      await page.goto('/profile?as=you');
      await page.waitFor({ text: 'End for all' }, 45000);
      await page.tap({ text: 'End for all' });
      await page.waitFor({ text: 'End for everyone?' }, 20000);
      await page.tap({ text: 'Keep playing' });
      await page.gone({ text: 'End for everyone?' });
    },
    expect: [{ text: 'Hit with Mira' }, { label: 'End for you only' }, { text: 'End for all' }],
    after: async (page) => {
      await page.tap({ label: 'End for you only' });
      await page.waitFor({ text: /^Good hit, / }, 20000);
      await page.eval("sessionStorage.removeItem('courtside-demo-hits'); true");
    },
  },
  // A video on a post (Dec 14, owner: "Videos on post should not display thumbnail they should display first frame and
  // immediately play"): with the demo's clips that have real video in them (?clips=1, only for this step), the Feed's
  // first one is its first kept frame, never its cover or the part cut off it, and moves by itself, silent, with no play
  // mark; scrolled on, the next one does, alone. Fails if one stands still or shows its cover.
  ...(POST_VIDEOS === 'on' && NEW_FEED ? [{
    name: 'post-clip-plays',
    title: 'A video on a post: its first frame, then playing by itself',
    async run(page) {
      await openSignedIn(page, '/sign-in?clips=1');
      await page.eval(WATCH_CLIPS);
      await page.tap({ label: 'Feed' });
      await pickFeedSection(page, 'Posts', 20000);
      await page.waitFor({ label: 'Sam\'s clip, Demo clip 1' }, 20000);
      await clipPlaysByItself(page, 1, { still: 'a-first.jpg', ground: 'blue' });
      // It starts silent (Dec 26, owner: "Videos should auto play with volume feature like instagram").
      if (!(await page.eval('window.__smokeClips.cards[1].silent'))) throw new Error('Demo clip 1 started with its sound on: a video in a list is silent until its speaker is tapped (src/features/feed/sound.ts)');
      // The speaker turns its sound on, off and on again (it never opens the reel), as Instagram's does.
      for (let flip = 0; flip < 3; flip += 1) {
        const was = await page.eval('window.__smokeClips.cards[1].speaker');
        const off = was === 'Mute video';
        await page.reveal({ label: was }, 10000);
        await page.tap({ label: was });
        await page.waitFor({ label: off ? 'Unmute video' : 'Mute video' }, 5000);
        await page.waitUntil(async () => (await page.eval('window.__smokeClips.cards[1].silent')) === off, 5000, `demo clip 1's sound to go ${off ? 'off' : 'on'} with its speaker`);
        await page.waitUntil(async () => (await page.eval('window.__smokeClips.cards[1].playing')) === true, 5000, 'demo clip 1 to play on in its card');
      }
      await page.reveal({ label: 'June\'s clip, Demo clip 2' }, 20000);
      await clipPlaysByItself(page, 2, { still: 'b-first.jpg', ground: 'green' });
      if (await page.eval('window.__smokeClips.cards[2].silent')) throw new Error('Demo clip 2 is silent though the sound was turned on at clip 1: it stays on for the next video (src/features/feed/sound.ts)');
      // A clip full screen: held on either side it plays at double speed until let go, and never in the middle (Reels').
      await page.tap({ label: 'June\'s clip, Demo clip 2' });
      await page.waitFor({ label: 'Pause clip' }, 20000);
      const speeds = await page.eval(`(async () => {
        const rest = (ms) => new Promise((r) => setTimeout(r, ms));
        const b = [...document.querySelectorAll('button[aria-label="Pause clip"]')].find((x) => { const r = x.getBoundingClientRect(); return r.top < 300 && r.bottom > 300; });
        const box = b.getBoundingClientRect();
        const fastest = () => Math.max(...[...document.querySelectorAll('video')].map((v) => v.playbackRate));
        const out = [];
        for (const at of [0.1, 0.5, 0.9]) {
          const where = { bubbles: true, clientX: box.left + box.width * at, clientY: 400 };
          b.dispatchEvent(new PointerEvent('pointerdown', where));
          await rest(450);
          out.push(fastest());
          b.dispatchEvent(new PointerEvent('pointerup', where));
          await rest(80);
          out.push(fastest());
        }
        return out.join(' ');
      })()`);
      if (speeds !== '2 1 1 1 2 1') throw new Error(`A hold on a full-screen clip's left, middle and right (held, let go) played at ${speeds}, not 2 1 1 1 2 1 (src/features/feed/holdSides.ts)`);
      await page.tap({ label: 'Go back' });
      await page.waitFor({ label: 'June\'s clip, Demo clip 2' }, 10000);
      // A carousel's videos play the same way (the owner's screenshot, Dec 26: a still with a big play mark): its first
      // page, nothing on the photo's, then its third. A tap on one turns its sound off and on, as on
      // Instagram. The button beside its speaker opens it full screen with its sound still on, playing on from there
      // (Dec 31, owner: "Should be a way to view this in full screen without muting the clip"); a tap there pauses it, the speaker there is the sound's, and closed the card plays on.
      const now = () => page.eval(`(() => {
        const v = [...document.querySelectorAll('video')].filter((x) => !x.paused);
        const slide = v[0]?.closest('[aria-label^="Demo carousel, video"]');
        return { playing: v.length, at: v[0]?.currentTime ?? null, slide: slide?.getAttribute('aria-label') ?? null, silent: v[0]?.muted ?? null };
      })()`);
      const until = (want, what) => page.waitUntil(async () => { const c = await now(); return Object.entries(want).every(([k, x]) => c[k] === x); }, 10000, what);
      const turnTo = (i) => page.waitUntil(() => page.eval(`(() => {
        // (The Feed under this page may hold the same card, out of sight.)
        const box = [...document.querySelectorAll('[aria-label="June\\'s photo, Demo carousel, 3 photos"] div')].find((el) => {
          const r = el.getBoundingClientRect();
          return el.scrollWidth > el.clientWidth + 10 && /auto|scroll/.test(getComputedStyle(el).overflowX) && r.width > 0 && r.left > -10 && r.left < 10 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
        if (!box) return false;
        if (Math.round(box.scrollLeft / box.clientWidth) === ${i}) return true;
        box.scrollLeft = box.clientWidth * ${i};
        return false;
      })()`), 10000, 'the carousel to turn to its next page');
      await page.reveal({ label: /^June Park, .*ago/ }, 10000);
      await page.tap({ label: /^June Park, .*ago/ });
      await page.waitFor({ label: /^Open .*Demo carousel/, any: true }, 20000);
      await page.reveal({ label: /^Open .*Demo carousel/ }, 10000);
      await page.tap({ label: /^Open .*Demo carousel/ });
      await page.waitFor({ label: 'Demo carousel, video 1 of 3' }, 20000);
      await until({ playing: 1, slide: 'Demo carousel, video 1 of 3', silent: false }, 'the carousel\'s first video to play by itself, with the sound left on');
      await turnTo(1);
      await page.waitUntil(async () => !(await now()).slide, 10000, 'the carousel\'s video to stop on its photo\'s page');
      await turnTo(2);
      await until({ playing: 1, slide: 'Demo carousel, video 3 of 3', silent: false }, 'the carousel\'s third page, a video, to play by itself');
      await page.tap({ label: 'Demo carousel, video 3 of 3' });
      await until({ playing: 1, slide: 'Demo carousel, video 3 of 3', silent: true }, 'a tap on the carousel\'s video to turn its sound off');
      await page.waitFor({ label: 'Unmute video' }, 5000);
      await sleep(400); // Past the double tap's window: two quick ones are a like.
      await page.tap({ label: 'Demo carousel, video 3 of 3' });
      await until({ playing: 1, slide: 'Demo carousel, video 3 of 3', silent: false }, 'a second tap to turn it back on');
      await page.tap({ label: 'Watch full screen' });
      await page.waitFor({ label: 'Video 3 of 3. Pause it' }, 10000);
      await until({ playing: 1, slide: null, silent: false }, 'the video opened full screen to play there, alone, with its sound still on');
      await page.waitFor({ label: 'Turn sound off' }, 5000);
      await page.tap({ label: 'Video 3 of 3. Pause it' });
      await until({ playing: 0 }, 'a tap on the video full screen to pause it');
      await page.tap({ label: 'Video 3 of 3. Play it' });
      await until({ playing: 1, slide: null, silent: false }, 'a second tap to play it on, its sound still on');
      await page.tap({ label: 'Turn sound off' });
      await until({ playing: 1, slide: null, silent: true }, 'the speaker full screen to turn its sound off');
      await page.tap({ label: 'Turn sound on' });
      await until({ playing: 1, slide: null, silent: false }, 'the speaker full screen to turn its sound back on');
      await page.tap({ label: 'Close' });
      await until({ playing: 1, slide: 'Demo carousel, video 3 of 3', silent: false }, 'the card to play on once the video is closed, its sound still on');
      await page.waitFor({ label: 'Mute video' }, 5000);
    },
    expect: [{ label: 'Demo carousel, video 3 of 3' }],
    after: async (page) => {
      // No clips for anything after this: the next visit has the demo's posts alone.
      await page.eval("window.__smokeClips = null; sessionStorage.removeItem('courtside-demo-clips'); true");
    },
  }] : []),
  {
    // Dec 14, found on the live site: an address with no page left the green loading screen up for good.
    name: 'wrong-link',
    // Dec 29: a player is told so, with a way on, instead of being put on Community without a word (app/+not-found.tsx).
    title: 'A link to a page that is not there says so, and its button opens the start page',
    async run(page) {
      await page.goto('/no-such-page');
      await page.waitFor({ text: 'This page isn’t here' }, 45000);
      await page.gone({ text: 'Unmatched Route' });
      await page.tap({ label: 'Go to Community' });
      await page.waitUntil(() => page.call(() => location.pathname !== '/no-such-page'), 20000, 'a wrong link to leave its address');
    },
    expect: [{ label: 'Profile' }, { label: 'Coaching' }],
  },
  {
    // Three to get in (features/three; Dec 25, owner: "they can't … get past a certain thing if they don't invite three
    // people"): off for everyone, so shown with ?three=1. Waiting, no other page opens; the demo has a friend join after
    // each share, and with the second the glass clears and the app opens.
    name: 'three-to-get-in',
    title: 'Setup: two links sent and the app opens',
    async run(page) {
      await page.goto('/onboarding?as=you&three=1');
      await page.waitFor({ text: 'Pick your court' }, 45000);
      // Nobody brought them: they are made to send two.
      await page.eval("['courtside-ref', 'courtside-three-in-u-you', 'courtside-three-sent-u-you'].forEach((k) => localStorage.removeItem(k)); true");
      await page.goto('/coaches');
      await page.waitUntil(() => page.call(() => location.pathname === '/three'), 30000, 'a new account to be asked for two links');
      await page.waitFor({ text: 'Invite two friends' });
      // What players did today (or this week, when today is quiet) lands over the court.
      await page.waitFor({ text: /^(Today|This week) on CourtSide$/ }, 15000);
      // A share sheet closed without sending is not a link sent.
      await page.eval("navigator.share = async () => { throw new DOMException('closed', 'AbortError'); }; true");
      await page.tap({ label: 'Send my link' });
      await sleep(600);
      if (!(await page.call(() => document.body.innerText.includes('Invite two friends')))) throw new Error('a cancelled share was counted');
      await page.eval("navigator.share = async () => undefined; true");
      await page.tap({ label: 'Send my link' });
      await page.waitFor({ text: 'One more to go' }, 15000);
      await page.tap({ label: 'Invite friend 2' });
      await page.waitFor({ text: 'You’re in' }, 15000);
    },
    expect: [{ text: 'You’re in' }, { label: 'Enter CourtSide' }],
    after: async (page) => {
      await page.tap({ label: 'Enter CourtSide' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the app to open');
      await page.eval("sessionStorage.removeItem('courtside-three'); true");
    },
  },
  {
    // Invite only (Dec 25, owner: "make the app invite only or you have to invite two people to join"): a friend's group
    // link names them and holds the spot; an account made from it is in that group, and in the app, with no wait.
    name: 'invited-straight-in',
    title: 'Setup: a friend’s link gets you straight in',
    async run(page) {
      await page.goto('/onboarding?as=you&three=1');
      await page.waitFor({ text: 'Pick your court' }, 45000);
      await page.eval("localStorage.removeItem('courtside-three-in-u-you'); localStorage.removeItem('courtside-three-sent-u-you'); localStorage.setItem('courtside-share-target', JSON.stringify({ href: '/g/g-silverlake', at: Date.now() })); true");
      await page.goto('/discuss');
      await page.waitUntil(() => page.call(() => location.pathname === '/g/g-silverlake'), 30000, 'the friend’s group to open');
      await page.waitFor({ text: 'This is your hitting group.' }, 15000);
      await sleep(1500);
      if (await page.call(() => location.pathname === '/three')) throw new Error('an invited player was made to wait');
      // Someone who came from a player's link is asked too, and may skip.
      await page.eval("localStorage.removeItem('courtside-three-in-u-you'); localStorage.removeItem('courtside-three-sent-u-you'); localStorage.setItem('courtside-ref', 'dev'); true");
      await page.goto('/coaches');
      await page.waitUntil(() => page.call(() => location.pathname === '/three'), 30000, 'an invited player to be asked');
      await page.tap({ label: 'Skip for now' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the app to open after Skip');
      // The link in the DMs Muse drafts (courtsidebase.com/?ref=muse) is an invite, even once its credit is settled; and it
      // keeps its own label, so its sign-ups are counted apart.
      await page.eval("['courtside-ref', 'courtside-three-in-u-you'].forEach((k) => localStorage.removeItem(k)); true");
      await page.goto('/join?ref=muse');
      await page.waitUntil(() => page.eval("localStorage.getItem('courtside-ref') === 'muse' && /muse/.test(localStorage.getItem('courtside-campaign') || '')"), 15000, 'the muse link to be kept');
      await page.eval("['courtside-ref', 'courtside-three-in-u-you'].forEach((k) => localStorage.removeItem(k)); true");
      await page.goto('/coaches');
      await page.waitUntil(() => page.call(() => location.pathname === '/three'), 30000, 'someone from the muse link to be asked');
      await page.tap({ label: 'Skip for now' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the app to open after Skip');
      await page.eval("['courtside-ref-tracked', 'courtside-campaign'].forEach((k) => localStorage.removeItem(k)); true");
      // Someone with a player's code, who passed "Who invited you?" by in setup, uses it here.
      await page.eval("['courtside-ref', 'courtside-three-in-u-you'].forEach((k) => localStorage.removeItem(k)); sessionStorage.setItem('courtside-demo-invite', '1'); true");
      await page.goto('/coaches');
      await page.waitUntil(() => page.call(() => location.pathname === '/three'), 30000, 'a new account to be asked');
      await page.tap({ label: /^Invited by someone/ });
      await page.tap({ label: 'Who invited you' });
      await page.type('mira');
      await page.tap({ label: /^Pick Mira/ });
      await page.tap({ label: 'Continue' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the app to open after a code');
      await page.eval("sessionStorage.removeItem('courtside-demo-invite'); true");
    },
    expect: [{ label: 'Community' }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-three'); localStorage.removeItem('courtside-ref'); true"); },
  },
  {
    // The same page as the phone apps have it (Dec 31, ?three=phone): always with Skip, shown once as the app opens, and
    // never in the way. A group's code in setup ("Who invited you?") puts them in that group, and the page says so.
    name: 'three-on-phones',
    title: 'Setup on a phone: a group’s code, then one more friend or Skip',
    async run(page) {
      const forget = "['courtside-ref', 'courtside-three-in-u-you', 'courtside-three-sent-u-you', 'courtside-three-asked-u-you'].forEach((k) => localStorage.removeItem(k)); true";
      await page.goto('/onboarding?as=you&three=phone');
      await page.waitFor({ text: 'Pick your court' }, 45000);
      await page.eval(forget);
      await page.goto('/coaches');
      await page.waitUntil(() => page.call(() => location.pathname === '/three'), 30000, 'the page to show as the app opens');
      await page.waitFor({ text: 'Invite two friends to your group' });
      await page.waitFor({ label: 'Send my link' });
      await page.tap({ label: 'Skip for now' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the app to open after Skip');
      // Asked once: never again on the next open.
      await page.eval("localStorage.removeItem('courtside-three-in-u-you'); true");
      await page.goto('/coaches');
      await page.waitFor({ label: 'Profile' }, 30000);
      await sleep(2500);
      if (await page.call(() => location.pathname === '/three')) throw new Error('the phone page came up a second time');
      await page.eval(forget);
      await page.goto('/onboarding?as=you&three=phone&invite=1');
      await page.waitFor({ text: 'Who invited you?' }, 45000);
      await sleep(700);
      await page.tap({ label: 'Who invited you' });
      await page.type('https://share.courtsidebase.com/g/g-silverlake?ref=miraplays&gc=k7q2m');
      await page.waitFor({ text: 'Invited you to Silver Lake sunrise' }, 15000);
      await page.tap({ text: 'Continue' });
      await page.waitFor({ text: 'Your invite to Silver Lake sunrise is saved.' }, 10000);
      await page.waitFor({ text: 'Pick your court' }, 15000);
      // Through setup to its last page, tapping what each page offers (a page that moved on first is simply looked at again).
      const until = Date.now() + 40000;
      while (!(await page.call(() => location.pathname === '/three'))) {
        if (Date.now() > until) throw new Error('setup did not end on the invite page');
        await sleep(900);
        const next = await page.call(() => (/What’s your level/.test(document.body.innerText) ? 'Casual' : /How do you play/.test(document.body.innerText) ? 'Finish' : /Search your town/.test(document.body.innerText) ? 'Skip for now' : 'Continue'));
        await page.tap({ text: next }, 3000).catch(() => undefined);
      }
      await page.waitFor({ text: 'You’re in Silver Lake sunrise' }, 15000);
      await page.eval("navigator.share = async (d) => { window.__shared = d; }; true");
    },
    expect: [{ text: 'You’re in Silver Lake sunrise' }, { label: 'Send my link' }, { label: 'Skip for now' }],
    after: async (page) => {
      await page.tap({ label: 'Send my link' });
      await page.waitUntil(() => page.eval("/gc=k7q2m/.test(JSON.stringify(window.__shared || ''))"), 10000, 'the code to be on the link');
      await page.tap({ label: 'Enter CourtSide' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the app to open');
      await page.eval("['courtside-three', 'courtside-demo-invite'].forEach((k) => sessionStorage.removeItem(k)); ['courtside-ref', 'courtside-three-in-u-you', 'courtside-three-sent-u-you', 'courtside-three-asked-u-you'].forEach((k) => localStorage.removeItem(k)); true");
    },
  },
  {
    // Practice groups (features/practiceGroup; Dec 25, owner: "group streaks"): from Groups to the week, a day added.
    name: 'practice-group',
    title: 'Practice group: the streak and your days',
    async run(page) {
      await page.goto('/groups?as=you');
      await page.waitFor({ text: '3-week group streak' }, 45000);
      await page.tap({ label: 'Group streak, 3 weeks' });
      // The hours and their photos open the page since Dec 27, so your days are a scroll down.
      await page.reveal({ text: 'Your days this week' }, 15000);
      await page.waitFor({ text: 'Your days this week' }, 15000);
      await page.tap({ label: '6 days' });
      // Held to promise it (owner: "like latent where you hold to keep promise"), then the promise folds away.
      await page.reveal({ label: 'Hold to promise 6 days' });
      await page.hold({ label: 'Hold to promise 6 days' }, 3500);
      await page.waitFor({ text: 'Promise made. Wakefield crew can see it.' }, 10000);
      await page.gone({ label: 'Hold to promise 6 days' });
      await page.reveal({ text: 'Log a session' });
      await page.waitFor({ text: 'Log a session' });
      await page.reveal({ text: 'week group streak' });
    },
    expect: [{ text: 'week group streak' }, { text: 'This week' }],
  },
  {
    // Your year in tennis (features/wrapped; Dec 31, owner: "Your year last time could look better"): a photo a month,
    // all of them together, and Share. ?fullyear=1 gives the demo's player a whole year.
    name: 'your-year',
    title: 'Your year in tennis: tapped through to Share',
    // (`any`: the whole screen is one "Next" button, and the words over it let a tap through to it.)
    async run(page) {
      await page.goto('/wrapped?as=you&fullyear=1');
      await page.waitFor({ text: 'January', any: true }, 45000);
      // Through the photos it plays by itself.
      await page.waitFor({ text: { re: '^days on court in' }, any: true }, 30000);
      await page.tap({ label: 'Next' });
      await page.waitFor({ text: 'Your most-liked photo', any: true });
      await page.tap({ label: 'Next' });
      await page.waitFor({ text: 'Who you played with', any: true });
      await page.tap({ label: 'Next' });
      await page.waitFor({ text: 'Share your year' });
    },
    expect: [{ text: 'Share your year' }, { text: { re: '^My 20' } }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-demo-year'); true"); },
  },
  {
    // Groups first (Dec 28, owner's pick; features/messages/GroupCards): a group's card opens its chat, two times are
    // asked from the "+" (features/messages/AskWhenSheet), and the chat's "…" opens the group's own page.
    name: 'group-chat',
    title: 'Messages: a group’s chat, Ask when, and its page',
    async run(page) {
      await page.goto('/messages?as=you');
      await page.waitFor({ text: 'Your groups' }, 45000);
      await page.tap({ label: /^Open Wakefield crew/ });
      await page.tap({ label: /^More: set up a hit/ });
      await page.tap({ label: 'Ask when' });
      await page.waitFor({ text: 'Pick 2 to 4 times. Everyone here votes on one.' });
      await page.tap({ label: / 9:00am$/ });
      await page.tap({ label: / 6:00pm$/ });
      await page.tap({ text: 'Ask' });
      await page.gone({ text: 'Pick 2 to 4 times. Everyone here votes on one.' });
      await page.tap({ label: 'Group details' });
      // Under the group's practice (migration 289).
      await page.reveal({ text: 'Next hit' }, 15000);
    },
    expect: [{ text: 'Next hit' }],
  },
  {
    // Practices (Dec 29, owner: "a whole system where a coach can see who's coming to practice"; app/team-practice): the
    // coach answers for a player who told them in person, and the count follows. The demo's Wakefield crew has 3 players.
    name: 'team-practice',
    title: 'Practice: who’s coming, and answering for a player',
    async run(page) {
      await page.goto('/team-practices?group=g-wakefield&as=you');
      await page.waitFor({ text: 'Next practice' }, 45000);
      await page.tap({ text: 'See who’s coming' });
      await page.waitFor({ text: '1 of 3' });
      await page.waitFor({ text: 'Waiting on 1' }, 15000);
      await page.tap({ label: 'June is coming' });
      await page.gone({ text: 'Waiting on 1' });
    },
    expect: [{ text: '2 of 3' }, { text: 'Message the team' }],
  },
  {
    // Your group's week (Dec 30, owner: "weekly recap with the group"; features/groupWeek): its card in the Feed's
    // Activities opens it, a tap goes on to the next part, and it ends on the card with the next hit under it.
    name: 'group-week',
    title: 'Your group’s week: from the Feed’s card to the one you share',
    async run(page) {
      await page.goto('/discuss?as=you&week=1');
      await page.tap({ label: 'Feed' });
      await page.tap({ label: 'Activities' });
      await page.waitFor({ label: { re: 'week is ready' } }, 45000);
      await page.tap({ label: { re: 'week is ready' } });
      await page.waitFor({ label: { re: 'Tuesday. Next$' } }, 20000);
      await page.tap({ label: { re: 'Tuesday. Next$' } });
      // The rest plays by itself.
      await page.waitFor({ text: 'Share this week' }, 45000);
    },
    expect: [{ text: 'Wakefield crew' }, { label: 'Share this week' }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-demo-week'); true"); },
  },
  {
    // The group number (Dec 27, owner: "Group number is sick but also find a way to include pics and videos like
    // memories"; features/practiceGroup/GroupNumber): your hours out and back in, then a memory whole screen, and back.
    name: 'group-number',
    title: 'Practice group: the hours, taking yours out, a memory opened',
    async run(page) {
      await page.goto('/practice-group?as=you');
      await page.waitFor({ text: 'Memories' }, 45000);
      await page.waitFor({ text: { re: '^on court between the four of you since' } }, 15000);
      await page.eval(`document.querySelector('[aria-label="Count my hours"]').click(); true`);
      await page.waitFor({ text: 'Add your hours to the group’s number?' }, 15000);
      await page.tap({ label: 'Add my hours' });
      await page.gone({ label: 'Add my hours' });
      await page.tap({ label: { re: '^Open .*photo, ' } });
      await page.waitFor({ label: 'Open the post' }, 15000);
      await page.tap({ label: 'Close' });
    },
    expect: [{ text: 'Memories' }, { text: { re: '^on court between the four of you since' } }],
  },
  {
    // The week's notice before that lock (?needgroup=soon): it comes up by itself, and Not now goes back to the app.
    name: 'need-group-soon',
    title: 'A week before the lock: the notice, and Not now',
    async run(page) {
      await page.goto('/discuss?as=you&needgroup=soon');
      await page.waitUntil(() => page.call(() => location.pathname === '/need-group'), 60000, 'the notice about practice groups');
      await page.tap({ label: 'Not now' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'Not now to go back');
    },
    expect: [{ label: 'Profile' }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-needgroup'); true"); },
  },
  {
    // The lock for anyone in no group of two or more (off for everyone, so shown with ?needgroup=1): no other page opens,
    // one friend joins from the link, and picking days comes next.
    name: 'need-group',
    title: 'No practice group: the app waits, a friend joins, days come next',
    async run(page) {
      await page.goto('/coaches?as=you&needgroup=1');
      await page.waitUntil(() => page.call(() => location.pathname === '/need-group'), 45000, 'the app to wait for a practice group');
      await page.eval("navigator.share = async () => undefined; true");
      await page.tap({ label: 'Start a practice group' });
      await page.tap({ label: 'Share my invite link' });
      await page.waitUntil(() => page.call(() => location.pathname !== '/need-group'), 20000, 'the app to open once a friend joins');
    },
    expect: [{ label: 'Profile' }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-needgroup'); true"); },
  },
  {
    // The welcome to Groups (features/groupsWelcome; Dec 30, owner: "instead of the app it's gonna be first like welcome to
    // the groups feature"), shown with ?groups=welcome: it opens in the app's place, two people are added to a new group,
    // days picked and promised, and the group's own page is the end of it.
    name: 'groups-welcome',
    title: 'Welcome to Groups: two people, your days, the promise, your group',
    async run(page) {
      await page.goto('/discuss?as=you&groups=welcome');
      await page.waitUntil(() => page.call(() => location.pathname === '/groups-welcome'), 45000, 'the welcome to Groups in place of the app');
      await page.waitFor({ label: 'Start my group' }, 20000); // the eight weeks play first
      await page.tap({ label: 'Start my group' });
      await page.tap({ label: 'Start a new group' });
      await page.waitFor({ text: 'Add two people' });
      await page.reveal({ label: 'Add Sam Ortiz' });
      await page.tap({ label: 'Add Sam Ortiz' });
      await page.reveal({ label: 'Add Marcus Lee' });
      await page.tap({ label: 'Add Marcus Lee' });
      await page.tap({ label: 'Next' });
      await page.waitFor({ text: 'Which days will you play?' }, 15000);
      await page.tap({ label: { re: '^Tuesday' } });
      await page.tap({ label: { re: '^Saturday' } });
      await page.tap({ label: 'Next' });
      await page.hold({ label: 'Hold to promise 2 days' }, 2500);
      await page.waitFor({ text: 'Promised' }, 10000);
      await page.waitFor({ text: 'Your group’s first week' }, 15000);
    },
    expect: [{ text: 'Your group’s first week' }, { label: 'Set up the first hit' }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-groups-welcome'); true"); },
  },
  {
    // The same with nobody to add: never a lock (owner: "Push hard, but let them in").
    name: 'groups-welcome-alone',
    title: 'Welcome to Groups with nobody to add: into the app',
    async run(page) {
      await page.goto('/discuss?as=you&groups=welcome');
      await page.waitUntil(() => page.call(() => location.pathname === '/groups-welcome'), 45000, 'the welcome to Groups in place of the app');
      await page.waitFor({ label: 'I don’t have anyone yet' }, 20000);
      await page.tap({ label: 'I don’t have anyone yet' });
      await page.tap({ label: 'Not now, open CourtSide' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the app to open');
    },
    expect: [{ label: 'Profile' }],
    after: async (page) => { await page.eval("sessionStorage.removeItem('courtside-groups-welcome'); true"); },
  },
  {
    // The new player tutorial (src/components/TourOverlay): its three tips by their buttons, back one, and at the end
    // the map again, where the app opens.
    name: 'tutorial',
    title: 'The tutorial: three tips, back one, and home to the map',
    async run(page) {
      await page.goto('/discuss?as=you&tour=1');
      await page.waitFor({ label: 'Skip tutorial' }, 45000);
      await sleep(1100); // a tip lets a tap go by for its first moment, so a stray one never skips it
      // The first tap on "Free to play? Tap your face" is a practice: the face hops onto the map, and nothing is turned on.
      await page.tap({ label: 'Next tip' });
      await page.waitFor({ text: 'Just practice. Nobody saw that one.' }, 15000);
      await sleep(1300);
      await page.tap({ label: 'Next tip' });
      await page.waitFor({ text: 'Swipe to your Feed' }, 15000);
      await page.waitUntil(() => page.call(() => location.pathname === '/'), 15000, 'the pages to slide to the Feed');
      await sleep(900); // the tip holds its taps until its slide has played
      await page.tap({ label: 'Next tip' });
      await page.waitFor({ text: 'Share your tennis' }, 15000);
      await sleep(600);
      await page.tap({ label: 'Previous tip' });
      await page.waitFor({ text: 'Swipe to your Feed' }, 15000);
      await sleep(1100);
      await page.tap({ label: 'Next tip' });
      await sleep(600);
      await page.tap({ label: 'Got it' });
      await page.waitUntil(() => page.call(() => location.pathname === '/discuss'), 15000, 'the tutorial to end on the map');
      await page.gone({ label: 'Got it' });
    },
    expect: [ON_COMMUNITY],
  },
  {
    // Dec 30 (owner: "schedule his next hit … in the + button like we got"): a new account's first page (features/dayOne)
    // opens by itself once the tutorial is over. The + schedules a hit, then asks who it is with; "Not yet" offers
    // other things to start with.
    name: 'day-one',
    title: 'First login: the next hit behind the +, who it is with, and Not yet',
    async run(page) {
      const first = async () => {
        await page.goto('/discuss?as=you&tour=new');
        await page.waitFor({ label: 'Skip tutorial' }, 45000);
        await sleep(1100);
        await page.tap({ label: 'Skip tutorial' });
        await page.waitFor({ text: 'Who’s your next hit with?' }, 20000);
        await page.waitUntil(() => page.call(() => location.pathname === '/day-one'), 15000, 'the first page to open');
      };
      await first();
      await page.tap({ label: 'Not yet' });
      await page.waitFor({ text: 'No hit yet? Start here' }, 15000);
      for (const [answer, there] of [
        ['Meet tennis people', /^Players (around|worth)/],
        ['Keep my tennis memories', 'Every day you play, kept'],
      ]) {
        await page.tap({ label: answer });
        await page.waitFor({ text: there }, 15000);
        await page.tap({ label: 'Back' });
        await page.waitFor({ text: 'No hit yet? Start here' }, 15000);
      }
      await page.tap({ label: 'Back' });
      await page.waitFor({ text: 'Who’s your next hit with?' }, 15000);
      await page.tap({ label: 'Create' });
      await page.tap({ label: 'Schedule a hit' });
      await page.waitFor({ text: 'Just hitting' }, 15000);
      await page.tap({ text: 'Schedule' });
      await page.waitFor({ text: 'Who’s it with?' }, 20000);
      await page.tap({ text: 'Nobody in mind? See who’s near' });
      await page.waitFor({ text: 'Hits near you' }, 15000);
      await page.tap({ text: 'Done' });
      await page.waitFor({ text: 'See my hit' }, 15000);
      await page.tap({ text: 'See my hit' });
      await page.waitUntil(() => page.call(() => location.pathname.startsWith('/hit-request/')), 15000, 'the hit to open');
      await page.goto('/discuss?as=you');
    },
    expect: [ON_COMMUNITY],
  },
  {
    // Oct 18 ("build tracking"): courtsidebase.com/?ref=fb&go=app, in a tab of its own (see checkAppHop).
    name: 'app-link',
    title: 'Website link straight to the iPhone app',
    async run(page) { await checkAppHop(page); },
    expect: [],
  },
];

// ---------------------------------------------------------------------------
// Running it
// ---------------------------------------------------------------------------

async function checkScreen(page) {
  // A page just opened takes no taps while it slides in (RouteTransition.web's data-arriving), so the probe below hits
  // nothing on it either and read a page still landing as blank: it waits for the landing first, as a tap does. One that
  // never lands is judged as it is.
  await page.waitUntil(() => page.call(() => !document.querySelector('[data-arriving]')), 3000, 'the page to land').catch(() => {});
  const health = await page.health();
  if (health.crashed) throw new Error(`the screen shows "${health.crashed}" (${health.path})`);
  if (!health.mounted || health.distinct < 5) throw new Error(`the screen is blank (${health.path}; ${health.distinct} things on screen)`);
  return health;
}

function takeProblems(page, since) {
  return page.problems.slice(since);
}

/** The tester's own screenshots ("01-sign-in.png", "07-settings-FAILED.png"): the only files it ever deletes. */
const SCREENSHOT = /^\d{2}-[a-z0-9-]+(-FAILED)?\.png$/;

/**
 * Makes the screenshot folder, and clears out the last run's screenshots.
 * Nothing else in it is touched: `--out` can name any folder (even the
 * project, or the Desktop), so the folder itself is never deleted.
 */
function prepareScreenshots(out) {
  try {
    fs.mkdirSync(out, { recursive: true });
  } catch (err) {
    throw new SetupError(`cannot use ${out} for the screenshots: ${err.message}`);
  }
  if (!fs.statSync(out).isDirectory()) throw new SetupError(`${out} is a file, not a folder: choose another --out`);
  for (const entry of fs.readdirSync(out, { withFileTypes: true })) {
    if (entry.isFile() && SCREENSHOT.test(entry.name)) fs.rmSync(path.join(out, entry.name));
  }
}

async function main() {
  keepAwake();
  try {
    return await run();
  } finally {
    removeBuilds();
  }
}

async function run() {
  let dist = OPTS.dist ? path.resolve(ROOT, OPTS.dist) : '';
  if (dist && !fs.existsSync(path.join(dist, 'index.html'))) throw new SetupError(`no web build at ${dist}`);
  if (!dist) dist = buildDemo();
  checkDemoBuild(dist);

  const { server, origin } = await serve(dist);
  if (OPTS.serve) {
    console.log(`Serving the demo build at ${origin} — press Ctrl+C to stop.`);
    // Stopped by Ctrl+C: leave through process.exit, so the build folder is removed.
    for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.once(signal, () => { server.close(); process.exit(code); });
    return new Promise(() => {});
  }

  prepareScreenshots(OPTS.out);
  watchForFreezes(); // from here on (the build above holds the script still on purpose)
  const chrome = await launchChrome();
  const results = [];
  const download = firstDownload(dist);
  console.log(`first download: ${download} KB (at most ${FIRST_DOWNLOAD_KB})`);
  let page;
  try {
    const { targetId } = await chrome.cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await chrome.cdp.send('Target.attachToTarget', { targetId, flatten: true });
    page = new Page(chrome.cdp, sessionId, origin);
    await page.start();

    for (const [index, step] of STEPS.entries()) {
      const number = String(index + 1).padStart(2, '0');
      const since = page.problems.length;
      const stepStarted = Date.now();
      log(`step ${number} ${step.title}`);
      try {
        await step.run(page);
        await expectAll(page, step.expect ?? []);
        await sleep(300); // let the screen settle before judging and photographing it
        await checkScreen(page);
        await page.screenshot(path.join(OPTS.out, `${number}-${step.name}.png`));
        if (step.after) await step.after(page);
        const problems = takeProblems(page, since);
        if (problems.length) throw Object.assign(new Error(`${problems.length} error${problems.length > 1 ? 's' : ''} in the page`), { problems });
        if (page.blockedSupabase.length) throw new Error(`the app tried to reach the live backend: ${page.blockedSupabase[0]}`);
        results.push({ step, ok: true, ms: Date.now() - stepStarted });
      } catch (err) {
        try { await page.screenshot(path.join(OPTS.out, `${number}-${step.name}-FAILED.png`)); } catch { /* the page is gone */ }
        let where = '';
        let showing = '';
        try { const h = await page.health(); where = h.path; showing = h.words; } catch { /* the page is gone */ }
        results.push({ step, ok: false, ms: Date.now() - stepStarted, error: err.message, where, showing, problems: err.problems ?? takeProblems(page, since) });
        break; // later steps start where this one should have ended
      }
    }
    // Anything that went wrong just after the last step.
    if (results.every((r) => r.ok)) {
      const checked = page.problems.length;
      await sleep(1000);
      const late = page.problems.slice(checked);
      if (late.length) results.push({ step: { name: 'after', title: 'After the last step' }, ok: false, ms: 0, error: 'an error after the last step', problems: late });
      else if (download > FIRST_DOWNLOAD_KB) results.push({ step: { name: 'after', title: 'The first download' }, ok: false, ms: 0, error: `every step passed, but the first page now needs ${download} KB of script, over ${FIRST_DOWNLOAD_KB} (see FIRST_DOWNLOAD_KB in scripts/smoke.mjs)`, problems: [] });
    }
  } finally {
    await chrome.close();
    server.close();
  }
  return report(results, page);
}

/**
 * The app's code in a demo build has no Supabase address in it; a real build's
 * would let the test touch live data. Only the app's code is checked: the
 * waitlist page (public/waitlist.html, copied into every build as it is) names
 * auth.courtsidebase.com, but the tester never opens it, and Chrome blocks
 * that address anyway.
 */
function checkDemoBuild(dist) {
  const scripts = path.join(dist, '_expo', 'static', 'js', 'web');
  if (!fs.existsSync(scripts)) return;
  for (const file of fs.readdirSync(scripts)) {
    if (!file.endsWith('.js')) continue;
    const code = fs.readFileSync(path.join(scripts, file), 'utf8');
    const live = code.match(/https:\/\/(auth\.courtsidebase\.com|[a-z0-9]{20}\.supabase\.co)/);
    if (live) throw new SetupError(`this build's app code talks to the live backend (${live[1]} in ${file}); the auto-tester only runs demo builds`);
  }
}

function report(results, page) {
  const passed = results.filter((r) => r.ok).length;
  const failed = results.find((r) => !r.ok);
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  const relative = path.relative(process.cwd(), OPTS.out);
  const shots = relative && !relative.startsWith('..') ? relative : OPTS.out;
  if (OPTS.verbose && page) {
    for (const note of page.notes) console.log(`  note: ${note}`);
    if (page.elsewhere.size) console.log(`  other sites used: ${[...page.elsewhere].join(', ')}`);
  }
  let line;
  if (failed) {
    const which = failed.step.name === 'after' ? 'after the last step' : `step ${results.indexOf(failed) + 1}/${STEPS.length} "${failed.step.title}"`;
    console.error(`\nFailed ${which}${failed.where ? ` on ${failed.where}` : ''}: ${failed.error}`);
    for (const p of failed.problems ?? []) console.error(`  - ${p.kind}: ${p.text}`);
    line = `SMOKE FAIL: ${which}: ${failed.error} (${passed} passed, ${seconds}s, screenshots in ${shots}/)`;
    if (frozen.length) {
      const total = frozen.reduce((sum, f) => sum + f.seconds, 0);
      console.error(`  this machine stood still ${frozen.length} time${frozen.length > 1 ? 's' : ''} during the run (${frozen.map((f) => `${f.seconds}s at ${f.at}s`).join(', ')}): asleep (lid shut, on battery?) or stopped`);
      line += ` [the machine slept or froze for ${total}s during the run, so this may not be the app: run it again with the Mac awake]`;
    }
  } else {
    const warned = page?.warnings.length ? `, ${page.warnings.length} warning${page.warnings.length > 1 ? 's' : ''}` : '';
    line = `SMOKE PASS: ${passed}/${STEPS.length} steps at ${OPTS.width}px, no errors${warned} (${seconds}s, screenshots in ${shots}/)`;
  }
  for (const warning of page?.warnings ?? []) console.log(`  warning: ${warning}`);
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const extra = (page?.warnings ?? []).map((w) => `- warning: ${w}\n`).join('');
    try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Auto-tester\n\n${line}\n\n${extra}`); } catch { /* not important */ }
  }
  // Why it failed, as a note on the run itself, which anyone can read: the log and the summary ask for a GitHub login.
  // Where it was and what the screen showed, and each warning as a note of its own, for the same reason.
  const escape = (text) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  if (failed && process.env.GITHUB_ACTIONS) {
    const note = [line, ...(failed.where ? [`on ${failed.where}, showing "${failed.showing}"`] : []), ...(failed.problems ?? []).map((p) => `${p.kind}: ${p.text}`)].join('\n');
    console.log(`::error title=Auto-tester::${escape(note)}`);
  }
  if (process.env.GITHUB_ACTIONS) for (const warning of page?.warnings ?? []) console.log(`::warning title=Auto-tester::${escape(warning)}`);
  return failed ? 1 : 0;
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  // Leave on our own once the output is written; never linger on a stray handle.
  const finish = (code) => { process.exitCode = code; setTimeout(() => process.exit(code), 5000).unref(); };
  main().then(
    (code) => { if (code !== undefined) finish(code); },
    (err) => {
      const setup = err instanceof SetupError;
      console.error(`SMOKE ${setup ? 'ERROR' : 'FAIL'}: ${err.message}`);
      if (!setup && OPTS.verbose) console.error(err.stack);
      finish(setup ? 2 : 1);
    },
  );
}

export { OPTS, HARMLESS, SetupError, buildDemo, serve, launchChrome, Page, sleep, log, describe };
