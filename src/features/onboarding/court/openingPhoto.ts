import type { ImageSourcePropType } from 'react-native';

/**
 * The photo the welcome opens on (Dec 25: the owner's own, and he says the player and the photographer are fine with it in
 * the app). Cut so no sponsor's board is in it. `wide` is its width over its height; `focus` is where the ball is (0 to 1
 * across and down): the picture starts close on it. Null: the welcome is as it was.
 */
export const OPENING_PHOTO: { source: ImageSourcePropType; wide: number; focus: { x: number; y: number } } | null = {
  source: require('../../../../assets/welcome/forehand.jpg'),
  wide: 1.015,
  focus: { x: 0.115, y: 0.22 },
};
