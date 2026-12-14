import React from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { POST_GAP, type PostGapLook } from './postGapLook';

/** What parts two posts (postGapLook's POST_GAP), the list's full width. Nothing to a screen reader, nothing to a finger. */
export function PostGap({ overPicture = false }: { /** A picture comes right under it (Community's first card, its picture first): no air between. */ overPicture?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const look: PostGapLook = POST_GAP;
  if (look === 'none') return null;
  return <View testID="post-gap" pointerEvents="none" accessible={false} style={[styles[look], look === 'line' && overPicture && styles.lineOverPicture]} />;
}

// The rows keep their own air above and below (a card's 16 over its header, about as much under its last line), so the
// band needs none of its own.
// The line is one whole point, as in the picture he picked (a browser's thinnest line), never an iPhone's hairline: a third
// of that, in this pale grey it would all but vanish.
const styleDefinitions = StyleSheet.create({
  band: { height: 8, backgroundColor: colors.surfaceAlt },
  line: { height: 1, marginTop: spacing.sm, marginBottom: spacing.xs, backgroundColor: colors.border },
  lineOverPicture: { marginBottom: 0 },
  space: { height: 30 },
});
