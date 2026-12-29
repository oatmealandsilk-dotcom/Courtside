import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';

/** A hairline of dots rather than a solid rule — the waitlist page's section break. */
export function DottedRule({ gap = spacing.xl }: { gap?: number }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={[styles.rule, { marginVertical: gap }]}><View style={styles.dots} /></View>;
}

const styleDefinitions = StyleSheet.create({
  // An iPhone draws dots only on a border with four sides alike (one side alone drew nothing): a dotted box, cut to its top edge.
  rule: { height: 1, overflow: 'hidden', opacity: 0.7 },
  dots: { height: 4, borderWidth: 1, borderStyle: 'dotted', borderColor: colors.borderStrong },
});
