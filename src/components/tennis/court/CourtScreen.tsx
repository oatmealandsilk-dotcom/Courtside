import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { interpolate, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { HeaderWord } from '@/components/tennis/month/PlainRows';
import { Screen } from '@/components/ui';
import { backOnce } from '@/components/ui/Screen';
import { useBrowserTabName } from '@/lib/browserTabName';
import { goBack } from '@/lib/goBack';
import { useResponsive } from '@/lib/useResponsive';
import { colors, font, pageIsDark, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { CourtTint, TINT_LEAD } from './CourtTint';

const BAR_H = 52;
/** On a wide screen the court is a picture on the page, no wider than this. */
const WIDE = 480;

/**
 * A page that opens on a court. On a phone the photo runs to the top edge, under the clock, with the way back (and Edit)
 * over it; once it has gone up, the bar turns solid with the page's name. On a computer it is a picture under the title.
 */
export function CourtScreen({ name, edit, top, courtHeight, children }: {
  name: string;
  edit?: { spoken: string; onPress: () => void };
  /** The court, told how wide it is and how much of its top the clock covers. */
  top: (at: { width: number; inset: number }) => React.ReactNode;
  /** About how tall it is, for when the bar turns solid. */
  courtHeight: number;
  children: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { isPhone } = useResponsive();
  const focused = useIsFocused();
  // On a computer the Screen's own title names the tab.
  useBrowserTabName(isPhone ? 'Tennis profile' : undefined);
  const offsetY = useSharedValue(0);
  const from = Math.max(40, courtHeight - insets.top - BAR_H - 70);
  const [past, setPast] = useState(false);
  useAnimatedReaction(() => offsetY.value > from + 20, (now, was) => { if (was !== null && now !== was) runOnJS(setPast)(now); }, [from]);
  const ground = useAnimatedStyle(() => ({ opacity: interpolate(offsetY.value, [from, from + 40], [0, 1], 'clamp') }));
  // The name is over the photo from the start, white; the page's own ink takes over with the solid bar.
  const over = useAnimatedStyle(() => ({ opacity: interpolate(offsetY.value, [0, 40], [1, 0], 'clamp') }));

  // The tint starts where the court ends, and stays at the top of the screen once the court has gone up. The bar has a copy
  // of it, in the same place, as the page passes under the bar.
  const foot = useSharedValue(courtHeight);
  const tint = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(foot.value, offsetY.value) - TINT_LEAD }] }));
  const barTint = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(foot.value - offsetY.value, 0) - TINT_LEAD }] }));

  if (!isPhone) {
    return (
      <Screen title="Tennis profile" compactTitle onBack={() => goBack()} right={edit ? <HeaderWord label="Edit" spoken={edit.spoken} onPress={edit.onPress} /> : undefined}>
        <View style={styles.wide}>{top({ width: WIDE, inset: -44 })}</View>
        {children}
      </Screen>
    );
  }
  return (
    <View style={styles.root}>
      {focused ? <StatusBar style={!past || pageIsDark() ? 'light' : 'dark'} animated /> : null}
      <Screen bleedTop wash={false} padded={false} offsetY={offsetY}>
        <View onLayout={(e) => { foot.value = e.nativeEvent.layout.height; }}>{top({ width, inset: insets.top })}</View>
        <CourtTint style={tint} />
        <View style={styles.body}>{children}</View>
      </Screen>
      <View pointerEvents="box-none" style={[styles.bar, { height: insets.top + BAR_H }]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.barGround, ground]}><CourtTint style={barTint} /></Animated.View>
        <View pointerEvents="box-none" style={[styles.barRow, { marginTop: insets.top }]}>
          <View pointerEvents="none" style={styles.names}>
            <Animated.Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.name, styles.nameOver, over]}>{name}</Animated.Text>
            <Animated.Text aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.name, styles.nameSolid, ground]}>{name}</Animated.Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={6} onPress={backOnce(() => goBack())} style={({ pressed }) => [styles.pill, styles.back, pressed && styles.pressed]}>
            <Ionicons name="chevron-back" size={21} color={colors.text} style={styles.glyph} />
          </Pressable>
          {edit ? (
            <Pressable accessibilityRole="button" accessibilityLabel={edit.spoken} hitSlop={6} onPress={edit.onPress} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.edit}>Edit</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: spacing.lg },
  wide: { width: WIDE, maxWidth: '100%', alignSelf: 'center', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', marginTop: spacing.sm },
  bar: { position: 'absolute', left: 0, right: 0, top: 0 },
  barGround: { overflow: 'hidden', backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  barRow: { height: BAR_H, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  names: { position: 'absolute', left: 84, right: 84, top: 0, bottom: 0, justifyContent: 'center' },
  name: { ...typography.heading, textAlign: 'center' },
  nameOver: { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  nameSolid: { position: 'absolute', left: 0, right: 0, color: colors.text },
  pressed: { opacity: PRESS_DIM },
  pill: { height: 38, minWidth: 38, borderRadius: 19, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  back: { width: 38, paddingHorizontal: 0 },
  glyph: { marginLeft: -2 },
  edit: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.text },
});
