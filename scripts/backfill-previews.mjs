// One-off: gives clips posted before small copies began (Nov 30) their small
// copy, the one feed cards play by themselves (src/lib/previewCopy.ts): 540
// pixels on the short edge, H.264 at 800 kbps, named like the clip with
// "-pv.mp4" in place of its extension, next to it in the media bucket, and its
// address saved in posts.preview_url. It needs migration 212 on the database
// first (the column, and the rule that preview_url can only be that address).
//
// For each post with a video in our bucket and no small copy yet, newest
// first: download the clip, make the copy with ffmpeg on this Mac, upload it
// (kept a year, as the app's uploads are), then fill in preview_url. A copy
// that would not be clearly smaller than the clip (under 80% of it, as in the
// app) is skipped: its cards keep playing the clip itself. Where the clip was
// filmed is not copied into the small copy (no metadata at all is).
//
// Run from the project folder:
//   node scripts/backfill-previews.mjs                       look only (the default, same as --dry-run): lists what
//                                                            it would do, writes nothing anywhere
//   node scripts/backfill-previews.mjs --sizes               the same, with each clip's size (asks the bucket, reads only)
//   node scripts/backfill-previews.mjs --write               does it: uploads copies, fills in preview_url
//   node scripts/backfill-previews.mjs --write --limit 5     the first 5 only
//   node scripts/backfill-previews.mjs --post <id> --write   one post only
//   node scripts/backfill-previews.mjs --try clip.mp4        only makes a small copy of a file on this Mac (no network)
//
// It talks to the database and storage through the linked Supabase CLI (no
// key needed, as scripts/backfill-court-access.mjs), or, with SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY set, over the API with the server key. It remembers
// finished posts in a file in the temp folder, so it can be stopped and
// started again (--fresh starts over). Uses /opt/homebrew/bin/ffmpeg.
//
// Cost: each clip is downloaded once (the bucket's video total, about 1.4 GB on
// Oct 24: pennies of egress) and each copy is about a quarter of its clip.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueOf = (flag) => (has(flag) ? args[args.indexOf(flag) + 1] : null);
const write = has('--write') && !has('--dry-run');
const limit = Number(valueOf('--limit')) || Infinity;
const onePost = valueOf('--post');
const tryFile = valueOf('--try');
const FFMPEG = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const FFPROBE = existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe';
const SHORT_EDGE = 540;
const LONG_EDGE_MAX = 960;
const VIDEO_BITRATE = 800_000;
const MAX_RATE = 1_000_000;
const WORTH = 0.8;
const YEAR = 31536000;
const viaApi = !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const stateFile = join(tmpdir(), 'courtside-backfill-previews.json');

/** The small copy's name for a clip's (the same rule as previewName in src/lib/previewCopy.ts and migration 212). */
const previewName = (path) => `${path.replace(/\.[A-Za-z0-9]+$/, '')}-pv.mp4`;
/** Only plain public addresses in our media bucket are touched (so nothing odd ever reaches the SQL below). */
const OURS = /^https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/media\/([A-Za-z0-9_-]+\/[A-Za-z0-9._-]+)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mb = (bytes) => `${(bytes / 1048576).toFixed(2)} MB`;

function run(cmd, cmdArgs, options = {}) {
  const out = spawnSync(cmd, cmdArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
  if (out.status !== 0) throw new Error(`${cmd} failed: ${(out.stderr || out.stdout || '').slice(-600)}`);
  return out.stdout;
}

/** One SQL statement through the linked Supabase CLI. Returns its rows. */
function sql(text) {
  const dir = mkdtempSync(join(tmpdir(), 'courtside-sql-'));
  const file = join(dir, 'q.sql');
  writeFileSync(file, text);
  try {
    const stdout = run('npx', ['supabase', 'db', 'query', '--linked', '--output-format', 'json', '-f', file]);
    return JSON.parse(stdout.slice(stdout.indexOf('{'))).rows ?? [];
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const apiHeaders = () => ({ apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` });

/** The posts still without a small copy, newest first (reads only). */
async function postsToDo() {
  if (viaApi) {
    const url = new URL(`${process.env.SUPABASE_URL}/rest/v1/posts`);
    url.searchParams.set('select', 'id,video_url,created_at');
    url.searchParams.set('video_url', 'like.*/storage/v1/object/public/media/*');
    url.searchParams.set('preview_url', 'is.null');
    url.searchParams.set('removed_at', 'is.null');
    url.searchParams.set('order', 'created_at.desc');
    url.searchParams.set('limit', '5000');
    if (onePost) url.searchParams.set('id', `eq.${onePost}`);
    const res = await fetch(url, { headers: apiHeaders() });
    if (!res.ok) throw new Error(`listing posts: ${res.status} ${(await res.text()).slice(0, 300)}`);
    return res.json();
  }
  if (onePost && !UUID.test(onePost)) throw new Error('--post needs a post id');
  return sql(`select id, video_url, created_at from public.posts
    where video_url like '%/storage/v1/object/public/media/%' and preview_url is null and removed_at is null
    ${onePost ? `and id = '${onePost}'` : ''}
    order by created_at desc limit 5000`);
}

/** The clip's display size, frame rate and whether it is HDR (ffprobe). */
function probe(file) {
  const out = JSON.parse(run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,avg_frame_rate,color_transfer:stream_side_data=rotation:format=duration,size', '-of', 'json', file]));
  const s = out.streams?.[0] ?? {};
  const turned = Math.abs(Number(s.side_data_list?.find((d) => d.rotation != null)?.rotation ?? 0)) % 180 === 90;
  const [num, den] = String(s.avg_frame_rate ?? '0/1').split('/').map(Number);
  return {
    width: turned ? s.height : s.width,
    height: turned ? s.width : s.height,
    fps: den ? num / den : 0,
    hdr: /arib-std-b67|smpte2084/.test(String(s.color_transfer ?? '')),
    seconds: Number(out.format?.duration) || 0,
    bytes: Number(out.format?.size) || 0,
  };
}

const even = (n) => Math.max(2, Math.round(n / 2) * 2);

/** Makes the small copy of `src` at `dst`: 540 on the short edge (960 at most on the long), 800 kbps, AAC, no metadata. */
function makeCopy(src, dst) {
  const p = probe(src);
  if (!p.width || !p.height) throw new Error('no picture in the file');
  const scale = Math.min(1, SHORT_EDGE / Math.min(p.width, p.height), LONG_EDGE_MAX / Math.max(p.width, p.height));
  const w = even(p.width * scale);
  const h = even(p.height * scale);
  // An HDR clip (from before the picker made every clip SDR) is toned down, as browsers and the app's copy show it.
  const tone = p.hdr ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
  run(FFMPEG, ['-y', '-v', 'error', '-i', src,
    '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1',
    '-vf', `${tone}scale=${w}:${h}:flags=lanczos,format=yuv420p`,
    ...(p.fps > 30.5 ? ['-r', '30'] : []),
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium',
    '-b:v', String(VIDEO_BITRATE), '-maxrate', String(MAX_RATE), '-bufsize', String(MAX_RATE * 2),
    '-g', String(Math.round(Math.min(p.fps || 30, 30) * 2)),
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
    '-movflags', '+faststart', dst]);
  return { from: p, to: probe(dst) };
}

async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

/** Uploads the copy at `path` in the media bucket, never over an existing file; an existing one counts as done. */
async function upload(file, path) {
  if (viaApi) {
    const res = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/media/${path}`, {
      method: 'POST',
      headers: { ...apiHeaders(), 'content-type': 'video/mp4', 'cache-control': `max-age=${YEAR}`, 'x-upsert': 'false' },
      body: readFileSync(file),
    });
    if (res.ok) return 'sent';
    const text = await res.text();
    if (res.status === 409 || /Duplicate|already exists/i.test(text)) return 'already there';
    throw new Error(`upload ${res.status} ${text.slice(0, 200)}`);
  }
  try {
    // `storage` is still an experimental command group in the CLI (2.117): without the flag it refuses to run.
    run('npx', ['supabase', 'storage', 'cp', file, `ss:///media/${path}`, '--linked', '--experimental', '--cache-control', `max-age=${YEAR}`, '--content-type', 'video/mp4']);
    return 'sent';
  } catch (error) {
    if (/Duplicate|already exists|409/i.test(String(error.message))) return 'already there';
    throw error;
  }
}

/** Fills in the post's preview_url, only if it is still empty and its clip is still the same one. */
async function save(id, videoUrl, previewUrl) {
  if (viaApi) {
    const url = new URL(`${process.env.SUPABASE_URL}/rest/v1/posts`);
    url.searchParams.set('id', `eq.${id}`);
    url.searchParams.set('preview_url', 'is.null');
    url.searchParams.set('video_url', `eq.${videoUrl}`);
    const res = await fetch(url, { method: 'PATCH', headers: { ...apiHeaders(), 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ preview_url: previewUrl }) });
    if (!res.ok) throw new Error(`saving: ${res.status} ${(await res.text()).slice(0, 300)}`);
    return;
  }
  sql(`update public.posts set preview_url = '${previewUrl}' where id = '${id}' and preview_url is null and video_url = '${videoUrl}'`);
}

async function main() {
  if (tryFile) {
    const dir = mkdtempSync(join(tmpdir(), 'courtside-pv-'));
    const dst = join(dir, 'copy-pv.mp4');
    const t0 = Date.now();
    const { from, to } = makeCopy(tryFile, dst);
    console.log(`clip  ${from.width}x${from.height} ${from.seconds.toFixed(1)} s ${mb(from.bytes)}${from.hdr ? ' HDR' : ''}`);
    console.log(`copy  ${to.width}x${to.height} ${to.seconds.toFixed(1)} s ${mb(to.bytes)} (${Math.round((to.bytes * 8) / to.seconds / 1000)} kbps all in), ${Math.round((100 * to.bytes) / from.bytes)}% of the clip, made in ${Date.now() - t0} ms`);
    console.log(`kept at ${dst}`);
    return;
  }
  if (has('--fresh')) rmSync(stateFile, { force: true });
  const done = new Set(existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : []);
  const rows = (await postsToDo()).filter((r) => !done.has(r.id));
  const usable = rows.filter((r) => UUID.test(r.id) && OURS.test(r.video_url));
  console.log(`${rows.length} clips without a small copy (${usable.length} in our bucket with plain names)${write ? '' : ' — looking only, nothing is written (add --write to do it)'}`);
  let sentCount = 0;
  let savedBytes = 0;
  for (const row of usable.slice(0, limit)) {
    const path = OURS.exec(row.video_url)[1];
    const target = previewName(path);
    const previewUrl = previewName(row.video_url);
    if (!write) {
      let size = '';
      if (has('--sizes')) {
        const head = await fetch(row.video_url, { method: 'HEAD' }).catch(() => null);
        size = head?.ok ? ` ${mb(Number(head.headers.get('content-length')) || 0)}` : ' (not found)';
      }
      console.log(`would copy ${row.id} ${path}${size} -> ${target}`);
      continue;
    }
    const dir = mkdtempSync(join(tmpdir(), 'courtside-pv-'));
    try {
      const src = join(dir, 'clip');
      const dst = join(dir, 'copy-pv.mp4');
      await download(row.video_url, src);
      const { from, to } = makeCopy(src, dst);
      const bytes = statSync(dst).size;
      if (bytes >= statSync(src).size * WORTH) {
        console.log(`skip ${row.id}: the copy (${mb(bytes)}) is not clearly smaller than the clip (${mb(statSync(src).size)})`);
      } else {
        const how = await upload(dst, target);
        await save(row.id, row.video_url, previewUrl);
        sentCount += 1;
        savedBytes += statSync(src).size - bytes;
        console.log(`done ${row.id}: ${from.width}x${from.height} ${mb(statSync(src).size)} -> ${to.width}x${to.height} ${mb(bytes)} (${how})`);
      }
      done.add(row.id);
      writeFileSync(stateFile, JSON.stringify([...done]));
    } catch (error) {
      console.error(`FAILED ${row.id}: ${error.message}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  if (write) console.log(`${sentCount} small copies sent (${mb(savedBytes)} smaller than their clips in all)`);
}

main().catch((error) => { console.error(error.message); process.exit(1); });
