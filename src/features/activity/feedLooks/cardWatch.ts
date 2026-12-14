import type { PaneMotion } from '@/components/ui/PaneScroller';

/** What the list's clip cards are doing on screen, told to its chooser (ActivitiesList's useGalleryFeed), by post id. */
export interface CardWatchTold {
  /** The clip cards with any of their picture on screen. */
  onVisible: (ids: string[]) => void;
  /** Those with enough of it on screen, long enough, to play. `atEnd`: the list can go no further down. */
  onPlayable: (ids: string[], atEnd: boolean) => void;
  /** The list moving (and how) or at rest. */
  onMoving: (moving: boolean, how?: PaneMotion) => void;
}
/** A clip card's picture, handed over while it is on the page; returns the way to take it back. */
export type CardWatch = (id: string, picture: unknown) => () => void;

/** The browser's eye on a list's clip cards (cardWatch.web.ts). On a phone the list itself says what is on screen (FlatList's viewability, PaneScroller's motion): nothing here. */
export function useCardWatch(_on: boolean, _rule: { shown: number; settleMs: number }, _told: CardWatchTold): CardWatch | null {
  return null;
}
