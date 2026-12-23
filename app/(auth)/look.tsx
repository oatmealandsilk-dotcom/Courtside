import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SetupFooter, SetupProgress, setupLook, useFootEdge } from '@/components/setup/SetupBits';
import { StatusShade } from '@/components/StatusShade';
import { Wash } from '@/components/Wash';
import { useSetupCount } from '@/features/onboarding/setupCount';
import { replaceWithStart } from '@/features/navigation/startTab';
import { peekShareTarget } from '@/features/invite/referral';
import { useApp } from '@/store/AppContext';
import * as haptics from '@/lib/haptics';
import { useGateSpace } from '@/lib/useGateSpace';
import { AUTO_DARK_AVAILABLE, setAutoDark, themes, useAutoDark, useCourtUnderneath, useTheme, useThemedStyles, type ThemeName } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';

const enter = (i: number) => FadeInDown.delay(80 + i * 80).duration(420).easing(EASE_OUT);

type Look = 'light' | 'dark' | 'phone';

/** The little phone on each choice. */
const SHOT_W = 92;
const SHOT_H = 150;

/**
 * Setup's look page (Dec 23, owner: "Make another screen it's like turn on and off dark mode"): after the photo,
 * before Log your tennis automatically. Light, Dark or Match phone, as the iPhone's own Appearance page draws them:
 * three little phones in each look, the one picked ringed in green with a tick. A tap changes the whole app at once,
 * this page included, so they see it before they go on. Light keeps the court they are on (Clean for a new player);
 * the city courts stay in Settings, Theme. Continue keeps whatever is picked; nothing here is required.
 */
export default function LookStep() {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const foot = useFootEdge();
  const { currentUser, currentUserId, posts, questions, answers } = useApp();
  const setupCount = useSetupCount('look', true);
  const { setTheme } = useTheme();
  const auto = useAutoDark();
  const court = useCourtUnderneath();

  const hasPosted = !!currentUserId && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged) || questions.some((q) => q.authorId === currentUserId) || answers.some((a) => a.authorId === currentUserId));
  const onward = () => { if (hasPosted || peekShareTarget()) replaceWithStart(); else router.replace('/auto-log'); };

  if (!currentUser) return <View style={styles.root} />;

  const dark = court === 'night' || court === 'us-open';
  const now: Look = auto ? 'phone' : dark ? 'dark' : 'light';
  // Light is the court they are on, unless that court is a dark one: then Clean.
  const lightCourt: ThemeName = dark ? 'clean' : court;

  const choose = (look: Look) => {
    if (look === now) return;
    haptics.tap();
    if (look === 'phone') { setTheme(lightCourt); setAutoDark(true); return; }
    setAutoDark(false);
    setTheme(look === 'dark' ? 'night' : lightCourt);
  };

  const options: { look: Look; label: string }[] = [
    { look: 'light', label: 'Light' },
    { look: 'dark', label: 'Dark' },
    ...(AUTO_DARK_AVAILABLE ? [{ look: 'phone' as const, label: 'Match phone' }] : []),
  ];

  return (
    <View style={styles.root}>
      <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} />
      <View style={[styles.page, { paddingTop: setupCount ? space.header : space.top }]}>
        {setupCount ? <Animated.View entering={enter(0)} style={styles.bar}><SetupProgress count={setupCount} /></Animated.View> : null}
        <Animated.View entering={enter(0)} style={styles.head}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Pick your look</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Light, dark, or the same as your phone. You can change it any time in Settings.</Text>
        </Animated.View>
        <Animated.View entering={enter(1)} style={styles.choices} accessibilityRole="radiogroup" aria-label="Look">
          {options.map(({ look, label }) => {
            const on = look === now;
            return (
              <Pressable
                key={look}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={label}
                onPress={() => choose(look)}
                style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
              >
                <View style={[styles.ring, on && styles.ringOn]}>
                  {look === 'phone' ? (
                    <View style={styles.shotClip}>
                      <Shot theme={lightCourt} />
                      {/* The dark half, clipped to the right: the same little phone at night. */}
                      <View style={styles.halfDark}><View style={styles.halfInner}><Shot theme="night" /></View></View>
                    </View>
                  ) : (
                    <View style={styles.shotClip}><Shot theme={look === 'dark' ? 'night' : lightCourt} /></View>
                  )}
                </View>
                <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.label, on && styles.labelOn]}>{label}</Text>
                <View style={[styles.tick, on && styles.tickOn]}>
                  {on ? <Animated.View entering={FadeIn.duration(180)}><Ionicons name="checkmark" size={13} color={colors.brandInk} /></Animated.View> : null}
                </View>
              </Pressable>
            );
          })}
        </Animated.View>
      </View>
      <Animated.View entering={enter(2)}>
        <SetupFooter edge={foot.under} primary={{ label: 'Continue', onPress: onward }} />
      </Animated.View>
      <StatusShade wash={setupLook.wash} />
    </View>
  );
}

/** A little phone in a court's own colours: a title, a card with a face and two lines, a green button. */
function Shot({ theme }: { theme: ThemeName }) {
  const c = themes[theme];
  return (
    <View style={[shot.screen, { backgroundColor: c.bg }]}>
      <View style={[shot.title, { backgroundColor: c.text }]} />
      <View style={[shot.line, { backgroundColor: c.textMuted, width: '62%' }]} />
      <View style={[shot.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <View style={[shot.face, { backgroundColor: c.brand }]} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={[shot.line, { backgroundColor: c.text, width: '80%' }]} />
          <View style={[shot.line, { backgroundColor: c.textMuted, width: '55%' }]} />
        </View>
      </View>
      <View style={[shot.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <View style={[shot.face, { backgroundColor: c.textFaint }]} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={[shot.line, { backgroundColor: c.text, width: '70%' }]} />
          <View style={[shot.line, { backgroundColor: c.textMuted, width: '45%' }]} />
        </View>
      </View>
      <View style={[shot.button, { backgroundColor: c.brand }]} />
    </View>
  );
}

/** Drawn in each court's own colours, never remapped: they are pictures of the looks. */
const shot = StyleSheet.create({
  screen: { width: SHOT_W, height: SHOT_H, paddingHorizontal: 9, paddingTop: 14, gap: 6 },
  title: { width: '58%', height: 7, borderRadius: 2, opacity: 0.9 },
  line: { height: 4, borderRadius: 2, opacity: 0.55 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, marginTop: 2 },
  face: { width: 14, height: 14, borderRadius: 7 },
  button: { position: 'absolute', left: 9, right: 9, bottom: 10, height: 14, borderRadius: 7 },
});

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { flex: 1, paddingHorizontal: spacing.xl, maxWidth: 460, width: '100%', alignSelf: 'center' },
  bar: { marginBottom: setupLook.titleGap },
  head: { gap: spacing.sm },
  title: { ...setupLook.title },
  lead: { ...setupLook.lead },
  // The three phones in the page's middle, side by side.
  choices: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.lg, paddingBottom: spacing.xxl },
  choice: { alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.7 },
  // The ring: a hairline round every phone, the green one round the look picked.
  ring: { padding: 3, borderRadius: radius.lg + 3, borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: colors.brand },
  shotClip: { width: SHOT_W, height: SHOT_H, borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  halfDark: { position: 'absolute', top: 0, bottom: 0, left: SHOT_W / 2, right: 0, overflow: 'hidden' },
  halfInner: { position: 'absolute', top: 0, left: -SHOT_W / 2, width: SHOT_W, height: SHOT_H },
  label: { ...font('500'), fontSize: 14, color: colors.textMuted },
  labelOn: { color: colors.text },
  tick: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: colors.brand, borderColor: colors.brand },
});
