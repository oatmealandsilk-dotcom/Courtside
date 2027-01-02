import { crashScreen } from '@/lib/crashReporting';
import { anythingTyped, holdsWords } from '@/features/navigation/writing';
import { anyUploading, quietUploading, sinceLastPost, waitingToRetry } from '@/lib/uploads';

/** After posting, this long with no restart: the post's landing and its "Posted" are seen. */
const QUIET_AFTER_POST_MS = 2 * 60_000;

/**
 * Pages where someone is in the middle of writing or making something a
 * restart would throw away. Sign-in and setup are on it too: a restart while
 * the Google sheet was open threw away a new player's sign-in, and they had
 * to start again from the welcome page (Oct 1). A piece in the Shop too: its Buy is
 * the print partner's checkout, open over the app.
 */
const BUSY_PAGES = ['/sign-in', '/birthday', '/agree', '/onboarding', '/username', '/photo', '/look', '/auto-log', '/first-move', '/three', '/compose', '/ask', '/hit', '/edit-post', '/edit-profile', '/log-session', '/start-session', '/good-hit', '/head-to-head', '/hit-clock', '/new-session', '/watch-nudge', '/pick-session', '/pick-photo', '/bank-photo', '/court-report', '/court-now', '/hit-request/new', '/set-court', '/edit-hit', '/schedule-practice', '/comments', '/session-stats', '/who-played', '/health-share', '/ask-coach', '/coach-apply', '/pick-location', '/tennis-sheet', '/edit-gear', '/coach-page', '/ai-coach', '/review-request', '/take-down', '/group-form', '/hidden-words', '/shop-item', '/rating-proof', '/change-handle', '/hit-note', '/account', '/link-phone', '/tips', '/day-one'];
/**
 * The same for pages with whose or which in their address: a chat, a thread or a coach's question being answered, an
 * answer to a booking, a review of a coach, a comment on a hit. (A coach typed half an answer, left to look at a video,
 * and came back to a restarted app with it gone; Dec 14 sweep.)
 */
const BUSY_UNDER = ['/messages/', '/question/', '/coach-question/', '/coach-request/', '/coach/', '/hits/'];

/**
 * Whether a restart now would throw something away: a post or Instant still
 * going up (it lives only in this run of the app, so a restart loses it
 * without a word), one that failed and is waiting on "Try again", one posted
 * a moment ago, or a page with something being written on it (the Create
 * box, a message, a comment), the feed's tip box included. So do words left behind in a closed box, or that didn't send
 * and wait for it to open again (keepsUnsent).
 */
export function restartWouldLose(): boolean {
  const page = crashScreen();
  return anyUploading() || waitingToRetry() || quietUploading() || sinceLastPost() < QUIET_AFTER_POST_MS || BUSY_PAGES.includes(page) || holdsWords(page) || anythingTyped() || BUSY_UNDER.some((under) => page.startsWith(under));
}
