import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, FadeInLeft, FadeInRight, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { FullFoot, useFootEdge } from '@/components/setup/SetupBits';
import type { SetupCount } from '@/features/onboarding/setupCount';
import { useKeyboardReveal, KeyboardScrollContext } from '@/lib/keyboardScroll';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, font, spacing, typography, withAlpha } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { AskGlow } from './AskGlow';
import { useWay } from './CourtStage';

/** The page's column, on anything wider than a phone. */
export const ASK_MEASURE = 460;

/**
 * One page of sign-up (ASK_PAGES): the way back and how far along at the top, one question in large type, its answer on the
 * plain page, one button across the foot. `step` names the question: a new one comes in from the side as the last one goes.
 */
export function AskPage({ count, calm = false, step, part = '', hello, title, aside, lead, onBack, onSkip, behind, bleed, children, foot }: {
  count: SetupCount | null;
  /** The whole page is sliding in: its words come with it. */
  calm?: boolean;
  step: string;
  /** Where the one question has got to (asked, being typed, answered): its words change with a soft fade, in place. */
  part?: string;
  /** Said quietly over the question. */
  hello?: string;
  title: string;
  /** At the end of the title's line ("Change"). */
  aside?: { label: string; onPress: () => void; accessibilityLabel?: string };
  lead?: string;
  /** The chevron at the top left; none on a page with nothing behind it. */
  onBack?: () => void;
  /** "Skip" at the top right, on a question that can be passed by. */
  onSkip?: () => void;
  /** What the whole page stands on (the map, where you are asked where you play): told where the words end and how tall the foot is. */
  behind?: (top: number, foot: number) => React.ReactNode;
  /** Under the answer, from edge to edge, down to the foot. */
  bleed?: React.ReactNode;
  children?: React.ReactNode;
  /** The page's SetupFooter; told whether words run on under it, for its hairline. Null: none. */
  foot: (under: boolean) => React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const still = useReducedMotion();
  const edge = useFootEdge();
  const keyboard = useKeyboardReveal();
  const way = useWay();
  const { scroller } = keyboard;
  // The first part comes in with the page, from the side; the ones after it where they stand.
  const first = useRef({ step, part });
  if (first.current.step !== step) first.current = { step, part };
  const moved = first.current.part !== part;
  const rise = (i: number) => (still || calm ? undefined : moved ? FadeIn.duration(320).easing(EASE_OUT) : (way > 0 ? FadeInRight : FadeInLeft).delay(i * 60).duration(420).easing(EASE_OUT));
  // Where the words end, from the page's top, and the foot's height.
  const [barTall, setBarTall] = useState(0);
  const [wordsTall, setWordsTall] = useState(0);
  const [footTall, setFootTall] = useState(0);
  const top = barTall && wordsTall ? barTall + wordsTall : 0;
  // The next question starts from its top.
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [step, scroller]);
  return (
    <KeyboardScrollContext.Provider value={Platform.OS === 'web' ? null : keyboard.reveal}>
      <View style={styles.root}>
        {behind && top && footTall ? behind(top, footTall) : null}
        <AskGlow />
        {/* Android (edge to edge) does not shrink the page for the keyboard either, so it makes the room as an iPhone does. */}
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
          <View onLayout={(e) => setBarTall(Math.round(e.nativeEvent.layout.height))} style={[styles.bar, { paddingTop: space.header - spacing.sm }]}>
            <View style={styles.side}>
              {onBack ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={onBack} style={({ pressed }) => [styles.back, pressed && { opacity: PRESS_DIM }]}>
                  <Ionicons name="chevron-back" size={24} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
            {count ? <AskProgress count={count} /> : null}
            <View style={[styles.side, styles.sideEnd]}>
              {onSkip ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Skip" hitSlop={10} onPress={onSkip} style={({ pressed }) => [styles.skip, pressed && { opacity: PRESS_DIM }]}>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.quiet}>Skip</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <ScrollView
            ref={keyboard.scroller}
            style={styles.fill}
            {...edge.scroll}
            onScroll={(e) => { keyboard.onScroll(e); edge.scroll.onScroll(e); }}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View key={step} style={styles.words}>
              <View onLayout={(e) => setWordsTall(Math.round(e.nativeEvent.layout.height))} style={[styles.column, !bleed && styles.grow]}>
                <Animated.View key={`words-${part}`} entering={rise(0)}>
                  {hello ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hello}>{hello}</Text> : null}
                  <View style={styles.titleLine}>
                    <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, aside && styles.titleShared]}>{title}</Text>
                    {aside ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={aside.accessibilityLabel ?? aside.label} hitSlop={12} onPress={aside.onPress} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>{aside.label}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {lead ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text> : null}
                </Animated.View>
                {children ? <Animated.View key={`answer-${part}`} entering={rise(1)} style={[styles.body, !bleed && styles.grow]}>{children}</Animated.View> : null}
              </View>
              {bleed ? <View style={styles.bleed}>{bleed}</View> : null}
            </View>
          </ScrollView>
          <View onLayout={(e) => setFootTall(Math.round(e.nativeEvent.layout.height))}><FullFoot.Provider value>{foot(edge.under)}</FullFoot.Provider></View>
        </KeyboardAvoidingView>
      </View>
    </KeyboardScrollContext.Provider>
  );
}

/** Where the line stood on the page before, so moving on to another page carries it along rather than drawing it again. */
let lastShare = 0;

/** One hairline, filling a little further with each page. The step is said to VoiceOver, not drawn. */
export function AskProgress({ count, onPhoto = false }: { count: SetupCount; /** Over a picture: in white. */ onPhoto?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const share = (count.index + 1) / count.total;
  const at = useSharedValue(still ? share : Math.min(lastShare, 1));
  useEffect(() => { at.value = still ? share : withTiming(share, { duration: 520, easing: EASE_OUT }); lastShare = share; }, [share, still, at]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: at.value }] }));
  return (
    <View style={[styles.track, { backgroundColor: withAlpha(colors.text, 0.13) }, onPhoto && styles.trackPhoto]} accessible accessibilityRole="progressbar" accessibilityLabel={`Step ${count.index + 1} of ${count.total}`}>
      <Animated.View style={[styles.done, onPhoto && styles.donePhoto, fill]} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  fill: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  // The same room at both ends, so the line stays in the middle with or without a way back.
  side: { width: 44, height: 40, justifyContent: 'center' },
  sideEnd: { alignItems: 'flex-end' },
  skip: { minHeight: 40, justifyContent: 'center' },
  quiet: { ...typography.body, ...font('500'), fontSize: 15, lineHeight: 20, color: colors.textMuted },
  titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  titleShared: { flex: 1 },
  // Its point on the words' left edge.
  back: { width: 44, height: 40, marginLeft: -9, justifyContent: 'center' },
  // Its colour is set where it is drawn: a see-through one written here would stay dark on the dark look.
  track: { flex: 1, height: 2, borderRadius: 1, overflow: 'hidden' },
  done: { height: '100%', width: '100%', borderRadius: 1, transformOrigin: 'left', backgroundColor: colors.text },
  trackPhoto: { backgroundColor: 'rgba(255,255,255,0.38)' },
  donePhoto: { backgroundColor: '#FFFFFF' },
  scroll: { flexGrow: 1 },
  words: { flexGrow: 1 },
  column: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg },
  grow: { flexGrow: 1 },
  hello: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, marginBottom: 2 },
  title: { ...typography.display, fontSize: 30, lineHeight: 36, color: colors.text },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: spacing.sm },
  body: { marginTop: spacing.xl },
  bleed: { flexGrow: 1, minHeight: 160 },
});
