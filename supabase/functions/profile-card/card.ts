// The drawing itself: a player's card as one SVG, 1200 x 630. No network and
// no Deno here, so it can be drawn and looked at on any computer.

export const W = 1200;
export const H = 630;
const PHOTO = 630;
const LEFT = PHOTO + 64;
const ROOM = W - LEFT - 56;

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
}

/** How wide some words come out, in pixels. */
export type Measure = (text: string, size: number, weight: 500 | 600) => number;

const CREAM = '#FAF8F0';
const GREEN = '#3F7049';
const QUIET = '#D3DFCF';
// The app's own quiet tones for a face with no photo (avatarTint1-6 in src/theme), picked the same way (quietTintFor).
const TINTS = ['#DCE3D3', '#E8DFCC', '#ECD9D0', '#D6DFE4', '#E0DAE3', '#E2E0CF'];
const tint = (seed: string) => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  return TINTS[hash % TINTS.length];
};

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
  for (const size of [84, 76, 68, 60, 52]) {
    const fits = (s: string) => measure(s, size, 600) <= ROOM;
    if (fits(name)) return { lines: [name], size };
    // Two lines, split where they come out most even.
    const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
      .filter((pair) => pair.every(fits))
      .sort((a, b) => Math.abs(a[0].length - a[1].length) - Math.abs(b[0].length - b[1].length));
    if (splits.length) return { lines: splits[0], size };
  }
  return { lines: [cut(name, 52, 600, measure)], size: 52 };
}

/** The logo's own shapes (assets/brand/mark-cream.svg). */
const mark = (x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size / 100})"><g transform="translate(12 0) skewX(-14)" stroke="${CREAM}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 18H63V82H20Z" stroke-width="7.5"/><path d="M20 50H63" stroke-width="5.5"/><path d="M81 14V86" stroke-width="7.5"/></g></g>`;

/** A tennis court seen from above, in thin lines, to its real proportions (78 x 36 feet), `u` pixels to the foot. */
function court(cx: number, cy: number, u: number, ink: string, opacity: number, width: number): string {
  const l = 78 * u, w = 36 * u, s = 27 * u, box = 21 * u;
  return `<g transform="translate(${cx} ${cy}) rotate(-14)" fill="none" stroke="${ink}" stroke-opacity="${opacity}" stroke-width="${width}">
<rect x="${-w / 2}" y="${-l / 2}" width="${w}" height="${l}"/>
<path d="M${-s / 2} ${-l / 2}V${l / 2}M${s / 2} ${-l / 2}V${l / 2}M${-s / 2} ${-box}H${s / 2}M${-s / 2} ${box}H${s / 2}M0 ${-box}V${box}M${-w / 2 - 3 * u} 0H${w / 2 + 3 * u}"/></g>`;
}

export function cardSvg(p: Player, measure: Measure): string {
  const text = (s: string, x: number, y: number, size: number, weight: 500 | 600, fill: string, extra = '') =>
    `<text x="${x}" y="${y}" font-family="Inter" font-weight="${weight}" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`;

  const name = cardName(p);
  const { lines, size } = nameLines(name, measure);
  const level = levelOf(p.system, p.rating);
  const place = drawable(p.location);
  const handle = name.startsWith('@') ? '' : `@${drawable(p.handle)}`;
  const under = [p.isCoach ? 'Coach' : '', handle].filter(Boolean).join(' · ');

  // The words on the right, top down: name, handle, then the level (or, with none, the town) at the foot.
  const out: string[] = [];
  let y = 64 + size * 0.74;
  for (const line of lines) { out.push(text(line, LEFT - 3, y, size, 600, CREAM, `letter-spacing="${-size * 0.03}"`)); y += size * 1.06; }
  y += 44 - size * 1.06;
  if (under) out.push(text(cut(under, 30, 500, measure), LEFT, y + 10, 30, 500, QUIET));

  if (level) {
    out.push(text(level, LEFT - 6, 452, 132, 600, CREAM, 'letter-spacing="-6"'));
    out.push(text(p.system!, LEFT + measure(level, 132, 600) - 6 * level.length + 14, 452, 34, 600, QUIET));
  }
  if (place) out.push(text(cut(place, 32, 500, measure), LEFT, 506, 32, 500, CREAM));

  const initials = (name.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join('') || '?').toUpperCase();
  const left = p.photo
    ? `<image x="0" y="0" width="${PHOTO}" height="${PHOTO}" preserveAspectRatio="xMidYMid slice" href="${p.photo}"/>`
    : `<rect width="${PHOTO}" height="${PHOTO}" fill="${tint(p.id)}"/>${court(PHOTO / 2, H / 2, 11.5, '#24251F', 0.1, 4)}
${text(initials, PHOTO / 2, H / 2 + 69, 192, 600, '#24251F', 'text-anchor="middle" letter-spacing="-6"')}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><clipPath id="photo"><rect width="${PHOTO}" height="${PHOTO}"/></clipPath><clipPath id="side"><rect x="${PHOTO}" width="${W - PHOTO}" height="${H}"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="${GREEN}"/>
<g clip-path="url(#side)">${court(1120, 330, 11.5, CREAM, 0.1, 4)}</g>
<g clip-path="url(#photo)">${left}</g>
${out.join('\n')}
${mark(LEFT - 6, 543, 40)}${text('CourtSide', LEFT + 42, 572, 27, 600, CREAM, 'letter-spacing="-0.8"')}
</svg>`;
}
