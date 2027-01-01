import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FaceLink } from '@/components/FaceLink';
import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import type { Lesson, OpenLesson } from '@/data/types';
import { formatMiles } from '@/features/players/geo';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, font, lift, spacing, typography } from '@/theme';
import { LESS_AI_HITS, corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { withWhom } from './LessonRow';
import { PEOPLE_WORDS, dayKey, dayWords, lengthWords, priceWords, timeIn } from './times';

/**
 * A lesson among the open hits, drawn as an open hit is (components/HitCard): who it is with, and when, beside their
 * picture, the price as a tag at the end of that line; then where and what; at the foot, the coach's next other times
 * (or that it is booked) and the one thing to do. `lesson`: one of yours, booked. `open`: a coach's next free time.
 */
export function LessonCard({ open, lesson, miles, flat = false }: { open?: OpenLesson; lesson?: Lesson; miles?: number; flat?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users } = useApp();
  const at = lesson?.startsAt ?? open?.next[0];
  const it = lesson ?? open;
  if (!at || !it) return null;
  const { user, name } = lesson ? withWhom(lesson, users) : { user: users.find((u) => u.id === open!.coachUserId), name: users.find((u) => u.id === open!.coachUserId)?.name ?? 'A coach' };
  const time = timeIn(at, it.tz);
  const day = dayWords(dayKey(at, it.tz), it.tz);
  const minutes = lesson ? Math.round((Date.parse(lesson.endsAt) - Date.parse(lesson.startsAt)) / 60_000) : open!.minutes;
  const facts = [lengthWords(minutes), lesson && lesson.people > 1 ? PEOPLE_WORDS[lesson.people].toLowerCase() : null].filter((w): w is string => !!w).map((w) => ` · ${w.replace(/ /g, '\u00a0')}`).join('');
  const go = () => (lesson ? router.push({ pathname: '/lesson', params: { id: lesson.id } }) : router.push(`/coach/${open!.coachId}`));
  const more = open ? open.next.slice(1).map((t) => (dayKey(t, open.tz) === dayKey(at, open.tz) ? timeIn(t, open.tz) : `${dayWords(dayKey(t, open.tz), open.tz)} ${timeIn(t, open.tz)}`)) : [];
  return (
    <Press accessible accessibilityRole="link" accessibilityLabel={`Lesson with ${name}, ${day} at ${time}, ${it.place.name}. ${lesson ? 'Booked' : 'Book'}`} onPress={go} style={[styles.card, flat && styles.flat]}>
      <View style={styles.head}>
        {user ? <FaceLink userId={user.id} name={user.name}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={56} /></FaceLink> : null}
        <View style={styles.headWords}>
          <View style={styles.whoRow}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.who} numberOfLines={1}>{user?.name ?? name}</Text>
            {it.price === null ? null : <View style={styles.tag}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.tagText}>{priceWords(it.price)}</Text></View>}
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.when} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{day} {time}</Text>
        </View>
      </View>
      <View style={styles.what}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.place} numberOfLines={2}>{it.place.name}{miles === undefined ? null : <Text style={styles.miles}>{` · ${formatMiles(miles).replace(/ /g, '\u00a0')}`}</Text>}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.facts} numberOfLines={2}><Text style={styles.kind}>Lesson</Text>{facts}</Text>
      </View>
      <View style={styles.foot}>
        <View style={styles.room}>
          {lesson ? <View style={styles.done}><Ionicons name="checkmark" size={20} color={colors.brand} /></View> : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.words, !!lesson && styles.wordsBooked]} numberOfLines={1}>{lesson ? 'Booked' : more.length ? 'Also free' : 'One time left'}</Text>
          {more.slice(0, 2).map((w) => <View key={w} style={styles.tag}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.tagText}>{w}</Text></View>)}
        </View>
        <View style={[styles.button, !lesson && styles.ink]}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.buttonText, !lesson && styles.inkText]}>{lesson ? 'Details' : 'Book'}</Text></View>
      </View>
    </Press>
  );
}

// HitCard's own measures, so the two kinds stand in one list as one.
const styleDefinitions = StyleSheet.create({
  card: { gap: spacing.md, ...(LESS_AI_HITS ? { borderWidth: 1, borderColor: colors.border } : lift), padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  flat: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0, paddingHorizontal: 0, paddingVertical: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headWords: { flex: 1, minWidth: 0 },
  whoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  who: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  when: { ...typography.title, fontSize: 20, color: colors.text },
  tag: { flexShrink: 0, paddingHorizontal: 8, minHeight: 22, borderRadius: 6, justifyContent: 'center', backgroundColor: colors.brandDim },
  tagText: { ...typography.caption, fontSize: 12, letterSpacing: 0, color: colors.text },
  what: { gap: 6 },
  place: { ...typography.body, ...font('500'), lineHeight: 20, letterSpacing: -0.15, color: colors.text },
  miles: { ...font('400'), letterSpacing: 0, color: colors.textMuted },
  facts: { ...typography.small, color: colors.textMuted },
  kind: { ...font('600'), color: colors.text },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  room: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: 8, rowGap: 4, minHeight: 40, flexShrink: 1, minWidth: 0 },
  done: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  words: { ...typography.small, color: colors.textMuted },
  wordsBooked: { ...font('600'), color: colors.text },
  button: { minHeight: buttonShape.smallHeight, paddingHorizontal: 18, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  buttonText: { ...typography.bodyStrong, color: colors.text },
  ink: { backgroundColor: colors.text },
  inkText: { color: colors.bg },
});
