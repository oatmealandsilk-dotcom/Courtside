/**
 * Pages where you are writing something. The message card waits until you
 * leave, so it never drops over the Share or Back button just as you reach for
 * it (MessageBanner).
 */
export const WRITING: ReadonlySet<string> = new Set(['/compose', '/edit-post', '/post-photos', '/ask', '/ask-coach', '/log-session', '/start-session', '/new-session', '/pick-session', '/court-report', '/court-now', '/hit-request/new', '/set-court', '/edit-hit', '/tennis-sheet']);

/**
 * Those, and the forms that keep what you typed only while they are open: a
 * tap on a notification never closes one of these without asking
 * (features/notifications/goTo). Pages that ask by themselves before they go
 * (AskBeforeLeaving: Edit profile, your gear) are not in here, or you would be asked twice.
 */
const HOLDS_WORDS: ReadonlySet<string> = new Set([...WRITING, '/group-form', '/share', '/coach-apply', '/review-request']);

export const holdsWords = (path: string) => HOLDS_WORDS.has(path);

/**
 * Boxes with words in them on a page you mostly read (the feed's tip page), and words left behind in a closed one
 * (a comment, a reply to a thread, a chat): an app update waits for those too.
 */
const typedIn = new Set<string>();
export const noteTyped = (box: string, text: string) => { if (text.trim()) typedIn.add(box); else typedIn.delete(box); };
export const anythingTyped = () => typedIn.size > 0;
