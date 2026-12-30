import type { ID } from '@/data/types';
import { keepsUnsent } from '@/features/navigation/writing';

/**
 * What was being typed in each chat, kept while the app runs so leaving a chat and coming back finds the words still in
 * the box. By account, then by chat: one login's words never show in another's. Only the words themselves: an edit's
 * words are never kept here, and nothing here counts as typing (the "typing…" the others see). They live only in this run
 * of the app, so an update doesn't restart it while there are any (lib/restartWouldLose).
 */
const kept = new Map<ID, Map<ID, string>>();

/**
 * The message those words answer, kept beside them the same way (sweep Dec 29: half an answer came back without its
 * "Replying to…", and went out answering nothing). By account, then by chat.
 */
const answers = new Map<ID, Map<ID, ID>>();
keepsUnsent(() => [...kept.values()].some((mine) => mine.size > 0), (me) => { kept.delete(me); answers.delete(me); });

/** The message being answered in a chat's box now; none forgets it. */
export function keepReply(me: ID, chatId: ID, messageId: ID | undefined): void {
  const mine = answers.get(me);
  if (!messageId) mine?.delete(chatId);
  else if (mine) mine.set(chatId, messageId);
  else answers.set(me, new Map([[chatId, messageId]]));
}

/** The message the words kept for a chat answer; none when no words are kept there (an answer with nothing written is not one). */
export const replyFor = (me: ID, chatId: ID): ID | undefined => (kept.get(me)?.has(chatId) ? answers.get(me)?.get(chatId) : undefined);

/** The words as they stand now; none (sent, or cleared) forgets the chat. */
export function keepDraft(me: ID, chatId: ID, text: string): void {
  const mine = kept.get(me);
  if (text.trim()) {
    if (mine) mine.set(chatId, text); else kept.set(me, new Map([[chatId, text]]));
  } else mine?.delete(chatId);
}

/** Told as refused words are kept (keepRefused): the chat may be open again by then, with its box empty. */
const waiting = new Set<(me: ID, chatId: ID) => void>();
export function onRefused(tell: (me: ID, chatId: ID) => void): () => void {
  waiting.add(tell);
  return () => { waiting.delete(tell); };
}

/**
 * Words refused after their box was gone (the chat was left before the answer): kept as if they had been left half
 * written, with the message they answer, unless something newer is kept there. They were nowhere (sweep Dec 30).
 */
export function keepRefused(me: ID, chatId: ID, text: string, answering: ID | undefined): void {
  if (!text.trim() || kept.get(me)?.has(chatId)) return;
  keepDraft(me, chatId, text);
  keepReply(me, chatId, answering);
  waiting.forEach((tell) => tell(me, chatId));
}

/**
 * What to put in a chat's box as it opens. A new chat takes the server's id with its first message: words kept under
 * its id here move to that one (`resolve`, the store's resolveChatId), and the old entry goes.
 */
export function draftFor(me: ID, chatId: ID, resolve: (id: ID) => ID): string {
  const mine = kept.get(me);
  if (!mine) return '';
  for (const [id, text] of [...mine]) {
    if (id === chatId || resolve(id) !== chatId) continue;
    mine.delete(id);
    if (!mine.has(chatId)) mine.set(chatId, text);
  }
  return mine.get(chatId) ?? '';
}
