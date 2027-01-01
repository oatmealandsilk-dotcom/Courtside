import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';

import { demoWeekCard } from '@/data/mock/groupWeek';
import type { FeedGroup, PracticeGroup } from '@/data/types';
import { dayOfWeek } from '@/features/commit/week';
import { hoursWords } from '@/features/practiceGroup/hours';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { lastWeek, worthShowing } from './groupWeek';
import { GROUP_WEEK_ON } from './on';
import { onSeen, readSeen, seenHere } from './seen';
import { useGroupWeek, useMyGroup } from './useGroupWeek';

/** Tuesday (the week is closed by then) to Thursday: after that it is old news, and the group's page still has it. */
const FROM = 1;
const TO = 3;
const inTime = () => (isSupabaseConfigured ? dayOfWeek() >= FROM && dayOfWeek() <= TO : demoWeekCard());

/** "Wakefield crew's week is ready", at the top of the Feed's Activities until you have opened it. */
export function GroupWeekCard({ shown = true, inset = true }: { /** The section is on show: nothing is read before. */ shown?: boolean; /** Off where the list already keeps its rows off the edges. */ inset?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, isGuest } = useApp();
  const [asked, setAsked] = useState(false);
  useEffect(() => { if (shown) setAsked(true); }, [shown]);
  const week = lastWeek().key;
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    if (!currentUserId) return undefined;
    let live = true;
    void readSeen(currentUserId, week).then((was) => { if (live) setSeen(was || seenHere(currentUserId, week)); });
    const off = onSeen(() => { if (seenHere(currentUserId, week)) setSeen(true); });
    return () => { live = false; off(); };
  }, [currentUserId, week]);
  return GROUP_WEEK_ON && asked && !seen && currentUserId && !isGuest && inTime() ? <View style={[styles.hold, inset && styles.inset]}><Find /></View> : null;
}

function Find() {
  const mine = useMyGroup();
  return mine && !mine.practice.lastWeekOpen ? <Card {...mine} /> : null;
}

function Card({ practice, group }: { practice: PracticeGroup; group: FeedGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  const week = useGroupWeek({ practice, group });
  // One from each day first, so the card already looks like a week.
  const three = useMemo(() => {
    const photos = week?.photos ?? [];
    const firsts = photos.filter((p, i) => photos.findIndex((q) => q.day === p.day) === i);
    return [...firsts, ...photos.filter((p) => !firsts.includes(p))].slice(0, 3);
  }, [week]);
  if (!week || !worthShowing(week)) return null;
  const facts = [week.minutes ? `${hoursWords(week.minutes)}` : '', week.photos.length ? `${week.photos.length} ${week.photos.length === 1 ? 'photo' : 'photos'}` : '', week.streak ? `${week.streak} ${week.streak === 1 ? 'week' : 'weeks'} in a row` : ''].filter(Boolean).join(', ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${group.name}’s week is ready. ${facts}`} onPress={() => router.push('/group-week')} style={({ pressed }) => [styles.card, pressed && styles.dim]}>
      {three.length ? (
        <View style={styles.photos}>
          {three.map((p, i) => <ExpoImage key={p.key} source={{ uri: p.uri }} contentFit="cover" style={[styles.photo, i === 0 && three.length > 1 && styles.lead]} />)}
        </View>
      ) : null}
      <View style={styles.words}>
        <Text numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{group.name}’s week is ready</Text>
        <Text numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD} style={styles.facts}>{facts}</Text>
      </View>
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  hold: { width: '100%' },
  inset: { paddingHorizontal: spacing.lg },
  card: { width: '100%', maxWidth: 480, marginTop: spacing.md, marginBottom: spacing.sm, borderRadius: corner(18), overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  photos: { flexDirection: 'row', gap: 3, height: 176 },
  photo: { flex: 1, backgroundColor: colors.surfaceAlt },
  lead: { flex: 1.7 },
  words: { padding: spacing.lg, gap: 2 },
  title: { ...typography.heading, color: colors.text },
  facts: { ...typography.body, color: colors.textMuted },
  dim: { opacity: PRESS_DIM },
});
