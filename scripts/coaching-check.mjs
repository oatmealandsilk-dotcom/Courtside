#!/usr/bin/env node
/**
 * The Coaching tab check: proves, with made-up coaches and questions and a fixed clock, that the tab puts the right
 * question first and says the right words under it.
 *
 *   node scripts/coaching-check.mjs
 *
 * It runs the app's own deciding part (src/features/coaching/coachesFirst: model and words, turned into plain
 * JavaScript in a temporary folder) and checks:
 *   1. a coach's answer you have not opened comes first, then yours still waiting, then other players' answered ones;
 *   2. opened, it stops saying "answered you"; two weeks old, it is no longer new; a later answer makes it new again;
 *   3. yours never push every answer off the tab, and the tab never holds more than four;
 *   4. nothing taken down, hidden by your Hidden words or private to someone else is ever quoted;
 *   5. a coach nobody has rated says "New" and shows no number; what a coach answered you is only ever public;
 *   6. an answer cut to its lines ends on a whole word, leaves room for "more", and is not cut when it fits;
 *   7. a clip has a picture only when its name says one was saved.
 * Exit code 0 is a pass, 1 a failure.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'courtside-coaching-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } });

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const save = (source, to) => {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  fs.writeFileSync(path.join(dir, to), outputText
    .replace(/from '@\/features\/coaching\/bookings'/, "from './bookings.mjs'")
    .replace(/from '@\/features\/hiddenWords\/hiddenWords'/, "from './hiddenWords.mjs'")
    .replace(/from '@\/lib\/clipStill'/, "from './clipStill.mjs'")
    .replace(/from '@\/lib\/cutWords'/, "from './cutWords.mjs'")
    .replace(/from '\.\/words'/, "from './words.mjs'"));
};
// Two small functions out of files that also hold hooks: their own text, nothing copied by hand.
const only = (file, ...names) => {
  const source = read(file);
  return names.map((name) => {
    const start = source.indexOf(`export function ${name}(`);
    assert.ok(start >= 0, `${name} is in ${file}`);
    return source.slice(start, source.indexOf('\n}', start) + 2);
  }).join('\n');
};
save(only('src/features/coaching/bookings.ts', 'turnaround'), 'bookings.mjs');
save(only('src/features/hiddenWords/hiddenWords.ts', 'shownInList', 'hiddenCoachRepliesOn'), 'hiddenWords.mjs');
save(read('src/lib/clipStill.ts'), 'clipStill.mjs');
save(read('src/lib/cutWords.ts'), 'cutWords.mjs');
save(read('src/features/coaching/coachesFirst/words.ts'), 'words.mjs');
save(read('src/features/coaching/coachesFirst/model.ts'), 'model.mjs');
const model = await import(pathToFileURL(path.join(dir, 'model.mjs')).href);
const words = await import(pathToFileURL(path.join(dir, 'words.mjs')).href);
const stills = await import(pathToFileURL(path.join(dir, 'clipStill.mjs')).href);

// ---------------------------------------------------------------- made-up rows

const NOW = Date.parse('2026-12-14T12:00:00Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (ago) => new Date(NOW - ago).toISOString();
const ME = 'me';
const person = (id, name) => [id, { id, name, avatarSeed: `seed-${id}`, bio: '', location: '' }];
const users = new Map([person(ME, 'Robert Chen'), person('tomas', 'Tomás Herrera'), person('mira', 'Mira Okafor'), person('dev', 'Dev Sharma'), person('ella', 'Ella Novak')]);
const ask = (id, authorId, ago, replyIds = [], extra = {}) => ({ id, authorId, title: `About ${id}`, body: '', specialty: 'serve', createdAt: at(ago), replyIds, resolved: false, ...extra });
const say = (id, questionId, coachUserId, ago, body = `Words of ${id}.`, extra = {}) => ({ id, questionId, coachUserId, body, createdAt: at(ago), helpfulBy: [], ...extra });
const when = (iso) => `${Math.round((NOW - Date.parse(iso)) / HOUR)}h`;
const lists = (questions, replies, extra = {}) => ({ questions, replies, users, me: ME, opened: {}, when, now: NOW, bookings: [], ...extra });
const keys = (rows) => rows.map((r) => r.key.slice(2));

let checks = 0;
const check = (name, run) => { run(); checks += 1; console.log(`  ok  ${name}`); };
console.log('The Coaching tab');

check('yours first: answered and unopened, then waiting, then other players’ answered', () => {
  const questions = [ask('theirs', 'dev', HOUR, ['r1']), ask('waits', ME, 2 * HOUR), ask('back', ME, 4 * DAY, ['r2']), ask('unanswered', 'ella', 60_000)];
  const replies = [say('r1', 'theirs', 'mira', HOUR / 2), say('r2', 'back', 'tomas', 2 * HOUR)];
  const rows = model.tabQuestions(lists(questions, replies));
  assert.deepEqual(keys(rows), ['back', 'waits', 'theirs', 'unanswered']);
  assert.equal(rows[0].lead, 'Tomás answered you');
  assert.equal(rows[0].ago, '2h');
  assert.equal(rows[0].state, 'new');
  assert.equal(`${rows[1].lead} ${rows[1].words}`, 'You Waiting for a coach');
  assert.equal(rows[2].lead, 'Mira');
  assert.equal(rows[3].words, 'Waiting for a coach');
  assert.deepEqual(keys(model.allQuestions(lists(questions, replies))), ['back', 'waits', 'theirs', 'unanswered']);
});

check('opened: no longer "answered you", and new again with a later answer', () => {
  const questions = [ask('back', ME, 4 * DAY, ['r1'])];
  const first = [say('r1', 'back', 'tomas', 5 * HOUR)];
  const opened = { back: NOW - 4 * HOUR };
  assert.equal(model.tabQuestions(lists(questions, first, { opened }))[0].lead, 'Tomás');
  assert.equal(model.tabQuestions(lists(questions, [...first, say('r3', 'back', 'mira', HOUR)], { opened }))[0].lead, 'Mira answered you');
  // Not known yet what was opened: nothing is called new.
  assert.equal(model.tabQuestions(lists(questions, first, { opened: null }))[0].state, 'said');
  // Two weeks and a bit later.
  assert.equal(model.tabQuestions(lists([ask('back', ME, 20 * DAY, ['r1'])], [say('r1', 'back', 'tomas', 15 * DAY)]))[0].state, 'said');
});

check('opened just now: the dot goes, the place stays', () => {
  const questions = [ask('back', ME, 4 * DAY, ['r1']), ask('waits', ME, 2 * HOUR)];
  const opened = { opened: { back: NOW }, held: new Set(['back']) };
  const rows = model.tabQuestions(lists(questions, [say('r1', 'back', 'tomas', HOUR)], opened));
  assert.deepEqual(keys(rows), ['back', 'waits']);
  assert.equal(rows[0].state, 'said');
  assert.deepEqual(keys(model.tabQuestions(lists(questions, [say('r1', 'back', 'tomas', HOUR)], { opened: opened.opened }))), ['waits', 'back']);
});

check('someone with years of questions: four rows, and one of them is another player’s answer', () => {
  const questions = [...Array.from({ length: 40 }, (_, i) => ask(`mine${i}`, ME, (i + 1) * HOUR)), ask('theirs', 'dev', 300 * DAY, ['r1'])];
  const rows = model.tabQuestions(lists(questions, [say('r1', 'theirs', 'mira', 299 * DAY)]));
  assert.deepEqual(keys(rows), ['mine0', 'mine1', 'mine2', 'theirs']);
  assert.equal(model.allQuestions(lists(questions, [])).length, 41);
});

check('yours that is answered and opened leaves the tab after a week, while there is something else to read', () => {
  const questions = [ask('old', ME, 30 * DAY, ['r1']), ...['a', 'b', 'c', 'd'].map((id, i) => ask(id, 'dev', (i + 1) * DAY, [`r-${id}`]))];
  const replies = [say('r1', 'old', 'tomas', 20 * DAY), ...['a', 'b', 'c', 'd'].map((id) => say(`r-${id}`, id, 'mira', HOUR))];
  assert.deepEqual(keys(model.tabQuestions(lists(questions, replies))), ['a', 'b', 'c', 'd']);
  assert.deepEqual(keys(model.tabQuestions(lists(questions.slice(0, 2), replies))), ['a', 'old']);
});

check('never quoted: an answer taken down, or one your Hidden words hid', () => {
  const questions = [ask('q', ME, DAY, ['r1', 'r2'])];
  const replies = [say('r1', 'q', 'tomas', HOUR, 'Taken down.', { removed: { at: at(0) } }), say('r2', 'q', 'mira', HOUR, 'Hidden.', { hiddenByWords: true })];
  const [row] = model.tabQuestions(lists(questions, replies));
  assert.equal(row.lead, 'A coach replied');
  assert.equal(row.words, '');
  assert.equal(row.quote, false);
  assert.equal(model.tabQuestions(lists([ask('gone', 'dev', DAY, [], { removed: { at: at(0) } })], [])).length, 0);
});

check('an answer you cannot read (its coach blocked, reported or taken down): as the question’s own page says it', () => {
  const said = (question, replies = []) => { const [r] = model.tabQuestions(lists([question], replies)); return `${r.state}: ${r.lead} ${r.words}`.trim(); };
  assert.equal(said(ask('q', ME, DAY, ['r1'])), 'waiting: You Waiting for a coach');
  assert.equal(said(ask('q', 'dev', DAY, ['r1'])), 'waiting: Dev Waiting for a coach');
  assert.equal(said(ask('q', ME, DAY, ['r1']), [say('r1', 'q', 'tomas', HOUR, 'Gone.', { removed: { at: at(0) } })]), 'waiting: You Waiting for a coach');
  // Marked answered, and that answer is gone since: it waits again. One your Hidden words hid is still there to read.
  assert.equal(said(ask('q', ME, DAY, ['r1'], { resolved: true })), 'waiting: You Waiting for a coach');
  assert.equal(said(ask('q', ME, DAY, ['r1'], { resolved: true }), [say('r1', 'q', 'tomas', HOUR, 'Hidden.', { hiddenByWords: true })]), 'said: Answered');
});

check('a private booking waits with yours and never shows what was said in it', () => {
  const request = { id: 'b1', coachId: 'co', userId: ME, serviceId: 's', question: 'Look at my toss', status: 'submitted', createdAt: at(3 * HOUR), response: 'Private words' };
  const item = model.bookingItem(request, { coach: users.get('mira'), status: 'With the coach', when });
  assert.equal(`${item.lead} ${item.words}`, 'Mira Private · With the coach · 3h');
  const rows = model.tabQuestions(lists([ask('back', ME, DAY, ['r1']), ask('theirs', 'dev', DAY, ['r2'])], [say('r1', 'back', 'tomas', HOUR), say('r2', 'theirs', 'mira', HOUR)], { bookings: [{ item, at: request.createdAt, waiting: true }] }));
  assert.deepEqual(keys(rows), ['back', 'b1', 'theirs']);
});

check('someone who left: "A coach", "A player"', () => {
  const rows = model.allQuestions(lists([ask('q1', 'gone', HOUR, ['r1']), ask('q2', 'gone', HOUR)], [say('r1', 'q1', 'nobody', HOUR)]));
  assert.deepEqual(rows.map((r) => r.lead), ['A coach', 'A player']);
});

check('the last line: apply, or where your application stands', () => {
  assert.equal(model.applyWords([], ME).link, 'Apply to get listed');
  assert.equal(model.applyWords([{ userId: ME, status: 'rejected', createdAt: at(9 * DAY) }, { userId: ME, status: 'in-review', createdAt: at(DAY) }, { userId: 'dev', status: 'approved', createdAt: at(0) }], ME).link, 'In review');
});

const coach = (extra = {}) => ({ id: 'co', userId: 'tomas', headline: 'Serves for tall players', credentials: ['PTR Professional'], specialties: ['serve'], yearsCoaching: 12, ratingAvg: 4.94, ratingCount: 213, services: [], verified: true, responseTimeHours: 12, ...extra });
check('a coach’s numbers: only the ones there are', () => {
  assert.deepEqual(model.coachFacts(coach()), [{ label: 'Rating', figure: '4.9' }, { label: 'Reviews', figure: '213' }, { label: 'Replies in about', figure: '12', unit: 'hours' }]);
  assert.deepEqual(model.coachFacts(coach({ ratingCount: 0, ratingAvg: 0, responseTimeHours: 0 })), [{ label: 'Rating', figure: 'New' }]);
  assert.deepEqual(model.coachFacts(coach({ responseTimeHours: 24 })).at(-1), { label: 'Replies in about', figure: '1', unit: 'day' });
});

check('a coach’s own words, and the rest of what they wrote, said once', () => {
  const me = { bio: 'PTR Professional. Twenty years on clay.' };
  assert.equal(model.ownWords(coach(), me), me.bio);
  assert.deepEqual(model.background(coach(), me), ['Serves for tall players']);
  assert.deepEqual(model.background(coach(), { bio: '' }), ['PTR Professional', '12 years coaching']);
});

check('what a coach answered you: the last public one, never on someone else’s question', () => {
  const questions = [ask('a', ME, 9 * DAY, ['r1']), ask('b', ME, 8 * DAY, ['r2']), ask('c', 'dev', DAY, ['r3'])];
  const replies = [say('r1', 'a', 'tomas', 7 * DAY), say('r2', 'b', 'tomas', 5 * DAY), say('r3', 'c', 'tomas', HOUR)];
  const got = model.answeredYou('tomas', { questions, replies, me: ME, opened: {}, now: NOW });
  assert.equal(got.question.id, 'b');
  assert.equal(got.fresh, true);
  assert.equal(model.answeredYou('mira', { questions, replies, me: ME, opened: {}, now: NOW }), null);
  assert.equal(model.answeredYou('tomas', { questions, replies, me: null, opened: {}, now: NOW }), null);
});

check('one word for a face, and what they teach in a line', () => {
  assert.equal(words.oneWord(['juniors', 'forehand', 'mental']), 'Forehand');
  assert.equal(words.oneWord(['juniors']), 'Juniors');
  assert.equal(words.oneWord(['mental']), 'Mental');
  assert.equal(words.oneWord([]), '');
  assert.equal(words.teachesLine(['serve', 'mental']), 'Teaches serve, the mental game');
  assert.equal(words.firstOf('  Tomás  Herrera ', 'x'), 'Tomás');
});

const LONG = 'Neither, usually. The motion does not change under pressure, the rhythm does. Players shorten the toss and rush the trophy position by about a tenth of a second, which kills the leg drive.';
check('cut to its lines: whole words, room for "more", whole when it fits', () => {
  for (let width = 150; width <= 700; width += 7) {
    for (const lines of [1, 2, 3]) {
      const { text, cut } = words.cutToLines(LONG, { width, size: 14, lines });
      if (!cut) { assert.equal(text, LONG); continue; }
      assert.ok(LONG.startsWith(text), 'its own words');
      assert.match(LONG.slice(text.length), /^[\s,;:.–—-]/, 'ends on a whole word');
      assert.ok(words.widthOf(`${text}${words.MORE}`, 14) <= width * lines, 'fits with "more"');
    }
  }
  assert.deepEqual(words.cutToLines('Yes.', { width: 100, size: 14, lines: 2 }), { text: 'Yes.', cut: false });
  // A name in front takes its share; a link longer than a line, and letters the table does not know, never loop or throw.
  assert.ok(words.cutToLines(LONG, { width: 300, size: 14, lines: 2, lead: 80 }).text.length < words.cutToLines(LONG, { width: 300, size: 14, lines: 2 }).text.length);
  assert.equal(words.cutToLines(`https://example.com/${'a'.repeat(400)}`, { width: 300, size: 14, lines: 2 }).cut, true);
  const japanese = words.cutToLines('私のバックハンドはいつもネットにかかります。'.repeat(9), { width: 300, size: 14, lines: 2 });
  assert.ok(japanese.cut && japanese.text.length > 10);
  assert.equal(words.cutToLines('', { width: 300, size: 14, lines: 2 }).cut, false);
});

check('a clip’s picture: only when its name says so', () => {
  const folder = 'https://x.supabase.co/storage/v1/object/public/media/u1/mux1abc2-k3j9qz';
  assert.equal(stills.stillOf(`${folder}${stills.stillMark(41.3)}.mp4`), `${folder}-still41.jpg`);
  assert.equal(stills.clipLength(`${folder}-still41.mp4`), '0:41');
  assert.equal(stills.clipLength(`${folder}-still125.quicktime`), '2:05');
  assert.equal(stills.clipLength(`${folder}-still0.mp4`), undefined);
  assert.equal(stills.stillOf(`${folder}.mp4`), undefined);
  assert.equal(stills.stillOf('file:///var/mobile/IMG_1-still3.MOV'), undefined);
  assert.equal(stills.stillOf(undefined), undefined);
});

console.log(`All ${checks} checks pass.`);
