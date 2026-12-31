import type { ImageSourcePropType } from 'react-native';

import type { SurfacePreference } from '@/data/types';

/**
 * The sign-up courts with nobody on them, cut close to one court, for the first day's scene (CourtScene). `court`: where its
 * lines lie in the picture, as shares of its width and height, and the net. A new picture needs its numbers measured again.
 * (Hard is the sign-up photo with its two tiny players painted out. The hall can't be seen from above, so it is hard's.)
 */
export interface OpenCourt { source: ImageSourcePropType; /** Width over height. */ shape: number; court: { left: number; right: number; top: number; foot: number; net: number } }
const HARD: OpenCourt = { source: require('../../../../assets/courts/open/hard.webp'), shape: 1080 / 2340, court: { left: 0.212, right: 0.712, top: 0.163, foot: 0.669, net: 0.416 } };
export const OPEN_COURTS: Record<SurfacePreference, OpenCourt> = {
  hard: HARD,
  indoor: HARD,
  clay: { source: require('../../../../assets/courts/open/clay.webp'), shape: 790 / 1730, court: { left: 0.211, right: 0.771, top: 0.22, foot: 0.773, net: 0.498 } },
  grass: { source: require('../../../../assets/courts/open/grass.webp'), shape: 800 / 1630, court: { left: 0.216, right: 0.76, top: 0.14, foot: 0.722, net: 0.431 } },
};

/** Where the photo goes on a page `width` wide so the court lies between `top` and `foot`, and where two players stand on it. */
export function layOpenCourt({ shape, court }: OpenCourt, width: number, top: number, foot: number) {
  const middle = (court.left + court.right) / 2;
  // Never short of the page's edges, nor of its top.
  const cover = width / 2 / Math.min(middle, 1 - middle) / shape;
  const tall = Math.max(cover, (foot - top) / (court.foot - court.top), foot / (1 - court.top), top / court.top);
  const wide = tall * shape;
  const left = width / 2 - middle * wide;
  const y0 = top - court.top * tall;
  const net = y0 + court.net * tall;
  const half = ((court.right - court.left) * wide) / 2;
  // On a short screen the near half runs on under the panel: you stand where you can be seen.
  const near = Math.min(y0 + court.foot * tall - 26, foot - 44);
  return { photo: { left, top: y0, width: wide, height: tall }, net, half, far: { x: width / 2, y: Math.min(top + 40, net - 60) }, near: { x: width / 2, y: near } };
}
export type CourtPlaces = ReturnType<typeof layOpenCourt>;
