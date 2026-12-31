import type { ID, Question, QuestionTopic } from '@/data/types';
import { keepsUnsent } from '@/features/navigation/writing';

/**
 * A thread that didn't post (no connection, say), kept on this phone so Ask
 * the room opens with it already typed instead of empty. One at a time, and
 * only until Ask the room has opened with it. Kept with the account that
 * wrote it (`by`), and Ask fills it in for that account.
 */
export interface UnsentThread { by: ID; title: string; body: string; topic: QuestionTopic; poll?: string[]; media?: Question['media'] }

let unsent: UnsentThread | null = null;
keepsUnsent(() => !!unsent, (me) => { if (unsent?.by === me) unsent = null; });

export function keepUnsentThread(thread: UnsentThread) { unsent = thread; }
export function peekUnsentThread(me: ID | null): UnsentThread | null { return unsent?.by === me ? unsent : null; }
export function clearUnsentThread() { unsent = null; }
