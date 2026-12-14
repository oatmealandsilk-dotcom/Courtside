import { StyleSheet } from 'react-native';

import { colors } from '@/theme';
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
