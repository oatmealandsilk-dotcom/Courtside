import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';

import { VERIFIED } from '@/features/players/ratingProof';

/**
 * A rating's small word, to set inside the line after its number (features/players/ratingProof: ratingMark): a high
 * UTR an admin approved reads "✓ 10 verified", with a plain check (never the official account's filled green circle) in
 * the word's own ink, so it stays as quiet as "Not verified" on every page and card. Any other word is just itself.
 */
export function markWords(mark: string, size: number, color: string): React.ReactNode {
  if (!mark.endsWith(` ${VERIFIED}`)) return mark;
  return (
    <>
      <Ionicons name="checkmark" size={size} color={color} />
      {` ${mark}`}
    </>
  );
}
