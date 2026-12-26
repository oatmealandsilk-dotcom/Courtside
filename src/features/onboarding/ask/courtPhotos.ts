import type { ImageSourcePropType } from 'react-native';

import type { SurfacePreference } from '@/data/types';

/**
 * The four courts on "Pick your court", each in a place of its own: hard under palms at dusk, clay on a terrace over the
 * sea, grass in front of a club house, and a hall with a timber roof. Made for the app (3D scenes with real sizes, light
 * and ground textures), not photographs of real clubs, so there is no one's name or sponsor in them. All four are seen
 * from the same spot in the same late light, with CourtSide's own deep green and cream in each (the parasol, the chairs,
 * the pots), so they read as one club and the lines stay where they are as one turns into the next.
 */
export const COURT_PHOTOS: Record<SurfacePreference, ImageSourcePropType> = {
  hard: require('../../../../assets/courts/hard.jpg'),
  clay: require('../../../../assets/courts/clay.jpg'),
  grass: require('../../../../assets/courts/grass.jpg'),
  indoor: require('../../../../assets/courts/indoor.jpg'),
};
