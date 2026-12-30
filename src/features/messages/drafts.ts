import type { ID } from '@/data/types';
import { noteTyped } from '@/features/navigation/writing';

/**
 * What was being typed in each chat, kept while the app runs so leaving a chat and coming back finds the words still in
 * the box. By account, then by chat: one login's words never show in another's. Only the words themselves: an edit's
 * words are never kept here, and nothing here counts as typing (the "typing…" the others see). They live only in this run
 * of the app, so an update doesn't restart it while there are any (lib/restartWouldLose).
 */
const kept = new Map<ID, Map<ID, string>>();
const noteKept = () => noteTyped('chats', [...kept.values()].some((mine) => mine.size) ? 'words' : '');

/** The words as they stand now; none (sent, or cleared) forgets the chat. */
export function keepDraft(me: ID, chatId: ID, text: string): void {
  const mine = kept.get(me);
  if (text.trim()) {
    if (mine) mine.set(chatId, text); else kept.set(me, new Map([[chatId, text]]));
  } else mine?.delete(chatId);
  noteKept();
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
