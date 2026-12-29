import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';
import { EmptyState, Screen } from '@/components/ui';
import { goBack, isSheetPath } from '@/lib/goBack';
import { useHoldWebLoader } from '@/lib/webLoader';
import { colors, radius } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Pages that are black from edge to edge (app/_layout.tsx), so the wheel is white on black there. */
const BLACK = new Set(['story/[id]', 'group-memory', 'hit', 'post-photos', 'reel', 'court/[id]/reel']);
/** A page that comes sooner than this is never announced by a wheel. */
const QUIET_MS = 200;

/**
 * The website: a page whose code is still on its way (features/navigation/webPages), which only a tap in the first
 * seconds on a weak signal ever sees. A link opened straight on such a page keeps the logo up instead. If the code
 * can't be had, it says so, with Try again, never a wheel for good.
 */
export function PageComing({ name, failed, onAgain }: { name: string; failed: boolean; onAgain: () => void }) {
  useTheme();
  useHoldWebLoader(!failed);
  const [wheel, setWheel] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWheel(true), QUIET_MS); return () => clearTimeout(t); }, []);
  if (failed) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
        <Screen title="" compactTitle onBack={() => goBack()}>
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load this page" body="Check your connection and try again." action={{ label: 'Try again', onPress: onAgain }} />
        </Screen>
      </View>
    );
  }
  if (isSheetPath(`/${name}`)) {
    return (
      <Pressable accessibilityLabel="Close" onPress={() => goBack()} style={styles.middle}>
        {wheel ? <View style={[styles.card, { backgroundColor: colors.surface }]}><CourtSpinner size={28} /></View> : null}
      </Pressable>
    );
  }
  if (BLACK.has(name)) return <View style={[styles.middle, styles.black]}>{wheel ? <CourtSpinner size={28} ink="white" /> : null}</View>;
  return (
    <Screen title="" compactTitle onBack={() => goBack()}>
      {wheel ? <View style={styles.wait}><CourtSpinner size={28} /></View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  black: { backgroundColor: '#000' },
  card: { width: 72, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  wait: { paddingVertical: 60, alignItems: 'center' },
});
