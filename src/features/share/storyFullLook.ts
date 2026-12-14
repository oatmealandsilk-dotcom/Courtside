/**
 * "Story", one more picture on the Share page (Dec 14, owner, of the New post picture C "Like a story": "I really
 * like the concept of c, maybe make that an option of display for when we share to like Instagram").
 *
 *  - 'off': today's designs, exactly as they are.
 *  - 'on': Story sits after Photo: your photo filling the whole 9:16, the title small in white on it, the time (or a
 *    match's score) big, one quiet line, and the five heart rate zones as one thin bar (components/share/FullPhotoStory).
 *
 * The switch is this one line.
 */
export const STORY_FULL: 'off' | 'on' = 'off';

export const storyFullOn = (STORY_FULL as string) === 'on';
