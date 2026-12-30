import { useEffect } from 'react';

import { remote } from '@/data/remote';

/*
 * Words CourtSide refuses (migration 117) are asked about before a post, a
 * thread, a review or a profile is sent, so what you wrote can stay and be
 * changed. Asked only on the tap, the page stood still for a whole trip to
 * the server and back before anything happened. So the question goes out as
 * you pause in your typing, and its answer is nearly always here by the tap.
 *
 * An answer counts only for exactly the words it was given for, and only for
 * the account that asked. One that never came is not kept: the tap asks again.
 * The server still checks every word as it is saved, whatever was said here.
 */

/** The last few answers, or the questions still out. */
const answers = new Map<string, Promise<boolean>>();
const KEPT = 8;

const said = (texts: string[]) => texts.map((t) => t.trim()).filter(Boolean);

/** Whether these words would be refused: the answer already asked for, or asked now. */
export function askWords(me: string, texts: string[]): Promise<boolean> {
  const words = said(texts);
  if (!words.length) return Promise.resolve(false);
  const key = JSON.stringify([me, words]);
  const had = answers.get(key);
  if (had) return had;
  const answer = remote.wordsRefused(words).catch(() => null).then((refused) => {
    if (refused === null) answers.delete(key);
    return refused === true;
  });
  answers.set(key, answer);
  if (answers.size > KEPT) answers.delete(answers.keys().next().value!);
  return answer;
}

/** How long you have stopped typing before the question goes out. */
const REST_MS = 700;

/**
 * Asks ahead, with the app's own `actions.wordsRefused`: call it where the page's button will ask, with the same
 * words. `on`: false while there is nothing to send (an edit with nothing changed yet).
 */
export function useWordsAhead(ask: (texts: string[]) => Promise<boolean>, texts: string[], on = true) {
  const words = on ? JSON.stringify(said(texts)) : '[]';
  useEffect(() => {
    if (words === '[]') return undefined;
    const rest = setTimeout(() => { void ask(JSON.parse(words) as string[]); }, REST_MS);
    return () => clearTimeout(rest);
  }, [ask, words]);
}
