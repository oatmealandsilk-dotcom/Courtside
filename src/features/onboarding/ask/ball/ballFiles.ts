import { Asset } from 'expo-asset';
import { Platform, type ImageSourcePropType } from 'react-native';

import { PHONE_TRACK, WIDE_TRACK, type BallTrack } from './track';

/** One cut of the ball's video: `wide` over tall, the video, its first and last pictures, and the first one out of focus (`soft` is the same, tiny, for while that loads). */
export interface BallCut { wide: number; video: number; start: ImageSourcePropType; end: ImageSourcePropType; blur: ImageSourcePropType; soft: string; track: BallTrack }

/**
 * A real ball rolling up to a real racket on clay (owner, Dec 30: "needs to be real enough", then of this one "Ball is good
 * for now"). Free footage from Pexels; whose is in assets/welcome/ball/CREDITS.md. The ball is blank in it: the name is
 * drawn on by BallStage. Two cuts of the same footage, for a phone held upright and for anything wider.
 */
const PHONE: BallCut = { wide: 1080 / 2340, video: require('../../../../../assets/welcome/ball/phone.mp4'), start: require('../../../../../assets/welcome/ball/phone-start.webp'), end: require('../../../../../assets/welcome/ball/phone-end.webp'), blur: require('../../../../../assets/welcome/ball/phone-soft.webp'), soft: 'data:image/webp;base64,UklGRroBAABXRUJQVlA4IK4BAACQCwCdASokAE4APqFCmEmmJCKiOZgKqMAUCWMAzIxbiCTSkJ38xGk1NvXXs9i5eJfCJ6ATtacVUk0M87PbK4lz1EWelriMFfNm+neobOlTVuKK+S6Krm9lfRAiABRZc8RJyI9sAAD+8RmgR4YoPn3lXTAnVUlx4r2swyS3L+Pg4ECGlvVHW8eU2EsslPkaNr+TZM2N+i/hPECfhDiHqh/2kQApS4fskJGQ630FJd3A/BrmRoasbOo14c5EriXTf6AL6YD/VgWHEXPVosB//Q0x93vR/pSL4twxGZe6fVRMrMIqMgpVowjSrVojWAbiu3IhlqTyorQ2nUaFhjqflibcotKNiomnFfnET8gx4Z4/gJsgQ70wjXfTgJ+uI3EyfQvPbfBEnK1h3kfppLGIzuEslvjFSKJk8sNjYD5BIMBrQdHot+C2iK6m66NoTqVyliQ1DJswgExIQWQ/lvyWYz4y4KLBSa2ciPs9WiB1j0l+7tm1ZU3EIB6S8OMCncymKnQbiMdJ4tAgH645Fch67ITTialUo1NZpd2mXVUKBComnZEwUXhccVAJnHQSsAAA', track: PHONE_TRACK };
const WIDE: BallCut = { wide: 1920 / 1080, video: require('../../../../../assets/welcome/ball/wide.mp4'), start: require('../../../../../assets/welcome/ball/wide-start.webp'), end: require('../../../../../assets/welcome/ball/wide-end.webp'), blur: require('../../../../../assets/welcome/ball/wide-soft.webp'), soft: 'data:image/webp;base64,UklGRi4CAABXRUJQVlA4ICICAAAQDgCdASpOACwAPqFCm0mmJCKhN3dN+MAUCWMAskwuv6RX4KcdyBfOiIwKTypRuN5iOWYk+Yfe7BZrIXo34OhZqcG22KD3GeH6QaXUqlQZGZm0+uUy+YeCFoA39SvRkFqO3VbHwSfwCh1y3exxkH7cfG0X6NPOSAgAAP6Fzit9vyyM9rB8m30a0D27eBpNGGB3RZeMcVPnS1Fwf+S6wn4KonBgEIbWiaVy/5TpXz+DhcrzTCWKGhEnjexRmLEyXdprIWvrA+QCHtazXXLaUKZNGNfsICeHHI3oHMYbTdEOtW3ICl1hJEQwi+6MQmu2L65MH4R63/8Y6D5Nl30p1tVF7QJ7CK1dI1IveSTUNmnk7A39fxgNRx3LCzwGC62Vys7A0nB4SspEktpmV6yDhRCrwu8fM8LpSMovDTdIFAYZuxPslKLBcIC+hqTlT16KV5seg8k9hi3TkpWSz8MKIvbZ8E5zvuJ2MdXh8kh89negyigfUGJsk1SN2sEKp8eKKaxuvREu9vTuCE6JpMibVmBkhbnHZWePXiAwgeoBKhhDotVXbrNQWw6IAgS/ZMTQe+b13HB896gYUbqwxztWNatPWDPEyErlsr7rIhg6/DlXw/9pOxW5AKW5ITqdYBL+mkmLbHkufvqPspmgHnZyBXIqvAq6NX3fA0W9GCeWpZjksG98Mng8SrVdPMVL1YT519YAwYyhVh20wm9XOaCd9spgAAA=', track: WIDE_TRACK };
export const cutFor = (width: number, height: number): BallCut => (width > height * 0.95 ? WIDE : PHONE);

/** The bits of the ball's own felt that stand up through the print. */
export const FELT: ImageSourcePropType = require('../../../../../assets/welcome/ball/felt.webp');
/** The print's typeface, Barlow Condensed ExtraBold (SIL Open Font License), capitals and figures only. */
export const PRINT_FONT = 'BallPrint';
export const PRINT_FILE: number = require('../../../../../assets/welcome/ball/BallPrint.ttf');

let asked = false;
/** Fetches the video while the question before is still being answered. Only in a browser: the phone app has it already. */
export function ballAhead() {
  if (asked || Platform.OS !== 'web' || typeof window === 'undefined') return;
  asked = true;
  const cut = cutFor(window.innerWidth, window.innerHeight);
  // At the browser's leisure; a miss is nothing, the page itself asks again.
  void fetch(Asset.fromModule(cut.video).uri, { priority: 'low' } as RequestInit).then((r) => r.blob()).catch(() => { asked = false; });
}
