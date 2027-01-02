import type { BoardTrack } from './track';

/**
 * What is printed on the scoreboard's middle card: your name, VS. and OPPONENT, every word in one letter size (owner, Dec 31:
 * "Alex vs opponent should be same size"). All sizes are in the card's own measure, 818 wide and 684 tall.
 */
export const CARD = { width: 818, height: 684 } as const;
export interface BoardLine {
  text: string;
  /** The middle of its capitals, down the card. */
  y: number;
  /** Each letter and where it starts; one entry holding the whole word where its letters can't be set apart. */
  letters: { text: string; x: number }[];
  /** The whole word in one piece, in the device's own type, as wide as `room` at most. */
  whole: boolean;
}
export interface BoardPrint { size: number; lines: BoardLine[] }

// Each capital's width in thousandths of the type's size (BoardPrint.ttf); its capitals are 700 tall.
const WIDE: Record<string, number> = { "'": 170, '’': 188, '-': 331, '.': 223, '0': 453, '1': 284, '2': 438, '3': 436, '4': 484, '5': 439, '6': 440, '7': 407, '8': 440, '9': 435, A: 482, B: 470, C: 464, D: 476, E: 438, F: 421, G: 467, H: 480, I: 230, J: 452, K: 491, L: 426, M: 548, N: 514, O: 473, P: 465, Q: 461, R: 471, S: 444, T: 468, U: 479, V: 488, W: 689, X: 475, Y: 474, Z: 412, Æ: 755, Œ: 691, Ø: 554, Đ: 506, Ð: 506, Ł: 492, Þ: 465, Ħ: 480, Ŋ: 514, Ŧ: 468 };
/** The room a word has on the card, and the space between two letters. */
export const ROOM = 700;
export const GAP = 6;
const MIDDLE = 405;
const ROWS = [222, 392, 562] as const;
/** More than this and a double-barrelled name is printed by its first half. */
const LONG = 14;

const inFont = (ch: string) => { const c = ch.charCodeAt(0); return ch.length === 1 && (WIDE[ch] !== undefined || (c >= 0xc0 && c <= 0xde) || (c >= 0x100 && c <= 0x17f && ch !== 'Ĳ' && ch !== 'Ŀ') || (c >= 0x218 && c <= 0x21b) || (c >= 0x1e80 && c <= 0x1ef9)); };
const widthOf = (ch: string) => WIDE[ch] ?? WIDE[ch.normalize('NFD')[0]] ?? 480;

/** Pictures typed in a name (emoji) are not printed. */
const unpictured = (s: string) => s.replace(/[\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D\u20E3]|[\uD83C-\uD83E\uDB40][\uDC00-\uDFFF]/g, '');

/** What goes on the card: the first name, in capitals. */
export function printedName(name: string): string {
  const first = unpictured(name.normalize('NFC')).trim().split(/\s+/)[0] ?? '';
  const caps = first.toUpperCase().replace(/^[-'’.]+|[-.]+$/g, '');
  return caps.length > LONG && caps.indexOf('-') > 1 ? caps.slice(0, caps.indexOf('-')) : caps;
}

export function printOf(name: string): BoardPrint | null {
  const caps = printedName(name);
  if (!caps) return null;
  const words = [caps, 'VS.', 'OPPONENT'].map((text) => ({ text, letters: Array.from(text) }));
  const plain = words.map((w) => w.letters.every(inFont));
  const em = (letters: string[]) => letters.reduce((a, l) => a + widthOf(l), 0) / 1000;
  // The biggest size at which the longest word still fits; a word the type hasn't got fits itself (`whole`).
  const size = Math.min(...words.map((w, i) => (plain[i] ? (ROOM - GAP * (w.letters.length - 1)) / em(w.letters) : Infinity)));
  return {
    size,
    lines: words.map((w, i) => {
      if (!plain[i]) return { text: w.text, y: ROWS[i], letters: [{ text: w.text, x: MIDDLE }], whole: true };
      let x = MIDDLE - (em(w.letters) * size + GAP * (w.letters.length - 1)) / 2;
      return { text: w.text, y: ROWS[i], whole: false, letters: w.letters.map((text) => { const at = x; x += (widthOf(text) / 1000) * size + GAP; return { text, x: at }; }) };
    }),
  };
}
export const MIDDLE_X = MIDDLE;

export type Box = { x: number; y: number; width: number; height: number };
/** One line of print in one picture: a step along it and a step down it in points, and where its middle is. */
export type Placed = readonly [ax: number, ay: number, dx: number, dy: number, x: number, y: number];
export const LINES = [0, 1, 2] as const;
const UNIT = 20000;
/** How much finer than that the steps are kept (the track's own measure). */
const FINER = [400, 400, 60, 60, 1, 1];

/** A track's pictures, read once: for each, the six numbers of each of its three lines, one line after the other, as shares of the picture. */
const read = new Map<BoardTrack, number[][]>();
export function printAt(track: BoardTrack): number[][] {
  let all = read.get(track);
  if (!all) {
    const sum = new Array<number>(18).fill(0);
    all = track.lines.split(' ').map((picture) => { picture.split(',').forEach((n, i) => { sum[i] += Number(n); }); return sum.map((n, i) => n / UNIT / FINER[i % 6]); });
    read.set(track, all);
  }
  return all;
}

/** Where `line` is in the video's picture `frame`; null while the card's face isn't seen. */
export function placeLine(pictures: number[][], from: number, frame: number, line: number, box: Box): Placed | null {
  'worklet';
  const i = Math.round(frame) - from;
  if (i < 0) return null;
  const at = pictures[Math.min(pictures.length - 1, i)];
  const k = line * 6;
  return [at[k] * box.width, at[k + 1] * box.height, at[k + 2] * box.width, at[k + 3] * box.height, box.x + at[k + 4] * box.width, box.y + at[k + 5] * box.height];
}
/** The print is smeared by the card's own speed as it comes down: lighter at first, full once it has landed. */
export function inkAt(frame: number, from: number, lands: number): number {
  'worklet';
  return Math.max(0, Math.min(1, 0.55 + (0.45 * (frame - from)) / Math.max(1, lands - from)));
}

/** Where a video `wide` over tall is drawn so it covers the page, middle on middle. */
export function coverBox(wide: number, width: number, height: number): Box {
  const w = Math.max(width, height * wide);
  const h = w / wide;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/** The print's own colour in the videos' light. */
export const INK = 'rgb(29,30,36)';
