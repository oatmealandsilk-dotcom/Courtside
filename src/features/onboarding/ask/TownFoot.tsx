import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn } from 'react-native-reanimated';

import { InkButton, plainFoot } from '@/components/plain/Plain';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { ASK_MEASURE } from './AskPage';
import type { TownPlace } from './TownMap';

const ROW = 48;

/** The foot of "Where do you play?": its two ways to answer; then, the town known, its biggest places and the way on. */
export function TownFoot(props: { ask: { finding: boolean; onLocate: () => void; onSearch: () => void } } | {
  town: {
    /** Its places are still on their way: their room is kept, so nothing moves as they come. */
    waiting: boolean;
    rows: TownPlace[];
    /** How many rows this phone has room for. */
    room: number;
    picked: string | null;
    onPick: (id: string) => void;
    onContinue: () => void;
  };
} | { typing: { ready: boolean; onDone: () => void } }) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const pad = { paddingBottom: plainFoot(space.footer - spacing.md) };
  if ('ask' in props) {
    const { finding, onLocate, onSearch } = props.ask;
    return (
      <View style={[styles.foot, pad]}>
        <InkButton label="Use my location" icon="navigate" loading={finding} onPress={onLocate} style={styles.button} />
        <InkButton label="Search for a town" tone="quiet" onPress={onSearch} style={styles.button} />
      </View>
    );
  }
  if ('typing' in props) {
    return props.typing.ready ? <View style={[styles.foot, styles.solid, pad]}><InkButton label="Done" onPress={props.typing.onDone} style={styles.button} /></View> : <View />;
  }
  const { waiting, rows, room, picked, onPick, onContinue } = props.town;
  return (
    <View style={[styles.foot, pad]}>
      {waiting || rows.length ? (
        <View style={[styles.list, waiting && { height: room * ROW }]}>
          {rows.map((r, i) => {
            const on = r.id === picked;
            return (
              <Animated.View key={r.id} entering={still ? undefined : FadeIn.delay(i * 70).duration(320).easing(EASE_OUT)}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${r.name}, ${courtsWord(r.count)}. Show on the map`} onPress={() => onPick(r.id)} style={({ pressed }) => [styles.row, i > 0 && styles.line, pressed && { opacity: PRESS_DIM }]}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.name, on && styles.nameOn]}>{r.name}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.count}>{courtsWord(r.count)}</Text>
                  <Ionicons name={on ? 'location' : 'location-outline'} size={17} color={on ? colors.brand : colors.textFaint} />
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      ) : null}
      <InkButton label="Continue" onPress={onContinue} style={styles.button} />
    </View>
  );
}

const courtsWord = (n: number) => (n === 1 ? '1 court' : `${n} courts`);

const styleDefinitions = StyleSheet.create({
  foot: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.sm },
  solid: { backgroundColor: colors.bg },
  button: { alignSelf: 'stretch', minHeight: 50 },
  list: { marginBottom: spacing.sm },
  row: { minHeight: ROW, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  name: { ...typography.body, fontSize: 16, lineHeight: 22, flex: 1, color: colors.text },
  nameOn: { ...font('600') },
  count: { ...typography.small, fontSize: 14, color: colors.textMuted, fontVariant: ['tabular-nums'] },
});
