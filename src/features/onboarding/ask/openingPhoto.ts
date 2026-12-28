import type { ImageSourcePropType } from 'react-native';

/**
 * The photo the welcome opens on (the owner's own and their pick, Dec 28: two players meeting for a handshake; the
 * players and the photographer are fine with it being public). It fills a phone's screen, so what matters is where things are in it, each as a share of its height or width:
 * `wide` is its width over its height, `players` the middle of the two across it, `span` how much of its width they need,
 * and `feet` how far down their shoes reach: the words go under that, never over a person.
 * Its court runs out at the foot into one plain color, `ground`, which the screen carries on with.
 * Null: the welcome is as it was.
 */
export const OPENING_PHOTO: { source: ImageSourcePropType; wide: number; players: number; span: number; feet: number; ground: string; says: string } | null = {
  source: require('../../../../assets/welcome/handshake.jpg'),
  wide: 1922 / 1600,
  players: 0.508,
  span: 0.44,
  feet: 0.805,
  ground: '#DFDBCB',
  says: 'Two players walking up to each other for a handshake on a sunny tennis court',
};
