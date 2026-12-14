import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import type { CoachQuestion, CoachReply, ID, Notification } from '@/data/types';
import { isDemo } from '@/features/activity/flags';
import { useApp } from '@/store/AppContext';
import { NEW_FOR_MS, isNew, newestReply } from './model';
import { useCoachesFirst } from './reach';

/*
 * When you last opened each of your own coach questions, kept on this phone per account: what makes a coach's answer
 * new on the Coaching tab (the green dot). Not the alert's read mark, because looking at the bell marks every alert
 * read, and an answer nobody has opened would lose its dot with it.
 *
 * The first time this runs for an account there is nothing kept yet: an answer whose alert is already read counts as
 * opened then, so old answers do not all come back.
 */
export type Opened = Readonly<Record<ID, number>>;

const keyOf = (me: ID) => `courtside.coach-answers-opened.v1.${me}`;
/** In hand. `null`: read, and nothing has ever been kept for this account. */
const state = new Map<ID, Opened | null>();
/** Opened before the phone's copy had been read. */
const early = new Map<ID, Opened>();
const loading = new Set<ID>();
/** New answers opened since the app started, per account: those questions keep their place in the lists (model). */
const held = new Map<ID, Set<ID>>();
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version += 1; listeners.forEach((fn) => fn()); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

function load(me: ID) {
  if (state.has(me) || loading.has(me)) return;
  // The demo starts again each time it opens, so nothing of it is kept.
  if (isDemo(me)) { state.set(me, null); emit(); return; }
  loading.add(me);
  void AsyncStorage.getItem(keyOf(me))
    .then((raw) => (raw ? (JSON.parse(raw) as Opened) : null), () => null)
    .catch(() => null)
    .then((kept) => {
      loading.delete(me);
      const before = early.get(me);
      // A question opened while the phone was still reading (an alert tapped with the app closed) is added to what it had.
      if (kept && before) keep(me, withLater(kept, before));
      else { state.set(me, kept); emit(); }
    });
}

/** Both lists in one; a question in each keeps the later time. */
const withLater = (a: Opened, b: Opened): Opened => ({ ...a, ...Object.fromEntries(Object.entries(b).map(([id, at]) => [id, Math.max(at, a[id] ?? 0)])) });

function keep(me: ID, opened: Opened) {
  // Older than an answer stays new: it decides nothing any more.
  const since = Date.now() - NEW_FOR_MS;
  const next = Object.fromEntries(Object.entries(opened).filter(([, at]) => at > since));
  state.set(me, next);
  early.delete(me);
  if (!isDemo(me)) void AsyncStorage.setItem(keyOf(me), JSON.stringify(next)).catch(() => undefined);
  emit();
}

/** A question of yours is on screen: everything said on it so far has been opened. */
function noteOpened(me: ID, questionId: ID, at: number) {
  const kept = state.get(me);
  if (!kept) { early.set(me, { ...early.get(me), [questionId]: at }); emit(); return; }
  if ((kept[questionId] ?? 0) < at) keep(me, { ...kept, [questionId]: at });
}

/** What counts as opened before anything was kept: your answered questions with no unread alert left about them. */
function firstOpened(questions: CoachQuestion[], replies: CoachReply[], notifications: Notification[], me: ID): Opened {
  const unread = new Set(notifications.filter((n) => n.userId === me && n.kind === 'coach-reply' && n.targetKind === 'coach-question' && !n.read).map((n) => n.targetId));
  return Object.fromEntries(questions
    .filter((q) => q.authorId === me && !unread.has(q.id) && newestReply(q, replies, me))
    .map((q) => [q.id, Date.now()]));
}

/** When you last opened each of your questions, or null until this phone knows. */
export function useOpenedQuestions(): Opened | null {
  const on = useCoachesFirst();
  const { currentUserId: me, remoteLoaded, coachQuestions, coachReplies, notifications } = useApp();
  useSyncExternalStore(subscribe, () => version, () => 0);
  useEffect(() => { if (me && on) load(me); }, [me, on]);
  const kept = me ? state.get(me) : undefined;
  // Nothing kept yet: wait for the server's alerts and answers, then start from what is already read.
  const start = kept === null && !!me && (isDemo(me) || remoteLoaded);
  useEffect(() => {
    if (!start || !me || state.get(me) !== null) return;
    keep(me, { ...firstOpened(coachQuestions, coachReplies, notifications, me), ...early.get(me) });
  }, [start, me, coachQuestions, coachReplies, notifications]);
  return kept ?? null;
}

/** The questions that keep their place though you have opened them (read beside useOpenedQuestions, which says when it changes). */
export const heldQuestions = (me: ID | null | undefined): ReadonlySet<ID> | undefined => (me ? held.get(me) : undefined);

/** A question's page is open: what coaches said on it has been opened, so its dot goes (Coaching, the coach's page). */
export function useAnswerSeen(questionId: string | undefined) {
  const { coachQuestions, coachReplies, currentUserId: me } = useApp();
  const on = useCoachesFirst();
  // Started here too, for someone who reaches the question without having been on the Coaching tab.
  useOpenedQuestions();
  const question = coachQuestions.find((q) => q.id === questionId && q.authorId === me);
  const said = question ? newestReply(question, coachReplies, me)?.createdAt : undefined;
  useEffect(() => {
    // The answer's own time too: a phone whose clock runs behind the server's has still opened it.
    if (!on || !me || !question?.id || !said) return;
    if (isNew(question.id, said, state.get(me) ?? null, Date.now())) held.set(me, new Set(held.get(me)).add(question.id));
    noteOpened(me, question.id, Math.max(Date.now(), Date.parse(said)));
  }, [on, me, question?.id, said]);
}
