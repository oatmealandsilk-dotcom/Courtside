import type { Coach, CoachingRequest, CoachQuestion, ID, Lesson, LessonSetup } from '@/data/types';
import { dayKey, dayWords, isAhead, timeIn } from '@/features/lessons/times';
import { isOpen } from './bookings';

/** What the steps depend on besides the coach's own row. */
export interface StudioReach {
  /** Paid booking is open to this account (usePaidBooking): until it is, services and payouts are no step, as no player sees them. */
  paid: boolean;
  /** Their lesson hours: set, or null when not yet. 'off': lessons aren't on here. Undefined: not read yet. */
  hours: LessonSetup | null | 'off' | undefined;
}

/**
 * The studio's steps to being booked (your page, your lesson hours, services and payouts once paid booking is open, then
 * listed), worked out one way for the studio's checklist and for the ways into the studio (the Coaching tab's card, the
 * Profile row).
 */
export function studioSetup(coach: Coach, { paid, hours }: StudioReach) {
  const offered = coach.services.filter((s) => (s as { active?: boolean }).active !== false);
  const page = !!coach.headline.trim() && coach.specialties.length > 0;
  const services = offered.length > 0;
  const payouts = !!coach.payoutsReady;
  const listed = !!coach.listed;
  const lessons = !!hours && hours !== 'off';
  const steps = [page, ...(hours === 'off' ? [] : [lessons]), ...(paid ? [services, payouts] : []), listed];
  return { offered, page, lessons, services, payouts, listed, doneCount: steps.filter(Boolean).length, total: steps.length };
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
 * One short line on where the studio stands, for the ways into it: the next lesson and what waits ("Next lesson tomorrow at
 * 4:00pm · 1 question"), how far setup has got ("2 of 3 steps done"), or "All caught up".
 */
export function studioLine(coach: Coach, requests: CoachingRequest[], questions: CoachQuestion[], currentUserId: ID | null, reach: StudioReach, lessons: Lesson[] = []) {
  const bookings = openBookingCount(coach, requests, currentUserId);
  const asked = waitingQuestionCount(questions, currentUserId);
  const { doneCount, total } = studioSetup(coach, reach);
  const next = lessons.filter((l) => l.yours && !l.cancelledBy && isAhead(l)).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const parts: string[] = [];
  if (next) parts.push(`Next lesson ${dayWords(dayKey(next.startsAt, next.tz), next.tz).replace(/^To/, 'to')} at ${timeIn(next.startsAt, next.tz)}`);
  if (bookings) parts.push(`${bookings} ${bookings === 1 ? 'booking' : 'bookings'} waiting`);
  if (asked) parts.push(`${asked} ${asked === 1 ? 'question' : 'questions'}`);
  // Hours not read yet: nothing said about setup, rather than a count that changes a moment later.
  const steps = reach.hours !== undefined && doneCount < total ? `${doneCount} of ${total}` : null;
  if (steps) parts.push(`${steps} steps done`);
  return { line: parts.length ? parts.join(' · ') : reach.hours === undefined ? 'Your lessons, questions and page' : 'All caught up', waiting: bookings + asked, steps, doneCount, total };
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
