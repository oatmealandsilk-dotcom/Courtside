import type React from 'react';

import type { CardLook } from '@/components/session/SessionCard';
import type { ThemeName } from '@/theme/ThemeProvider';
import type { CardArt } from '../cardArt';
import type { CardTier } from '../tiers';

/**
 * What one direction of card art supplies (art/today.tsx, art/A.tsx .. art/D.tsx). The card's format is not here:
 * CollectibleCard lays out the same words in the same places on every card, and asks the art only for
 *   - `look`: the colours of the card's ground, edge and words on this court (the words may change colour so they
 *     read on the new picture, never size, weight or place), and
 *   - `Face`: the picture, laid under the words, filling the card and clipped to its corner.
 */
export interface CardArtSet {
  id: CardArt;
  /** One line on what this direction is, for the gallery's heading. */
  idea: string;
  look: (tier: CardTier, theme: ThemeName) => TierLook;
  Face: (props: CardFaceProps) => React.ReactElement | null;
}

/** A card's colours: the session box's (CardLook), and how wide its edge is. */
export type TierLook = CardLook & {
  /** The edge's width, in `border`: 0 for none, StyleSheet.hairlineWidth, 1... */
  edge: number;
};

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
}
