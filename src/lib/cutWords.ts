/**
 * Cutting words to a length: for a line with room for so many, for what goes with a shared link, or for a limit the server
 * keeps. A plain slice could cut an emoji in two: "�" was shown, WhatsApp would not open for that post, and the save was
 * turned away (sweep Dec 29). These cut only between whole characters, as a person sees them: never inside an emoji, a flag,
 * a family joined into one, or a letter and its accent. (Written out: phones have no Intl.Segmenter.)
 */

/** What belongs to the character before it: an accent, an emoji's look or skin tone, the joiner, the letters inside a flag such as Scotland's. */
const BELONGS = /^[\p{M}\u200d\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]/u;
/** Half of a country's flag: two of these make one. */
const FLAG_HALF = /^[\u{1f1e6}-\u{1f1ff}]/u;
/** A space or an unseen joiner left at the end of a cut. */
const HANGING = /[\s\u200b-\u200d\u2060]+$/;

/** Whether a cut at `i` would fall inside one character. */
function inside(text: string, i: number): boolean {
  const before = text.charCodeAt(i - 1);
  const after = text.charCodeAt(i);
  if (before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff) return true;
  const next = text.slice(i, i + 2);
  if (before === 0x200d || BELONGS.test(next)) return true;
  if (!FLAG_HALF.test(next)) return false;
  let from = i;
  while (from >= 2 && FLAG_HALF.test(text.slice(from - 2, from))) from -= 2;
  return ((i - from) / 2) % 2 === 1;
}

/**
 * The start of some words, no longer than `max` (as .length counts). Words that fit come back untouched, so a box being
 * typed in never loses a space, or an emoji still being put together.
 */
export function cutWords(text: string, max: number): string {
  if (text.length <= max) return text;
  let end = Math.max(0, max);
  while (end > 0 && inside(text, end)) end -= 1;
  return text.slice(0, end);
}

/** The same, counted as the server counts letters: 🎾 is one, not two. */
export function cutLetters(text: string, max: number): string {
  let end = 0;
  for (let n = 0; n < max && end < text.length; n += 1) end += (text.codePointAt(end) ?? 0) > 0xffff ? 2 : 1;
  return cutWords(text, end);
}

/** Some words on one line, for show: past `max` letters, cut short with "…", nothing left hanging before it. */
export function shorten(text: string, max: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (cutLetters(line, max).length === line.length) return line;
  return `${cutLetters(line, max - 1).replace(HANGING, '')}…`;
}

/** The first whole character: a flag or a joined emoji is several to text[0]. */
export function firstCharacter(text: string): string {
  let end = text ? 1 : 0;
  while (end < text.length && inside(text, end)) end += 1;
  return text.slice(0, end);
}
