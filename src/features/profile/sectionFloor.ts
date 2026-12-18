import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarInset } from '@/features/navigation/barInset';
import { useResponsive } from '@/lib/useResponsive';
import { spacing } from '@/theme';

/**
 * A page's top, near enough, in points: a tab's big title with the handle under it, or a pushed page's one-line title.
 * `floatTab`: under the floating top (topFade '7b'), where Profile's row of sections stays once scrolled up to it, just
 * under the round buttons (the title's line 18 down, half its 36, half the 44 round, then 4 of air: ProfileTabRow's pin).
 */
export const PAGE_TOP = { tab: 92, pushed: 64, floatTab: 62 } as const;
/** A profile's row of sections (ProfileTabRow's A look): 47 tall, under its 16 of air. */
export const SECTION_ROW = 48;

/**
 * The least a section under a page's row of sections is tall (sweep Dec 15): enough to fill the screen under the row
 * once the row is scrolled up to the top, as the Tennis profile's tabs keep theirs (profile-details, MineTabs). A
 * short section (no tagged posts yet, a short list) then never leaves the page shorter than it stood, so landing on it
 * from a long one, after a swipe or a tap, never jumps the page up. Worked out from the window rather than measured,
 * so no section is drawn again for it. `over`: what is over the sections once the row is at the top (the page's top
 * and the row: PAGE_TOP and SECTION_ROW); `tab`: one of the four tabs, whose foot keeps the floating bar's room rather
 * than the home line's.
 */
export function useSectionFloor(over: number, tab = false): number {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const barInset = useBarInset();
  const { isPhone } = useResponsive();
  // The page's own room at its foot, as Screen leaves it: its 48, and the bar's (a tab) or the home line's.
  const foot = spacing.xxxl + (isPhone ? (tab ? barInset : insets.bottom) : 0);
  return Math.max(320, Math.round(height - insets.top - over - foot));
}
