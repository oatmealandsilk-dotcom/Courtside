import type { BallTrack } from './track';

/**
 * A name as it is printed on the ball: which letters, how tall, and where each goes round it. All sizes are shares of the
 * ball's radius, and all angles are in radians round the ball from the middle of the name.
 */
export interface Print {
  /** The capitals' height. */
  tall: number;
  /** Each letter and the angle of its middle; one entry holding the whole name where its letters can't be set apart. */
  letters: { text: string; at: number }[];
  /** The whole name in one piece, in the device's own type: `span` is the room it may take. */
  whole: boolean;
  span: number;
}

// Each capital's width in thousandths of the type's size (BallPrint.ttf); its capitals are 700 tall.
const WIDE: Record<string, number> = { "'": 188, '’': 188, '-': 337, '.': 235, '0': 456, '1': 294, '2': 451, '3': 446, '4': 508, '5': 450, '6': 451, '7': 422, '8': 446, '9': 446, A: 508, B: 477, C: 470, D: 480, E: 441, F: 427, G: 473, H: 483, I: 235, J: 462, K: 505, L: 437, M: 558, N: 522, O: 479, P: 474, Q: 467, R: 481, S: 454, T: 485, U: 480, V: 506, W: 707, X: 490, Y: 492, Z: 419, Æ: 700, Œ: 700, Ø: 479, Đ: 495, Ð: 495, Ł: 450, Þ: 474, Ħ: 500, Ŋ: 522, Ŧ: 485, Ĳ: 700 };
export const CAPS = 0.7;
const TALLEST = 0.42;
/** How far round the ball a name may go: past this its ends turn out of sight. */
const ROUND = 1.3;
const ROUND_LONG = 1.5;
/** More than this and a double-barrelled name is printed by its first half. */
const LONG = 14;

const inFont = (ch: string) => { const c = ch.charCodeAt(0); return ch.length === 1 && (WIDE[ch] !== undefined || (c >= 0xc0 && c <= 0xde) || (c >= 0x100 && c <= 0x17f) || (c >= 0x218 && c <= 0x21b) || (c >= 0x1e80 && c <= 0x1ef9)); };
const widthOf = (ch: string) => WIDE[ch] ?? WIDE[ch.normalize('NFD')[0]] ?? 480;

/** Pictures typed in a name (emoji) are not printed. */
const unpictured = (s: string) => s.replace(/[\u2600-\u27BF\uFE0F\u200D\u20E3]|[\uD83C-\uD83E][\uDC00-\uDFFF]/g, '');

/** What goes on the ball: the first name, in capitals. */
export function printedName(name: string): string {
  const first = unpictured(name.normalize('NFC')).trim().split(/\s+/)[0] ?? '';
  const caps = first.toUpperCase().replace(/^[-'’.]+|[-.]+$/g, '');
  return caps.length > LONG && caps.indexOf('-') > 1 ? caps.slice(0, caps.indexOf('-')) : caps;
}

export function printOf(name: string): Print | null {
  const caps = printedName(name);
  if (!caps) return null;
  const letters = Array.from(caps);
  if (!letters.every(inFont)) {
    // Scripts whose letters join or stack are left to the device to set, in one piece.
    const n = Math.max(1, letters.length);
    const tall = Math.min(TALLEST, ROUND / (n * 0.95 / CAPS));
    return { tall, letters: [{ text: caps, at: 0 }], whole: true, span: ROUND };
  }
  const widths = letters.map((l) => widthOf(l) / 1000 / CAPS);
  const all = widths.reduce((a, b) => a + b, 0);
  const tall = Math.min(TALLEST, (letters.length > 7 ? ROUND_LONG : ROUND) / all);
  let x = -all / 2;
  return { tall, whole: false, span: all * tall, letters: letters.map((text, i) => { const at = (x + widths[i] / 2) * tall; x += widths[i]; return { text, at }; }) };
}

/** Where one letter lies on the screen: its middle, and how a step along the line and a step down it are drawn, in points for each ball radius. */
export type Laid = [x: number, y: number, ax: number, ay: number, dx: number, dy: number, facing: number, radius: number];

/**
 * Lays a letter on the ball at the video's picture `frame`, `nudge` of the footage's pictures away from it (the letters smear
 * a little either side of where they are as it rolls, as the ball itself does). `box` is where the whole video is drawn.
 */
export function layLetter(track: BallTrack, frame: number, nudge: number, at: number, box: { x: number; y: number; width: number; height: number }): Laid {
  'worklet';
  const last = track.where.length - 1;
  const f = Math.max(0, Math.min(last, Math.round(frame)));
  const k = Math.floor(f / 2);
  const to = Math.max(0, Math.min(track.turn.length - 1, k + (nudge < 0 ? -1 : 1)));
  const w = Math.abs(nudge);
  const a = track.turn[k];
  const b = track.turn[to];
  const mix = (i: number) => a[i] * (1 - w) + b[i] * w;
  let nx = mix(0), ny = mix(1), nz = mix(2);
  const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  let ux = mix(3), uy = mix(4), uz = mix(5);
  const d = ux * nx + uy * ny + uz * nz;
  ux -= nx * d; uy -= ny * d; uz -= nz * d;
  const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  // Down the letters: at right angles to both.
  const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz;
  const c = Math.cos(at), s = Math.sin(at);
  const here = track.where[f];
  const next = track.where[Math.max(0, Math.min(last, f + (nudge < 0 ? -2 : 2)))];
  const r = here[2] * box.width;
  return [
    box.x + (here[0] * (1 - w) + next[0] * w) * box.width + (c * nx + s * ux) * r,
    box.y + (here[1] * (1 - w) + next[1] * w) * box.height + (c * ny + s * uy) * r,
    (c * ux - s * nx) * r, (c * uy - s * ny) * r, wx * r, wy * r,
    c * nz + s * uz, r,
  ];
}

/** Where a video `wide` over tall is drawn so it covers the page, middle on middle. */
export function coverBox(wide: number, width: number, height: number) {
  const w = Math.max(width, height * wide);
  const h = w / wide;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/** How fast the ball is turning at a picture, 0 at rest to 1. */
export function rollingAt(track: BallTrack, frame: number): number {
  'worklet';
  const k = Math.max(1, Math.min(track.turn.length - 1, Math.floor(frame / 2)));
  const a = track.turn[k], b = track.turn[k - 1];
  const dot = a[3] * b[3] + a[4] * b[4] + a[5] * b[5];
  return Math.min(1, Math.acos(Math.max(-1, Math.min(1, dot))) / 0.1);
}
export const INK = 'rgb(40,38,32)';
export const INK_STRONG = 0.86;
/** Half the time the camera's shutter was open, in the footage's pictures. */
export const SHUTTER = 0.27;
