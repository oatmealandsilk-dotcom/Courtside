import type { ImageSourcePropType } from 'react-native';

import type { SurfacePreference } from '@/data/types';

/**
 * The four courts on "Pick your court", all seen from the court itself in late light. Hard, clay and indoor are photographs
 * of real courts, free for commercial use (Unsplash License); who took them is in assets/courts/CREDITS.md. Grass was made
 * for the app (a 3D scene), as no free photograph of a real grass court was found. Each is a little darker at the foot,
 * where the words stand. No person, club name or sponsor is in any of them.
 */
export const COURT_PHOTOS: Record<SurfacePreference, ImageSourcePropType> = {
  hard: require('../../../../assets/courts/hard.jpg'),
  clay: require('../../../../assets/courts/clay.jpg'),
  grass: require('../../../../assets/courts/grass.jpg'),
  indoor: require('../../../../assets/courts/indoor.jpg'),
};

/** How far down each picture a shorter or wider screen looks, so the court itself is always in view. */
export const COURT_FOCUS: Record<SurfacePreference, `${number}%`> = { hard: '62%', clay: '68%', grass: '41%', indoor: '41%' };
