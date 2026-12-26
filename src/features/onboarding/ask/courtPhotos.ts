import type { ImageSourcePropType } from 'react-native';

import type { SurfacePreference } from '@/data/types';

/**
 * The four courts on "Pick your court". Made for the app (a 3D scene drawn with real sizes, light and ground textures),
 * not photographs of a real club, so there is no one's name or sponsor in them. `view`: from the service line to the
 * net. `sample`: the ground close up, with a line across it.
 */
export const COURT_PHOTOS: Record<SurfacePreference, { view: ImageSourcePropType; sample: ImageSourcePropType }> = {
  hard: { view: require('../../../../assets/courts/hard.jpg'), sample: require('../../../../assets/courts/hard-sample.jpg') },
  clay: { view: require('../../../../assets/courts/clay.jpg'), sample: require('../../../../assets/courts/clay-sample.jpg') },
  grass: { view: require('../../../../assets/courts/grass.jpg'), sample: require('../../../../assets/courts/grass-sample.jpg') },
  indoor: { view: require('../../../../assets/courts/indoor.jpg'), sample: require('../../../../assets/courts/indoor-sample.jpg') },
};
