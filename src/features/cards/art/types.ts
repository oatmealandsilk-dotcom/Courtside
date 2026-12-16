import type React from 'react';

import type { CardLook } from '@/components/session/SessionCard';
import type { ThemeName } from '@/theme/ThemeProvider';
import type { CardArt } from '../cardArt';
import type { CardDays } from '../cardDays';
import type { CardTier } from '../tiers';

/**
 * What one art of the cards supplies (art/B.tsx, the cards' own; art/today.tsx, October's, kept to go back to). The
 * card's format is not here: CollectibleCard lays out the same words in the same places on every card, and asks the
 * art only for
 *   - `look`: the colours of the card's ground, edge and words on this court (the words may change colour so they
 *     read on the picture, never size, weight or place),
 *   - `Face`: the picture, laid under the words, filling the card and clipped to its corner, and
 *   - `spoken`: what the picture says to a screen reader, added to the card's own words (none for a picture that
 *     says nothing).
 */
export interface CardArtSet {
  id: CardArt;
  /** One line on what this art is, for the gallery's heading. */
  idea: string;
  look: (tier: CardTier, theme: ThemeName) => TierLook;
  Face: (props: CardFaceProps) => React.ReactElement | null;
  spoken?: (tier: CardTier, days: CardDays, joinedAt: string) => string | null;
}

/** A card's colours: the session box's (CardLook), and how wide its edge is. */
export type TierLook = CardLook & {
  /** The edge's width, in `border`: 0 for none, StyleSheet.hairlineWidth, 1... */
  edge: number;
};

/** A block of a card's words, in the card's own points from its top left corner. */
export interface WordBox { x: number; y: number; w: number; h: number }

/**
 * Where a card's words are, as laid out (CollectibleCard measures them): the head row, the rating, how they play and
 * the numbers. A row that runs to the card's edge is given as reaching past it, and the numbers as everything from
 * their hairline down. A picture keeps clear of every one of them.
 */
export interface CardRoom { words: readonly WordBox[] }

export interface CardFaceProps {
  tier: CardTier;
  /** This card's colours, from the same art's `look`. */
  look: TierLook;
  /** The court it is drawn on (the app's, or the gallery's for that section). Take court colours by this, never from the live `colors`. */
  theme: ThemeName;
  /** When the player joined (ISO), for the Welcome card's month. */
  joinedAt: string;
  /** The card's corner: clips, edges and inner lines follow it. */
  radius: number;
  /** Every movement held on its resting frame (the gallery's pictures, ?still=1). */
  still: boolean;
  /** The player's last 30 days, as the person looking at the card may see them (cardDays.ts). */
  days: CardDays;
  /** Where the card's words are, once they are laid out; null until then. */
  room: CardRoom | null;
}
