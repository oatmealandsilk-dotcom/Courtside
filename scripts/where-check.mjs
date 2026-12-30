#!/usr/bin/env node
/**
 * The notifications check: proves, with made-up people and posts, that every
 * notification takes you to the thing it is about (Dec 14, owner:
 * "notifications on the app should route you... Like if u made a post if you
 * rather notification it will take you to the post etc").
 *
 *   npm run where-check
 *
 * It runs the app's own choice of where each one goes
 * (src/features/notifications/whereTo.ts) and the app's own opener (goTo.ts),
 * turned into plain JavaScript in memory, and checks:
 *   1. every kind of notification the app knows (read from
 *      src/data/types.ts, so a new kind fails here until it has a place),
 *      when the thing is here, when it has not loaded, and when it has gone;
 *   2. every address the server puts in a phone alert, with its exact words;
 *   3. every small pop-up that tells you something happened, the posting
 *      strip and the message card;
 *   4. every address given is a page the app really has (its file in app/);
 *   5. nobody is ever opened on the map while people are off it;
 *   6. the right comment is found from an alert's cut-short words, and never
 *      a wrong one;
 *   7. a tap: twice opens once, the page already in front opens nothing new,
 *      a tab is gone to and never pushed, and a half-written page is kept;
 *   8. a tap on a phone alert, through the app's own listener
 *      (src/features/push/push.ts), also when the tap is what opened the app.
 * Nothing random: the same run gives the same answer every time. Exit code 0
 * is a pass, 1 a failure.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nodeRequire = createRequire(import.meta.url);
const asJson = (x) => JSON.stringify(x);

// ---------------------------------------------------------------- the app's own files, as plain JavaScript

/** The clock every file here reads, so "two quick taps" and "an hour ago" are the same on every run. */
let clock = Date.parse('2026-12-14T17:00:00Z');
class Clock extends Date {
  constructor(...args) { super(...(args.length ? args : [clock])); }
  static now() { return clock; }
}

/** What the app asked to happen a moment later (its setTimeout), done when a check says that moment has passed. */
const waiting = [];
const later = (what) => waiting.push(what);
const aMomentLater = () => waiting.splice(0).forEach((what) => what());

/**
 * Loads a file of the app and the files it asks for. `stand` gives stand-ins
 * by the name they are asked for by (the router, the server, the screen);
 * anything else of the app's is the real file.
 */
function loader(stand) {
  const loaded = new Map();
  const fileOf = (name) => {
    const base = path.join(ROOT, name);
    const file = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
    if (!file) throw new Error(`No file for ${name}`);
    return file;
  };
  const load = (file) => {
    if (loaded.has(file)) return loaded.get(file).exports;
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.React } });
    const module = { exports: {} };
    loaded.set(file, module);
    const ask = (name) => {
      const near = name.startsWith('.') ? `@/${path.relative(path.join(ROOT, 'src'), path.resolve(path.dirname(file), name))}` : name;
      if (near in stand) return stand[near];
      if (near.startsWith('@/')) return load(fileOf(`src/${near.slice(2)}`));
      return nodeRequire(near);
    };
    new Function('require', 'module', 'exports', 'Date', 'setTimeout', outputText)(ask, module, module.exports, Clock, later);
    return module.exports;
  };
  return (name) => load(fileOf(name));
}

// ---------------------------------------------------------------- the pages the app really has

/** Every page in app/, as the parts of its address; a part in square brackets stands for anything. */
const PAGES = (() => {
  const found = [];
  const walk = (dir, parts) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) { walk(path.join(dir, entry.name), /^\(.+\)$/.test(entry.name) ? parts : [...parts, entry.name]); continue; }
      const name = /^(.+?)(?:\.web|\.native|\.ios|\.android)?\.tsx?$/.exec(entry.name)?.[1];
      if (!name || name.startsWith('_') || name.startsWith('+')) continue;
      found.push(name === 'index' ? parts : [...parts, name]);
    }
  };
  walk(path.join(ROOT, 'app'), []);
  return found;
})();
const hasPage = (href) => {
  const parts = href.split('?')[0].split('/').filter(Boolean);
  return PAGES.some((page) => page.length === parts.length && page.every((p, i) => p === parts[i] || (/^\[.+\]$/.test(p) && parts[i].length > 0)));
};

/** The pages that leave the one below them showing (SEE_THROUGH in src/lib/goBack.ts), but for a new post on a workout, which fills the screen. */
const SEE_THROUGH = new Set([.../const SEE_THROUGH = new Set\(\[([\s\S]*?)\]\)/.exec(fs.readFileSync(path.join(ROOT, 'src/lib/goBack.ts'), 'utf8'))[1].matchAll(/'([^']+)'/g)].map((m) => `/${m[1]}`).filter((p) => p !== '/compose'));
const seeThrough = (href) => SEE_THROUGH.has(href.split('?')[0]);

/** The names in one of types.ts's lists ('like' | 'comment' | ...), lists inside it too. */
const namesIn = (() => {
  const file = ts.createSourceFile('types.ts', fs.readFileSync(path.join(ROOT, 'src/data/types.ts'), 'utf8'), ts.ScriptTarget.ES2022, true);
  const lists = new Map();
  file.forEachChild((node) => { if (ts.isTypeAliasDeclaration(node)) lists.set(node.name.text, node.type); });
  const read = (type) => {
    if (ts.isUnionTypeNode(type)) return type.types.flatMap(read);
    if (ts.isLiteralTypeNode(type) && ts.isStringLiteral(type.literal)) return [type.literal.text];
    if (ts.isTypeReferenceNode(type) && lists.has(type.typeName.getText())) return read(lists.get(type.typeName.getText()));
    throw new Error(`Cannot read ${type.getText()}`);
  };
  return (name) => read(lists.get(name));
})();

// ---------------------------------------------------------------- checks

let checks = 0;
let failures = 0;
function ok(pass, what) {
  checks += 1;
  if (pass) return;
  failures += 1;
  console.log(`  ✗ ${what}`);
}
/** What `place` should be, and that its page exists. */
function goes(what, place, href, extra = {}) {
  ok(place?.href === href, `${what}: goes to ${href} (got ${place?.href})`);
  if (place?.href) ok(hasPage(place.href), `${what}: ${place.href} is a page the app has`);
  for (const [key, want] of Object.entries(extra)) ok(asJson(place?.[key]) === asJson(want), `${what}: ${key} ${asJson(want)} (got ${asJson(place?.[key])})`);
}
const section = (title) => console.log(title);

// ---------------------------------------------------------------- made-up people and posts

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms) => new Date(clock - ms).toISOString();
const ME = 'me';
const LONG = 'That backhand down the line on the second set point was honestly the best shot I have seen all year 🎾🎾 unreal';
// As the server keeps an alert's words (file_notification): past 80 letters the first 79 and "…", an emoji being one letter.
const kept = (words) => (Array.from(words).length > 80 ? `${Array.from(words).slice(0, 79).join('')}…` : words);
const F = {
  currentUserId: ME,
  users: [{ id: ME, name: 'Robin Lane', handle: 'robin' }, { id: 'sam', name: 'Sam Ortiz', handle: 'samortiz' }, { id: 'mira', name: 'Mira Chen', handle: 'mira' }, { id: 'dev', name: '', handle: 'dev' }],
  posts: [
    { id: 'p-mine', authorId: ME, body: 'Morning practice' },
    { id: 'p-sam', authorId: 'sam', body: 'Long rally with @robin' },
    { id: 'p-session', authorId: ME, body: 'Won in two', session: { activityId: 'a-posted', sessionId: 's-posted' } },
    { id: 'p-auto', authorId: ME, body: '', autoLogged: true, session: { activityId: 'a-auto', sessionId: 's-auto' } },
  ],
  stories: [{ id: 'i-mine', authorId: ME, caption: 'Golden hour' }, { id: 'i-sam', authorId: 'sam', caption: '' }],
  comments: [
    { id: 'c-sam', postId: 'p-mine', authorId: 'sam', body: 'Nice   serve', createdAt: ago(5 * MIN) },
    { id: 'c-sam-old', postId: 'p-mine', authorId: 'sam', body: 'Nice serve', createdAt: ago(3 * DAY) },
    { id: 'c-long', postId: 'p-mine', authorId: 'mira', body: LONG, createdAt: ago(2 * HOUR) },
    { id: 'c-me', postId: 'p-sam', authorId: ME, body: 'So good', createdAt: ago(HOUR) },
    { id: 'c-me-own', postId: 'p-mine', authorId: ME, body: 'Thanks all', createdAt: ago(HOUR) },
    { id: 'c-reply', postId: 'p-sam', authorId: 'mira', body: 'Agreed', createdAt: ago(20 * MIN), parentId: 'c-me' },
    { id: 'c-tag', postId: 'p-sam', authorId: 'mira', body: '@robin look', createdAt: ago(10 * MIN) },
    { id: 'c-down', postId: 'p-sam', authorId: ME, body: 'rude', createdAt: ago(2 * DAY), removed: { at: ago(DAY) } },
    { id: 'c-insta', postId: 'i-mine', authorId: 'sam', body: 'Wow', createdAt: ago(MIN) },
  ],
  answers: [
    { id: 'r-sam', questionId: 'q-mine', authorId: 'sam', body: 'Try a semi-western grip', createdAt: ago(30 * MIN) },
    { id: 'r-me', questionId: 'q-sam', authorId: ME, body: 'Brush up the ball', createdAt: ago(40 * MIN) },
    { id: 'r-down', questionId: 'q-sam', authorId: ME, body: 'nope', createdAt: ago(3 * DAY), removed: { at: ago(DAY) } },
    { id: 'r-tag', questionId: 'q-sam', authorId: 'mira', body: 'Ask @robin', createdAt: ago(15 * MIN) },
  ],
  coachReplies: [
    { id: 'k-sam', questionId: 'cq-mine', coachUserId: 'sam', body: 'Drop the racket head earlier', createdAt: ago(10 * MIN) },
    { id: 'k-me', questionId: 'cq-sam', coachUserId: ME, body: 'Slow the toss down', createdAt: ago(10 * MIN) },
  ],
  notifications: [{ kind: 'coach-reply', targetId: 'cq-mine', targetKind: 'coach-question', createdAt: ago(10 * MIN), preview: 'Drop the racket head earlier', userId: ME }],
  hitRequests: [
    { id: 'h-open', authorId: 'sam', startsAt: ago(-3 * HOUR), place: { name: 'Alder Park', lat: 35.8, lng: -78.7 } },
    { id: 'h-flex', authorId: 'sam', startsAt: ago(-3 * HOUR), place: { name: 'Court flexible' } },
    { id: 'h-over', authorId: 'sam', startsAt: ago(5 * HOUR), place: { name: 'Alder Park', lat: 35.8, lng: -78.7 } },
    { id: 'h-off', authorId: 'sam', startsAt: ago(-HOUR), cancelled: true, place: { name: 'Alder Park', lat: 35.8, lng: -78.7 }, conversationId: 'chat-hit' },
  ],
  conversations: [{ id: 'chat-hit' }, { id: 'chat-sam' }, { id: 'chat-off' }],
  messages: [{ conversationId: 'chat-off', event: { type: 'called-off', hitId: 'h-off-gone' } }],
  detectedActivities: [{ id: 'a-new', status: 'new' }, { id: 'a-hidden', status: 'dismissed' }, { id: 'a-gone', status: 'withdrawn' }, { id: 'a-auto', status: 'logged', sessionId: 's-auto' }, { id: 'a-by-hand', status: 'logged', sessionId: 's-posted' }],
  followedCourts: [{ courtId: 'court-alder', name: 'Alder Park' }],
  mutedIds: [],
  peopleOnMap: false,
};

const where = loader({})('src/features/notifications/whereTo');
const { whereRow, whereAlert, underIt, popUp, onSamePage, findSaid, flat } = where;

// ---------------------------------------------------------------- 1. every kind

section('Every kind of notification');
{
  const tried = new Set();
  const row = (what, r, href, extra) => {
    tried.add(r.kind);
    goes(`${r.kind}, ${what}`, whereRow({ createdAt: ago(MIN), ...r }, F, clock), href, extra);
  };
  const post = { targetId: 'p-mine', targetKind: 'post' };
  // Likes: your post, your Instant, your comment (filed as a like on the post, with the comment's words).
  row('your post', { kind: 'like', ...post, actorId: 'sam', preview: 'Morning practice' }, '/post/p-mine');
  row('a post with no words', { kind: 'like', targetId: 'p-auto', targetKind: 'post', actorId: 'sam' }, '/post/p-auto');
  row('your post, not here yet', { kind: 'like', targetId: 'p-x', targetKind: 'post', actorId: 'sam', preview: 'Hello' }, '/post/p-x');
  row('your Instant', { kind: 'like', targetId: 'i-mine', targetKind: 'hit', actorId: 'sam', preview: 'Golden hour' }, '/hits/i-mine');
  row('your comment on somebody’s post', { kind: 'like', targetId: 'p-sam', targetKind: 'post', actorId: 'sam', preview: 'So good' }, '/comments?kind=post&id=p-sam&at=c-me');
  row('your comment on your own post', { kind: 'like', ...post, actorId: 'sam', preview: 'Thanks all' }, '/comments?kind=post&id=p-mine&at=c-me-own');
  row('a comment of yours that has not loaded', { kind: 'like', targetId: 'p-sam', targetKind: 'post', actorId: 'sam', preview: 'Older words' }, '/comments?kind=post&id=p-sam', { look: { by: [ME], said: 'Older words', exact: true } });
  // Comments and replies: at that very one.
  row('here', { kind: 'comment', ...post, actorId: 'sam', preview: 'Nice serve', createdAt: ago(5 * MIN) }, '/comments?kind=post&id=p-mine&at=c-sam');
  row('the same words said twice: the one it was about', { kind: 'comment', ...post, actorId: 'sam', preview: 'Nice serve', createdAt: ago(3 * DAY) }, '/comments?kind=post&id=p-mine&at=c-sam-old');
  row('long words, cut by the server', { kind: 'comment', ...post, actorId: 'mira', preview: kept(LONG), createdAt: ago(2 * HOUR) }, '/comments?kind=post&id=p-mine&at=c-long');
  row('a teen’s alert, with no words in it', { kind: 'comment', ...post, actorId: 'sam', createdAt: ago(5 * MIN) }, '/comments?kind=post&id=p-mine&at=c-sam');
  row('not loaded', { kind: 'comment', ...post, actorId: 'dev', preview: 'New one' }, '/comments?kind=post&id=p-mine', { look: { by: ['dev'], said: 'New one', when: clock - MIN } });
  row('on your Instant', { kind: 'comment', targetId: 'i-mine', targetKind: 'hit', actorId: 'sam', preview: 'Wow' }, '/comments?kind=hit&id=i-mine&at=c-insta');
  row('on an Instant that has gone', { kind: 'comment', targetId: 'i-gone', targetKind: 'hit', actorId: 'sam', preview: 'Wow' }, '/hits/i-gone');
  row('to your comment', { kind: 'comment-reply', targetId: 'p-sam', targetKind: 'post', actorId: 'mira', preview: 'Agreed', createdAt: ago(20 * MIN) }, '/comments?kind=post&id=p-sam&at=c-reply');
  row('in your thread', { kind: 'answer', targetId: 'q-mine', targetKind: 'question', actorId: 'sam', preview: 'Try a semi-western grip' }, '/question/q-mine?at=r-sam');
  row('not loaded', { kind: 'answer', targetId: 'q-mine', targetKind: 'question', actorId: 'mira', preview: 'Same here' }, '/question/q-mine', { look: { by: ['mira'], said: 'Same here', when: clock - MIN } });
  row('your reply', { kind: 'upvote-reply', targetId: 'q-sam', targetKind: 'question', actorId: 'sam', preview: 'Brush up the ball' }, '/question/q-sam?at=r-me');
  row('your thread', { kind: 'upvote', targetId: 'q-mine', targetKind: 'question', actorId: 'sam' }, '/question/q-mine');
  row('a coach', { kind: 'coach-reply', targetId: 'cq-mine', targetKind: 'coach-question', actorId: 'sam', preview: 'Drop the racket head earlier' }, '/coach-question/cq-mine?at=k-sam');
  row('your answer', { kind: 'helpful', targetId: 'cq-sam', targetKind: 'coach-question', actorId: 'sam', preview: 'Slow the toss down' }, '/coach-question/cq-sam?at=k-me');
  row('filed on the answer itself', { kind: 'helpful', targetId: 'k-me', targetKind: 'coach-reply', actorId: 'sam' }, '/coach-question/cq-sam?at=k-me');
  row('your post', { kind: 'share', ...post, actorId: 'sam' }, '/post/p-mine');
  row('your thread', { kind: 'share', targetId: 'q-mine', targetKind: 'question', actorId: 'sam' }, '/question/q-mine');
  row('in their post', { kind: 'tag', targetId: 'p-sam', targetKind: 'post', actorId: 'sam', preview: 'Long rally with @robin' }, '/post/p-sam');
  row('in a comment', { kind: 'tag', targetId: 'p-sam', targetKind: 'post', actorId: 'mira', preview: '@robin look' }, '/comments?kind=post&id=p-sam&at=c-tag');
  row('in a thread’s reply', { kind: 'tag', targetId: 'q-sam', targetKind: 'question', actorId: 'mira', preview: 'Ask @robin' }, '/question/q-sam?at=r-tag');
  row('in a post not here yet', { kind: 'tag', targetId: 'p-x', targetKind: 'post', actorId: 'mira', preview: '@robin' }, '/post/p-x');
  // Your own things, "it's up" in the words the app files (the store's celebratePosted): a post's own first words, "Clip"
  // when it has none, a thread's title, "Instant" with its caption. A post that starts like an Instant is still a post.
  row('your post is up', { kind: 'posted', ...post, actorId: ME, preview: 'Morning practice' }, '/post/p-mine');
  row('a clip with no words, not here', { kind: 'posted', targetId: 'p-x', targetKind: 'post', actorId: ME, preview: 'Clip' }, '/post/p-x');
  for (const preview of ['Hit', 'Hit with Sam at Alder Park', 'Instant classic']) row(`your post, "${preview}"`, { kind: 'posted', ...post, actorId: ME, preview }, '/post/p-mine');
  for (const preview of ['Hit with Sam at Alder Park', 'Hitting session', 'Instant classic']) row(`your post not here, "${preview}"`, { kind: 'posted', targetId: 'p-x', targetKind: 'post', actorId: ME, preview }, '/post/p-x');
  row('your Instant is up', { kind: 'posted', targetId: 'i-mine', targetKind: 'post', actorId: ME, preview: 'Instant · Golden hour' }, '/hits/i-mine');
  for (const preview of ['Instant', 'Instant · Golden hour', 'Hit', 'Hit · Golden hour']) row(`your Instant that has gone, "${preview}"`, { kind: 'posted', targetId: 'i-gone', targetKind: 'post', actorId: ME, preview }, '/hits/i-gone');
  row('your thread is up', { kind: 'posted', targetId: 'q-mine', targetKind: 'question', actorId: ME, preview: 'Hit partner for Saturdays?' }, '/question/q-mine');
  row('views', { kind: 'milestone', ...post, actorId: ME, preview: '100' }, '/post/p-mine');
  row('your post', { kind: 'removed', ...post, actorId: ME, preview: 'Your post was removed for breaking CourtSide’s rules: Spam or scams.' }, '/post/p-mine');
  row('your Instant', { kind: 'removed', targetId: 'i-mine', targetKind: 'hit', actorId: ME, preview: 'Your Instant was removed for breaking CourtSide’s rules: Spam or scams.' }, '/hits/i-mine');
  row('your comment', { kind: 'removed', targetId: 'p-sam', targetKind: 'post', actorId: ME, preview: 'Your comment was removed for breaking CourtSide’s rules: Bullying.', createdAt: ago(DAY) }, '/comments?kind=post&id=p-sam&at=c-down');
  row('your reply', { kind: 'removed', targetId: 'q-sam', targetKind: 'question', actorId: ME, preview: 'Your reply was removed for breaking CourtSide’s rules: Bullying.', createdAt: ago(DAY) }, '/question/q-sam?at=r-down');
  row('still removed, days later', { kind: 'review', targetId: 'p-sam', targetKind: 'post', actorId: ME, preview: 'We looked again and your comment stays removed: Bullying.' }, '/comments?kind=post&id=p-sam&at=c-down');
  row('put back', { kind: 'review', targetId: 'p-sam', targetKind: 'post', actorId: ME, preview: 'Your comment was restored.' }, '/comments?kind=post&id=p-sam');
  row('a thread put back', { kind: 'review', targetId: 'q-mine', targetKind: 'question', actorId: ME, preview: 'Your thread was restored.' }, '/question/q-mine');
  // People.
  for (const kind of ['follow', 'follow-request', 'follow-accepted']) row('them', { kind, targetId: ME, targetKind: 'profile', actorId: 'sam' }, '/user/sam');
  row('them', { kind: 'joined', targetId: 'sam', targetKind: 'profile', actorId: 'sam', preview: 'Raleigh, NC' }, '/user/sam');
  row('them, never the map', { kind: 'map-friend-hit', targetId: 'sam', targetKind: 'profile', actorId: 'sam' }, '/user/sam');
  row('them, never the map', { kind: 'map-new-player', targetId: 'mira', targetKind: 'profile', actorId: 'mira' }, '/user/mira');
  row('them, never the court they are at', { kind: 'friend-court', targetId: 'court-alder', targetKind: 'court', actorId: 'sam', preview: 'Alder Park' }, '/user/sam');
  // Courts and hits.
  row('the court on the map', { kind: 'court-activity', targetId: 'court-alder', targetKind: 'court', actorId: 'sam', preview: 'New hit at Alder Park' }, '/map', { court: { id: 'court-alder', name: 'Alder Park' } });
  row('a court you no longer follow', { kind: 'court-activity', targetId: 'court-x', targetKind: 'court', actorId: 'sam', preview: 'New clip at Pine Park' }, '/map', { court: { id: 'court-x', name: 'Pine Park' } });
  row('still on', { kind: 'map-new-hit', targetId: 'h-open', targetKind: 'hit-request', actorId: 'sam' }, '/map?hit=h-open');
  row('no court yet', { kind: 'map-new-hit', targetId: 'h-flex', targetKind: 'hit-request', actorId: 'sam' }, '/hit-request/h-flex');
  row('over', { kind: 'map-new-hit', targetId: 'h-over', targetKind: 'hit-request', actorId: 'sam' }, '/hit-request/h-over');
  row('not here', { kind: 'map-new-hit', targetId: 'h-x', targetKind: 'hit-request', actorId: 'sam' }, '/hit-request/h-x');
  for (const kind of ['hit-join', 'hit-invite', 'hit-left', 'hit-changed', 'hit-match']) row('the hit', { kind, targetId: 'h-open', targetKind: 'hit-request', actorId: 'sam' }, '/hit-request/h-open');
  row('its chat', { kind: 'hit-called-off', targetId: 'h-off', targetKind: 'hit-request', actorId: 'sam' }, '/messages/chat-hit');
  row('its chat, found by the line in it', { kind: 'hit-called-off', targetId: 'h-off-gone', targetKind: 'hit-request', actorId: 'sam' }, '/messages/chat-off');
  row('a chat you left', { kind: 'hit-called-off', targetId: 'h-x', targetKind: 'hit-request', actorId: 'sam' }, '/hit-request/h-x');
  // Your tennis.
  row('waiting', { kind: 'activity', targetId: 'a-new', targetKind: 'activity', actorId: ME }, '/compose?activity=a-new');
  row('posted', { kind: 'activity', targetId: 'a-posted', targetKind: 'activity', actorId: ME }, '/post/p-session');
  row('logged by hand and posted', { kind: 'activity', targetId: 'a-by-hand', targetKind: 'activity', actorId: ME }, '/post/p-session');
  row('logged for you (its own post is not you posting it)', { kind: 'activity', targetId: 'a-auto', targetKind: 'activity', actorId: ME }, '/compose?activity=a-auto');
  row('hidden (it opened nothing)', { kind: 'activity', targetId: 'a-hidden', targetKind: 'activity', actorId: ME }, '/workouts');
  row('gone from the tracker (it opened nothing)', { kind: 'activity', targetId: 'a-gone', targetKind: 'activity', actorId: ME }, '/workouts');
  row('several at once', { kind: 'activity', targetId: 'a-new', targetKind: 'activity', actorId: ME, found: ['a-new', 'a-auto'] }, '/workouts-found?ids=a-new,a-auto');
  row('the tag', { kind: 'session-tag', targetId: 's-sam', targetKind: 'session-tag', actorId: 'sam', preview: 'match' }, '/session-tag?session=s-sam');
  row('that week', { kind: 'weekly-recap', targetId: '2026-12-07', targetKind: 'recap', actorId: ME }, '/weekly-recap?week=2026-12-07');
  // Groups, coaching, CourtSide.
  row('the group', { kind: 'group-invite', targetId: 'g-1', targetKind: 'group', actorId: 'mira', preview: 'Silver Lake sunrise' }, '/g/g-1');
  row('your practice group', { kind: 'group-recap', targetId: 'g-1', targetKind: 'group', actorId: ME, preview: '5 weeks in a row' }, '/practice-group');
  for (const kind of ['booking', 'coach-answer', 'refund']) row('the booking', { kind, targetId: 'b-1', targetKind: 'coaching-request', actorId: 'sam' }, '/coach-request/b-1');
  row('your application', { kind: 'coach-application', targetId: 'ap-1', targetKind: 'coach-application', actorId: ME }, '/coach-apply');
  row('Reports', { kind: 'report', targetId: 'rep-1', targetKind: 'report', actorId: 'sam' }, '/admin-reports');
  row('Removed', { kind: 'review-request', targetId: 'p-sam', targetKind: 'post', actorId: ME }, '/admin-removed');
  // Referral claims (migration 263).
  row('who says they invited you', { kind: 'referral-claim', targetId: 'cl-1', targetKind: 'referral', actorId: 'sam' }, '/user/sam');
  row('your Invites page', { kind: 'referral-accepted', targetId: 'sam', targetKind: 'user', actorId: 'sam' }, '/invite');
  row('Referrals', { kind: 'referral-flag', targetId: 'sam', targetKind: 'user', actorId: 'sam' }, '/admin-referrals');
  // A kind a newer server files, unknown to this version: its thing, or Notifications.
  row('its post', { kind: 'from-the-future', targetId: 'p-mine', targetKind: 'post', actorId: 'sam' }, '/post/p-mine');
  row('nothing it knows', { kind: 'from-the-future', targetId: 'x', targetKind: 'something', actorId: 'sam' }, '/notifications');

  for (const kind of namesIn('NotificationKind')) ok(tried.has(kind), `the kind '${kind}' (src/data/types.ts) has a place to go, tried here`);
  for (const target of namesIn('NotificationTarget')) {
    const place = whereRow({ kind: 'from-the-future', targetId: 'x-1', targetKind: target }, F, clock);
    ok(hasPage(place.href), `anything about a '${target}' has a page (${place.href})`);
    if (target !== 'court') ok(place.href !== '/notifications', `anything about a '${target}' has a page of its own`);
  }
}

// ---------------------------------------------------------------- 2. every phone alert

section('Every phone alert');
{
  const alert = (body, href, to, extra = {}) => {
    const { facts = F, look, ...more } = extra;
    const place = whereAlert({ title: 'CourtSide', body, href, at: clock, ...more }, facts, clock);
    if (to === null) { ok(place === null, `"${body}" only opens the app (got ${place?.href})`); return; }
    goes(`"${body}" (${href ?? 'no address'})`, place, to, look ? { look } : {});
    // When the tap opened the app, a page that leaves the one below it showing has only the loading screen to go over: one that fills the screen goes first.
    const below = underIt(to);
    if (seeThrough(to)) ok(below !== null && hasPage(below) && !seeThrough(below), `"${body}": ${to} has a page under it when the app was closed (got ${below})`);
    else ok(below === null, `"${body}": ${to} opens by itself when the app was closed (got ${below})`);
  };
  const nothing = {};
  // One person did one thing, in the server's words (push_for_notification, migration 201).
  alert('Sam Ortiz liked your post: Morning practice', '/post/p-mine', '/post/p-mine');
  alert('Sam Ortiz liked your post: So good', '/post/p-sam', '/comments?kind=post&id=p-sam&at=c-me');
  alert('Sam Ortiz liked your instant', '/hits/i-mine', '/hits/i-mine');
  alert('Sam Ortiz commented on your post: Nice serve', '/post/p-mine', '/comments?kind=post&id=p-mine&at=c-sam');
  alert('Sam Ortiz commented on your post: Nice serve', '/post/p-mine', '/comments?kind=post&id=p-mine', { facts: nothing, look: { byName: 'Sam Ortiz', said: 'Nice serve', when: clock } });
  alert('Sam Ortiz commented on your instant: Wow', '/hits/i-mine', '/comments?kind=hit&id=i-mine&at=c-insta');
  alert('Mira Chen replied to your comment: Agreed', '/post/p-sam', '/comments?kind=post&id=p-sam&at=c-reply');
  alert('Sam Ortiz replied to your thread: Try a semi-western grip', '/question/q-mine', '/question/q-mine?at=r-sam');
  alert('Sam Ortiz replied to your reply: I liked your post: too', '/question/q-mine', '/question/q-mine', { look: { byName: 'Sam Ortiz', said: 'I liked your post: too', when: clock } });
  alert('Sam Ortiz upvoted your thread', '/question/q-mine', '/question/q-mine');
  alert('Sam Ortiz upvoted your reply: Brush up the ball', '/question/q-sam', '/question/q-sam?at=r-me');
  alert('Mira Chen tagged you in a post: @robin look', '/post/p-sam', '/comments?kind=post&id=p-sam&at=c-tag');
  alert('Mira Chen tagged you in a post: Ask @robin', '/question/q-sam', '/question/q-sam?at=r-tag');
  alert('Sam Ortiz shared your post', '/post/p-mine', '/post/p-mine');
  alert('Sam Ortiz answered your question: Drop the racket head earlier', '/notifications', '/coach-question/cq-mine?at=k-sam');
  alert('Sam Ortiz found your reply helpful: Slow the toss down', '/notifications', '/coach-question/cq-sam?at=k-me');
  alert('Sam Ortiz answered your question: Not here', '/notifications', '/notifications', { facts: nothing });
  // Several people, one line.
  alert('Sam and 4 others liked your clip', '/post/p-mine', '/post/p-mine');
  alert('Sam and 2 others liked your comment', '/post/p-sam', '/comments?kind=post&id=p-sam', { facts: nothing });
  alert('Sam and 2 others liked your thread', '/question/q-mine', '/question/q-mine');
  // People.
  for (const said of ['started following you', 'asked to follow you', 'accepted your follow request', 'just joined CourtSide in Raleigh']) alert(`Sam Ortiz ${said}`, '/user/sam', '/user/sam');
  alert('Sam is up for a hit today', '/user/sam', '/user/sam');
  alert('Sam is up for a hit today', '/map?user=sam', '/user/sam');
  alert('Sam is playing at Alder Park', '/user/sam', '/user/sam');
  alert('Sam and Mira are up for a hit today', '/map', '/discuss');
  // Your own things.
  alert('It just passed 100 views.', '/post/p-mine', '/post/p-mine', { title: 'Your post is taking off' });
  alert('Your post was removed for breaking CourtSide’s rules: Spam or scams.', '/post/p-mine', '/post/p-mine');
  alert('Your comment was removed for breaking CourtSide’s rules: Bullying.', '/post/p-sam', '/comments?kind=post&id=p-sam&at=c-down');
  alert('We looked again and your reply stays removed: Bullying.', '/question/q-sam', '/question/q-sam?at=r-down');
  alert('Your comment was restored.', '/post/p-sam', '/comments?kind=post&id=p-sam');
  alert('@sam wants their post looked at again.', '/admin-removed', '/admin-removed');
  alert('New report', '/admin-reports', '/admin-reports');
  // Hits and courts.
  alert('Sam Ortiz is in for your hit', '/hit-request/h-open', '/hit-request/h-open');
  alert('Sam called off the hit today at 8:00 AM · Alder Park', '/messages/chat-hit', '/messages/chat-hit');
  alert('New open hit 3 mi from you', '/map?hit=h-open&lat=35.8&lng=-78.7', '/map?hit=h-open');
  alert('New open hit 3 mi from you', '/map?hit=h-x&lat=35.8&lng=-78.7', '/hit-request/h-x');
  alert('New open hit 3 mi from you', '/hit-request/h-open', '/hit-request/h-open');
  alert('New hit at Alder Park', '/map?court=court-alder&lat=35.8&lng=-78.7&name=Alder%20Park', '/map?court=court-alder&lat=35.8&lng=-78.7&name=Alder%20Park');
  alert('New hit at Alder Park', '/map?court=court-alder&lat=35.8&lng=-78.7&name=Alder%20Park&hit=h-open', '/map?court=court-alder&lat=35.8&lng=-78.7&name=Alder%20Park&hit=h-open');
  // Your tennis.
  alert('Tap to log it. 1h 12m', '/log-session?activity=a-new', '/compose?activity=a-new', { title: 'Tennis detected' });
  alert('Only you can see it.', '/log-session?activity=a-auto', '/compose?activity=a-auto', { title: 'Tennis logged' });
  alert('Tap to log it.', '/log-session?activity=a-posted', '/post/p-session', { title: 'Tennis detected' });
  alert('4 workouts found', '/notifications?workouts=a-new,a-auto', '/workouts-found?ids=a-new,a-auto');
  alert('Your tennis from today is saved. Want friends to see it?', '/notifications?ask=auto-log', '/auto-log-ask?from=alert');
  alert('Sam tagged you in a match. Accept or decline.', '/your-sessions?tag=s-sam', '/session-tag?session=s-sam');
  alert('6h 15m, 4 sessions', '/weekly-recap?week=2026-12-07', '/weekly-recap?week=2026-12-07', { title: 'Your week on court' });
  alert('You have a 5-day streak.', undefined, '/log-session', { identifier: 'courtside-streak-reminder' });
  alert('Still playing?', '/live-session', '/live-session');
  alert('Serve day', '/ai-coach?section=plan&day=3', '/ai-coach?section=plan&day=3');
  // Chats, groups, coaching.
  alert('See you at 8', '/messages/chat-sam', '/messages/chat-sam', { title: 'Sam Ortiz' });
  alert('Mira invited you to Silver Lake sunrise', '/g/g-1', '/g/g-1');
  alert('Sam Ortiz booked you', '/coach-request/b-1', '/coach-request/b-1');
  alert('Your coach application was approved', '/coach-apply', '/coach-apply');
  alert('Raleigh moved up to #3', '/city/raleigh', '/city/raleigh');
  // Nothing in it to go by: the app opens, as before.
  alert('Hello', undefined, null);
  alert('Hello', 'https://example.com', null);
  alert('Hello', 42, null);
}

// ---------------------------------------------------------------- 3. every small pop-up

section('Every pop-up');
{
  const cases = {
    message: [[popUp.message('chat-sam'), '/messages/chat-sam'], [popUp.message(), '/messages']],
    strip: [[popUp.strip({ id: 'p-mine' }), '/post/p-mine'], [popUp.strip({ id: 'i-mine', what: 'instant' }), '/hits/i-mine'], [popUp.strip({ id: 'cq-mine', what: 'coach-question' }), '/coach-question/cq-mine']],
    posted: [[popUp.posted('p-mine'), '/post/p-mine']],
    instantPosted: [[popUp.instantPosted('i-mine'), '/hits/i-mine']],
    threadPosted: [[popUp.threadPosted('q-mine'), '/question/q-mine']],
    coachQuestionPosted: [[popUp.coachQuestionPosted('cq-mine'), '/coach-question/cq-mine']],
    sessionSaved: [[popUp.sessionSaved('s-1'), '/your-sessions?session=s-1']],
    tagAccepted: [[popUp.tagAccepted({ id: 't-1', sessionId: 's-sam' }, true), '/your-sessions?session=s-sam'], [popUp.tagAccepted({ id: 't-1', sessionId: 's-sam' }, false), '/session-tag?tag=t-1']],
    sessionsLogged: [[popUp.sessionsLogged(), '/your-sessions']],
    workoutFound: [[popUp.workoutFound('a-new'), '/compose?activity=a-new']],
    workoutsFound: [[popUp.workoutsFound(['a', 'b']), '/workouts-found?ids=a,b'], [popUp.workoutsFound([]), '/workouts-found']],
    trackerConnected: [[popUp.trackerConnected(), '/notifications']],
    connectTracker: [[popUp.connectTracker(), '/health']],
    flyby: [[popUp.flyby('court-alder', 'Alder Park', '2026-12-14'), '/flyby?court=court-alder&name=Alder%20Park&day=2026-12-14']],
    askAbout: [[popUp.askAbout('strategy'), '/ask?topic=strategy']],
    hitUp: [[popUp.hitUp('h-open'), '/hit-request/h-open']],
    inHit: [[popUp.inHit('h-open'), '/hit-request/h-open'], [popUp.inHit('h-open', 'chat-hit'), '/messages/chat-hit']],
    sent: [[popUp.sent('chat-sam'), '/messages/chat-sam'], [popUp.sent(), '/messages']],
    leftChat: [[popUp.leftChat(), '/messages']],
    group: [[popUp.group('g-1'), '/g/g-1']],
    person: [[popUp.person('sam'), '/user/sam']],
    court: [[popUp.court({ id: 'court-alder', name: 'Alder Park', lat: 35.8, lng: -78.7 }), '/map?court=court-alder&lat=35.8&lng=-78.7&name=Alder%20Park']],
  };
  for (const name of Object.keys(popUp)) {
    ok(!!cases[name], `the pop-up '${name}' is tried here`);
    for (const [got, want] of cases[name] ?? []) goes(`pop-up '${name}'`, { href: got }, want);
  }
  // And any address still written by hand beside a pop-up is a page the app has.
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
  let byHand = 0;
  for (const file of [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'src'))]) {
    const text = fs.readFileSync(file, 'utf8');
    if (!/lib\/toast'/.test(text)) continue;
    for (const m of text.matchAll(/\bhref: (['`])(\/[^'`]*)\1/g)) {
      byHand += 1;
      const href = m[2].replace(/\$\{[^}]*\}/g, 'x');
      ok(hasPage(href), `${path.relative(ROOT, file)}: ${m[2]} is a page the app has`);
    }
  }
  ok(byHand > 0, 'the pop-ups with an address written by hand were found');
}

// ---------------------------------------------------------------- 5. nobody on the map

section('Nobody is opened on the map');
{
  const about = ['follow', 'follow-request', 'follow-accepted', 'joined', 'map-friend-hit', 'map-new-player', 'friend-court'];
  for (const kind of about) {
    for (const facts of [F, {}, { ...F, users: [] }]) {
      const place = whereRow({ kind, targetId: kind === 'friend-court' ? 'court-alder' : 'sam', targetKind: kind === 'friend-court' ? 'court' : 'profile', actorId: 'sam', createdAt: ago(MIN) }, facts, clock);
      ok(place.href === '/user/sam' && !place.court, `${kind}: their profile (got ${asJson(place)})`);
    }
  }
  ok(whereAlert({ href: '/map?user=sam', body: 'x' }, {}, clock).href === '/user/sam', 'an older alert that put a person on the map opens their profile');
  // The day people are back on it, the same alerts open the map on them again.
  ok(whereRow({ kind: 'map-friend-hit', targetId: 'sam', targetKind: 'profile', actorId: 'sam' }, { ...F, peopleOnMap: true }, clock).href === '/map?user=sam', 'people back on the map: the map on them again');
}

// ---------------------------------------------------------------- 6. finding the words

section('Finding the comment an alert is about');
{
  ok(flat('  a \n b  ') === 'a b', 'words are read on one line, as the server keeps them');
  ok(Array.from(kept(LONG)).length === 80 && flat(kept(LONG)) === flat(LONG), 'long words read the same whole and as the server cut them (79 letters and "…")');
  const balls = `${'x'.repeat(58)}${'🎾'.repeat(30)}`;
  ok(flat(kept(balls)) === flat(balls) && Array.from(flat(balls)).length === 60, 'the first 60 letters are what is told apart, an emoji being one');
  ok(flat('x'.repeat(60)) === 'x'.repeat(60), 'up to 60 letters are kept whole');
  const said = (id, authorId, body, msAgo, removed) => ({ id, authorId, body, createdAt: ago(msAgo), ...(removed ? { removed: { at: ago(removed) } } : {}) });
  const list = [said('a', 'sam', 'One', 10 * MIN), said('b', 'sam', 'Two', 4 * MIN), said('c', 'mira', 'One', MIN)];
  ok(findSaid(list, { by: ['sam'], said: 'One', when: clock }) === 'a', 'the same words by somebody else are not it');
  ok(findSaid(list, { by: ['sam'], said: 'Edited since', when: clock - 4 * MIN }) === 'b', 'words edited since: the one from that very moment');
  ok(findSaid(list, { by: ['sam'], said: 'Not here yet', when: clock }) === undefined, 'not here yet: none, never a wrong one');
  ok(findSaid(list, { by: ['sam'], said: 'Not here yet', when: clock }, undefined, true) === 'b', 'everything loaded and still not found: the nearest one within ten minutes');
  ok(findSaid(list, { by: ['sam'], said: 'Deleted', when: clock - DAY }, undefined, true) === undefined, 'a day off: none');
  ok(findSaid(list, { byName: 'Sam Ortiz', said: 'Two', when: clock }, F.users) === 'b', 'by the name an alert gives');
  ok(findSaid(list, { byName: 'Nobody', when: clock }, F.users, true) === undefined, 'a name nobody here has, and no words: none');
  const mine = [said('x', ME, 'rude', 9 * DAY, 5 * DAY), said('y', ME, 'rude again', 3 * DAY, DAY), said('z', ME, 'fine', HOUR)];
  ok(findSaid(mine, { by: [ME], removed: true, when: clock - 5 * DAY }) === 'x', 'taken down: the one taken down then, not a later one');
  ok(findSaid(mine, { by: [ME], removed: true, when: clock }) === 'y', 'still removed, days later: the last one taken down');
}

// ---------------------------------------------------------------- 7. the tap itself

section('A tap');
{
  ok(onSamePage({ path: '/user/sam', params: {} }, '/user/sam') !== null, 'a profile already in front is the same page');
  ok(onSamePage({ path: '/user/sam', params: {} }, '/user/mira') === null, 'another profile is another page');
  ok(asJson(onSamePage({ path: '/question/q-1', params: {} }, '/question/q-1?at=r-1')) === '{"at":"r-1"}', 'a thread already in front is told which reply');
  ok(onSamePage({ path: '/map', params: { court: 'c', lat: '35.80000', lng: '-78.7', name: 'Alder' } }, '/map?court=c&lat=35.8&lng=-78.7&name=Alder%20Park') !== null, 'the same court on the map, its numbers written another way');
  ok(onSamePage({ path: '/map', params: { court: 'c' } }, '/map') === null, 'the plain map is not the map on a court');

  /** The app's pages as a made-up stack, with the router doing what the real one does to it: a page asked for is in front a moment later, not at once. */
  function app({ over = [], facts = F, posts = undefined } = {}) {
    const did = [];
    const page = (href) => {
      const { path: p, params } = where.readHref(href);
      const parts = p.split('/').filter(Boolean);
      const found = PAGES.find((x) => x.length === parts.length && x.every((y, i) => y === parts[i]))
        ?? PAGES.find((x) => x.length === parts.length && x.every((y, i) => y === parts[i] || /^\[.+\]$/.test(y)));
      const ids = Object.fromEntries((found ?? []).flatMap((y, i) => { const name = /^\[(.+)\]$/.exec(y)?.[1]; return name ? [[name, decodeURIComponent(parts[i])]] : []; }));
      return { name: (found ?? parts).join('/'), params: { ...params, ...ids } };
    };
    const routes = [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'index' }, { name: 'discuss' }] } }, ...over.map(page)];
    const say = (what) => did.push(what);
    const coming = [];
    const open = (route) => coming.push(route);
    const router = {
      push: (href) => { say(`push ${href}`); open(page(href)); },
      setParams: (p) => { say(`move ${asJson(p)}`); Object.assign(routes[routes.length - 1].params, p); },
      navigate: (href) => say(`tab ${href}`),
      dismissTo: (href) => { say(`close to ${href}`); routes.length = 1; },
      canDismiss: () => routes.length > 1,
      canGoBack: () => routes.length > 1,
    };
    let asked = null;
    const court = { wait: null };
    const take = loader({
      react: { useCallback: (f) => f, useEffect: () => undefined },
      'react-native': { Platform: { OS: 'ios' } },
      'expo-router': { router },
      'expo-router/build/react-navigation/core/useNavigation': {},
      'expo-router/build/react-navigation/core/usePreventRemove': {},
      '@/lib/confirm': { confirm: (question) => { asked = question; say(`ask ${question.title}`); } },
      '@/theme/catchUp': { catchUpNow: () => undefined, noteOwnBack: () => undefined, setCatchUpNav: () => undefined },
      '@/lib/supabase': { isSupabaseConfigured: true },
      '@/data/remote': { remote: { fetchCourtSpot: () => new Promise((resolve) => { court.wait = resolve; }) } },
      '@/features/messages/chatInFront': { isChatInFront: (id) => { const top = routes[routes.length - 1]; return top.name === 'messages/[id]' && top.params.id === id; } },
      '@/features/navigation/openPost': { openPost: (post, id) => { say(`post ${post?.id ?? `${id} (not here)`}`); open({ name: 'posts/[userId]', params: { userId: post?.authorId ?? '?', post: id } }); } },
      '@/features/navigation/postInFront': { isPostInFront: (id) => posts?.includes(id) },
      '@/features/navigation/startTab': { goToStart: () => { say('Community'); routes.length = 1; } },
      '@/features/players/courtLink': { showCourtOnMap: (c) => { say(`map on ${c.name}`); open(page(where.toCourt(c))); } },
      '@/features/notifications/held': { held: () => facts },
      '@/features/notifications/lookFor': { leaveWord: (key, look) => say(`word for ${key}: ${look.said ?? ''}`), tellPage: (key, look) => say(`tell ${key}: ${look.said ?? ''}`) },
    });
    const { setRootNavigation, pageInFront } = take('src/lib/goBack');
    // The router's own outer holder, as in the running app.
    setRootNavigation({ isReady: () => true, getRootState: () => ({ index: 0, routes: [{ name: '__root', state: { index: routes.length - 1, routes } }] }) });
    const { goTo } = take('src/features/notifications/goTo');
    const heldBack = () => take('src/lib/oneTap').SECOND_TAP_TOUCHES.onStartShouldSetResponderCapture();
    return { heldBack, tap: (to, options) => { goTo(to, options); return did; }, did, front: () => pageInFront(), answer: () => asked?.onConfirm(), spot: (at) => court.wait?.(at), later: (ms) => { clock += ms; routes.push(...coming.splice(0)); } };
  }
  const is = (what, got, want) => ok(asJson(got) === asJson(want), `${what}: ${asJson(want)} (got ${asJson(got)})`);

  { const a = app(); a.tap('/user/sam'); a.tap('/user/sam'); is('two quick taps', a.did, ['push /user/sam']); a.later(2_000); a.tap('/user/sam'); is('the page already in front, tapped again later', a.did, ['push /user/sam']); a.later(2_000); a.tap('/user/mira'); is('then somebody else', a.did, ['push /user/sam', 'push /user/mira']); a.later(1); is('and that is the page in front', a.front(), { path: '/user/mira', params: {} }); }
  { const a = app(); a.later(2_000); a.tap('/post/p-mine'); is('your post: straight to it', a.did, ['post p-mine']); }
  { const a = app(); a.later(2_000); a.tap('/post/p-x'); is('a post not here: its page, which fetches it or says it is gone', a.did, ['post p-x (not here)']); }
  { const a = app({ over: ['/reel?start=p-other&of=me'], posts: ['p-mine'] }); a.later(2_000); a.tap('/post/p-mine'); is('the clip you are watching', a.did, []); a.later(2_000); a.tap('/post/p-sam'); is('another clip than the one you swiped to', a.did, ['post p-sam']); }
  { const a = app(); a.later(2_000); a.tap('/post/p-mine', { launch: true }); is('a tap that opened the app goes by the address alone', a.did, ['push /post/p-mine']); }
  { const a = app(); a.later(2_000); a.tap({ href: '/comments?kind=post&id=p-mine', look: { said: 'New one' } }, { launch: true }); is('a comment, by a tap that opened the app: its post first', a.did, ['push /post/p-mine']); a.later(500); aMomentLater(); is('then the comments over it', a.did, ['push /post/p-mine', 'word for /comments:post:p-mine: New one', 'push /comments?kind=post&id=p-mine']); }
  { const a = app(); a.later(2_000); a.tap('/session-tag?session=s-sam', { launch: true }); a.later(700); a.tap('/user/sam'); a.later(1); aMomentLater(); is('but not once another page is in front', a.did, ['push /your-sessions', 'push /user/sam']); }
  { const a = app(); a.later(2_000); a.tap('/comments?kind=post&id=p-mine&at=c-sam'); aMomentLater(); is('with the app open, the comments come up over the page you are on', a.did, ['push /comments?kind=post&id=p-mine&at=c-sam']); }
  { const a = app({ over: ['/messages/chat-sam'] }); a.later(2_000); a.tap('/messages/chat-sam'); is('a message in the chat you are in', a.did, []); a.later(2_000); a.tap('/messages/chat-hit'); is('a message in another chat', a.did, ['push /messages/chat-hit']); }
  { const a = app(); a.later(2_000); ok(!a.heldBack(), 'a touch is the page’s own'); a.tap('/comments?kind=post&id=p-mine'); a.later(250); ok(a.heldBack(), 'but not the second of two quick taps on what opened it'); a.later(400); ok(!a.heldBack(), 'and a moment later they are again'); a.later(2_000); a.tap('/comments?kind=post&id=p-mine'); ok(!a.heldBack(), 'nothing new opened: nothing is held back'); }
  { const a = app(); a.later(2_000); a.tap('/messages/chat-sam'); a.later(-3_600_000); ok(!a.heldBack(), 'the phone’s clock put back an hour: touches still land'); a.tap('/messages/chat-hit'); is('and a tap still opens', a.did, ['push /messages/chat-sam', 'push /messages/chat-hit']); }
  { const a = app({ over: ['/comments?kind=post&id=p-mine'] }); a.later(2_000); a.tap({ href: '/comments?kind=post&id=p-mine&at=c-sam' }); is('a comment on the post whose comments are open', a.did, ['move {"at":"c-sam"}']); a.later(2_000); a.tap({ href: '/comments?kind=post&id=p-mine', look: { said: 'New one' } }); is('and one that has not loaded', a.did, ['move {"at":"c-sam"}', 'tell /comments:post:p-mine: New one']); }
  { const a = app(); a.later(2_000); a.tap({ href: '/question/q-mine', look: { said: 'New one' } }); is('a reply that has not loaded', a.did, ['word for /question/q-mine: New one', 'push /question/q-mine']); }
  { const a = app({ over: ['/your-sessions'] }); a.later(2_000); a.tap('/your-sessions?session=s-1'); is('"Saved", on Your sessions', a.did, ['move {"session":"s-1"}']); }
  { const a = app({ over: ['/user/sam', '/settings'] }); a.later(2_000); a.tap('/'); is('the Feed, with pages open', a.did, ['close to /(tabs)']); }
  { const a = app(); a.later(2_000); a.tap('/'); is('the Feed, from a tab', a.did, ['tab /(tabs)']); }
  { const a = app({ over: ['/compose', '/user/sam'] }); a.later(2_000); a.tap('/'); is('the Feed, with a half-written post open', a.did, ['ask Discard changes?']); a.answer(); is('and only a yes closes it', a.did, ['ask Discard changes?', 'close to /(tabs)']); }
  { const a = app({ over: ['/compose'] }); a.later(2_000); a.tap('/discuss'); is('Find Players, with a half-written post open: the map, on top of it', a.did, ['push /map']); }
  { const a = app({ over: ['/compose'] }); a.later(2_000); a.tap('/user/sam'); is('a person, with a half-written post open: on top of it', a.did, ['push /user/sam']); }
  { const a = app({ over: ['/workouts'] }); a.later(2_000); a.tap('/discuss'); is('Find Players, with pages open', a.did, ['Community']); }
  { const a = app(); a.later(2_000); a.tap({ href: '/map', court: { id: 'court-near', name: 'Near' } }); is('a court is asked for first', a.did, []); a.later(1_000); a.tap({ href: '/map', court: { id: 'court-near', name: 'Near' } }); a.spot({ name: 'Near Park', lat: 1, lng: 2 }); await 0; await 0; await 0; is('then the map opens on it, once', a.did, ['map on Near Park']); }
  { const a = app({ facts: { ...F, followedCourts: [{ courtId: 'court-alder', name: 'Alder Park', lat: 35.8, lng: -78.7 }] } }); a.later(2_000); a.tap({ href: '/map', court: { id: 'court-alder' } }); is('a court you follow: at once', a.did, ['map on Alder Park']); }
  { const a = app(); a.later(2_000); a.tap({ href: '/map', court: { id: 'court-gone' } }); a.spot(null); await 0; await 0; await 0; is('a court nobody can find: the map', a.did, ['push /map']); }
  { const a = app(); a.later(2_000); a.tap({ href: '/map', court: { id: 'court-slow' } }); a.later(1_000); a.tap('/user/sam'); a.spot({ name: 'Slow', lat: 1, lng: 2 }); await 0; await 0; await 0; is('a court that answers after you have gone elsewhere', a.did, ['push /user/sam']); }
}

// ---------------------------------------------------------------- 8. a tap on a phone alert

section('A tap on a phone alert');
{
  const settle = async () => { for (let i = 0; i < 10; i++) await null; };
  /** The phone's own side of it: the tap that opened the app (if one did), and a way to tap others. */
  async function phone({ opening = null, kept = null } = {}) {
    const went = [];
    const store = new Map(kept ? [['courtside-last-push-tap', kept]] : []);
    let heard = () => undefined;
    const { listenForPushTaps } = loader({
      'react-native': { Platform: { OS: 'ios' } },
      '@react-native-async-storage/async-storage': { getItem: async (k) => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); } },
      'expo-notifications': {
        setNotificationHandler: () => undefined, clearLastNotificationResponse: () => undefined,
        getLastNotificationResponseAsync: async () => opening,
        addNotificationResponseReceivedListener: (hear) => { heard = hear; return { remove: () => undefined }; },
      },
      'expo-device': {}, 'expo-constants': {},
      '@/lib/supabase': {}, '@/lib/crashReporting': {}, '@/features/messages/incoming': {}, '@/features/push/channels': {},
      '@/features/activity/liveSession': {},
      '@/features/notifications/held': { held: () => F },
    })('src/features/push/push');
    listenForPushTaps((to, { launch }) => went.push(`${to.href}${launch ? ' (opened the app)' : ''}`));
    await settle();
    return { went, kept: () => store.get('courtside-last-push-tap'), tap: async (response) => { heard(response); await settle(); } };
  }
  const sent = (identifier, body, href, date = clock / 1000) => ({ notification: { date, request: { identifier, content: { title: 'CourtSide', body, data: href === undefined ? {} : { href } } } } });
  const is = (what, got, want) => ok(asJson(got) === asJson(want), `${what}: ${asJson(want)} (got ${asJson(got)})`);
  const comment = (date) => sent('n-1', 'Sam Ortiz commented on your post: Nice serve', '/post/p-mine', date);
  const atComment = '/comments?kind=post&id=p-mine&at=c-sam';

  { const p = await phone(); clock += 5_000; await p.tap(comment()); is('with the app open: the comment, at once', p.went, [atComment]); await p.tap(comment(clock / 1000 - 60)); is('a later alert of the same name', p.went, [atComment, atComment]); }
  { const p = await phone(); clock += 5_000; await p.tap(comment(clock)); is('an Android phone’s alert (its time in milliseconds)', p.went, [atComment]); }
  { const at = comment(); const p = await phone({ opening: at }); is('the tap that opened the app waits for its pages', p.went, []); await p.tap(at); aMomentLater(); is('then opens once, though the phone hands it over twice', p.went, [`${atComment} (opened the app)`]); is('and is kept as opened', p.kept(), `n-1@${at.notification.date}`); }
  { const at = comment(); const p = await phone({ opening: at, kept: `n-1@${at.notification.date}` }); aMomentLater(); is('the same tap handed over again after an update opens nothing', p.went, []); }
  { const p = await phone({ opening: sent('n-2', 'Sam and Mira are up for a hit today', '/map') }); aMomentLater(); is('Find Players is where the app opens by itself', p.went, []); }
  { const p = await phone(); clock += 5_000; await p.tap(sent('n-2', 'Sam and Mira are up for a hit today', '/map')); is('and is gone to with the app open', p.went, ['/discuss']); }
  { const p = await phone(); clock += 5_000; await p.tap(sent('n-3', 'Hello')); is('an alert with no address only opens the app', p.went, []); await p.tap(sent('courtside-streak-reminder', 'Log a session or post from today’s hit to keep it going.')); is('the streak reminder, from before it carried one', p.went, ['/log-session']); }
}

console.log(failures ? `\nWHERE CHECK FAILED: ${failures} of ${checks} checks` : `\nWhere check passed: ${checks} checks`);
process.exitCode = failures ? 1 : 0;
