import { useMemo } from 'react';

import { mixHex } from '@/features/activity/zones';
import { colors, pageIsDark, readsOn, withAlpha } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * The calendar's own shades, each made from the court's colours (the drawing's numbers are Clean's). Words and their
 * grounds are moved toward the page's ink only as far as small words need to read (4.5:1): Melbourne's blue is too
 * light for a number on it, or on its own pale wash, and is the one court where that happens.
 */
export interface MonthTones {
  /** Won: the fill, and the number on it. */
  won: string;
  onWon: string;
  /** Lost: the ring. */
  lost: string;
  /** On court: the pale fill, the same under the chosen day, and the number on it. */
  court: string;
  courtOn: string;
  onCourt: string;
  /** The key's pale dot, and its edge. */
  courtDot: string;
  courtEdge: string;
  /** The gym, and the same under the chosen day. */
  gym: string;
  gymOn: string;
  /** Days to come. */
  next: string;
  /** The tile under the chosen day. */
  tile: string;
  /** Green words on the page ("See all", "Post it", "Today"), and on a pale button. */
  link: string;
  linkOnField: string;
  /** The shade at the foot of today's photo, under the word: from nothing to dark. */
  shade: readonly [string, string];
}

/** `ink`, moved toward the page's own ink until it reads on `fill`. */
function reading(ink: string, fill: string): string {
  for (let t = 0; t < 1; t += 0.1) {
    const c = mixHex(ink, colors.text, t);
    if (readsOn(c, fill)) return c;
  }
  return colors.text;
}

function tones(): MonthTones {
  let won = colors.brand;
  for (let t = 0.1; !readsOn(colors.brandInk, won) && t < 1; t += 0.1) won = mixHex(colors.brand, colors.text, t);
  const tile = mixHex(colors.bg, colors.text, 0.085);
  const courtOn = mixHex(colors.brandDim, colors.brand, 0.1);
  const dark = pageIsDark() ? colors.bg : colors.text;
  return {
    won,
    onWon: colors.brandInk,
    lost: mixHex(colors.textMuted, colors.bg, 0.3),
    court: colors.brandDim,
    courtOn,
    onCourt: reading(colors.brand, courtOn),
    courtDot: mixHex(colors.brandDim, colors.brand, 0.035),
    courtEdge: mixHex(colors.brandDim, colors.brand, 0.37),
    // The page's own ink, faintly: London's and Paris's own second shade would read as one more time on court.
    gym: mixHex(colors.bg, colors.text, pageIsDark() ? 0.12 : 0.065),
    gymOn: mixHex(colors.bg, colors.text, pageIsDark() ? 0.22 : 0.17),
    next: reading(mixHex(colors.textFaint, colors.bg, 0.09), colors.bg),
    tile,
    link: reading(colors.brand, colors.bg),
    linkOnField: reading(colors.brand, colors.surfaceAlt),
    shade: [withAlpha(dark, 0), withAlpha(dark, 0.72)],
  };
}

export function useMonthTones(): MonthTones {
  const { theme } = useTheme();
  return useMemo(tones, [theme]); // eslint-disable-line react-hooks/exhaustive-deps
}
