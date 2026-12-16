import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { buttonShape, colors, spacing, typography } from '@/theme';
import { Glass } from '@/components/ui/Glass';

/**
 * Where a tab's bell, chats and search sit for someone signed in, a guest
 * (guest mode, Oct 17) has two quiet ways in, never a pop-up: Sign up, filled,
 * for someone new (sweep Dec 15: a visitor from Instagram does not think of
 * themselves as logging in), and Log in beside it, as it always was.
 */
export function GuestSignIn({ onMedia = false, floating = false }: { onMedia?: boolean;
  /**
   * Over the page, as the floating top's buttons are (topFade '7'): "Log in" on a frosted fill of its own (the glass
   * behind it, never inside the part that dims when pressed), so it reads over whatever scrolls under it.
   */
  floating?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const logIn = (
    <Pressable accessibilityRole="button" accessibilityLabel="Log in" hitSlop={8} onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'sign-in' } })} style={({ pressed }) => [styles.pill, onMedia && styles.onMedia, floating && styles.floatingPill, pressed && styles.pressed]}>
      <Text style={[styles.text, onMedia && styles.onMediaText]}>Log in</Text>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel="Sign up" hitSlop={8} onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'create' } })} style={({ pressed }) => [styles.pill, styles.signUp, pressed && styles.pressed]}>
        <Text style={[styles.text, styles.signUpText]}>Sign up</Text>
      </Pressable>
      {floating ? (
        <View>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Glass radius={buttonShape.smallRadius} style={styles.floatingGlass} />
          </View>
          {logIn}
        </View>
      ) : logIn}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  // The same fill and ink as "Get the app" (GetAppBar): the one filled button in the top.
  signUp: { backgroundColor: colors.brand, borderColor: colors.brand },
  onMedia: { backgroundColor: colors.overlay, borderColor: colors.overlay },
  // (The floating top: the glass behind is the fill; the pill keeps its hairline.)
  floatingPill: { backgroundColor: 'transparent' },
  floatingGlass: { flex: 1 },
  text: { ...typography.smallStrong, color: colors.brand },
  signUpText: { color: colors.brandInk },
  onMediaText: { color: colors.onMedia },
  pressed: { opacity: PRESS_DIM },
});
