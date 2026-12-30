/**
 * How every search box in the app reads what was typed, in one place so
 * they all agree: case, accents and extra spaces never matter, and a word
 * typed matches from the start of a word ("pu" finds Pullen Park, not
 * Campus). Search, Add location and the court pickers all use these.
 */

/** Every apostrophe as the straight one: an iPhone's keyboard types O’Brien, a computer's O'Brien, and Hawaii's own mark is ʻIolani's (U+02BB). As long as before, letter for letter. */
export const straight = (s: string) => s.replace(/[\u2018\u2019\u02BB\u02BC\u0060\u00B4]/g, "'");

/** Letters of their own, not a plain letter with an accent on it, so taking the accents off leaves them: how each is typed without. */
const OWN_LETTERS: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ð: 'd', þ: 'th', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' };
/** Lower case and no accents, every letter a plain one: "Łukasz Sørensen" is "lukasz sorensen", as people type it. */
export const unaccented = (s: string) => (typeof s.normalize === 'function' ? s.normalize('NFD') : s).replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[łøđðþßæœı]/g, (letter) => OWN_LETTERS[letter]);

/** Lower case, no accents, one kind of apostrophe, single spaces: "Pullen  Park" and "pullen park" are the same search. */
export const plain = (s: string) => unaccented(straight(s)).replace(/\s+/g, ' ').trim();

/** What is typed in a box that finds people or chats, ready to look for: plain, and "@mira" as the handle, which is kept without its "@". */
export const sought = (typed: string) => plain(typed.trim().replace(/^@/, ''));
/** Whether these words hold what was typed (`wanted`: from `sought`), however either spells its accents and apostrophes. */
export const holds = (words: string, wanted: string) => !wanted || plain(words).includes(wanted);

/** Whether position `i` of `text` begins a word: the start, or after a space or a mark. */
export const atWordStart = (text: string, i: number) => i === 0 || !/[\p{L}\p{N}]/u.test(text[i - 1]);

/** Where `needle` first starts a word in `hay` (both plain), or -1. */
export function wordStartIndex(hay: string, needle: string): number {
  if (!needle) return -1;
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) if (atWordStart(hay, i)) return i;
  return -1;
}

/** Whether `needle` starts a word somewhere in `hay` (both plain): "serve" in "kick serve", not in "observe". */
export const startsWord = (hay: string, needle: string): boolean => wordStartIndex(hay, needle) >= 0;
