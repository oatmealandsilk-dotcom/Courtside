import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * The profile polish (Nov 29, owner, on his own Profile: "Everything under the profile line needs to be /impeccable").
 * Refinement only, under the "Profile @handle" header, on your own Profile and on a player's page: the same design,
 * colours, words and behaviour, set on one gutter and the app's spacing scale.
 *
 *  - the header's seam: a hairline under "Profile @handle" once the page has scrolled under it (iOS's own nav bar edge)
 *  - the Tennis profile card: the system (UTR, NTRP) level with the rating's top, the three numbers in equal thirds
 *  - Coach studio / Saved: a hairline edge like the card above it, over the theme's own lift; hairlines inset past the
 *    icons as Settings' list has them (the icons keep today's colours)
 *  - a player's page: the Head to head card wears the same hairline edge
 *  - the grid: flush with the page's edges, an even 2pt gap, the pin and the play mark on one line, every mark 6 in
 *  - a player's page: the name and the follower numbers at your own profile's weights, the same grid
 *  - followers / following: a 44pt tap target (nothing moves); VoiceOver hears the section row as one set of tabs
 *  - the loading page's section row as tall as the real one, its first row of tiles drawn as the polished grid
 *
 * LIVE for everyone (Nov 29, owner, after the today-vs-new pictures: "ship profile polish"): the website, the iPhone
 * and Android, store builds included.
 *
 * Rollback: PROFILE_POLISH_LIVE = false, then an update (the app is then exactly as it was before Nov 29).
 */
export const PROFILE_POLISH_LIVE = true;

/**
 * The demo website (no Supabase) can still show today's profile for comparison pictures: ?profilepolish=0 in its
 * address (?profilepolish=1 the polish). A demo build can set EXPO_PUBLIC_PROFILE_POLISH=0|1. The live website and
 * the store apps always follow PROFILE_POLISH_LIVE.
 */
function lookOn(): boolean {
  if (isSupabaseConfigured) return PROFILE_POLISH_LIVE;
  const built = process.env.EXPO_PUBLIC_PROFILE_POLISH;
  let on = built === '0' || built === '1' ? built === '1' : PROFILE_POLISH_LIVE;
  if (Platform.OS !== 'web' || typeof window === 'undefined') return on;
  try {
    const asked = new URLSearchParams(window.location.search).get('profilepolish');
    if (asked === '0' || asked === '1') on = asked === '1';
  } catch { /* no address: the default */ }
  return on;
}

/** Whether the polished profile is drawn (read once, as the app opens). */
export const PROFILE_POLISH = lookOn();

/** Followers and following: a 44pt tall target round each, with nothing on the page moving. */
export const FOLLOW_SLOP = { top: 13, bottom: 13 } as const;

/** The gap between grid tiles (today: each tile's 1pt edge in the page's colour, so 2 between and 1 at the page's edges). */
export const GRID_GAP = 2;

/** How far in from a grid tile's corner its marks sit: the pin, the play mark, the stacked-photos mark, the view count. */
export const TILE_MARK_INSET = 6;

/** The pin's disc (TilePin): the play and stacked-photos marks are centred in a box this size, so all sit on one line. */
export const TILE_MARK_BOX = 22;

/**
 * A tile's width for three across `width` with GRID_GAP between them and none at the edges, floored to whole device
 * pixels so three always fit on a line; the third tile of each row grows into what is left (gridTileStyle), so the
 * grid's right edge lands exactly on the page's.
 */
export function gridTile(width: number, scale: number): number {
  return Math.max(0, Math.floor(((width - GRID_GAP * 2) / 3) * scale) / scale);
}

/** The play mark (14pt) and the stacked-photos mark (14pt) in the pin's box, so their middles sit on the pin's. */
export const TILE_MARK_CENTRED = TILE_MARK_INSET + (TILE_MARK_BOX - 14) / 2;

/**
 * The view count's place: the play glyph's drawn edge (Ionicons' "play" starts about 2pt into its 10pt box) on the
 * pin's left edge, and the numerals' baseline as far up from the bottom as the pin's disc is down from the top.
 */
export const TILE_VIEWS_INSET = { left: TILE_MARK_INSET - 2, bottom: TILE_MARK_INSET - 3 } as const;

/** A grid tile's size, the `i`th of its grid: the third of each row takes the line's last pixels. */
export function gridTileStyle(i: number, width: number, height: number) {
  return i % 3 === 2 ? { width, height, flexGrow: 1 } : { width, height };
}
