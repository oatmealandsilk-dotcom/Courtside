import type Ionicons from '@expo/vector-icons/Ionicons';

import type { GroupColor, GroupLook } from '@/data/types';
import { mixHex } from '@/features/activity/zones';
import { colors, pageIsDark, readsOn, withAlpha, type lightColors } from '@/theme';

/*
 * A group's face (migration 73), in one place: the colours a group can
 * have, the emoji offered for it, and how a look turns into the colours a
 * tile is drawn in on the theme of the moment.
 *
 * A colour is stored by name, never as a hex value, and each name is one of
 * the theme's own slots, so every palette (light, Night and the four city
 * courts) draws it in its own shade: Paris's clay is its own clay, New
 * York's accent is its yellow. The server keeps the same list
 * (feed_group_color_ok).
 */

type Slot = keyof typeof lightColors;

// Gold and rose are the theme's decoration-only colours (sun, rose), never
// its warning and error colours, so a group's tile never looks like an error
// next to a red error line. The stored names stay 'gold' and 'red'.
export const GROUP_COLORS: { id: GroupColor; slot: Slot; label: string }[] = [
  { id: 'accent', slot: 'brand', label: 'Court green' },
  { id: 'grass', slot: 'grass', label: 'Grass' },
  { id: 'hard', slot: 'hard', label: 'Hard court blue' },
  { id: 'clay', slot: 'clay', label: 'Clay' },
  { id: 'gold', slot: 'sun', label: 'Gold' },
  { id: 'red', slot: 'rose', label: 'Rose' },
  { id: 'ink', slot: 'text', label: 'Ink' },
];

/** A colour's name as said on the theme of the moment: the text colour is ink on a light page and chalk on a dark one. */
export const colorLabel = (c: { id: GroupColor; label: string }) => (c.id === 'ink' && pageIsDark() ? 'Chalk' : c.label);

const slotOf = (c?: GroupColor): Slot => GROUP_COLORS.find((x) => x.id === c)?.slot ?? 'brand';

/** The colour of a look on the theme of the moment. */
export const lookTint = (look?: GroupLook | null) => colors[slotOf(look?.color)];

/**
 * The ground under a tile's letters: a wash of their own colour over whatever the tile sits on. Where that leaves them
 * fainter than 3 to 1 on the page, a card or a sheet (New York's blue, Paris's clay and the light theme's gold were, sweep
 * Dec 29), the same wash is laid as a solid colour on the card's own shade, or on the page's where that one lets them read,
 * and thinned until they do. The letters stay as they are.
 */
function groundUnder(ink: string, alpha: number): string {
  if ([colors.bg, colors.surface, colors.bgElevated].every((place) => readsOn(ink, mixHex(place, ink, alpha), 3))) return withAlpha(ink, alpha);
  const tries = [alpha, alpha * 0.75, alpha / 2, alpha / 4].flatMap((thin) => [mixHex(colors.surface, ink, thin), mixHex(colors.bg, ink, thin)]);
  return tries.find((ground) => readsOn(ink, ground, 3)) ?? withAlpha(ink, alpha / 4);
}

/**
 * A tile's ground and the letters on it: a soft wash of the colour (the
 * accent's is the theme's own brandDim, as the tile always was) with the
 * letters in the full colour. Soft rather than solid, so a row of tiles
 * stays calm and an icon reads on it in every theme, Night included.
 */
export function tileColors(look?: GroupLook | null): { ground: string; ink: string } {
  const slot = slotOf(look?.color);
  if (slot === 'brand') return { ground: colors.brandDim, ink: colors.brand };
  return { ground: groundUnder(colors[slot], slot === 'text' ? 0.1 : 0.18), ink: colors[slot] };
}

/**
 * The colours offered on the theme of the moment, leaving out any that is
 * the same shade as one before it there (Melbourne's accent is its
 * hard-court blue). `also` names the colours folded into a swatch, so a
 * group saved as one of them still shows that swatch as chosen.
 */
export function colorChoices(): { id: GroupColor; label: string; hex: string; also: GroupColor[] }[] {
  const out: { id: GroupColor; label: string; hex: string; also: GroupColor[] }[] = [];
  for (const c of GROUP_COLORS) {
    const hex = colors[c.slot];
    const same = out.find((o) => o.hex.toLowerCase() === hex.toLowerCase());
    if (same) same.also.push(c.id);
    else out.push({ id: c.id, label: colorLabel(c), hex, also: [] });
  }
  return out;
}

/** Offered for a group's face: tennis first, then the moods a crew names itself by. */
export const GROUP_EMOJI = ['🎾', '🏆', '🔥', '⚡️', '☀️', '🌙', '☕️', '🍻', '🎯', '💪', '🌴', '🏙️', '🦁', '🐐', '⭐️', '🥇', '🌮'] as const;

/**
 * How each one is drawn: a line icon in the group's own colour, never the
 * emoji itself (Dec 26, owner: "Don't make our app look like kid like").
 * The emoji stays what is stored, so every group keeps its choice.
 */
export const GROUP_ICONS: Record<(typeof GROUP_EMOJI)[number], { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
  '🎾': { icon: 'tennisball-outline', label: 'Tennis ball' },
  '🏆': { icon: 'trophy-outline', label: 'Trophy' },
  '🔥': { icon: 'flame-outline', label: 'Flame' },
  '⚡️': { icon: 'flash-outline', label: 'Lightning' },
  '☀️': { icon: 'sunny-outline', label: 'Sun' },
  '🌙': { icon: 'moon-outline', label: 'Moon' },
  '☕️': { icon: 'cafe-outline', label: 'Coffee' },
  '🍻': { icon: 'beer-outline', label: 'Beer' },
  '🎯': { icon: 'locate-outline', label: 'Target' },
  '💪': { icon: 'barbell-outline', label: 'Barbell' },
  '🌴': { icon: 'leaf-outline', label: 'Leaf' },
  '🏙️': { icon: 'business-outline', label: 'City' },
  '🦁': { icon: 'paw-outline', label: 'Paw' },
  '🐐': { icon: 'ribbon-outline', label: 'Ribbon' },
  '⭐️': { icon: 'star-outline', label: 'Star' },
  '🥇': { icon: 'medal-outline', label: 'Medal' },
  '🌮': { icon: 'restaurant-outline', label: 'Food' },
};

/** The icon for a stored emoji; undefined for one this version does not know. */
export const groupIcon = (emoji?: string) => (emoji ? (GROUP_ICONS as Record<string, { icon: keyof typeof Ionicons.glyphMap; label: string } | undefined>)[emoji] : undefined);

/** An emoji the server will take (feed_group_emoji_ok): exactly one of the app's own, nothing else. */
export const emojiOk = (e?: string) => !e || (GROUP_EMOJI as readonly string[]).includes(e);

/** Two looks the same, for "has anything changed". */
export const sameLook = (a?: GroupLook | null, b?: GroupLook | null) =>
  (a?.color ?? 'accent') === (b?.color ?? 'accent') && (a?.emoji ?? '') === (b?.emoji ?? '') && (a?.photoUrl ?? '') === (b?.photoUrl ?? '');

/** The look as the server stores it: nothing for the default parts. */
export const plainLook = (look?: GroupLook | null): GroupLook => ({
  ...(look?.color && look.color !== 'accent' ? { color: look.color } : {}),
  ...(look?.emoji ? { emoji: look.emoji } : {}),
  ...(look?.photoUrl ? { photoUrl: look.photoUrl } : {}),
});

/** What a screen reader says about a group's face. */
export function lookWords(look?: GroupLook | null): string {
  if (look?.photoUrl) return 'its photo';
  const found = GROUP_COLORS.find((c) => c.id === (look?.color ?? 'accent'));
  const color = found ? colorLabel(found) : 'Court green';
  return look?.emoji ? `${groupIcon(look.emoji)?.label ?? 'an icon'} on ${color.toLowerCase()}` : `initials on ${color.toLowerCase()}`;
}

/** A look read from the server's row (migration 73), or nothing before it runs. */
export function lookFrom(row: { color?: string | null; emoji?: string | null; photo?: string | null }): GroupLook | undefined {
  const color = GROUP_COLORS.some((c) => c.id === row.color) ? (row.color as GroupColor) : undefined;
  const look = plainLook({ color, emoji: row.emoji && emojiOk(row.emoji) ? row.emoji : undefined, photoUrl: row.photo ?? undefined });
  return Object.keys(look).length ? look : undefined;
}
