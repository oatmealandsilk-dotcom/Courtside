import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { BrandMark } from '@/components/BrandMark';
import { isAppleMobileBrowser, isDesktopBrowser } from '@/lib/browserDevice';
import { webHitArea } from '@/lib/webHitArea';
import { buttonShape, colors, radius, spacing, typography } from '@/theme';
import { appStoreUrl, noteAppTap } from './campaign';

const KEY = 'courtside-app-bar-closed';
/**
 * Dec 22 polish: the × is a 16pt glyph on 2pt of padding, and the strip only ever shows in a phone's browser, which
 * ignores hitSlop: 20px was all there was to hit. Padding grows its box to 40 × 36 on the website and an equal negative
 * margin takes the room back (webHitArea), so nothing on the strip moves.
 */
const CLOSE_HIT = webHitArea(10, 8, { own: { top: 2, bottom: 2, left: 2, right: 2 } });
const closedThisVisit = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };

/**
 * A slim "Get the iPhone app" strip across the top for guests on the website
 * (Oct 17, owner: "Should courtsidebase.com just be the web version of our
 * app, except it keeps pushing ppl to get it on the app store", then guest
 * mode: "rather than a automatic straight up promotion"). It takes its own
 * line above the page, so it never covers anything, and once closed it stays
 * closed for the rest of the visit.
 *
 * Only an iPhone or iPad gets "Get the app" (Oct 22 sweep, item 50: the strip
 * showed on Android phones and computers, where the iPhone app can't be
 * installed). A computer gets no strip at all; an Android phone is told what there is instead: "iPhone app · Android
 * coming soon", with no button. Closing it slides it shut, so the page under
 * it glides up instead of jumping 48 px (item 35).
 */
export function GetAppBar() {
  const styles = useThemedStyles(styleDefinitions);
  const [closed, setClosed] = useState(closedThisVisit);
  const [iphone] = useState(isAppleMobileBrowser);
  // A computer gets no strip at all (item 50: "show it on iPhone/iPad only").
  const [computer] = useState(() => !isAppleMobileBrowser() && isDesktopBrowser());
  // The strip's own height once drawn, and how far it has slid shut (0 open, 1 gone).
  const full = useSharedValue(0);
  const shut = useSharedValue(0);
  const fold = useAnimatedStyle(() => (full.value > 0 && shut.value > 0 ? { height: full.value * (1 - shut.value) } : {}));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -full.value * shut.value }] }));
  if (closed || computer) return null;
  const measure = (e: LayoutChangeEvent) => { if (shut.value === 0) full.value = e.nativeEvent.layout.height; };
  const close = () => {
    try { sessionStorage.setItem(KEY, '1'); } catch { /* private mode: closed for this page only */ }
    shut.value = withTiming(1, { duration: 240, easing: Easing.inOut(Easing.cubic) }, (done) => { if (done) runOnJS(setClosed)(true); });
  };
  return (
    <Animated.View style={[styles.fold, fold]}>
      <Animated.View onLayout={measure} style={[styles.bar, slide]} accessibilityLabel="CourtSide for iPhone">
        <Press reach={false} accessibilityRole="button" accessibilityLabel="Close the app banner" hitSlop={10} onPress={close} style={[styles.close, CLOSE_HIT]}>
          <Ionicons name="close" size={16} color={colors.textMuted} />
        </Press>
        <View style={styles.mark}><BrandMark size={18} /></View>
        <View style={styles.words}>
          <Text style={styles.title} numberOfLines={1}>{iphone ? 'CourtSide for iPhone' : 'CourtSide'}</Text>
          <Text style={styles.sub} numberOfLines={1}>{iphone ? 'Clips, hits and coaches' : 'iPhone app · Android coming soon'}</Text>
        </View>
        {iphone ? (
          <Pressable accessibilityRole="link" accessibilityLabel="Get the iPhone app" onPress={() => { noteAppTap(); void Linking.openURL(appStoreUrl()); }} style={({ pressed }) => [styles.get, pressed && styles.pressed]}>
            <Text style={styles.getText}>Get the app</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  fold: { overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 8, backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  close: { padding: 2 },
  mark: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0 },
  title: { ...typography.smallStrong, color: colors.text },
  sub: { ...typography.caption, letterSpacing: 0, textTransform: 'none', color: colors.textMuted },
  // Compact: a subtitle that fits a 390 iPhone beside it (Nov 27, the guest Community screen's option C).
  get: { height: buttonShape.smallHeight, justifyContent: 'center', paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text },
  getText: { ...typography.smallStrong, color: colors.bg },
  pressed: { opacity: PRESS_DIM },
});
