/**
 * How loud a voice note is, moment by moment: what its bars are drawn from,
 * while it records and on the message (Dec 28, owner: "if it's louder it's
 * like bigger", as in iMessage). Measured while recording, kept with the
 * message as a short word (migration 274), one letter or digit a bar.
 */

/** How many moments are kept with a note: more than any bubble draws, so each width picks its own number of bars. */
const KEPT = 48;
/** The quietest sound that lifts a bar, and a voice close to the phone, in the microphone's own decibels. */
const QUIET_DB = -48;
const LOUD_DB = -8;

/** The microphone's reading (decibels, 0 the loudest it can hear) as 0 to 1. */
export function toLevel(db: number | undefined): number {
  if (db === undefined || !Number.isFinite(db)) return 0;
  const at = Math.min(1, Math.max(0, (db - QUIET_DB) / (LOUD_DB - QUIET_DB)));
  // Curved, so talking and shouting look different, not both near the top.
  return at ** 1.4;
}

/** The same sound in `count` bars: each bar is the loudest moment it covers, softened by the rest of them. */
export function toBars(levels: number[], count: number): number[] {
  if (!levels.length || count <= 0) return [];
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * levels.length) / count);
    const part = levels.slice(from, Math.max(from + 1, Math.floor(((i + 1) * levels.length) / count)));
    const average = part.reduce((sum, v) => sum + v, 0) / part.length;
    return 0.6 * Math.max(...part) + 0.4 * average;
  });
}

/** What goes with the message: 48 bars, "0" for silence to "z" for the note's loudest moment. Undefined with nothing measured. */
export function packLevels(levels: number[]): string | undefined {
  const bars = toBars(levels, KEPT);
  const top = Math.max(0, ...bars);
  if (!top) return undefined;
  // Measured against the note's own loudest moment, so a quiet talker's bars still rise and fall;
  // a near-silent note stays low rather than having its hiss drawn as speech.
  const scale = Math.max(top, 0.25);
  return bars.map((v) => Math.round((v / scale) * 35).toString(36)).join('');
}

/** A message's kept bars, 0 to 1 each. Undefined for a note from before they were kept, or anything malformed. */
export function readLevels(packed: unknown): number[] | undefined {
  if (typeof packed !== 'string' || !/^[0-9a-z]{1,64}$/.test(packed)) return undefined;
  return [...packed].map((c) => parseInt(c, 36) / 35);
}
