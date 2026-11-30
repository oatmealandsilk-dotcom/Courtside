import type { LatLng } from '@/features/players/positions';

/**
 * Community's map card moving in to the full map (features/motion/moveIn's MAP_ZOOM, Apple's zoom): what the card
 * showed at the tap, handed to the full map in memory and taken once (app/map.tsx), so the full map opens exactly where
 * the card was (its centre and zoom: the middle of the screen is the card, to the point) with the card's own picture
 * over that middle until its streets have drawn, and shrinks back into the card through that same picture. One left
 * untaken a while is dropped.
 */
export interface MapMoveIn {
  /** The card's centre and zoom. */
  center: LatLng;
  zoom: number;
  /** The card's map, in points (what lines up with the middle of the full map). */
  w: number;
  h: number;
  /** A picture of the card's map (cardShot: its streets, or with its pins when they are exactly the card's), if one is kept. */
  shot: string | null;
  at: number;
}

const HOLD_MS = 6000;
let handed: MapMoveIn | null = null;

export function handMapMoveIn(plan: Omit<MapMoveIn, 'at'>) {
  handed = { ...plan, at: Date.now() };
}

export function takeMapMoveIn(): MapMoveIn | null {
  const h = handed;
  handed = null;
  return h && Date.now() - h.at <= HOLD_MS ? h : null;
}

/** The middle of a screen W x H that the card's map lines up with: the card's size, centred (the full map is centred where the card was). */
export function mapMiddle(W: number, H: number, w: number, h: number) {
  return { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h };
}
