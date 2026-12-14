/** The words in the Coaching tab's box, shared with the question page that grows out of it (app/ask-coach). */
export const ASK_HINT = 'Ask a real coach, free';
export const FIRST_HINT = 'What keeps going wrong?';
/** What the box said, from the address it opened the page with. */
export const hintOf = (box: string | undefined) => (box === 'first' ? FIRST_HINT : box === 'ask' ? ASK_HINT : undefined);
