import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Press } from '@/components/Press';
import { EmptyState, Screen } from '@/components/ui';
import { needGroupOn } from '@/features/practiceGroup/practiceGroup';
import { goBack, isSheetPath } from '@/lib/goBack';
import { useHoldWebLoader } from '@/lib/webLoader';
import { colors, radius, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Pages that are black from edge to edge (app/_layout.tsx), so the wheel is white on black there. */
const BLACK = new Set(['story/[id]', 'group-memory', 'hit', 'post-photos', 'reel', 'court/[id]/reel']);
/**
 * Sign-up's pages, which have to be answered first: back only led to the same page again. Opened from a page of the app
 * (Profile's "Finish setting up"), they say where from, and have their way back.
 */
const isGate = (name: string, from?: string) => (name.startsWith('(auth)/') && !from) || (name === 'need-group' && needGroupOn());
/** A page that comes sooner than this is never announced by a wheel. */
const QUIET_MS = 200;

/**
 * The website: a page whose code is still on its way (features/navigation/webPages), which only a tap in the first
 * seconds on a weak signal ever sees. A link opened straight on such a page keeps the logo up instead. If the code
 * can't be had, it says so, with Try again, never a wheel for good.
 */
export function PageComing({ name, failed, onAgain }: { name: string; failed: boolean; onAgain: () => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  useHoldWebLoader(!failed);
  const { from } = useLocalSearchParams<{ from?: string }>();
  const back = isGate(name, from) ? undefined : () => goBack();
  const [wheel, setWheel] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWheel(true), QUIET_MS); return () => clearTimeout(t); }, []);
  if (failed) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
        <Screen title="" compactTitle onBack={back}>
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
  if (BLACK.has(name)) {
    return (
      <View style={[styles.middle, styles.black]}>
        {wheel ? <CourtSpinner size={28} ink="white" /> : null}
        {/* Where a story has it. */}
        {wheel ? (
          <Press accessibilityRole="button" accessibilityLabel="Close" onPress={back} style={[styles.close, { top: insets.top }]}>
            <Ionicons name="close" size={28} color="#FFFFFF" />
          </Press>
        ) : null}
      </View>
    );
  }
  return (
    <Screen title="" compactTitle onBack={back}>
      {wheel ? <View style={styles.wait}><CourtSpinner size={28} /></View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  black: { backgroundColor: '#000' },
  close: { position: 'absolute', right: 0, padding: spacing.md },
  card: { width: 72, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  wait: { paddingVertical: 60, alignItems: 'center' },
});
