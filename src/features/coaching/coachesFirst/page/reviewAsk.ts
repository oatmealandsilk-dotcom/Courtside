/**
 * "Review Tomás" on a booking (app/coach-request): the coach's page it opens, or goes back to when that page is the
 * one under the booking, scrolls down to his stars (Dec 15 sweep: a second copy of his page opened at its top, with
 * "Rate Tomás" at the bottom edge). Asked by the coach's id; taken by his page as it comes to the front, and only for a
 * moment, so a later visit to his page is never moved by it.
 */
let asked: { coachId: string; at: number } | null = null;
const FRESH_MS = 3000;

export function askToReview(coachId: string) {
  asked = { coachId, at: Date.now() };
}

/** Whether this coach's page has just been asked to show its stars (the ask is used up). */
export function takeReviewAsk(coachId: string): boolean {
  if (!asked || asked.coachId !== coachId) return false;
  const fresh = Date.now() - asked.at < FRESH_MS;
  asked = null;
  return fresh;
}
