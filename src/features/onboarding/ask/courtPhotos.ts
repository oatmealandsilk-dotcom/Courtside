import type { ImageSourcePropType } from 'react-native';

import type { SurfacePreference } from '@/data/types';

/**
 * The four courts on "Pick your court", photographs of real courts: hard, clay and grass from above, and a hall seen from
 * its net, as no one can look into it from above. All are free for commercial use (Unsplash License); who took them is in
 * assets/courts/CREDITS.md. Each is a little darker at the foot, where the words stand.
 */
export const COURT_PHOTOS: Record<SurfacePreference, ImageSourcePropType> = {
  hard: require('../../../../assets/courts/hard.jpg'),
  clay: require('../../../../assets/courts/clay.jpg'),
  grass: require('../../../../assets/courts/grass.jpg'),
  indoor: require('../../../../assets/courts/indoor.jpg'),
};

/** How far down each picture a shorter or wider screen looks, so the court itself is always in view. */
export const COURT_FOCUS: Record<SurfacePreference, `${number}%`> = { hard: '48%', clay: '36%', grass: '28%', indoor: '41%' };
