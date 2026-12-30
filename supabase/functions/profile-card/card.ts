// The drawing itself: a player's card as one SVG, 1200 x 1200. No network and
// no Deno here, so it can be drawn and looked at on any computer.
//
// The look (Dec 28, owner's pick, after Hypelist's share card): their own
// photo, blurred, is the whole background, so every card is different; their
// face in a big circle, then their name, level and town.

export const W = 1200;
export const H = 1200;
const ROOM = W - 2 * 90;
const FACE = 600;
const RING = 14;
/** The background is worked out this small, then stretched: a blur that wide has no detail to lose, and it is quick. */
export const SMALL = 60;
/** The rows of it (of SMALL) that lie behind the words. */
const WORDS = [40, 56];

export interface Player {
  id: string;
  name: string;
  handle: string;
  /** "Raleigh, NC" */
  location?: string;
  isCoach?: boolean;
  /** NTRP, UTR or ITF, with its number: only a rating a stranger may see as checked. */
  system?: string;
  rating?: number;
  /** Their picture as a data: address, or nothing. */
  photo?: string;
  /** The blurred background made from it (smallSvg, then backdrop), as a data: address. */
  behind?: string;
  /** An invite's card: what the name did ("invited you to hit"), in place of the level and town. */
  invite?: string;
}

/** How wide some words come out, in pixels. */
export type Measure = (text: string, size: number, weight: 500 | 600) => number;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Only letters the card's font has (Latin, Greek, Cyrillic): emoji and the rest would come out as empty boxes. */
const drawable = (s: unknown) => String(s ?? '').normalize('NFC')
  .replace(/[^\u0020-\u007E\u00A0-\u024F\u0370-\u03FF\u0400-\u045F\u1E00-\u1EFF\u2010-\u2026]/gu, '').replace(/\s+/g, ' ').trim();
/** A name in letters the font lacks (陈伟) is not half drawn: the @handle stands in for it. */
export const cardName = (p: Pick<Player, 'name' | 'handle'>) => {
  const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;
  const clean = drawable(p.name);
  return clean && letters(clean) === letters(p.name.normalize('NFC')) ? clean : `@${drawable(p.handle) || 'player'}`;
};

export function levelOf(system?: string, rating?: number): string {
  if (!system || !['NTRP', 'UTR', 'ITF'].includes(system) || typeof rating !== 'number' || !Number.isFinite(rating)) return '';
  return system === 'ITF' ? String(Math.round(rating)) : rating.toFixed(1);
}

/** Cut to the room there is, with an ellipsis. */
function cut(text: string, size: number, weight: 500 | 600, measure: Measure): string {
  if (measure(text, size, weight) <= ROOM) return text;
  let s = text;
  while (s.length > 1 && measure(`${s}…`, size, weight) > ROOM) s = s.slice(0, -1).trimEnd();
  return `${s}…`;
}

/** The name as large as it fits: on one line, else two, else smaller. */
function nameLines(name: string, measure: Measure): { lines: string[]; size: number } {
  const words = name.split(' ');
  const fits = (t: string, size: number) => measure(t, size, 600) <= ROOM;
  for (const size of [116, 104, 92, 80]) if (fits(name, size)) return { lines: [name], size };
  for (const size of [92, 80, 68]) {
    // Two lines, split where they come out most even.
    const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
      .filter((pair) => pair.every((t) => fits(t, size)))
      .sort((a, b) => Math.abs(a[0].length - a[1].length) - Math.abs(b[0].length - b[1].length));
    if (splits.length) return { lines: splits[0], size };
  }
  return { lines: [cut(name, 68, 600, measure)], size: 68 };
}

/** Their photo alone, tiny and blurred: drawn first, then its pixels go through `backdrop`. */
export const smallSvg = (photo: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SMALL}" height="${SMALL}">
<defs><filter id="b" x="-30" y="-30" width="${SMALL + 60}" height="${SMALL + 60}" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="4.5"/></filter></defs>
<rect width="${SMALL}" height="${SMALL}" fill="#26272a"/>
<g filter="url(#b)"><image x="-20" y="-20" width="${SMALL + 40}" height="${SMALL + 40}" preserveAspectRatio="xMidYMid slice" href="${photo}"/></g></svg>`;

const linear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const light = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/**
 * The tiny blurred photo made ready to stand behind white words: dimmed just
 * enough that white reads at 4.5 to 1 on the brightest spot behind them (a
 * white shirt, a bright sky), then its colours made stronger, in that order,
 * so a pale sky comes out blue and not grey.
 */
export function backdrop(rgba: Uint8Array): Uint8Array {
  const out = new Uint8Array(rgba);
  const shade = (by: number, from: number, to: number) => {
    let top = 0;
    for (let i = from; i < to; i += 4) {
      const grey = by * (0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]);
      for (let c = 0; c < 3; c += 1) out[i + c] = Math.max(0, Math.min(255, Math.round(grey + (rgba[i + c] * by - grey) * 2.6)));
      out[i + 3] = 255;
      top = Math.max(top, light(out[i], out[i + 1], out[i + 2]));
    }
    return top;
  };
  let by = 0.95;
  while (by > 0.3 && shade(by, WORDS[0] * SMALL * 4, WORDS[1] * SMALL * 4) > 0.17) by -= 0.02;
  shade(by, 0, out.length);
  return out;
}

export function cardSvg(p: Player, measure: Measure): string {
  const text = (t: string, y: number, size: number, weight: 500 | 600, fill: string, extra = '') =>
    `<text x="${W / 2}" y="${y}" text-anchor="middle" font-family="Inter" font-weight="${weight}" font-size="${size}" fill="${fill}" ${extra}>${esc(t)}</text>`;

  const name = cardName(p);
  const { lines, size } = nameLines(name, measure);
  const level = levelOf(p.system, p.rating);
  const facts = p.invite || [p.isCoach ? 'Coach' : '', level && `${p.system} ${level}`, drawable(p.location)].filter(Boolean).join(' · ');

  // Face, name and facts are one group, set in the middle of the card.
  const line = size * 1.06;
  const tall = FACE + 60 + lines.length * line + (facts ? 78 : 0);
  const top = (H - tall) / 2;
  const cy = top + FACE / 2;
  let y = top + FACE + 60 + size * 0.86;
  const words: string[] = [];
  for (const l of lines) { words.push(text(l, y, size, 600, '#fff', `letter-spacing="${-size * 0.03}"`)); y += line; }
  if (facts) words.push(text(cut(facts, 50, 500, measure), y - line + 82, 50, 500, '#fff'));

  // (Hawaii's mark and its like count as letters to a computer: ʻIolani is I. The app's own rule, src/lib/format.ts.)
  const initials = (name.replace(/[\u02b9-\u02bf]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join('') || '?').toUpperCase();
  const at = (r: number) => `x="${W / 2 - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><clipPath id="face"><circle cx="${W / 2}" cy="${cy}" r="${FACE / 2}"/></clipPath>
<radialGradient id="plain" cx="0.3" cy="0.1" r="1.1"><stop offset="0" stop-color="#5b6068"/><stop offset="0.55" stop-color="#2f3238"/><stop offset="1" stop-color="#17181b"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#plain)"/>
${p.behind ? `<image x="-20" y="-20" width="${W + 40}" height="${H + 40}" preserveAspectRatio="none" href="${p.behind}"/>` : ''}
<circle cx="${W / 2}" cy="${cy}" r="${FACE / 2 + RING}" fill="#fff"/>
${p.photo
    ? `<image ${at(FACE / 2)} clip-path="url(#face)" preserveAspectRatio="xMidYMid slice" href="${p.photo}"/>`
    : text(initials, cy + 80, 220, 600, '#17181b', 'letter-spacing="-8"')}
${words.join('\n')}
</svg>`;
}
