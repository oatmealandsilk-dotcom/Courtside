import { plain } from '@/features/search/words';

/**
 * Forgiving name matching for the map's search (Dec 17, owner: "The search bar
 * function is really bad, there are no dropdown list, no options, and also no
 * autocorrect like apples"). The map's court names come from OpenStreetMap as
 * people typed them, often misspelled ("The Raleigh Raquet Club"), so "Raleigh
 * Racquet" must still find it, in any word order, mid-word, with a slip.
 *
 * Both sides are read the same way: lower case, no accents, "&" as "and",
 * punctuation gone, a leading-or-anywhere "the" dropped. Every word typed must
 * meet a word of the name: the same, its start, or a few letters off (one for
 * a word of 4 to 7 letters, two from 8; never the first letter). The last word, still being typed, may
 * also be the start of a name's word a letter off ("racq" for "Raquet").
 */

/** Words that say nothing about which place it is. */
const DROP = new Set(['the']);
/**
 * Words typed that say what every court is ("Pullen Park tennis courts"): a
 * name without them still matches when another word did.
 */
const SAYS_COURT = new Set(['tennis', 'court', 'courts']);

/**
 * Spellings that are the same word on a court's name: a phone's autocorrect
 * may well turn "raquet" into "racket", and names use either. A name's word
 * is matched as it is spelled and as this word.
 */
const SAME: Record<string, string> = {
  racket: 'racquet', rackets: 'racquet', raquet: 'racquet', racquets: 'racquet', raquette: 'racquet', centre: 'center',
  // A street's short forms, for a place typed by its address ("2500 howard rd").
  rd: 'road', st: 'street', ave: 'avenue', dr: 'drive', blvd: 'boulevard', ln: 'lane', ct: 'court', pkwy: 'parkway', hwy: 'highway',
};

/** "The Raleigh Raquet Club" → ["raleigh", "raquet", "club"]; "Swim & Racquet" → ["swim", "and", "racquet"]. */
export function fuzzyWords(text: string): string[] {
  return plain(text)
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((w) => w && !DROP.has(w));
}

/** Names read once each, so a few thousand courts cost nothing per letter typed: its words, then their other spellings. */
const prepared = new Map<string, string[]>();
function nameWords(name: string): string[] {
  let words = prepared.get(name);
  if (!words) {
    if (prepared.size > 20000) prepared.clear();
    const own = fuzzyWords(name);
    words = [...own, ...own.flatMap((w) => (SAME[w] && !own.includes(SAME[w]) ? [SAME[w]] : []))];
    prepared.set(name, words);
  }
  return words;
}

/** How many letters a typed word may be off: none under 4 letters, one to 7, two from 8. */
const slack = (length: number) => (length >= 8 ? 2 : length >= 4 ? 1 : 0);

/**
 * Letters apart (a swap of two neighbours is one), or `max + 1` once past
 * `max`: the rows stop as soon as nothing can come back under it.
 */
function lettersApart(a: string, b: string, max: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let before: number[] = [];
  let prev: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const row: number[] = [i];
    let least = i;
    for (let j = 1; j <= lb; j++) {
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 1);
      row[j] = v;
      if (v < least) least = v;
    }
    if (least > max) return max + 1;
    before = prev;
    prev = row;
  }
  return Math.min(prev[lb], max + 1);
}

/**
 * How a typed word meets one word of a name: 0 the same, 1 its start, 2 and
 * up a slip (2 + letters off); null not at all. `typing`: the last word, not
 * finished yet, so the start of a word a letter off counts too.
 */
function wordCost(typed: string, word: string, typing: boolean): number | null {
  if (typed === word) return 0;
  if (word.startsWith(typed)) return 1;
  const k = slack(typed.length);
  // A slip keeps the first letter (as people's slips nearly always do): "mark" never finds every Park.
  if (!k || typed[0] !== word[0]) return null;
  const whole = lettersApart(typed, word, k);
  if (whole <= k) return 2 + whole;
  if (!typing || word.length <= typed.length - k) return null;
  let best = k + 1;
  for (let n = Math.max(1, typed.length - k); n <= Math.min(word.length, typed.length + k); n++) {
    best = Math.min(best, lettersApart(typed, word.slice(0, n), k));
    if (best === 1) break;
  }
  return best <= k ? 2 + best : null;
}

/**
 * How well a name answers what was typed, or null when it does not.
 * `tier`: 0 the name starts with what was typed, 1 every word typed is a
 * word (or the start of one) of the name, 2 with a slip; `cost` orders a tier.
 */
export interface FuzzyHit { tier: 0 | 1 | 2; cost: number }

export function fuzzyMatch(typed: string, name: string): FuzzyHit | null {
  const words = fuzzyWords(typed);
  if (!words.length) return null;
  // The last word is still being typed unless a space follows it.
  const typing = !/\s$/.test(typed);
  const parts = nameWords(name);
  if (!parts.length) return null;
  let cost = 0;
  let slips = false;
  let met = 0;
  for (const [i, w] of words.entries()) {
    const last = typing && i === words.length - 1;
    let best: number | null = null;
    for (const p of parts) {
      const c = Math.min(wordCost(w, p, last) ?? Infinity, SAME[w] ? wordCost(SAME[w], p, last) ?? Infinity : Infinity);
      if (c !== Infinity && (best === null || c < best)) best = c;
      if (best === 0) break;
    }
    if (best === null) {
      if (SAYS_COURT.has(w)) continue;
      return null;
    }
    met += 1;
    cost += best;
    if (best >= 2) slips = true;
  }
  if (!met) return null;
  if (slips) return { tier: 2, cost };
  // In order from the name's first word ("rale" for Raleigh Raquet Club, "raleigh raq"), each the same or its start.
  const inOrder = words.every((w, i) => i < parts.length && (parts[i] === w || parts[i].startsWith(w)));
  return { tier: inOrder ? 0 : 1, cost };
}

/** Whether any of `texts` answers what was typed (a player's name, their town). */
export const fuzzyAny = (typed: string, texts: string[]) => texts.some((t) => !!t && fuzzyMatch(typed, t) !== null);

/** Words common to court names that would bring back too many courts to ask the database about on their own. */
const COMMON = new Set(['tennis', 'court', 'courts', 'park', 'parks', 'club', 'center', 'centre', 'recreation', 'rec', 'community', 'school', 'and', 'of', 'at']);

/**
 * What the court search asks our database for: the first three letters of
 * the first two telling words typed ("ral", "rac" for "Raleigh Racquet"), so a
 * slip further in still brings the court back, and each start is asked once
 * however many letters follow. Only common words typed ("park"): the first, whole.
 */
export function askStarts(typed: string): string[] {
  const words = fuzzyWords(typed).filter((w) => w.length >= 2);
  const telling = words.filter((w) => !COMMON.has(w));
  const pick = telling.length ? telling.map((w) => w.slice(0, 3)) : words.slice(0, 1);
  return [...new Set(pick)].slice(0, 2);
}
