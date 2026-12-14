import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { KeyPart } from '@/features/players/month/words';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { KeyDot } from './DayCell';
import type { MonthTones } from './tones';

/** "10 days on court" with See all at the right, over the counts with the calendar's own marks: they say what each mark means. */
export function DaysHead({ title, parts, tones, onSeeAll }: { title: string; parts: KeyPart[]; tones: MonthTones; onSeeAll?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View>
      <View style={styles.top}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
        {onSeeAll ? (
          <Pressable accessibilityRole="link" accessibilityLabel="See all your days" hitSlop={{ right: 12 }} onPress={onSeeAll} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.linkText, { color: tones.link }]}>See all</Text>
          </Pressable>
        ) : null}
      </View>
      <KeyLine parts={parts} tones={tones} />
    </View>
  );
}

/** "Last four weeks, 3 won, 1 lost, 6 practices", each with its mark. */
export function KeyLine({ parts, tones }: { parts: KeyPart[]; tones: MonthTones }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessible accessibilityLabel={parts.map((p) => p.text).join(', ')} style={styles.key}>
      {parts.map((p) => (
        <View key={p.text} style={styles.part}>
          {p.mark ? <KeyDot mark={p.mark} tones={tones} /> : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{p.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { ...typography.title, lineHeight: 26.33, color: colors.text, flexShrink: 1 },
  link: { minHeight: 44, justifyContent: 'center', paddingLeft: 12, marginVertical: -8.8 },
  linkText: { ...typography.small, ...font('600'), lineHeight: 18 },
  // As tall as its words with none in it, so nothing under it moves when they arrive.
  key: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 2, marginTop: 4, minHeight: 18 },
  part: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted, flexShrink: 1 },
});
