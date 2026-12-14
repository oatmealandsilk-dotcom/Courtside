#!/usr/bin/env node
/**
 * The Tennis profile's calendar, tried on made-up days with a fixed clock:
 * which day is what, how many weeks a new player sees, which day the page
 * opens on, what is counted, and the words. It runs the app's own files
 * (src/features/players/month), not a copy of them.
 *
 *   node scripts/month-check.mjs
 *
 * Nothing random: the same run gives the same answer every time. Exit code 0
 * is a pass, 1 a failure.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

process.env.TZ = 'America/Los_Angeles';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- the app's own files, as plain JavaScript

// What the words reach for and this check has no use for: the colours, the database, the phone itself.
const STAND_IN = {
  '@/theme': { colors: {} },
  '@/lib/supabase': { isSupabaseConfigured: false, supabase: null },
  'react-native': { Platform: { OS: 'ios', select: (o) => o.default }, StyleSheet: { create: (o) => o } },
};
const loaded = new Map();
function load(file) {
  if (loaded.has(file)) return loaded.get(file).exports;
  const module = { exports: {} };
  loaded.set(file, module);
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
  const require = (name) => {
    if (STAND_IN[name]) return STAND_IN[name];
    const base = name.startsWith('@/') ? path.join(ROOT, 'src', name.slice(2)) : name.startsWith('.') ? path.resolve(path.dirname(file), name) : null;
    if (!base) return {}; // a package the words never use
    const found = [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find((f) => fs.existsSync(f));
    if (!found) throw new Error(`${name}, asked for by ${path.relative(ROOT, file)}, is not here`);
    return load(found);
  };
  new Function('require', 'exports', 'module', outputText)(require, module.exports, module);
  return module.exports;
}
const month = load(path.join(ROOT, 'src/features/players/month/month.ts'));
const words = load(path.join(ROOT, 'src/features/players/month/words.ts'));

// ---------------------------------------------------------------- made-up days, the same every run

const ME = 'me';
const TODAY = '2026-12-15'; // a Tuesday
const at = (day, hour = 18) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
let id = 0;
const ses = (day, kind, more = {}) => ({ id: `s${(id += 1)}`, userId: ME, day, minutes: 60, kind, createdAt: at(day), ...more });
const tag = (day, more = {}) => ({ id: `t${(id += 1)}`, sessionId: 'x', taggerId: 'sam', taggedId: ME, role: 'opponent', status: 'pending', createdAt: at(day), kind: 'match', day, minutes: 75, ...more });
const tracked = (day, more = {}) => ({ id: `a${(id += 1)}`, userId: ME, source: 'apple-health', sport: 'tennis', status: 'new', startedAt: at(day, 8), endedAt: at(day, 9), minutes: 60, createdAt: at(day, 9), ...more });
const things = (sessions, tags = [], waiting = []) => month.dayThings({ me: ME, sessions, tags, waiting });

let checks = 0;
const check = (name, fn) => {
  try { fn(); checks += 1; } catch (e) { console.error(`FAILED  ${name}\n        ${String(e.message).split('\n').join('\n        ')}`); process.exitCode = 1; }
};

check('a day is its later match, whatever order they come in', () => {
  const won = ses('2026-12-13', 'match', { won: true, createdAt: at('2026-12-13', 10) });
  const lost = ses('2026-12-13', 'match', { won: false, createdAt: at('2026-12-13', 17) });
  assert.equal(month.lookOf(things([won, lost]).get('2026-12-13')), 'lost');
  assert.equal(month.lookOf(things([lost, won]).get('2026-12-13')), 'lost');
});
check('a match says more than a practice, a practice more than the gym', () => {
  assert.equal(month.lookOf(things([ses('2026-12-13', 'practice', { createdAt: at('2026-12-13', 20) }), ses('2026-12-13', 'match', { won: true })]).get('2026-12-13')), 'won');
  assert.equal(month.lookOf(things([ses('2026-12-13', 'fitness'), ses('2026-12-13', 'drills')]).get('2026-12-13')), 'court');
  assert.equal(month.lookOf(things([ses('2026-12-13', 'fitness')]).get('2026-12-13')), 'gym');
});
check('a match stopped by rain is nobody’s win', () => {
  const s = ses('2026-12-13', 'match', { sets: [[6, 4], [2, 3]], ended: { how: 'stopped' } });
  assert.equal(month.lookOf(things([s]).get('2026-12-13')), 'court');
  assert.deepEqual(month.countDays(things([s]), ['2026-12-13']), { days: 1, won: 0, lost: 0, practices: 0, open: 1, gym: 0 });
});
check('something waiting marks the day and looks like nothing logged', () => {
  const d = things([], [tag('2026-12-12')], [tracked('2026-12-11')]);
  assert.equal(month.lookOf(d.get('2026-12-12')), undefined);
  assert.equal(month.waits(d.get('2026-12-12')) && month.waits(d.get('2026-12-11')), true);
});
check('somebody else’s session never lands on your days', () => assert.equal(things([{ ...ses('2026-12-13', 'match'), userId: 'sam' }]).size, 0));

check('four weeks, Monday to Sunday, this one last', () => {
  const weeks = month.lastWeeks(TODAY, 4);
  assert.deepEqual([weeks[0][0], weeks[3][0], weeks[3][6]], ['2026-11-23', '2026-12-14', '2026-12-20']);
  // Over the clock change of November 1 no day is skipped or said twice.
  const fall = month.lastWeeks('2026-11-04', 4).flat();
  assert.equal(new Set(fall).size, 28);
  assert.deepEqual([fall[0], fall[27]], ['2026-10-12', '2026-11-08']);
});
check('a new player sees the weeks since they joined, at least two', () => {
  assert.equal(month.weeksFor(TODAY, TODAY, undefined), 2);
  assert.equal(month.weeksFor(TODAY, '2026-12-13', undefined), 2);
  assert.equal(month.weeksFor(TODAY, '2026-12-02', undefined), 3);
  assert.equal(month.weeksFor(TODAY, '2026-03-01', undefined), 4);
  assert.equal(month.weeksFor(TODAY, undefined, undefined), 2);
  // Played before they joined, and put it in.
  assert.equal(month.weeksFor(TODAY, TODAY, '2026-12-01'), 3);
});
check('opens on the last day with something on it, or the one asked for', () => {
  const d = things([ses('2026-12-10', 'practice'), ses('2026-12-13', 'match', { won: true })]);
  const shown = month.lastWeeks(TODAY, 4).flat();
  assert.equal(month.openingDay({ things: d, shown, today: TODAY }), '2026-12-13');
  assert.equal(month.openingDay({ things: d, shown, today: TODAY, asked: '2026-12-10' }), '2026-12-10');
  assert.equal(month.openingDay({ things: d, shown, today: TODAY, asked: '2026-12-17' }), '2026-12-13', 'a day still to come');
  assert.equal(month.openingDay({ things: d, shown, today: TODAY, asked: '2025-01-01' }), '2026-12-13', 'a day not on the page');
  assert.equal(month.openingDay({ things: things([]), shown, today: TODAY }), null);
});

check('logged east of here, where it was already tomorrow: a day like any other, counted and opened on', () => {
  const d = things([ses('2026-12-13', 'practice'), ses('2026-12-16', 'practice')]);
  const shown = month.lastWeeks(TODAY, 4).flat();
  assert.equal(month.openingDay({ things: d, shown, today: TODAY }), '2026-12-16');
  assert.equal(month.countDays(d, shown).days, 2);
});

check('months: newest first, this one stopping with this week, empty ones left out', () => {
  const d = things([ses('2026-12-13', 'match', { won: true }), ses('2026-09-05', 'practice'), ses('2026-12-01', 'practice')]);
  const m = month.monthsBack(d, TODAY);
  assert.deepEqual(m.map((x) => x.key), ['2026-12', '2026-11', '2026-09']);
  assert.equal(m[0].days.at(-1), '2026-12-20');
  assert.deepEqual(m[0].weeks[0], [null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  assert.equal(m[0].counts.days, 2);
});
check('months never count one the phone holds only part of', () => {
  const m = month.monthsBack(things([ses('2025-11-12', 'practice'), ses('2026-12-13', 'practice')]), TODAY);
  assert.equal(m.at(-1).key >= '2025-12', true);
});
check('years of sessions stay quick', () => {
  const many = Array.from({ length: 1000 }, (_, i) => ses(month.addDays(TODAY, -Math.floor(i / 2.6)), i % 3 ? 'practice' : 'match', i % 3 ? {} : { won: i % 2 === 0 }));
  const began = performance.now();
  const m = month.monthsBack(things(many), TODAY);
  assert.equal(m.length, 13);
  assert.equal(performance.now() - began < 400, true);
});

check('titles never say zero', () => {
  const none = month.countDays(things([]), []);
  assert.equal(words.daysTitle(none), 'Your days on court');
  assert.deepEqual(words.keyParts(none, 2, undefined, TODAY), [{ text: 'The days you play fill in here.' }]);
  assert.deepEqual(words.keyParts(none, 4, '2026-10-02', TODAY), [{ text: 'You last played October 2' }]);
  const one = month.countDays(things([ses('2026-12-13', 'practice')]), ['2026-12-13']);
  assert.equal(words.daysTitle(one), '1 day on court');
  assert.deepEqual(words.keyParts(one, 2, '2026-12-13', TODAY).map((p) => p.text), ['The days you play fill in here.']);
  assert.deepEqual(words.keyParts(one, 4, '2026-12-13', TODAY).map((p) => p.text), ['Last four weeks', '1 practice']);
});
check('matches without a result are never called practices', () => {
  const open = (day) => ses(day, 'match');
  assert.deepEqual(words.countParts(month.countDays(things([open('2026-12-13'), open('2026-12-12')]), ['2026-12-12', '2026-12-13'])).map((p) => p.text), ['2 matches']);
  assert.deepEqual(words.countParts(month.countDays(things([open('2026-12-13'), ses('2026-12-12', 'match', { won: true })]), ['2026-12-12', '2026-12-13'])).map((p) => p.text), ['1 won']);
});
check('a session says you first', () => {
  const t = (s, vs = [], w = []) => words.sessionTitle(s, { vs, with: w });
  assert.equal(t({ kind: 'match', won: true }, ['Mira']), 'You beat Mira');
  assert.equal(t({ kind: 'match', won: false }, ['June', 'Sam'], ['Dev']), 'You and Dev lost to June and Sam');
  assert.equal(t({ kind: 'match', won: true }), 'You won');
  assert.equal(t({ kind: 'match', ended: { how: 'stopped' } }, ['Priya']), 'You played Priya');
  assert.equal(t({ kind: 'match' }), 'Match');
  assert.equal(t({ kind: 'practice' }, [], ['Mira', 'Dev']), 'Practice with Mira and Dev');
  assert.equal(t({ kind: 'fitness', workout: 'run' }), 'Run');
});
check('scores say how a match ended early', () => {
  assert.equal(words.sessionScore({ kind: 'match', sets: [[7, 6, 5], [3, 6], [10, 7]] }), '7–6(5) 3–6 (10–7)');
  assert.equal(words.sessionScore({ kind: 'match', sets: [[6, 3], [3, 1]], ended: { how: 'retired', side: 1 } }), '6–3 3–1 ret.');
  assert.equal(words.sessionScore({ kind: 'match', sets: [[6, 4], [2, 3]], ended: { how: 'stopped' } }), '6–4 2–3, unfinished');
  assert.equal(words.sessionScore({ kind: 'practice' }), '');
});
check('rows: yesterday’s recovery is fine, last week’s is not said', () => {
  const now = new Date(`${TODAY}T09:00:00`);
  const whoop = [{ provider: 'whoop', label: 'WHOOP', category: 'wearable', connected: true, provides: [] }];
  assert.equal(words.healthValue({ date: '2026-12-14', recovery: 58, sleepHours: 6.1 }, whoop, now), '58% recovery');
  assert.equal(words.healthValue({ date: '2026-12-07', recovery: 58, sleepHours: 6.1 }, whoop, now), 'WHOOP');
  assert.equal(words.healthValue({ date: '2026-12-15', recovery: 0, sleepHours: 6.1 }, whoop, now), '6h 6m of sleep');
  assert.equal(words.healthValue(undefined, [], now), 'Connect a tracker');
  assert.deepEqual(words.tournamentValue({ name: 'LA Metro Open', startsAt: at('2027-01-09') }, now), { text: 'LA Metro Open, in 25 days', short: 'In 25 days' });
  assert.equal(words.goalsValue([{ done: true }, { done: false }]), '1 in progress');
  assert.equal(words.goalsValue([]), 'Set one');
  assert.equal(words.gearValue({ strings: ' RPM Blast ' }), 'RPM Blast');
});
check('a name is measured a touch over: LA Metro Open fits beside its row at 375 points, not at 340', () => {
  const room = (width) => width - 32 - 12 - 16 - words.roughWidth('Next tournament', 16);
  const said = words.roughWidth('LA Metro Open, in 26 days', 15);
  assert.equal(said >= 181.6 && said <= room(375), true, `${said} in ${room(375)}`);
  assert.equal(said > room(340), true);
});
check('what waits from before the weeks shown is said, by name when it is one thing', () => {
  const from = month.lastWeeks(TODAY, 4)[0][0];
  const say = (d) => words.olderWords(month.waitingBefore(d, from), TODAY, () => 'Sam');
  assert.equal(say(things([ses('2026-11-04', 'match')], [tag('2026-12-12')])), null);
  assert.deepEqual(say(things([], [tag('2026-11-04')])), { name: 'Sam tagged you', value: 'November 4' });
  assert.deepEqual(say(things([], [], [tracked('2026-11-04')])), { name: 'Tennis to log', value: 'November 4' });
  assert.deepEqual(say(things([], [tag('2026-11-04')], [tracked('2026-10-04')])), { name: 'To do', value: '2 from earlier' });
});
check('a day said aloud', () => {
  const d = things([ses('2026-12-12', 'practice')], [tag('2026-12-12')]);
  assert.equal(words.daySpoken({ day: '2026-12-12', today: TODAY, things: d.get('2026-12-12'), photo: false, titles: ['Practice'] }), 'Saturday, December 12. Practice. A tag to answer');
  assert.equal(words.daySpoken({ day: TODAY, today: TODAY, things: undefined, photo: false, titles: [] }), 'Today, Tuesday, December 15. Nothing logged');
});

if (process.exitCode) console.error('\nThe Tennis profile’s calendar check failed.');
else console.log(`The Tennis profile’s calendar: ${checks} checks passed.`);
