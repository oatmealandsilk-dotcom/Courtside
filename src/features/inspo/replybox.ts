import { Platform } from 'react-native';

import type { ID } from '@/data/types';
import { keepsUnsent } from '@/features/navigation/writing';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Reply box at the end of threads (Dec 15, "round 2: the next 10 improvements" #15, discussions board idea 2:
 * thread-improved.png). Waiting for the owner's pick, so it is committed 'off'.
 *
 * On a thread's page (app/question/[id]), after the last reply: a strip with a hairline on top holding your face and a
 * round field, "Reply to <who asked>" with a photo button, as in Threads and Reddit, so you answer where you finish
 * reading instead of scrolling back up (drawn by features/inspo/EndReplyBox). A tap types in it, and it opens into the
 * same reply box the page has today: @ to tag, a photo or clip, Cancel and Send. The Reply under the question and the
 * Reply under each reply stay as they are. Your own thread says today's "Add your reply… (@ to tag)" instead. A guest
 * gets the field without a face; a tap asks them to join, as the Reply button does. None on a thread taken down.
 *
 * With it on, words typed for a thread (in this box or the one under the question) are kept while the app runs, so
 * leaving the thread and coming back finds them still there (the Dec 14 smoothness sweep's 4.07: they were lost).
 *
 * 'off' is exactly today. REPLYBOX_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'. The demo
 * website (no Supabase) shows it to everyone once on; there ?r2=replybox shows it with the switch off, for pictures
 * (?r2= may list several round 2 looks, with commas). Undo: REPLYBOX_LOOK = 'off', then an update.
 */
export const REPLYBOX_LOOK: 'off' | 'on' = 'on';
export const REPLYBOX_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-r2';

/** The demo website's own pick (?r2=replybox, alone or among others, kept for the visit). Never read with Supabase set. */
function demoAsk(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    // The address now, or the one the website was first opened at (a thread's page is read only when one first opens,
    // by when the address may have moved on).
    const first = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.name;
    const asked = new URLSearchParams(window.location.search).get('r2') ?? (first ? new URL(first).searchParams.get('r2') : null);
    if (asked !== null) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY) ?? '';
    return kept.split(',').map((k) => k.trim()).includes('replybox');
  } catch {
    return false;
  }
}

/** Whether this account gets the reply box at the end of threads (and its words kept). */
export function useReplyBoxLook(): boolean {
  const { currentUser } = useApp();
  // Asked at each draw (kept for the visit once seen).
  if (demoAsk()) return true;
  if ((REPLYBOX_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (REPLYBOX_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}

/**
 * What was being typed as a reply to each thread, kept while the app runs (as a chat's words are: messages/drafts).
 * By account, then by thread: one login's words never show in another's. Only the words, never a photo or clip.
 * An update doesn't restart the app while there are any (lib/restartWouldLose).
 */
const kept = new Map<ID, Map<ID, string>>();
keepsUnsent(() => [...kept.values()].some((mine) => mine.size > 0), (me) => { kept.delete(me); });

/** The words as they stand now; none (sent, cancelled, cleared) forgets the thread. */
export function keepReplyDraft(me: ID, threadId: ID, text: string): void {
  const mine = kept.get(me);
  if (text.trim()) {
    if (mine) mine.set(threadId, text); else kept.set(me, new Map([[threadId, text]]));
  } else mine?.delete(threadId);
}

/** What to put back in the thread's reply box as it opens. */
export function replyDraftFor(me: ID, threadId: ID): string {
  return kept.get(me)?.get(threadId) ?? '';
}
