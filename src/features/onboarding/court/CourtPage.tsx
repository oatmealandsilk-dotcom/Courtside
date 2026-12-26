import React, { useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { SetupProgress, setupLook, useFootEdge } from '@/components/setup/SetupBits';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { useKeyboardReveal, KeyboardScrollContext } from '@/lib/keyboardScroll';
import { useGateSpace } from '@/lib/useGateSpace';
import { colors, pageIsDark, radius, spacing } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { SHEET_MOST, SheetGlow } from './SheetGlow';
import { CourtStage, LAP, useStageHeight, type CourtScene } from './CourtStage';

/**
 * One page of setup on the court (COURT_SETUP): the court on top, the question on a sheet under it, the answer's
 * button at the foot. `step` names the question: a new one fades up in the sheet while the court stays where it is.
 */
export function CourtPage({ scene, count, step, title, lead, share, over, overUp = false, raise = false, children, foot }: {
  scene: CourtScene;
  count: SetupCount | null;
  step: string;
  title: string;
  lead?: string;
  /** How much of the screen the court takes (useStageHeight). */
  share?: number;
  /** Laid over the court for this page (the map, on the page that asks where you play); told how tall. */
  over?: (height: number) => React.ReactNode;
  /** It has covered the court: the progress bar then takes the page's own colours. */
  overUp?: boolean;
  /** The sheet comes up over most of the picture: a box on it is being typed in, and the keyboard needs the room. */
  raise?: boolean;
  children?: React.ReactNode;
  /** The page's SetupFooter; told whether words run on under it, for its hairline. */
  foot: (under: boolean) => React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const stage = useStageHeight(share);
  // The strip left over a raised sheet: the progress bar and a little of the picture.
  const strip = Math.min(stage, space.header + 84);
  const clear = useSharedValue(stage - LAP);
  useEffect(() => { clear.value = raise ? withTiming(strip - LAP, { duration: 240, easing: EASE_OUT }) : clear.value < stage - LAP && raised.current ? withTiming(stage - LAP, { duration: 280, easing: EASE_OUT }) : stage - LAP; raised.current = raise; }, [raise, strip, stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearStyle = useAnimatedStyle(() => ({ height: clear.value }));
  const raised = useRef(false);
  const edge = useFootEdge();
  const keyboard = useKeyboardReveal();
  const { scroller } = keyboard;
  // The next question starts from its top.
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [step, scroller]);
  return (
    <KeyboardScrollContext.Provider value={Platform.OS === 'web' ? null : keyboard.reveal}>
      <View style={styles.root}>
        <SheetGlow top={stage - LAP} />
        <CourtStage height={stage} scene={scene} />
        {over?.(stage)}
        {count ? <View style={[styles.bar, { top: space.header }]}><SetupProgress count={count} onCourt={over && overUp ? pageIsDark() : !!scene.surface || pageIsDark()} /></View> : null}
        <KeyboardAvoidingView style={styles.root0} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Animated.View style={clearStyle} pointerEvents="none" />
          <View style={styles.sheet}>
            <SheetGlow top={stage - LAP} inside />
            <ScrollView
              ref={keyboard.scroller}
              {...edge.scroll}
              onScroll={(e) => { keyboard.onScroll(e); edge.scroll.onScroll(e); }}
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Animated.View key={step} entering={FadeInDown.duration(380).easing(EASE_OUT)} style={styles.words}>
                <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
                {lead ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text> : null}
                {children ? <Animated.View entering={FadeIn.delay(90).duration(300)} style={styles.body}>{children}</Animated.View> : null}
              </Animated.View>
            </ScrollView>
            {foot(edge.under)}
          </View>
        </KeyboardAvoidingView>
      </View>
    </KeyboardScrollContext.Provider>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  root0: { flex: 1 },
  bar: { position: 'absolute', left: spacing.xl, right: spacing.xl, maxWidth: 412, marginHorizontal: 'auto' },
  sheet: { flex: 1, width: '100%', maxWidth: SHEET_MOST, alignSelf: 'center', backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden' },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg, maxWidth: 460, width: '100%', alignSelf: 'center' },
  words: { flexGrow: 1 },
  title: { ...setupLook.title, fontSize: 26, lineHeight: 31 },
  lead: { ...setupLook.lead, marginTop: spacing.xs },
  body: { marginTop: spacing.lg, flexGrow: 1 },
});
