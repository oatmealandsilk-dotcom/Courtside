import type { ImageSourcePropType } from 'react-native';

/**
 * The photo the welcome opens on (the owner's own, Dec 25; he says the players and the photographer are fine with it in the
 * app). Cut so no sponsor's board is in it, and nothing else about it is changed. `wide` is its width over its height.
 * Null: the welcome is as it was.
 */
export const OPENING_PHOTO: { source: ImageSourcePropType; wide: number; says: string } | null = {
  source: require('../../../../assets/welcome/net.jpg'),
  wide: 1170 / 1673,
  says: 'Two players at the net, rackets up, palm trees behind them',
};
