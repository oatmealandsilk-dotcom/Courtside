import type { CoachSpecialty } from '@/data/types';
import { cutWords } from '@/lib/cutWords';

/*
 * The words of the new Coaching pages, worked out with nothing drawn: what a coach teaches, and an answer cut to the
 * lines it has with "… more" on the end. Tried on made-up words in scripts/coaching-check.mjs.
 */

/** One word under a coach's face. */
const ONE_WORD: Record<CoachSpecialty, string> = {
  serve: 'Serve', forehand: 'Forehand', backhand: 'Backhand', volleys: 'Volleys', footwork: 'Footwork',
  strategy: 'Strategy', mental: 'Mental', fitness: 'Fitness', juniors: 'Juniors',
};
/** The same inside a sentence: "Teaches serve, the mental game". */
const IN_A_LINE: Record<CoachSpecialty, string> = {
  serve: 'serve', forehand: 'forehand', backhand: 'backhand', volleys: 'volleys', footwork: 'footwork',
  strategy: 'strategy', mental: 'the mental game', fitness: 'fitness', juniors: 'juniors',
};

/**
 * The one word a face carries: the first thing they teach that is about the game. "Juniors" says who, not what, so it
 * stands only when there is nothing else.
 */
export function oneWord(specialties: CoachSpecialty[]): string {
  const pick = specialties.find((s) => s !== 'juniors') ?? specialties[0];
  return pick ? ONE_WORD[pick] ?? pick : '';
}

/** "Teaches serve, strategy, footwork", or nothing when they never said. */
export const teachesLine = (specialties: CoachSpecialty[]) => (specialties.length ? `Teaches ${specialties.map((s) => IN_A_LINE[s] ?? s).join(', ')}` : '');

/** "Tomás Herrera" → "Tomás". */
export const firstOf = (name: string | undefined, otherwise: string) => name?.trim().split(/\s+/)[0] || otherwise;

/** Line breaks and runs of spaces closed up, so two lines on show are two lines of words. */
export const oneParagraph = (s: string) => s.replace(/\s+/g, ' ').trim();

/*
 * How wide each letter of the iPhone's own font is at 14 points, in thousandths of the size: from the space to "~",
 * then ’ ‘ “ ” … and ·. The font draws its letters a hair closer as it gets bigger (5 thousandths a point).
 */
const FROM = 32;
const WIDTHS = [271, 300, 467, 619, 619, 915, 701, 286, 371, 371, 461, 619, 286, 461, 286, 294, 619, 453, 593, 616, 633, 607, 626, 559, 628, 626, 286, 286, 619, 619, 619, 502, 907, 663, 646, 705, 716, 585, 562, 736, 731, 257, 527, 648, 557, 863, 731, 761, 625, 761, 643, 626, 623, 727, 663, 957, 668, 645, 651, 371, 294, 371, 619, 573, 489, 541, 604, 549, 604, 561, 351, 599, 578, 236, 236, 532, 242, 859, 573, 580, 600, 599, 370, 513, 353, 573, 531, 764, 514, 532, 528, 371, 248, 371, 619];
const ALSO: Record<string, number> = { '’': 286, '‘': 286, '“': 448, '”': 448, '…': 794, '·': 286, ' ': 271 };
/** A medium-weight word is this much wider than the same one at regular weight. */
const MEDIUM = 1.025;

function letter(c: string): number {
  const known = ALSO[c];
  if (known) return known;
  const code = c.codePointAt(0) ?? 0;
  const plain = WIDTHS[code - FROM];
  if (plain) return plain;
  // "é" is as wide as "e".
  const bare = c.normalize('NFD').charCodeAt(0);
  if (code < 0x250 && bare !== code && WIDTHS[bare - FROM]) return WIDTHS[bare - FROM];
  // Other alphabets and letters not in the table, then Chinese, Japanese, Korean and emoji, a full square and a bit.
  return code < 0x1100 ? 640 : 1250;
}

/** How wide some words are on one line, in points. Near enough to cut by, not to lay out by. */
export function widthOf(words: string, size: number, medium = false): number {
  let sum = 0;
  let n = 0;
  for (const c of words) { sum += letter(c); n += 1; }
  return ((sum * (medium ? MEDIUM : 1) + n * (14 - size) * 5) * size) / 1000;
}

/**
 * Every line is taken to be a little shorter than it is, so a guess a little short never pushes "more" off the end.
 * Against the real font the widths above are right to within half a point a line at the sizes drawn here; larger text
 * (the phone's Text Size) is off by up to 3.
 */
const safe = (size: number) => (size > 16 ? 0.98 : 0.995);
export const MORE = '… more';

/**
 * Some words cut to the lines they have: whole, or ending on a whole word with room for "… more" after it. Worked out
 * from how wide the letters are, not by drawing and measuring, so the first frame is already the right one on an
 * iPhone, an Android phone and the website alike. (The Text still carries its own line limit for a font it does not
 * know.)
 *
 * `width`: the line's width in points. `size`: the letters' size as drawn (with the phone's larger text counted in).
 * `lead`: how much of the first line is taken by the name in front.
 */
export function cutToLines(words: string, { width, size, lines, lead = 0 }: { width: number; size: number; lines: number; lead?: number }): { text: string; cut: boolean } {
  const room = width * safe(size);
  const space = widthOf(' ', size);
  const tail = widthOf(MORE, size);
  // No more letters than could ever fit are looked at, however long the answer.
  const most = Math.ceil((room * lines) / (size * 0.2));
  const parts = cutWords(words, most).split(' ');
  let line = 1;
  let x = lead;
  let fits = 0;
  for (let i = 0; i < parts.length; i += 1) {
    const w = widthOf(parts[i], size);
    const at = x ? x + space : 0;
    if (at + w <= room) x = at + w;
    else {
      // A word longer than a line (a link) is broken across them.
      const over = w > room ? Math.floor(w / room) : 0;
      line += (x ? 1 : 0) + over;
      x = w - over * room;
    }
    if (line > lines) break;
    // Cut after this word, "… more" still has a place on the last line.
    if (line < lines || x + tail <= room) fits = i + 1;
    if (i === parts.length - 1 && words.length <= most) return { text: words, cut: false };
  }
  let kept = parts.slice(0, fits).join(' ');
  // Not one whole word fits (a language written without spaces, or a link): cut between letters.
  if (!kept) {
    let left = room * lines - lead - tail - size;
    for (const c of parts[0]) { left -= widthOf(c, size); if (left < 0) break; kept += c; }
    kept = cutWords(parts[0], kept.length);
  }
  // Never a comma or a full stop right before the "…" ("shoulder.…" read as four dots).
  return { text: kept.replace(/[\s,;:.–—-]+$/u, ''), cut: true };
}
