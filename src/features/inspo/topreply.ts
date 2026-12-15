import { Platform } from 'react-native';

import type { Answer, ID, Question } from '@/data/types';
import { shownInList } from '@/features/hiddenWords/hiddenWords';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';

/**
 * Top reply under each question (Dec 15 "round 2: the next 10 improvements" #10, discussions board idea 1:
 * discussions-work/list-improved.png). Waiting for the owner's pick, so it is committed 'off'.
 *
 *  - 'off': Feed > Discussions as it is today.
 *  - 'on': under each question's title, its most-voted reply in two grey lines, with the writer's small face and name,
 *    and the green coach shield when a coach wrote it (the same shield the thread page shows beside a coach's reply).
 *    A question with no reply shows nothing extra. This is the most-voted reply, never a marked "best answer" (removed
 *    Oct 12, see app/question/[id].tsx): the thread still reads as open. The rest of the card is unchanged.
 *
 * Only the Discussions list reads it (src/features/community/DiscussionsSection.tsx): Saved, the home pager and a
 * shared thread's card stay as they are. Replies come with the threads the app already loads (questions with their
 * answers), so it needs no server change.
 *
 * TOPREPLY_FOR says who gets it once 'on': 'admins' to try it, then 'everyone'. The demo website (no Supabase) shows it
 * to everyone once on; there ?r2=topreply (several looks at once: ?r2=topreply,other) shows it with the switch off, for
 * pictures. Undo: TOPREPLY_LOOK = 'off', then an update.
 */
export const TOPREPLY_LOOK: 'off' | 'on' = 'off';
export const TOPREPLY_FOR: 'admins' | 'everyone' = 'admins';

const ASK_KEY = 'courtside-r2';

/** The demo website's own picks (?r2=a,b, kept for the visit): whether this look is among them. Never read with Supabase set. */
function demoAsk(): boolean {
  if (isSupabaseConfigured || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    // The address now, or the one the website was first opened at (it may have moved on before this is read).
    const first = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.name;
    const asked = new URLSearchParams(window.location.search).get('r2') ?? (first ? new URL(first).searchParams.get('r2') : null);
    if (asked !== null) window.sessionStorage.setItem(ASK_KEY, asked);
    const kept = window.sessionStorage.getItem(ASK_KEY) ?? '';
    return kept.split(',').map((k) => k.trim()).includes('topreply');
  } catch {
    return false;
  }
}

/** Whether this account sees each question's top reply in the Discussions list. */
export function useTopReplyLook(): boolean {
  const { currentUser } = useApp();
  if (demoAsk()) return true;
  if ((TOPREPLY_LOOK as string) !== 'on') return false;
  if (!isSupabaseConfigured) return true;
  return (TOPREPLY_FOR as string) === 'everyone' || !!currentUser?.isAdmin;
}

/**
 * Each thread's most-voted reply that this person may see, by thread id. Only a reply to the question itself (not a
 * reply to a reply), with words, not taken down, not hidden by Hidden words (unless it is mine) and never by someone
 * blocked, muted or blocking me. A tie goes to the earlier reply, so the line does not jump about.
 */
export function topReplies(answers: Answer[], me: ID | null, hiddenFrom: ReadonlySet<ID>): Map<ID, Answer> {
  const best = new Map<ID, Answer>();
  for (const a of answers) {
    if (a.parentAnswerId || a.removed || !a.body?.trim() || hiddenFrom.has(a.authorId) || !shownInList(a, a.authorId, me)) continue;
    const held = best.get(a.questionId);
    if (!held || a.votes > held.votes || (a.votes === held.votes && a.createdAt < held.createdAt)) best.set(a.questionId, a);
  }
  return best;
}

/** The reply to show under this question, if it is still one of its own. */
export function topReplyFor(question: Question, best: Map<ID, Answer>): Answer | undefined {
  if (question.source) return undefined;
  const a = best.get(question.id);
  return a && question.answerIds.includes(a.id) ? a : undefined;
}
