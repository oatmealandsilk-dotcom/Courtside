/**
 * Stills of a coach question's clip. A player who asks a coach with a clip sends a small picture out of it too, next
 * to the clip in their own folder, so a list of questions can show the shot without fetching any video:
 *
 *   …/media/<player>/mux1abc2-k3j9qz-still41.mp4   the clip, 41 seconds long
 *   …/media/<player>/mux1abc2-k3j9qz-still41.jpg   the picture
 *
 * The clip's name alone says whether there is a picture and how long it runs, so no database change is needed and an
 * older clip is never asked for a picture that is not there (the same way as small covers, smallCover).
 */
const MARKED = /\/storage\/v1\/object\/public\/media\/[^/]+\/[0-9a-z]+-[0-9a-z]+-still(\d+)\.[a-z0-9]+$/i;

/** What the clip's name ends in when a still goes with it. `seconds` 0: the length is not known. */
export const stillMark = (seconds: number) => `-still${Math.max(0, Math.floor(seconds))}`;

/** The still's address for a clip that has one. */
export const stillOf = (videoUrl?: string): string | undefined => (videoUrl && MARKED.test(videoUrl) ? videoUrl.replace(/\.[a-z0-9]+$/i, '.jpg') : undefined);

/** "0:41" */
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

/** How long the clip runs, when its name says. */
export function clipLength(videoUrl?: string): string | undefined {
  const seconds = Number(videoUrl?.match(MARKED)?.[1] ?? 0);
  return seconds ? minutes(seconds) : undefined;
}
