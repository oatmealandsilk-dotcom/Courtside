/**
 * Videos on posts (owner, Dec 14: "Videos on post should not display thumbnail they should display first frame and
 * immediately play").
 *
 *  - 'on': a clip in any list of posts shows its own first kept frame, never the cover its author picked (startPicture),
 *    and plays by itself, silent (until its speaker is tapped) and looping, as soon as half of its picture is on screen, one at a time: for everyone,
 *    on the iPhone (the player the admins have had since Nov 30: features/motion/moveIn) and on the website (its own
 *    small player: features/activity/feedLooks/WebCardClip.web). No play mark on one that plays by itself; where it cannot (Reduce
 *    Motion, a browser that refuses, data saving), the first frame with the play mark.
 *    A video on a carousel's page plays the same way while that page is on show (Dec 26, owner: "Videos should auto play
 *    with volume feature like instagram").
 *  - 'today': as before Dec 14: covers, the play mark on every clip, and only admins' iPhones play them, from 70%.
 *
 * The rollback is this one line: set it to 'today' and ship an update (and the website). No database change, no build.
 *
 * Plain values with no app imports, so anything may read it.
 */
export const POST_VIDEOS: 'today' | 'on' = 'on';

export const POST_VIDEOS_ON = (POST_VIDEOS as string) === 'on';
