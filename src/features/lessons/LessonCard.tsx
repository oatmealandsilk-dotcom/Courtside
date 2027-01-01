import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { FaceLink } from '@/components/FaceLink';
import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import type { Lesson, OpenLesson } from '@/data/types';
import { formatMiles } from '@/features/players/geo';
import { useApp } from '@/store/AppContext';
import { colors, font, lift, spacing, typography } from '@/theme';
import { LESS_AI_HITS, corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { withWhom } from './LessonRow';
import { PEOPLE_WORDS, dayKey, dayWords, lengthWords, priceWords, timeIn } from './times';

/**
 * A lesson among the open hits, drawn as an open hit is (components/HitCard): the day and time down the left with the
 * person under it, then what, where and the one thing to do. `lesson`: one of yours, booked. `open`: a coach's next free time.
 */
export function LessonCard({ open, lesson, miles, flat = false }: { open?: OpenLesson; lesson?: Lesson; miles?: number; flat?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users } = useApp();
  const at = lesson?.startsAt ?? open?.next[0];
  const it = lesson ?? open;
  if (!at || !it) return null;
  const { user, name } = lesson ? withWhom(lesson, users) : { user: users.find((u) => u.id === open!.coachUserId), name: users.find((u) => u.id === open!.coachUserId)?.name ?? 'A coach' };
  const first = user?.name.split(' ')[0] ?? name;
  const time = timeIn(at, it.tz);
  const day = dayWords(dayKey(at, it.tz), it.tz);
  const minutes = lesson ? Math.round((Date.parse(lesson.endsAt) - Date.parse(lesson.startsAt)) / 60_000) : open!.minutes;
  const facts = [lengthWords(minutes), lesson && lesson.people > 1 ? PEOPLE_WORDS[lesson.people].toLowerCase() : null, it.price === null ? null : priceWords(it.price), miles === undefined ? null : formatMiles(miles)].filter((w): w is string => !!w).map((w) => w.replace(/ /g, '\u00a0')).join(', ');
  const go = () => (lesson ? router.push({ pathname: '/lesson', params: { id: lesson.id } }) : router.push(`/coach/${open!.coachId}`));
  const more = open ? open.next.slice(1).map((t) => (dayKey(t, open.tz) === dayKey(at, open.tz) ? timeIn(t, open.tz) : `${dayWords(dayKey(t, open.tz), open.tz)} ${timeIn(t, open.tz)}`)) : [];
  return (
    <Press accessible accessibilityRole="link" accessibilityLabel={`Lesson with ${name}, ${day} at ${time}, ${it.place.name}. ${lesson ? 'Booked' : 'Book'}`} onPress={go} style={[styles.card, flat && styles.flat]}>
      <View style={styles.when}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.day} numberOfLines={1}>{day}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.time} numberOfLines={1}>{time.slice(0, -2)}<Text style={styles.half}>{` ${time.slice(-2)}`}</Text></Text>
        {user ? <View style={styles.face}><FaceLink userId={user.id} name={user.name}><Avatar grey name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={64} /></FaceLink></View> : null}
      </View>
      <View style={styles.what}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={2}>Lesson with {first}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.place} numberOfLines={2}>{it.place.name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.facts} numberOfLines={2}>{facts}</Text>
        <View style={styles.foot}>
          <View style={styles.room}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.spots} numberOfLines={1}>{lesson ? 'Booked' : more.length ? 'Also free' : '1 spot'}</Text>
            {more.length ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.with} numberOfLines={1}>{more.join(', ')}</Text> : null}
          </View>
          <View style={[styles.button, !lesson && styles.ink]}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.buttonText, !lesson && styles.inkText]}>{lesson ? 'Details' : 'Book'}</Text></View>
        </View>
      </View>
    </Press>
  );
}

// HitCard's own measures, so the two kinds stand in one list as one.
const styleDefinitions = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, ...(LESS_AI_HITS ? { borderWidth: 1, borderColor: colors.border } : lift), padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  flat: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0, paddingHorizontal: 0, paddingVertical: 18 },
  when: { minWidth: 82, maxWidth: 96, alignItems: 'flex-start' },
  day: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  time: { ...font('700'), fontSize: 22, lineHeight: 26, letterSpacing: -1, color: colors.text },
  half: { ...font('500'), fontSize: 13, letterSpacing: -0.1, color: colors.textMuted },
  face: { marginTop: 9 },
  what: { flex: 1, minWidth: 0 },
  name: { ...font('700'), fontSize: 18, lineHeight: 24, letterSpacing: -0.5, color: colors.text, marginTop: 1 },
  place: { ...typography.body, lineHeight: 20, letterSpacing: -0.15, color: colors.text, marginTop: 2 },
  facts: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingTop: 12 },
  room: { flexShrink: 1, minWidth: 0, minHeight: 38, justifyContent: 'center' },
  spots: { ...typography.smallStrong, fontSize: 14, lineHeight: 18, color: colors.text },
  with: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  button: { minHeight: 38, paddingHorizontal: 17, borderRadius: 19, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  buttonText: { ...typography.bodyStrong, color: colors.text },
  ink: { backgroundColor: colors.text },
  inkText: { color: colors.bg },
});
