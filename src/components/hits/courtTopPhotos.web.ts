import type { ImageSourcePropType } from 'react-native';

/**
 * The website: only the part of each court photo that the strip on top of Schedule a hit (CourtTop) can show, 125
 * to 270 KB instead of 600 to 1,100, so the court is there with the sheet on a weak signal too.
 * Cut so that nothing moves: 40% of the picture's height, starting at COURT_FOCUS × (1 − 0.4) from its top, drawn with
 * the same COURT_FOCUS. A new picture, or a new focus, needs a new cut (1170 wide, WebP at 84).
 */
export const COURT_TOPS: Record<'hard' | 'clay' | 'grass', ImageSourcePropType> = {
  hard: require('../../../assets/courts/top/hard.webp'),
  clay: require('../../../assets/courts/top/clay.webp'),
  grass: require('../../../assets/courts/top/grass.webp'),
};
