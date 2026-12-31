import type { Court } from '@/features/players/courts';
import { plain, wordStartIndex } from '@/features/search/words';

/** OpenStreetMap leaves most public courts unnamed; the list calls those "Public courts". */
export const labelOf = (c: Court) => (c.name === 'Tennis courts' ? 'Public courts' : c.name);

/** The words typed for a court's name, without the marks between them: "A.E. Finley", "a. e. finley" and "a e finley" are all a, e, finley. Only marks typed: as they are. */
export function nameWords(typed: string): string[] {
  const words = plain(typed).split(/[^\p{L}\p{N}'-]+/u).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return words.length ? words : plain(typed).split(' ').filter(Boolean);
}

/**
 * How well a court's name answers what was typed, the way Search reads it:
 * every word typed must start a word of the name ("pu" finds Pullen Park,
 * not Campus); 0 when the name starts with the first word typed (a leading
 * "The" aside: "ra" is The Raleigh Raquet Club's start too, or Hawaii's mark:
 * "io" is ʻIolani School's), 1 when a later word of it does. Before those, a
 * name that starts with all of it in that order (-1), and first the one called
 * just that (EXACT): "lake park" typed in full never listed Lake Park among
 * the nearer Lake Something Parks (sweep Dec 30). Null when it does not match.
 */
export function score(name: string, words: string[]): number | null {
  const n = plain(name);
  const start = n.startsWith('the ') ? 4 : n.startsWith("'") ? 1 : 0;
  let rank = 1;
  for (const [i, w] of words.entries()) {
    const at = i === 0 && start && n.startsWith(w, start) ? start : wordStartIndex(n, w);
    if (at < 0) return null;
    if (i === 0 && (at === 0 || at === start)) rank = 0;
  }
  return rank ? rank : asTyped(n, words);
}

/** `score` of a court called exactly what was typed. */
export const EXACT = -2;
/** For a name (plain) that starts with the first word typed: EXACT, -1 when it starts with every word in that order, else 0. */
function asTyped(n: string, words: string[]): number {
  const bare = (w: string) => w.replace(/^'+/, '');
  const typed = words.map(bare);
  const all = nameWords(n).map(bare);
  const own = all[0] === 'the' && typed[0] !== 'the' ? all.slice(1) : all;
  const last = typed.length - 1;
  if (!typed.every((w, i) => (i < last ? own[i] === w : !!own[i]?.startsWith(w)))) return 0;
  return own.length === typed.length && own[last] === typed[last] ? EXACT : -1;
}

/**
 * An id the map gave a court (OpenStreetMap's "way123456"). Only these carry
 * players' notes and posts; a hit's place or a chat's court travels with one
 * only when it was picked from the courts list, and anything else in that
 * slot (a typed place, an old message) is not trusted as one.
 */
export const isMapCourtId = (id?: string | null): id is string => !!id && /^(node|way|relation)\d{1,15}$/.test(id);

/**
 * A name that reads as a public court: a park, a rec or community centre, a
 * school, a playground. Lists put these first, and only these are named by
 * the app on its own ("Post the first hit at …"): a court called "Hillcrest
 * Tennis Club" may be members-only. It lowers that risk; it does not remove
 * it (owner decision 6).
 */
const PUBLIC_WORDS = /\b(park|rec|recreation|community|center|centre|school|playground|public)\b/i;
export const looksPublic = (name: string) => PUBLIC_WORDS.test(name);
