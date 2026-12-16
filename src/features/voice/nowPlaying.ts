/**
 * The one voice note playing, so two never play over each other (Dec 15 sweep):
 * starting a note pauses the one playing before it, and starting a recording
 * pauses whichever is playing. Each note that plays says how to pause itself.
 */
export interface PlayingNote { pause: () => void }

let playing: PlayingNote | null = null;

/** A note starts playing: any other one playing pauses. */
export function nowPlaying(note: PlayingNote) {
  const before = playing;
  playing = note;
  if (before && before !== note) before.pause();
}

/** A note's player is gone (it ended, or its chat closed): forgotten, if it was the one playing. */
export function stoppedPlaying(note: PlayingNote) {
  if (playing === note) playing = null;
}

/** Pauses the note playing, if any (a recording is starting). */
export function pauseVoiceNotes() {
  const before = playing;
  playing = null;
  before?.pause();
}
