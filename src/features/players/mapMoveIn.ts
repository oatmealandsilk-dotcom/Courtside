import type { LatLng } from '@/features/players/positions';
import type { CanvasMarker } from '@/components/map/pinEngine';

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
  /**
   * The bridge (moveIn's MAP_BRIDGE), when the card had everything for it at the tap; otherwise none of these, and the
   * full map opens as the first move in did (the card's picture on the map's paper).
   */
  bridge?: MapBridge;
  at: number;
}

/** The map's bridge: where the card was, and what it showed, to the point. */
export interface MapBridge {
  /** The card's map's top on the screen (window points, measured as the finger went down), and how much of it shows (above Open to hit). */
  top: number;
  seen: number;
  /** Where the card's middle is from the screen's middle (points, down positive): the full map's first camera puts the card's centre there. */
  offsetY: number;
  /** The card's streets drawn the height of the screen and more (MAP_TALL_MARGIN each way), centred on the card: a picture in memory only. */
  tall: string;
  /** Its height in points (the screen's and the margins). */
  tallH: number;
  /** The card's pins as it drew them at the tap. */
  markers: CanvasMarker[];
  /**
   * Back's fold (moveIn's MAP_CLOSE_CLIP): a picture of the Community page as it was at the tap, taken before Apple's zoom
   * starts (memory only), and where it lies on the screen; none when it could not be had (then Back is Apple's own close).
   */
  page?: Promise<PagePicture | null>;
  /**
   * What that picture rests on, as it was at the tap: the app's own lists the Community page draws (each the same object until
   * it changes) and cardShot's people count. Back folds over the picture only while all of it is still exactly so.
   */
  pageSig?: readonly unknown[];
  pagePeople?: number;
}

/** A picture of a whole page (a JPEG data URI, held in memory only) and where it lies on the screen, in points. */
export interface PagePicture { uri: string; x: number; y: number; w: number; h: number }

/** Back folds over the picture of Community taken at the tap only this long after the tap, at most (then Apple's own close). */
export const PAGE_PIC_MAX_MS = 30000;

/** How far past the screen's top and bottom the card's map is drawn for the bridge (points): a card further than this from the screen's middle opens as before. */
export const MAP_TALL_MARGIN = 120;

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
