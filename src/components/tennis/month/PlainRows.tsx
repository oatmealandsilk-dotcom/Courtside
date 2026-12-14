import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { roughWidth } from '@/features/players/month/words';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale, useLargeText } from '@/theme/textScale';

/*
 * The Tennis profile's plain rows: a name at the left, what it holds at the right, a hairline between one and the
 * next. No boxes, no icons. Taller with larger text, never cut.
 */

/** The one word in a page's header, at the right: "Edit", "Add". */
export function HeaderWord({ label, spoken, onPress }: { label: string; spoken: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} hitSlop={{ top: 2, bottom: 2, right: 16 }} onPress={onPress} style={({ pressed }) => [styles.headerWord, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.headerWordText}>{label}</Text>
    </Pressable>
  );
}

/** A hairline across the page's words. */
export function Hairline({ style }: { style?: { marginTop?: number } }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={[styles.line, style]} />;
}

/**
 * A row that leads somewhere: "Health", "58% recovery". `short` is said instead of a value too long for the row
 * ("In 26 days" for "SoCal Winter Championships, in 26 days"), never half of one. With larger text the value sits
 * under the name.
 */
export function GoRow({ name, value, short, onPress, spoken }: { name: string; value?: string; short?: string; onPress: () => void; spoken?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const large = useLargeText();
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(Math.max(fontScale, 1), TextScale.CARD);
  // What the row has left for the value: the page's sides, the arrow and the gaps off, and the name when it is beside it.
  const room = width - spacing.lg * 2 - 12 - (large ? 8 : 16 + roughWidth(name, 16) * scale);
  const said = value && short && roughWidth(value, 15) * scale > room ? short : value;
  const words = said ? (
    <View style={[styles.value, large && styles.valueUnder]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.valueText, styles.shrink]}>{said}</Text>
    </View>
  ) : null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={spoken ?? (value ? `${name}. ${value}` : name)} onPress={onPress} style={({ pressed }) => [styles.go, pressed && styles.pressed]}>
      {large ? (
        <View style={styles.stack}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{name}</Text>
          {words}
        </View>
      ) : (
        <>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{name}</Text>
          {words ?? <View style={styles.value} />}
        </>
      )}
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.chevron} />
    </Pressable>
  );
}

/** A row of words: what it is, a quiet line under it, and at the right a word or nothing. Pressable when it leads somewhere. */
export function WordRow({ title, sub, right, quiet = false, onPress, spoken }: { title: string; sub?: string; right?: string; /** Done with: in the quiet ink. */ quiet?: boolean; onPress?: () => void; spoken?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const body = (
    <>
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, quiet && styles.quiet]}>{title}</Text>
        {sub ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sub}>{sub}</Text> : null}
      </View>
      {right ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.valueText}>{right}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.textFaint} style={styles.chevron} /> : null}
    </>
  );
  const label = spoken ?? [title, sub, right].filter(Boolean).join(', ');
  if (!onPress) return <View accessible accessibilityLabel={label} style={styles.words}>{body}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.words, pressed && styles.pressed]}>{body}</Pressable>;
}

/** A fact someone gave: what it is, quietly, and the answer at the right. "Strings", "RPM Blast, 52 lbs". */
export function FactRow({ name, value }: { name: string; value: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const large = useLargeText();
  return (
    <View accessible accessibilityLabel={`${name}: ${value}`} style={[styles.fact, large && styles.factStack]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.valueText, styles.factName]}>{name}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.factValue, large && styles.left]}>{value}</Text>
    </View>
  );
}

/** A part of the page with its name over it, its rows parted by hairlines. Nothing in it: not drawn at all. */
export function Part({ title, children, first = false }: { title?: string; children: React.ReactNode; first?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const rows = React.Children.toArray(children).filter(Boolean);
  if (!rows.length) return null;
  return (
    <View style={first ? null : styles.part}>
      {title ? <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.heading}>{title}</Text> : null}
      {rows.map((row, i) => <React.Fragment key={i}>{i ? <Hairline /> : null}{row}</React.Fragment>)}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  shrink: { flexShrink: 1 },
  grow: { flex: 1, minWidth: 0 },
  // Taller than its line on purpose, and giving the room back, so the header keeps its height.
  headerWord: { minHeight: 40, paddingLeft: 16, justifyContent: 'center', marginVertical: -10 },
  headerWordText: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.text },
  // In the room of the row under it, so a row is as tall as drawn whatever a hairline measures (a whole point on the website).
  line: { height: StyleSheet.hairlineWidth, marginBottom: -StyleSheet.hairlineWidth, backgroundColor: colors.border },
  go: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, paddingVertical: 8 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  quiet: { color: colors.textMuted },
  value: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'flex-end' },
  stack: { flex: 1, minWidth: 0, gap: 2 },
  valueUnder: { flex: 0, justifyContent: 'flex-start' },
  valueText: { ...typography.body, lineHeight: 20, color: colors.textMuted },
  chevron: { marginRight: -4 },
  words: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 9 },
  sub: { ...typography.small, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  fact: { flexDirection: 'row', alignItems: 'baseline', gap: 16, minHeight: 48, paddingVertical: 13 },
  factStack: { flexDirection: 'column', gap: 2 },
  factName: { flexShrink: 0 },
  factValue: { flex: 1, minWidth: 0, textAlign: 'right' },
  left: { flex: 0, textAlign: 'left' },
  part: { marginTop: spacing.xl },
  heading: { ...typography.heading, lineHeight: 22, color: colors.text, marginBottom: 2 },
});
