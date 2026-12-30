import type { ID } from '@/data/types';

/**
 * Words whose save failed after their box had gone (the page was left while they were on their way), kept while the app
 * runs until that box is opened again, as a comment's are (app/comments, `drafts`): a reply in a thread, a coach's review.
 * They were nowhere (sweep Dec 30). Only the words and a review's stars, never a photo or clip.
 *
 * One account's at a time: another one coming in, or a log out (the store's dropCopy), forgets them all.
 */
export interface KeptWords { text: string; stars?: number }

let whose: ID | null = null;
const kept = new Map<string, KeptWords>();
const of = (me: ID) => {
  if (whose !== me) { kept.clear(); whose = me; }
  return kept;
};

/** Kept for the box `where`, unless something is kept there already. */
export function keepWords(me: ID | null, where: string, words: KeptWords): void {
  if (me && words.text.trim() && !of(me).has(where)) kept.set(where, words);
}

/** What to put back in the box `where` as it opens. */
export const wordsFor = (me: ID | null, where: string): KeptWords | undefined => (me ? of(me).get(where) : undefined);

/** Sent again, or let go: nothing is kept for that box. */
export function dropWords(where: string): void {
  kept.delete(where);
}

/** Whether any wait: the app starting again by itself would lose them (restartWouldLose). */
export const keepsWords = (): boolean => kept.size > 0;

export function forgetKeptWords(): void {
  kept.clear();
  whose = null;
}
