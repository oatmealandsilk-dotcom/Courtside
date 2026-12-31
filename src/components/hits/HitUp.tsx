import React, { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import { InkButton } from '@/components/plain/Plain';
import { TextsToSend } from '@/features/hits/ContactPanes';
import { useFormInk } from './formTone';
import { TextScale, colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** How long it stays before the sheet goes by itself (a tap goes sooner). */
export const HIT_UP_MS = 1700;
/** The faces come in one after the other. */
const SEAT_MS = 60;
/** At most this many of the people asked are shown. */
const FACES = 7;

/**
 * The hit went up: the time and court stay where they were on the form with you and who you asked on the court over them, and everything under gives way to "Your hit is
 * up" (Dec 28, owner: "I want to feel like a rewarding experience a little bit … crazy rewarding" but
 * not "homework"; then, of a tick in a disc and dashed seats: "seems too AI"). Nothing bounces, no confetti.
 */
export function HitUp({ title = 'Your hit is up.', said, name, invited, faces = false, waits, when, where, texts, onDone }: { /** What went up, when it isn't a hit ("Practice is scheduled."). */ title?: string; /** The line under it, in place of who we'll hear from. */ said?: string; name?: string; /** The people the server really invited. */ invited: User[]; /** Shows them here: a coach's sheet has no court for them to stand on. */ faces?: boolean; /** Somebody can join: false when it is for invites only and none went. */ waits: boolean; when: string; where: string; /** More than one person to text about it: a button for each, and it stays until Done. */ texts?: React.ComponentProps<typeof TextsToSend>; onDone: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  // On a coach's sheet it is green, and the sheet's own glow shows behind it.
  const tone = useFormInk();
  // Everyone asked, more of them than there are spots too ("Schedule and invite 3" for one spot is not only the first).
  const coming = invited;
  const names = coming.map((u) => u.name.split(' ')[0]);
  const who = names.length > 2 ? `${names[0]} and ${names.length - 1} others` : names.join(' and ');
  const line = said ?? (texts ? 'Now send your texts, one tap each.' : coming.length ? `We’ll tell you when ${who} ${names.length === 1 ? 'answers' : 'answer'}.` : 'We’ll tell you when someone’s in.');
  useEffect(() => { AccessibilityInfo.announceForAccessibility(`${title} ${name ? `${name}. ` : ''}${when}. ${where}.`); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const seat = (i: number) => FadeIn.duration(240).delay(260 + i * SEAT_MS);
  const inside = (
    <>
      {name ? <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={1} style={styles.name}>{name}</Text> : null}
      <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.when, { color: tone.fill }]}>{when.replace(' at ', ', ')}</Text>
      <Text maxFontSizeMultiplier={TextScale.TITLE} numberOfLines={2} style={styles.where}>{where}</Text>
      <Animated.View entering={FadeInDown.duration(320).delay(140)} style={styles.up}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
        {waits || texts ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text> : null}
      </Animated.View>
      {faces ? (
        <View style={styles.seats}>
          {coming.slice(0, FACES).map((u, i) => <Animated.View key={u.id} entering={seat(i)}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={52} grey={!tone.green} /></Animated.View>)}
        </View>
      ) : null}
      {texts ? <><TextsToSend {...texts} /><InkButton label="Done" onPress={onDone} style={styles.done} /></> : null}
    </>
  );
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[styles.cover, tone.green && styles.clear]}>
      {texts ? <View style={[styles.page, tone.green && styles.pageGreen]}>{inside}</View> : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${title} ${name ? `${name}. ` : ''}${when}. ${where}. Close`} onPress={onDone} style={[styles.page, tone.green && styles.pageGreen]}>{inside}</Pressable>
      )}
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg, zIndex: 2 },
  clear: { backgroundColor: 'transparent' },
  pageGreen: { paddingTop: 10 },
  page: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: 5 },
  // As on the form (HitNameField, HitForm1's Line), so they don't move.
  name: { ...font('500'), fontSize: 19, lineHeight: 24, letterSpacing: -0.4, color: colors.text, paddingTop: 5, minHeight: 43 },
  when: { ...font('700'), fontSize: 30, lineHeight: 36, letterSpacing: -1.2, color: colors.text },
  where: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, marginTop: 16 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  done: { marginBottom: spacing.sm },
  up: { marginTop: spacing.xxl, gap: 4 },
  title: { ...font('500'), fontSize: 28, lineHeight: 34, letterSpacing: -0.9, color: colors.text },
  line: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.textMuted },
});
