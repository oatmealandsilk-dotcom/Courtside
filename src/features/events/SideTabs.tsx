import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Reanimated from 'react-native-reanimated';

import { PickWords } from '@/components/PickEase';
import { Press } from '@/components/Press';
import { useTabUnderline } from '@/features/navigation/useTabUnderline';
import * as haptics from '@/lib/haptics';
import { TextScale, colors, oneLine, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { Side } from './side';

const SIDES: { value: Side; label: string }[] = [{ value: 'join', label: 'Join' }, { value: 'run', label: 'Run' }];

/** "Join | Run", drawn as Discover's "Posts | Discussions": two words, and the green line that glides under the one on show. */
export function SideTabs({ side, onSide }: { side: Side; onSide: (to: Side) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const [width, setWidth] = useState(0);
  const underline = useTabUnderline(side === 'join' ? 0 : 1, 2, width / 2);
  return (
    <View accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.row}>
      {SIDES.map(({ value, label }) => (
        <Press key={value} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: side === value }} aria-selected={side === value}
          onPress={() => { if (side !== value) { haptics.untap(); onSide(value); } }} style={styles.tab}>
          <PickWords {...oneLine(TextScale.TITLE, 0.75)} style={[styles.word, side === value && styles.on]}>{label}</PickWords>
        </Press>
      ))}
      {width ? <Reanimated.View pointerEvents="none" style={[styles.line, { width: width / 2 }, underline.style]} /> : null}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', marginTop: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingBottom: spacing.xs },
  word: { ...typography.bodyStrong, fontSize: 16, color: colors.textMuted },
  on: { color: colors.text },
  line: { position: 'absolute', left: 0, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.brand },
});
