// One-off: gives the clips already posted their own first frame (posts.first_frame_url, migration 215), where the cover
// their author picked is another moment. A clip then starts on the picture it is about to move from (owner, Dec 14:
// "Videos on post should not display thumbnail they should display first frame and immediately play").
//
// For each clip it cuts the first kept frame, with the iPhone's own code (scripts/first-frame.swift, so it needs a Mac
// with Xcode's tools), and compares it with the cover. Only where the two clearly differ is there anything to do: the
// still goes up beside the clip, in its author's folder, and the post points at it. A still of a clip that turns out to
// be the same picture does no harm, so when in doubt it counts as different.
//
// Run from the project folder:
//   node scripts/backfill-first-frames.mjs                 look only: what it would do, nothing written anywhere but here
//   node scripts/backfill-first-frames.mjs --limit 2       the newest two only
//   node scripts/backfill-first-frames.mjs --post <id>     one post only
//   node scripts/backfill-first-frames.mjs --go            send the stills and point the posts at them
// --go needs migration 215 on the database, and SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set. Looking needs neither:
// it reads through the linked Supabase CLI.
//
// It can be stopped and started again. What it has looked at is kept, with the stills, in ~/.courtside-first-frames, so
// --go after a look cuts nothing twice; each still has one name per post, and a post is only ever changed while it has no
// first frame and still has the cover that was compared. --fresh looks at everything again.
//
// Each still counts as one of its author's uploads for a day (150 a day, migration 159).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const after = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const go = args.includes('--go');
const limit = after('--limit') === undefined && !args.includes('--limit') ? Infinity : Number(after('--limit'));
const only = args.includes('--post') ? after('--post') ?? '' : undefined;
if (!(limit > 0)) throw new Error('--limit needs a number');
if (only !== undefined && !/^[0-9a-f-]{36}$/i.test(only)) throw new Error('--post needs a post’s id');

/**
 * How far apart (0 to 255) the tenth of the picture that differs most may be, and the whole of it, and still be one
 * moment. Measured Dec 14 on two clips: the very same frame sent as a cover 3.0 and 0.9, a tenth of a second on 6.3 and
 * 1.1, a cover picked elsewhere 21.0 and 7.8.
 */
const SAME_WORST = 4.5;
const SAME_MEAN = 2;
const SHELF = '/storage/v1/object/public/media/';

const here = join(homedir(), '.courtside-first-frames');
const notes = join(here, 'looked.json');
if (args.includes('--fresh')) rmSync(here, { recursive: true, force: true });
mkdirSync(here, { recursive: true });
const looked = existsSync(notes) ? JSON.parse(readFileSync(notes, 'utf8')) : {};

/** Reads through the linked Supabase CLI. */
function read(sql) {
  const run = spawnSync('supabase', ['db', 'query', '--linked', sql, '-o', 'json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || 'supabase db query failed').slice(0, 400));
  return JSON.parse(run.stdout.slice(run.stdout.indexOf('{'))).rows ?? [];
}

const [{ there }] = read(`select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'posts' and column_name = 'first_frame_url') as there`);
const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (go && !there) throw new Error('posts has no first_frame_url yet: run supabase/migrations/20261214000215_post_first_frame.sql first.');
if (go && !(url && key)) throw new Error('--go needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');

const clips = read(`select id, author_id, video_url, thumbnail_url, coalesce(trim_start, 0)::float8 as at from public.posts
  where video_url is not null ${there ? 'and first_frame_url is null' : ''} ${only ? `and id = '${only}'` : ''}
  order by created_at desc ${limit < Infinity ? `limit ${Math.floor(limit)}` : ''}`);
console.log(`${clips.length} clip${clips.length === 1 ? '' : 's'} to look at${there ? '' : ' (the column is not there yet)'}${go ? '' : '. Only looking: nothing is sent or changed'}.\n`);

// Built once per run, from the file beside this one.
const cutter = join(here, 'first-frame');
execFileSync('swiftc', ['-O', '-suppress-warnings', join(dirname(fileURLToPath(import.meta.url)), 'first-frame.swift'), '-o', cutter], { stdio: ['ignore', 'ignore', 'inherit'] });

/** What the clip needs: 'same' (nothing), 'differs' (a still, waiting in `here`). Throws when it could not be told; it is then asked again next time. */
function look(post) {
  const cover = /^https:\/\//.test(post.thumbnail_url ?? '') ? post.thumbnail_url : '-';
  const still = join(here, `${post.id}.jpg`);
  const of = [post.video_url, post.at, cover].join(' ');
  const was = looked[post.id];
  if (was?.of === of && (was.verdict === 'same' || existsSync(still))) return was;
  const run = spawnSync(cutter, [post.video_url, String(post.at), cover, still], { encoding: 'utf8', timeout: 120_000 });
  const got = JSON.parse(run.stdout || '{"error":"took too long"}');
  if (got.error) throw new Error(got.error);
  const same = cover !== '-' && got.shapeOff < 0.02 && got.worst <= SAME_WORST && got.mean <= SAME_MEAN;
  if (same) rmSync(still, { force: true });
  const said = { of, verdict: same ? 'same' : 'differs', worst: got.worst, mean: got.mean, size: `${got.width}x${got.height}` };
  looked[post.id] = said;
  writeFileSync(notes, JSON.stringify(looked, null, 1));
  return said;
}

const headers = { apikey: key, authorization: `Bearer ${key}` };
/** The still onto the shelf, then the post to it; only while the post is as it was when compared. One no post took comes down again. */
async function send(post, path, address) {
  const up = await fetch(`${url}/storage/v1/object/media/${path}`, {
    method: 'POST', headers: { ...headers, 'content-type': 'image/jpeg', 'cache-control': 'max-age=31536000', 'x-upsert': 'true' }, body: readFileSync(join(here, `${post.id}.jpg`)),
  });
  if (!up.ok) throw new Error(`the still was not taken: ${up.status} ${(await up.text()).slice(0, 200)}`);
  const cover = post.thumbnail_url === null ? 'is.null' : `eq.${encodeURIComponent(post.thumbnail_url)}`;
  const set = await fetch(`${url}/rest/v1/posts?id=eq.${post.id}&first_frame_url=is.null&thumbnail_url=${cover}`, {
    method: 'PATCH', headers: { ...headers, 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify({ first_frame_url: address }),
  });
  if (!set.ok) throw new Error(`the post was not changed: ${set.status} ${(await set.text()).slice(0, 200)}`);
  if ((await set.json()).length > 0) return true;
  // (Unless the post has it after all: another run of this got there first.)
  const now = await fetch(`${url}/rest/v1/posts?id=eq.${post.id}&select=first_frame_url`, { headers });
  if (now.ok && (await now.json())[0]?.first_frame_url !== address) await fetch(`${url}/storage/v1/object/media/${path}`, { method: 'DELETE', headers });
  return false;
}

const count = { same: 0, differs: 0, sent: 0, skipped: 0, failed: 0 };
for (const post of clips) {
  const cut = post.video_url.indexOf(SHELF);
  if (!/^https:\/\//.test(post.video_url) || cut < 0) { count.skipped += 1; console.log(`${post.id}  left out: its clip is not on the shelf`); continue; }
  try {
    const { verdict, worst, mean, size } = look(post);
    count[verdict] += 1;
    const by = worst === undefined ? 'no cover' : `${worst.toFixed(1)} / ${mean.toFixed(1)}`;
    if (verdict === 'same') { console.log(`${post.id}  cover is the first frame (${by})`); continue; }
    const path = `${post.author_id}/${post.id}-first.jpg`;
    const address = `${post.video_url.slice(0, cut)}${SHELF}${path}`;
    if (!go) { console.log(`${post.id}  another moment (${by}); would send ${size}, from ${post.at} s, and set first_frame_url to ${address}`); continue; }
    if (await send(post, path, address)) { count.sent += 1; console.log(`${post.id}  sent (${by})`); }
    else { count.skipped += 1; console.log(`${post.id}  left out: changed or gone meanwhile`); }
  } catch (error) { count.failed += 1; console.log(`${post.id}  could not: ${error.message}`); }
}
console.log(`\nCover is the first frame: ${count.same}. Another moment: ${count.differs}. Sent: ${count.sent}. Left out: ${count.skipped}. Could not: ${count.failed}.`);
console.log(`The stills are in ${here}${go ? '' : '; look at them before --go'}.`);
