/**
 * Pages where you are writing something. The message card waits until you
 * leave, so it never drops over the Share or Back button just as you reach for
 * it (MessageBanner).
 */
export const WRITING: ReadonlySet<string> = new Set(['/compose', '/edit-post', '/post-photos', '/book-lesson', '/lesson-hours', '/add-lesson', '/ask', '/ask-coach', '/log-session', '/start-session', '/hit-sheet', '/new-session', '/pick-session', '/pick-photo', '/bank-photo', '/court-report', '/court-now', '/hit-request/new', '/set-court', '/edit-hit', '/tennis-sheet', '/schedule-practice']);

/**
 * Those, and the forms that keep what you typed only while they are open: a
 * tap on a notification never closes one of these without asking
 * (features/notifications/goTo). Pages that ask by themselves before they go
 * (AskBeforeLeaving: Edit profile, your gear) are not in here, or you would be asked twice.
 */
const HOLDS_WORDS: ReadonlySet<string> = new Set([...WRITING, '/group-form', '/share', '/coach-apply', '/review-request']);

export const holdsWords = (path: string) => HOLDS_WORDS.has(path);

/** Boxes with words in them on a page you mostly read (the feed's tip page): an app update waits for those too. */
const typedIn = new Set<string>();
export const noteTyped = (box: string, text: string) => { if (text.trim()) typedIn.add(box); else typedIn.delete(box); };

/**
 * Words left behind in a closed box (a comment, a reply, a chat, a question that didn't post) live only in this run of the
 * app. So each place that keeps some says here, once, how to ask whether it has any now, which an app update waits for
 * (lib/restartWouldLose), and how it lets go of one account's as that account leaves this device (the store's dropCopy):
 * the words of somebody who has logged out would hold every update off for as long as the app stays open.
 */
const keepers: { any: () => boolean; forget: (me: string) => void }[] = [];
export const keepsUnsent = (any: () => boolean, forget: (me: string) => void) => { keepers.push({ any, forget }); };
export const forgetUnsentOf = (me: string) => { for (const place of keepers) place.forget(me); };

/** Something is typed and not sent, in a box that is open or one that was left. */
export const anythingTyped = () => typedIn.size > 0 || keepers.some((place) => place.any());
