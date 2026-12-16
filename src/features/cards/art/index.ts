import type { CardArt } from '../cardArt';
import { ART as B } from './B';
import { ART as TODAY } from './today';
import type { CardArtSet } from './types';

/** The cards' art by its switch name (cardArt.ts): B, the cards' own, and today's October art to go back to. */
export const ART_SETS: Record<CardArt, CardArtSet> = { today: TODAY, B };

export const artSet = (id: CardArt): CardArtSet => ART_SETS[id] ?? B;
