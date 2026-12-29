import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import type { Lesson, User } from '@/data/types';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { PEOPLE_WORDS, dayKey, dayWords, spanWords, timeIn } from './times';

/** Who the lesson is with, from your side of it. */
export function withWhom(l: Lesson, users: User[]): { user: User | undefined; name: string } {
  const id = l.yours ? l.playerId : l.coachUserId;
  const user = users.find((u) => u.id === id);
  return { user, name: l.yours && !l.playerId ? l.heldFor || 'Booked outside CourtSide' : user?.name ?? (l.yours ? 'A player' : 'Your coach') };
}

/**
 * A lesson in one row: when, then who and where. `under`: it stands under its day's heading, so the time leads alone.
 * It opens the lesson (app/lesson.tsx).
 */
export function LessonRow({ lesson, under = false, here = false, last = false }: { lesson: Lesson; under?: boolean; /** On that coach's own page: no picture or name again, only where. */ here?: boolean; last?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users } = useApp();
  const { user, name } = withWhom(lesson, users);
  const off = !!lesson.cancelledBy;
  const when = under ? spanWords(lesson.startsAt, lesson.endsAt, lesson.tz) : `${dayWords(dayKey(lesson.startsAt, lesson.tz), lesson.tz)} at ${timeIn(lesson.startsAt, lesson.tz)}`;
  const line = off ? 'Cancelled' : [under || lesson.yours ? null : 'Lesson', lesson.forChild && lesson.yours ? 'for their child' : null, lesson.people > 1 ? PEOPLE_WORDS[lesson.people].toLowerCase() : null, under ? null : lesson.place.name].filter(Boolean).join(', ');
  return (
    <Press accessibilityRole="link" accessibilityLabel={`${off ? 'Cancelled lesson' : 'Lesson'}, ${when}, ${name}${line ? `. ${line}` : ''}`} onPress={() => router.push({ pathname: '/lesson', params: { id: lesson.id } })} style={[styles.row, last && styles.last]}>
      {here ? null : lesson.yours && !lesson.playerId ? <View aria-hidden style={styles.own}><Ionicons name="calendar-outline" size={20} color={colors.text} /></View>
        : <View aria-hidden><Avatar grey name={name} seed={user?.avatarSeed ?? lesson.id} uri={user?.avatarUrl} size={44} /></View>}
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.when, off && styles.off]}>{when}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.who}>{here ? (off ? 'Cancelled' : lesson.place.name) : line ? `${name}, ${line.charAt(0).toLowerCase()}${line.slice(1)}` : name}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 66, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  last: { borderBottomWidth: 0 },
  // One the coach added: no player to show, so its disc keeps the words in line with the rows around it.
  own: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 1 },
  when: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  off: { ...font('400'), color: colors.textMuted, textDecorationLine: 'line-through' },
  who: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
