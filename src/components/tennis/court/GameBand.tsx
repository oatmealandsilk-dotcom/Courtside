import React from 'react';
import { StyleSheet, View } from 'react-native';

import { CourtGlow } from '@/components/tennis/CourtGlow';
import { spacing } from '@/theme';

/**
 * How someone plays, their level and totals, on the soft green and clay of the Tennis profile card that opened this page
 * (owner, Dec 31: "maybe little gradient"). The one place on the page with it: the rest stays plain.
 */
export function GameBand({ children }: { children: React.ReactNode }) {
  return <View style={styles.band}><CourtGlow />{children}</View>;
}

const styles = StyleSheet.create({
  band: { marginTop: spacing.lg, paddingBottom: spacing.lg },
});
