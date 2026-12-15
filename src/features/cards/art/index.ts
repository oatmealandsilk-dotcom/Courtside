import type { CardArt } from '../cardArt';
import { ART as A } from './A';
import { ART as B } from './B';
import { ART as C } from './C';
import { ART as D } from './D';
import { ART as TODAY } from './today';
import type { CardArtSet } from './types';

/** Every direction of the cards' art, by its switch name (cardArt.ts): each lives in its own file. */
export const ART_SETS: Record<CardArt, CardArtSet> = { today: TODAY, A, B, C, D };

export const artSet = (id: CardArt): CardArtSet => ART_SETS[id] ?? TODAY;
