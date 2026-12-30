#!/usr/bin/env node
/**
 * The kept formatters' check: proves that dates, times, numbers and the order of names come out the same, letter for
 * letter, with the iPhone app's kept formatters (src/lib/keptFormatters.native.ts) as without them.
 *
 *   node scripts/kept-words-check.mjs
 *
 * It runs the app's own file (turned into plain JavaScript in a temporary folder) over every way the app asks for a date,
 * a time or a number, in 28 languages and the default one, in eight time zones, across nine years with both clock
 * changes, then sorts names, and checks what it leaves to the engine (no options, a date that is not one) and what makes
 * it start again (another time zone, coming back to the front). It runs in Node, not in the iPhone app's own engine.
 * Exit code 0 is a pass, 1 a failure.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const own = {
  date: Date.prototype.toLocaleDateString, time: Date.prototype.toLocaleTimeString,
  number: Number.prototype.toLocaleString, order: String.prototype.localeCompare,
};
const made = { DateTimeFormat: 0, NumberFormat: 0, Collator: 0 };
for (const kind of Object.keys(made)) {
  const Real = Intl[kind];
  Intl[kind] = new Proxy(Real, { construct: (target, args) => { made[kind] += 1; return new target(...args); } });
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'courtside-words-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } });
const source = fs.readFileSync(path.join(ROOT, 'src/lib/keptFormatters.native.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
fs.writeFileSync(path.join(dir, 'phone.mjs'), 'export let told; export const AppState = { addEventListener: (_, fn) => { told = fn; } };');
fs.writeFileSync(path.join(dir, 'keptFormatters.mjs'), outputText.replace(/from 'react-native'/, "from './phone.mjs'"));
await import(pathToFileURL(path.join(dir, 'keptFormatters.mjs')).href);
const phone = await import(pathToFileURL(path.join(dir, 'phone.mjs')).href);

let checked = 0;
const wrong = [];
const same = (said, meant, what) => { checked += 1; if (said !== meant && wrong.length < 20) wrong.push(`${what}: "${said}" and not "${meant}"`); };

const LANGUAGES = [undefined, [], 'en-US', 'en-GB', 'en-AU', 'fr-FR', 'de-DE', 'es-ES', 'es-MX', 'it-IT', 'pt-BR', 'pt-PT', 'nl-NL', 'sv-SE', 'da-DK', 'pl-PL', 'cs-CZ',
  'hu-HU', 'ro-RO', 'el-GR', 'tr-TR', 'ru-RU', 'uk-UA', 'ar-AE', 'he-IL', 'hi-IN', 'th-TH', 'ja-JP', 'ko-KR', 'zh-CN'];
const ZONES = ['America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Paris', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Melbourne', 'UTC'];
/** Every way the app asks for a date (the pieces of its toLocaleDateString calls). */
const DATES = [
  { weekday: 'short' }, { weekday: 'long' }, { weekday: 'narrow' }, { month: 'short' }, { month: 'long' }, { month: 'short', day: 'numeric' }, { day: 'numeric', month: 'short' },
  { month: 'short', day: 'numeric', year: 'numeric' }, { month: 'long', day: 'numeric' }, { month: 'long', day: 'numeric', year: 'numeric' }, { month: 'long', year: 'numeric' },
  { month: 'short', year: 'numeric' }, { weekday: 'short', month: 'short', day: 'numeric' }, { weekday: 'long', month: 'short', day: 'numeric' }, { weekday: 'long', month: 'long', day: 'numeric' },
  { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, { month: 'short', day: 'numeric', timeZone: 'UTC' }, { weekday: 'short', hour: 'numeric' }, { hour: 'numeric' }, undefined,
];
const TIMES = [{ hour: 'numeric', minute: '2-digit' }, { hour: 'numeric' }, { hour: 'numeric', minute: '2-digit', second: '2-digit' }, { hour: 'numeric', hour12: false }, { weekday: 'short' }, undefined];
const NUMBERS = [undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 }, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, { maximumFractionDigits: 1 }];

const days = [];
for (let at = Date.UTC(2019, 0, 1, 3, 7); at < Date.UTC(2028, 0, 1); at += 11 * 86_400_000 + 5 * 3_600_000 + 13 * 60_000) days.push(new Date(at));
for (const at of [Date.UTC(2026, 2, 8, 9, 59), Date.UTC(2026, 2, 8, 10), Date.UTC(2026, 10, 1, 8, 59), Date.UTC(2026, 10, 1, 9), 0]) days.push(new Date(at));
for (const zone of ZONES) {
  process.env.TZ = zone;
  for (const language of LANGUAGES) {
    for (const options of DATES) for (const day of zone === ZONES[0] ? days : days.slice(-24)) same(day.toLocaleDateString(language, options), own.date.call(day, language, options), `${zone} ${language} ${JSON.stringify(options)}`);
    for (const options of TIMES) for (const day of zone === ZONES[0] ? days : days.slice(-24)) same(day.toLocaleTimeString(language, options), own.time.call(day, language, options), `${zone} ${language} ${JSON.stringify(options)}`);
  }
}
for (const language of LANGUAGES) for (const options of NUMBERS) for (const n of [0, -0, 1, 12, 999, 1000, 1234.5, 98765.432, 1e7, -4200, 0.05, NaN, Infinity]) same(n.toLocaleString(language, options), own.number.call(n, language, options), `${language} ${JSON.stringify(options)} ${n}`);
const nobody = new Date(NaN);
same(nobody.toLocaleDateString(undefined, DATES[0]), 'Invalid Date', 'a date that is not one');
same(nobody.toLocaleTimeString(undefined, TIMES[0]), 'Invalid Date', 'a time that is not one');

const NAMES = ['Zoë', 'zoe', 'Zoe', 'Ángel', 'angel', 'Andy', 'andy b', 'Åsa', 'Östen', 'Oscar', 'O’Neil', 'O\'Neil', 'de Vries', 'De Vries', 'Li Na', '李娜', 'Мария', 'Łukasz', 'Lukas', '10 Love', '2 Love', '🎾 Ace', '', ' Sam', 'Sam', 'Şevval', 'Çağla', 'İpek', 'Ivan', 'ñandu', 'nadal'];
for (const language of LANGUAGES) for (const a of NAMES) for (const b of NAMES) same(Math.sign(a.localeCompare(b, language)), Math.sign(own.order.call(a, b, language)), `${language} "${a}" and "${b}"`);

// Kept, and let go when they must be.
const count = (kind, run) => { const was = made[kind]; run(); return made[kind] - was; };
const today = new Date();
process.env.TZ = 'Europe/Paris';
const many = () => { for (let i = 0; i < 500; i += 1) today.toLocaleDateString('en-US', { weekday: 'long' }); };
many();
same(count('DateTimeFormat', many), 0, 'formatters made for 500 dates asked for again');
process.env.TZ = 'Asia/Tokyo';
same(count('DateTimeFormat', many), 1, 'formatters made after moving to another time zone');
phone.told('inactive'); phone.told('active');
same(count('DateTimeFormat', many), 0, 'formatters made after a glance at the notifications');
phone.told('inactive'); phone.told('background'); phone.told('active');
same(count('DateTimeFormat', many), 1, 'formatters made after coming back to the front');
same(count('Collator', () => [...NAMES, ...NAMES].sort((a, b) => a.localeCompare(b))), 1, 'comparers made to sort 62 names');

if (wrong.length) { console.error(`The kept formatters: wrong.\n  ${wrong.join('\n  ')}`); process.exit(1); }
console.log(`The kept formatters: ${checked.toLocaleString('en-US')} comparisons, every one the same letter for letter.`);
