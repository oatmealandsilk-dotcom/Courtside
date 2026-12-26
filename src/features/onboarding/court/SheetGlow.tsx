import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { CourtGlowBand } from '@/components/tennis/PlayerCard';
import { radius } from '@/theme';

/** As wide as setup's sheet gets (CourtPage). */
export const SHEET_MOST = 508;

/**
 * The soft green and clay glow the "Who invited you?" page had, kept on setup's sheets (Dec 25, owner: "Keep some of the
 * gradient though"). `top`: where the sheet starts. Drawn twice, over the same patch of screen both times: once across
 * the page behind everything, once `inside` the sheet (its first child), so on a computer no edge shows between the two.
 * Clean's light page only, as it always was; nothing on a dark page.
 */
export function SheetGlow({ top, inside = false }: { top: number; inside?: boolean }) {
  const { width, height } = useWindowDimensions();
  const across = <CourtGlowBand bleed={0} />;
  if (!inside) return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top, height: height - top }}>{across}</View>;
  return (
    <View pointerEvents="none" style={styles.clip}>
      <View style={{ position: 'absolute', top: 0, left: -(width - Math.min(width, SHEET_MOST)) / 2, width, height: height - top }}>{across}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { ...StyleSheet.absoluteFill, overflow: 'hidden', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
});
