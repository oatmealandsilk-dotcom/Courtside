/**
 * The Coaching tab as Events (Dec 30, 2026, owner: "a dedicated spot for organized events and organizing your own event
 * instead of kind of digging around the website"; the name and the Join / Run row are the owner's pick, "A. Events").
 *
 *   'off'  the Coaching tab as it was
 *   'on'   Events: what you are going to, events near you and the coaches under Join; what you run under Run
 *
 * The tab's address stays /coaches, so no link anyone has shared breaks.
 */
export const EVENTS_TAB = 'on' as 'off' | 'on';
/** What the bar, the page's title and any words about the tab call it. */
export const TAB_WORD = EVENTS_TAB === 'on' ? 'Events' : 'Coaching';
