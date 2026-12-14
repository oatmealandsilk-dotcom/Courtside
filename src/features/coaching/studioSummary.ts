import type { Coach, CoachingRequest, CoachQuestion, ID } from '@/data/types';
import { isOpen } from './bookings';

/**
 * The studio's four steps to being bookable (your page, services, payouts,
 * listed), worked out one way for the studio's checklist and for the ways
 * into the studio (the Coaching tab's card, the Profile row).
 */
export function studioSetup(coach: Coach) {
  const offered = coach.services.filter((s) => (s as { active?: boolean }).active !== false);
  const page = !!coach.headline.trim() && coach.specialties.length > 0;
  const services = offered.length > 0;
  const payouts = !!coach.payoutsReady;
  const listed = !!coach.listed;
  return { offered, page, services, payouts, listed, doneCount: [page, services, payouts, listed].filter(Boolean).length };
}

/** Paid (or free) bookings for this coach that still need an answer. */
export function openBookingCount(coach: Coach, requests: CoachingRequest[], currentUserId: ID | null) {
  return requests.filter((r) => (r.paidAt || !r.priceCents) && (r.coachId === coach.id || r.coachUserId === currentUserId) && isOpen(r)).length;
}

/** Free questions from players that nobody has answered yet (not counting one an admin took down, or the coach's own). */
export function waitingQuestionCount(questions: CoachQuestion[], currentUserId: ID | null) {
  return questions.filter((q) => q.authorId !== currentUserId && !q.resolved && !q.removed && q.replyIds.length === 0).length;
}

/**
 * One short line on where the studio stands, for the ways into it:
 * "2 bookings waiting · 1 question", "Setup 2 of 4 done", or "All caught up".
 */
export function studioLine(coach: Coach, requests: CoachingRequest[], questions: CoachQuestion[], currentUserId: ID | null) {
  const bookings = openBookingCount(coach, requests, currentUserId);
  const asked = waitingQuestionCount(questions, currentUserId);
  const { doneCount } = studioSetup(coach);
  const parts: string[] = [];
  if (bookings) parts.push(`${bookings} ${bookings === 1 ? 'booking' : 'bookings'} waiting`);
  if (asked) parts.push(`${asked} ${asked === 1 ? 'question' : 'questions'}`);
  if (doneCount < 4) parts.push(`Setup ${doneCount} of 4 done`);
  return { line: parts.length ? parts.join(' · ') : 'All caught up', waiting: bookings + asked, doneCount };
}

/** Rows of players' questions on the Coaching tab, and how many of your own it keeps at most. */
const TAB_ROWS = 3;
const TAB_OWN = 5;
/**
 * The questions the Coaching tab lists, newest first. Your own always stay (it is the only place that leads back to
 * them), then everyone's newest fill it up to three. One an admin took down is left out; its asker finds it from their
 * notification.
 */
export function tabQuestions(questions: CoachQuestion[], me: ID | null): CoachQuestion[] {
  const newest = questions.filter((q) => !q.removed).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const own = me ? newest.filter((q) => q.authorId === me).slice(0, TAB_OWN) : [];
  const others = newest.filter((q) => !me || q.authorId !== me).slice(0, Math.max(0, TAB_ROWS - own.length));
  return newest.filter((q) => own.includes(q) || others.includes(q));
}
