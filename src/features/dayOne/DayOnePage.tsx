import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Press } from '@/components/Press';
import { SetupFooter } from '@/components/setup/SetupBits';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { useAndroidBack } from '@/lib/androidBack';
import { useBrowserBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { useSlideArriving, useSlideBack } from './SlideOver';

/** The way each path is told to go: back to the question, or on into the app. */
export interface PathProps {
  /** Back to the question. */
  onBack: () => void;
  /** Close this page onto the app (the map), or onto wherever `go` takes it. */
  onDone: (go?: () => void) => void;
}

interface Way { label: string; onPress: () => void; disabled?: boolean; loading?: boolean }

/** One page of the first day: sign-up's own calm page, one title, one thing to do, and its way on across the foot. */
export function DayOnePage({ step, title, lead, onBack, main, quiet, note, children }: {
  step: string;
  title: string;
  lead?: string;
  onBack?: () => void;
  /** The ink button. None: the quiet words stand alone. */
  main?: Way;
  quiet?: Way;
  /** A line over the button. */
  note?: string;
  children?: React.ReactNode;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // The phone's own Back, and the browser's, do what the page's arrow does: the question is asked only once.
  const stepBack = () => { onBack?.(); return true; };
  useAndroidBack(stepBack, !!onBack);
  useBrowserBack(stepBack, !!onBack);
  useSlideBack(onBack);
  const arriving = useSlideArriving();
  const said = note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note} accessibilityLiveRegion="polite">{note}</Text> : null;
  return (
    <AskPage
      count={null}
      calm={arriving}
      step={step}
      title={title}
      lead={lead}
      onBack={onBack}
      foot={(under) => (main
        ? <SetupFooter edge={under} primary={main} link={quiet}>{said}</SetupFooter>
        : quiet ? <SetupFooter edge={under} quietPrimary primary={quiet}>{said}</SetupFooter> : null)}
    >
      {children}
    </AskPage>
  );
}

/** Done, at the top of what comes right after: a small green tick, then nothing else moves. */
export function DoneMark() {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Animated.View entering={FadeIn.duration(260)} style={styles.done} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name="checkmark" size={26} color={colors.brandInk} />
    </Animated.View>
  );
}

export interface DayChoice { key: string; date: Date; top: string; number: string; a11y: string }

/** The next five days, from tomorrow. */
export function daysToPick(now = new Date()): DayChoice[] {
  return [1, 2, 3, 4, 5].map((n) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
    return {
      key: `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`, date,
      top: date.toLocaleDateString([], { weekday: 'short' }),
      number: String(date.getDate()),
      a11y: date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }),
    };
  });
}

/** Days to tap, any number of them, all five across the page. */
export function DayPicker({ days, picked, onToggle }: { days: DayChoice[]; picked: string[]; onToggle: (key: string) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.days}>
      {days.map((d) => {
        const on = picked.includes(d.key);
        return (
          <Press key={d.key} dip accessibilityRole="checkbox" accessibilityLabel={d.a11y} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { haptics.untap(); onToggle(d.key); }} style={[styles.day, on && styles.dayOn]}>
            <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.dayTop, on && styles.dayTextOn]}>{d.top}</Text>
            <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.dayNumber, on && styles.dayTextOn]}>{d.number}</Text>
          </Press>
        );
      })}
    </View>
  );
}

/** A choice in an outline, its words inside: a ready-made hello. `done`: sent, with a tick. */
export function LinePill({ label, onPress, done = false, disabled = false, icon }: { label: string; onPress: () => void; done?: boolean; disabled?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name'] }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press dip accessibilityRole="button" accessibilityLabel={done ? `${label}, sent` : label} accessibilityState={{ disabled: disabled || done }} disabled={disabled || done} onPress={onPress} style={[styles.pill, disabled && !done && styles.pillOff]}>
      {icon ? <Ionicons name={icon} size={17} color={colors.text} /> : null}
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.pillText}>{label}</Text>
      {done ? <Ionicons name="checkmark" size={17} color={colors.text} /> : null}
    </Press>
  );
}

/** "Thu", "Thu and Sat", "Thu, Fri and Sat". */
export const inWords = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

const styleDefinitions = StyleSheet.create({
  note: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  done: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand, marginBottom: spacing.lg },
  days: { flexDirection: 'row', gap: spacing.sm },
  day: { flex: 1, minWidth: 0, height: 68, borderRadius: corner(14), borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  dayTop: { ...typography.small, color: colors.textMuted },
  dayNumber: { ...font('600'), fontSize: 18, lineHeight: 23, color: colors.text, fontVariant: ['tabular-nums'] },
  dayTextOn: { color: colors.brandInk },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong },
  pillOff: { opacity: 0.45 },
  pillText: { ...typography.smallStrong, fontSize: 15, lineHeight: 20, color: colors.text, flexShrink: 1 },
});
