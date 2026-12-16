import { Platform } from 'react-native';

import { posts as demoPosts } from '@/data/mock/feed';
import { CURRENT_USER_ID, userById } from '@/data/mock/users';
import type { Post, SurfacePreference } from '@/data/types';
import { isSupabaseConfigured } from '@/lib/supabase';
import { demoAsked } from '../cardArt';

/*
 * Where direction D's picture comes from (art/D.tsx, "Your photo"): the player's own best photo, or, with none, a
 * drawing of their court's surface.
 *
 * The card's art is given only the tier, the court and when the player joined (art/types.ts), not who the player is,
 * and the format (CollectibleCard) is not touched while the directions are drawn. So for now the picture is the
 * demo's own player's, the only player the gallery draws (CardGallery: Alex Rivera), and only in the demo (no
 * Supabase), where that player is the one signed in. Anywhere else a card with no photo handed to it wears the
 * surface drawing, never someone else's photo. Were D chosen, CollectibleCard would hand the face its player's photo
 * and surface (two props, nothing on the card moving).
 */

/** A photo as the card wears it: where it is, its shape (width over height) and the point to keep in view. */
export interface CardPhoto {
  uri: string;
  aspect: number;
  /** The point of the photo kept in the card's window, from its top left (0 to 1 each way). */
  focus: { x: number; y: number };
}

/** A post's own picture: its photo, the first of its photos, or a clip's cover. */
const pictureOf = (p: Post): string | undefined => p.imageUrl ?? p.imageUrls?.[0] ?? p.thumbnailUrl;

/** A player's best photo: the picture of their most-liked post with one, the newest on a tie. */
export function bestPhoto(authorId: string, all: readonly Post[]): string | null {
  let best: Post | null = null;
  for (const p of all) {
    if (p.authorId !== authorId || !pictureOf(p)) continue;
    if (!best || p.likedBy.length > best.likedBy.length || (p.likedBy.length === best.likedBy.length && p.createdAt > best.createdAt)) best = p;
  }
  return best ? pictureOf(best) ?? null : null;
}

/**
 * A drawn picture's shape from its own size (the demo's photos are drawings, "width=800 height=1000"); a photo
 * without one is taken as a post's 4:5.
 */
function aspectOf(uri: string): number {
  if (uri.startsWith('data:image/svg+xml')) {
    const svg = decodeURIComponent(uri.slice(uri.indexOf(',') + 1));
    const w = Number(/\bwidth="(\d+(?:\.\d+)?)"/.exec(svg)?.[1]);
    const h = Number(/\bheight="(\d+(?:\.\d+)?)"/.exec(svg)?.[1]);
    if (w > 0 && h > 0) return w / h;
  }
  return 4 / 5;
}

/**
 * The address a drawing is given in: a browser's SVG picture already written out for an address ("utf8," and the
 * drawing escaped) is escaped a second time by react-native-svg's web Image (its svgDataUriPattern), which breaks
 * it; the same drawing under "charset=utf-8," is left as it is. Photos (https) are untouched.
 */
const drawable = (uri: string) => uri.replace(/^data:image\/svg\+xml;utf8,/, 'data:image/svg+xml;charset=utf-8,');

/**
 * A harsh test picture for the words check only (?cardphoto=stress on the demo website): black and white bars and
 * squares under every word, so a pass shows the words read on any photo, not just on the demo's soft one.
 */
const STRESS = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="#000"/>${Array.from({ length: 25 }, (_, i) => `<rect x="0" y="${i * 40}" width="800" height="20" fill="#fff"/>`).join('')}${Array.from({ length: 50 }, (_, i) => `<rect x="${(i % 10) * 80}" y="${Math.floor(i / 10) * 200}" width="40" height="100" fill="${i % 2 ? '#fff' : '#000'}"/>`).join('')}</svg>`)}`;

/** Where to look in a photo with no point of its own: a little above the middle, where a player's face tends to be. */
const FOCUS = { x: 0.5, y: 0.4 };

/** The demo's photo is a drawing of an empty court: its point is the net. */
const DEMO_FOCUS = { x: 0.5, y: 0.63 };

/**
 * The demo player's card photo for the gallery: their best photo (the demo's carousel, "Saturday at the park").
 * The demo website's address may ask for none (?cardphoto=none: the surface drawing every card falls back on) or for
 * the harsh test picture (?cardphoto=stress). Phones and the live website never read the address. The demo's photos
 * are drawings, which react-native-svg's Image draws in a browser but not on a phone, so a phone's demo shows the
 * surface drawing instead.
 */
export function demoCardPhoto(): CardPhoto | null {
  if (isSupabaseConfigured) return null;
  const asked = demoAsked('cardphoto');
  if (asked === 'none') return null;
  if (asked === 'stress') return { uri: STRESS, aspect: 0.8, focus: FOCUS };
  const uri = bestPhoto(CURRENT_USER_ID, demoPosts);
  if (!uri || (Platform.OS !== 'web' && uri.startsWith('data:image/svg+xml'))) return null;
  return { uri: drawable(uri), aspect: aspectOf(uri), focus: DEMO_FOCUS };
}

/** The demo player's court, for the drawing a card wears without a photo (only in the demo, as above). */
export function demoCardSurface(): SurfacePreference | undefined {
  return isSupabaseConfigured ? undefined : userById(CURRENT_USER_ID)?.profile.preferredSurface;
}

