import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PreparingRing } from '@/components/PreparingRing';
import { PRESS_DIM } from '@/theme/press';
import { TextScale, buttonShape, colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { useTrackerHelp } from './trackerHelp';

/**
 * The tracker reminder on your Tennis profile (features/activity/trackerHelp): "No workouts from Apple Health yet",
 * "Fitbit isn't syncing", drawn exactly as Community's "Add a photo to <session>" (features/posts/AddPhotoPrompt):
 * the app's quiet green ground, a small disc, one line, the filled pill, and the (x). A tap anywhere on it but the (x)
 * does what its pill says. 'connect' is never drawn here: Profile and Activities already ask for that.
 */
export function TrackerHelpCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  const { help, busy, noteShown, dismiss, act } = useTrackerHelp();
  const shown = !!help && help.case !== 'connect';
  useEffect(() => { if (shown) noteShown(); }, [shown, noteShown]);
  if (!help || !shown) return null;
  const [lead, name, tail] = help.words;
  const spoken = `${lead}${name}${tail}`;
  return (
    <View testID="tracker-help-card" style={[styles.prompt, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${spoken}. ${help.button}`} accessibilityHint={help.case === 'reconnect' ? `Signs in to ${name} again.` : 'Opens the Health page, with the steps.'} accessibilityState={{ busy }} disabled={busy} onPress={act} style={({ pressed }) => [styles.main, !help.closable && styles.mainAlone, pressed && styles.pressed]}>
        <View style={styles.disc}>
          {busy ? <PreparingRing size={16} /> : <Ionicons name="watch-outline" size={15} color={colors.brand} />}
        </View>
        <Text style={styles.text} numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD}>{lead}<Text style={styles.name}>{name}</Text>{tail}</Text>
        <View style={styles.button}>
          <Text style={styles.buttonText} maxFontSizeMultiplier={TextScale.TITLE}>{help.button}</Text>
        </View>
      </Pressable>
      {help.closable ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={{ top: 0, bottom: 0, left: 2, right: 4 }} onPress={dismiss} style={({ pressed }) => [styles.close, pressed && { opacity: PRESS_DIM }]}>
          <Ionicons name="close" size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

// AddPhotoPrompt's own measures, so the two read as one family.
const styleDefinitions = StyleSheet.create({
  prompt: { flexDirection: 'row', alignItems: 'stretch', borderRadius: radius.lg, ...buttonShape.curve, backgroundColor: colors.brandDim },
  main: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, paddingLeft: 8 },
  // No (x) beside it: the pill keeps the same room from the edge as from the disc.
  mainAlone: { paddingRight: 8 },
  pressed: { transform: [{ scale: 0.98 }] },
  disc: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  text: { ...typography.body, lineHeight: 20, flex: 1, color: colors.text },
  name: { ...typography.bodyStrong },
  button: { minWidth: 56, minHeight: 32, paddingHorizontal: spacing.md, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...typography.bodyStrong, color: colors.brandInk },
  close: { width: 38, alignItems: 'center', justifyContent: 'center' },
});
