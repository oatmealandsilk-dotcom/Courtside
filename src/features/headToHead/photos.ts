import type { ID } from '@/data/types';

/*
 * The tall photo on each half of the head to head. A stand-in until the photo bank is in (features/photoBank:
 * useMatchPhoto, pickFromBank, setMatchPhoto), with its shapes: nobody has a match photo yet, so each half shows the
 * player's profile picture.
 */
export type MatchPhoto = { uri: string; width: number; height: number; focus: { x: number; y: number } };

export const useMatchPhoto = (_userId: ID | undefined): MatchPhoto | null => null;
