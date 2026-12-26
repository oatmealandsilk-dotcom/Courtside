import { StyleSheet } from 'react-native';

import { colors, spacing } from '@/theme';
import { corner } from '@/theme/look';

/**
 * Settings' card, and the one on the pages it opens (Help, About, Theme, Accounts): flatter than the app's usual lift, so a
 * list sits on the page rather than floats (Oct 2), with a hairline round it. Spread inside a page's own StyleSheet.create,
 * so each court's colours are swapped in.
 */
export const settingsCard = {
  boxShadow: '0px 1px 3px rgba(42, 36, 24, 0.05)',
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.border,
  borderRadius: corner(20),
  backgroundColor: colors.surface,
  overflow: 'hidden',
} as const;

/**
 * A list as plain rows on the page (Dec 26, owner: "run through ui sweep again ... looking at latent and strava"): no box,
 * no tint, only the hairlines its rows already draw. The rows keep their own 16 at each side and the list reaches back over
 * the page's gutter by the same 16, so their words start on the page's edge and a pressed row lights up edge to edge.
 */
export const plainList = { marginHorizontal: -spacing.lg } as const;
