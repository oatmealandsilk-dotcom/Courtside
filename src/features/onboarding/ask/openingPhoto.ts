import type { ImageSourcePropType } from 'react-native';

import { OPENING_FILE } from './openingFile';

/**
 * The photo the welcome opens on (the owner's own and their pick, Dec 28: two players meeting for a handshake; the
 * players and the photographer are fine with it being public). It fills the screen, so what matters is where things are
 * in it, each as a share of its height or width: `wide` is its width over its height, `players` the middle of the two
 * across it, `span` how much of its width they need, `hats` and `feet` how far down they start and end. The words go
 * under their feet on a phone, and on a computer on the dark fence at the top left, which ends `fence` of the way down
 * and `back` of the way across, where the nearer player's back is: never over a person.
 * Its court runs out at the foot into one plain color, `ground`, which the screen carries on with.
 * Null: the welcome is as it was.
 */
export const OPENING_PHOTO: { source: ImageSourcePropType; soft: string | null; wide: number; players: number; span: number; hats: number; feet: number; fence: number; back: number; ground: string; /** Its colour along the top, for an iPhone browser's own strip there (src/lib/barTint.web.ts). */ sky: string; says: string } | null = {
  ...OPENING_FILE,
  wide: 2576 / 2197,
  players: 0.49,
  span: 0.39,
  hats: 0.1375,
  feet: 0.692,
  fence: 0.288,
  back: 0.345,
  ground: '#DFDAC7',
  sky: '#454C43',
  says: 'Two players walking up to each other for a handshake on a sunny tennis court',
};
