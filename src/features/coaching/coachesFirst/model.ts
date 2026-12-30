import type { Coach, CoachApplication, CoachingRequest, CoachQuestion, CoachReply, CoachReview, ID, User } from '@/data/types';
import { turnaround } from '@/features/coaching/bookings';
import { hiddenCoachRepliesOn, shownInList } from '@/features/hiddenWords/hiddenWords';
import { clipLength, stillOf } from '@/lib/clipStill';
import { firstOf, oneParagraph } from './words';

/*
 * What the new Coaching tab and a coach's page show, worked out apart from how they look: whose question comes first,
 * which words stand under it, and what a coach has to show. Tried on made-up rows in scripts/coaching-check.mjs.
 */

/** Questions on the tab; the rest are in See all. */
export const TAB_QUESTIONS = 4;
/** Yours come first, but leave room for at least one answer to read. */
const MINE_ON_TAB = 3;
const DAY_MS = 86_400_000;
/** An answer nobody opened stays new this long. */
export const NEW_FOR_MS = 14 * DAY_MS;
/** One of yours that is answered and opened stays on the tab this long; then it is in See all. */
const KEPT_FOR_MS = 7 * DAY_MS;

const newest = (a: { createdAt: string }, b: { createdAt: string }) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

/** What coaches said on a question that you may read. */
const readable = (question: CoachQuestion, replies: CoachReply[], me: ID | null) => replies.filter((r) => r.questionId === question.id && !r.removed && shownInList(r, r.coachUserId, me));

/** The last thing a coach said on a question of yours (never your own words, when you coach yourself). */
export const newestReply = (question: CoachQuestion, replies: CoachReply[], me: ID | null): CoachReply | undefined => readable(question, replies, me).filter((r) => r.coachUserId !== me).sort(newest)[0];

/** Whether a coach's answer to a question of yours is still unopened. `opened`: when you last opened each (see seen). */
export const isNew = (questionId: ID, saidAt: string, opened: Readonly<Record<ID, number>> | null, now: number) => !!opened && Date.parse(saidAt) > (opened[questionId] ?? 0) && Date.parse(saidAt) > now - NEW_FOR_MS;

export type Face = { name: string; seed: string; uri?: string };
/** A question's clip: a picture out of it when one was saved beside it, and how long it runs. */
export interface Clip { still?: string; length?: string }

/** One row of Questions: the question, then who said what about it. */
export interface QuestionItem {
  key: string;
  href: string;
  title: string;
  /** new: a coach answered you and you have not opened it. said: answered. waiting: not yet. private: a booking. */
  state: 'new' | 'said' | 'waiting' | 'private';
  face: Face;
  /** "Tomás answered you", "Tomás", "You"; or all there is to say ("A coach replied"), with no `words`. */
  lead: string;
  /** What the coach said, or where it stands. */
  words: string;
  /** `words` are the coach's own (cut to fit, ending in "more"). */
  quote: boolean;
  /** "2h", on a new answer. */
  ago?: string;
  clip?: Clip;
}

type Known = { replies: CoachReply[]; users: ReadonlyMap<ID, User>; me: ID | null; opened: Readonly<Record<ID, number>> | null; when: (iso: string) => string; now: number };

const faceOf = (user: User | undefined, id: ID, name: string): Face => ({ name: user?.name ?? name, seed: user?.avatarSeed ?? id, uri: user?.avatarUrl });

/** The clip's picture and length, when a picture was saved beside it. No picture: nothing is shown in its place. */
const clipOf = (q: CoachQuestion): Clip | undefined => {
  const still = stillOf(q.videoUrl);
  return still ? { still, length: clipLength(q.videoUrl) ?? q.mediaLabel?.match(/\d+:\d{2}$/)?.[0] } : undefined;
};

export function questionItem(question: CoachQuestion, { replies, users, me, opened, when, now }: Known): QuestionItem {
  const mine = question.authorId === me;
  const base = { key: `q-${question.id}`, href: `/coach-question/${question.id}`, title: question.title.trim(), clip: clipOf(question) };
  const last = mine ? newestReply(question, replies, me) : undefined;
  if (last && isNew(question.id, last.createdAt, opened, now)) {
    const coach = users.get(last.coachUserId);
    return { ...base, state: 'new', face: faceOf(coach, last.coachUserId, 'Coach'), lead: `${firstOf(coach?.name, 'A coach')} answered you`, words: oneParagraph(last.body), quote: true, ago: when(last.createdAt) };
  }
  // The answer players found the most helpful, as the question's own page has them.
  const best = readable(question, replies, me).sort((a, b) => b.helpfulBy.length - a.helpfulBy.length || newest(a, b))[0];
  if (best) {
    const coach = users.get(best.coachUserId);
    return { ...base, state: 'said', face: faceOf(coach, best.coachUserId, 'Coach'), lead: firstOf(coach?.name, 'A coach'), words: oneParagraph(best.body), quote: true };
  }
  const asker = users.get(question.authorId);
  const who = { face: faceOf(asker, question.authorId, 'Player'), lead: mine ? 'You' : firstOf(asker?.name, 'A player') };
  // No answer you can read: the row says what the question's own page says. One your Hidden words hid is there, under
  // Hidden replies; one by a coach you blocked, reported or taken down is gone, so the question waits again, also one that was
  // marked answered.
  const hidden = hiddenCoachRepliesOn(replies, question.id, me, question.authorId).at(-1);
  if (question.resolved && hidden) return { ...base, ...who, state: 'said', lead: 'Answered', words: '', quote: false };
  if (hidden) return { ...base, state: 'said', face: faceOf(users.get(hidden.coachUserId), hidden.coachUserId, 'Coach'), lead: 'A coach replied', words: '', quote: false };
  return { ...base, ...who, state: 'waiting', words: 'Waiting for a coach', quote: false };
}

/** A private booking of yours (where paid lessons show at all): who it is with and where it stands. */
export function bookingItem(request: CoachingRequest, { coach, title, status, when }: { coach: User | undefined; title?: string; status: string; when: (iso: string) => string }): QuestionItem {
  return {
    key: `r-${request.id}`, href: `/coach-request/${request.id}`, title: (request.question || title || 'Coaching request').trim(), state: 'private',
    face: faceOf(coach, request.coachUserId ?? request.coachId, 'Coach'), lead: firstOf(coach?.name, 'A coach'), words: `Private · ${status} · ${when(request.createdAt)}`, quote: false,
  };
}

/** A booking, kept with what the order needs to know about it. */
export interface Booking { item: QuestionItem; at: string; waiting: boolean }

type Lists = Known & { questions: CoachQuestion[]; bookings: Booking[]; held?: ReadonlySet<ID> };

/**
 * Every question in the order it reads: a coach's answer to you that you have not opened (the newest first), yours
 * still waiting, yours that are answered, then other players' that a coach has answered, then the rest of theirs.
 * One you opened since the app started keeps its place (`held`), so the list you come back to is the one you left.
 */
function inOrder({ questions, bookings, held, ...known }: Lists) {
  const { me } = known;
  const kept = questions.filter((q) => !q.removed).sort(newest);
  const rows = kept.map((q) => {
    const item = questionItem(q, known);
    const last = q.authorId === me ? newestReply(q, known.replies, me) : undefined;
    return { mine: q.authorId === me, item, at: last?.createdAt ?? q.createdAt, top: item.state === 'new' || (item.state === 'said' && !!held?.has(q.id)) };
  });
  const mine = [...rows.filter((r) => r.mine), ...bookings.map((b) => ({ mine: true, item: b.item, at: b.at, top: false, waits: b.waiting }))]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const waits = (r: (typeof mine)[number]) => r.item.state === 'waiting' || ('waits' in r && !!r.waits);
  const theirs = rows.filter((r) => !r.mine);
  return {
    fresh: mine.filter((r) => r.top),
    waiting: mine.filter(waits),
    opened: mine.filter((r) => !r.top && !waits(r)),
    answered: theirs.filter((r) => r.item.state === 'said'),
    others: theirs.filter((r) => r.item.state === 'waiting'),
  };
}

const items = (rows: { item: QuestionItem }[]) => rows.map((r) => r.item);

/**
 * The tab's Questions. Yours lead, at most three of them while there are answers to read; other people's unanswered
 * ones wait in See all, except when nothing else fills the list (the first days).
 */
export function tabQuestions(lists: Lists): QuestionItem[] {
  const o = inOrder(lists);
  const recent = o.opened.filter((r) => Date.parse(r.at) > lists.now - KEPT_FOR_MS);
  const mine = [...o.fresh, ...o.waiting, ...recent];
  const first = mine.slice(0, o.answered.length ? MINE_ON_TAB : TAB_QUESTIONS);
  const rest = mine.slice(first.length);
  const older = o.opened.filter((r) => !recent.includes(r));
  return items([...first, ...o.answered, ...rest, ...o.others, ...older]).slice(0, TAB_QUESTIONS);
}

/** See all: every question, in the same order. */
export function allQuestions(lists: Lists): QuestionItem[] {
  const o = inOrder(lists);
  return items([...o.fresh, ...o.waiting, ...o.opened, ...o.answered, ...o.others]);
}

/** How many of the questions nobody has answered (for a coach without a listing). */
export const unansweredCount = (questions: CoachQuestion[]) => questions.filter((q) => !q.removed && q.replyIds.length === 0).length;

/** The last line: an application of yours says where it stands, in place of the way to apply. */
export function applyWords(applications: CoachApplication[], me: ID | null): { lead: string; link: string } {
  const mine = applications.filter((a) => a.userId === me).sort(newest)[0];
  switch (mine?.status) {
    case 'submitted': return { lead: 'Your coach application', link: 'Received' };
    case 'in-review': return { lead: 'Your coach application', link: 'In review' };
    case 'approved': return { lead: 'Your coach application', link: 'Approved' };
    case 'rejected': return { lead: 'Your coach application', link: 'Not approved' };
    default: return { lead: 'Are you a coach?', link: 'Apply to get listed' };
  }
}

/* ----------------------------------------------------------- a coach's page */

export interface Fact { label: string; figure: string; unit?: string }

/** Rating, Reviews and how soon they reply. Nobody has rated them: "New", and no empty numbers. */
export function coachFacts(coach: Coach): Fact[] {
  const facts: Fact[] = coach.ratingCount
    ? [{ label: 'Rating', figure: coach.ratingAvg.toFixed(1) }, { label: coach.ratingCount === 1 ? 'Review' : 'Reviews', figure: String(coach.ratingCount) }]
    : [{ label: 'Rating', figure: 'New' }];
  if (coach.responseTimeHours > 0) {
    const [figure, unit] = turnaround(coach.responseTimeHours).split(' ');
    facts.push({ label: 'Replies in about', figure, unit });
  }
  return facts;
}

/** Their own words: what they wrote on their profile, else the line they chose as a coach. */
export const ownWords = (coach: Coach, user: User) => user.bio?.trim() || coach.headline.trim();

/** What else they have written about their coaching that the top of the page has not said: their line, their certificates, their years. */
export function background(coach: Coach, user: User): string[] {
  const said = ownWords(coach, user).toLowerCase();
  const rows = [coach.headline.trim(), ...coach.credentials.map((c) => c.trim())].filter((s) => s && !said.includes(s.toLowerCase()));
  if (coach.yearsCoaching && ![...rows, said].some((s) => /\byears?\b/i.test(s))) rows.push(`${coach.yearsCoaching} ${coach.yearsCoaching === 1 ? 'year' : 'years'} coaching`);
  return [...new Set(rows)];
}

export interface AnsweredYou { question: CoachQuestion; words: string; at: string; fresh: boolean; clip?: Clip }

/** The last thing this coach answered you on a public question of yours, if they ever did. Never anything from a private booking. */
export function answeredYou(coachUserId: ID, { questions, replies, me, opened, now }: { questions: CoachQuestion[]; replies: CoachReply[]; me: ID | null; opened: Readonly<Record<ID, number>> | null; now: number }): AnsweredYou | null {
  if (!me || coachUserId === me) return null;
  const mine = new Map(questions.filter((q) => q.authorId === me && !q.removed).map((q) => [q.id, q]));
  const reply = replies.filter((r) => r.coachUserId === coachUserId && mine.has(r.questionId) && !r.removed && shownInList(r, coachUserId, me)).sort(newest)[0];
  const question = reply && mine.get(reply.questionId);
  if (!reply || !question) return null;
  return { question, words: oneParagraph(reply.body), at: reply.createdAt, fresh: isNew(question.id, reply.createdAt, opened, now), clip: clipOf(question) };
}

/** The reviews a person may read: never one they reported, nor by someone they blocked. The newest first. */
export const readableReviews = (reviews: CoachReview[], coachId: ID, reported: ID[], blocked: ID[]) => reviews
  .filter((r) => r.coachId === coachId && !reported.includes(r.id) && !blocked.includes(r.authorId)).sort(newest);
