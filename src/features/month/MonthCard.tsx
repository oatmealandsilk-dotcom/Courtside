import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Press } from '@/components/Press';
import { localDay } from '@/features/practice/stats';
import { useApp } from '@/store/AppContext';
import { font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { MonthMark, PAPER } from './MonthMark';
import { PLACES, monthName, monthPhotos, monthToShow } from './month';

/** Your month on your Tennis profile: the mark filling with its photos. The whole of it opens the month (app/month). */
export function MonthCard() {
  const { currentUserId: me, posts } = useApp();
  const month = useMemo(() => (me ? monthToShow(me, posts) : ''), [me, posts]);
  const photos = useMemo(() => (me && month ? monthPhotos(me, posts, month) : []), [me, posts, month]);
  if (!me) return null;
  const past = month < localDay(new Date()).slice(0, 7);
  const full = photos.length === PLACES;
  const line = full || past ? 'Ready to share' : photos.length ? `${photos.length} of ${PLACES} photos in` : `Fill it with ${PLACES} photos`;
  return (
    <Press dip reach={false} accessibilityRole="link" accessibilityLabel={`${monthName(month)}. ${line}`} onPress={() => router.push({ pathname: '/month', params: { month } })} style={styles.card}>
      <MonthMark photos={photos} width={118} next={!past} />
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{monthName(month)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
        <View style={styles.button}><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.buttonText}>{full || past ? 'See it' : 'Add a photo'}</Text></View>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: 18, borderRadius: corner(20), backgroundColor: PAPER.base },
  words: { flex: 1, alignItems: 'flex-start', gap: 2 },
  title: { ...font('500'), fontSize: 25, lineHeight: 31, letterSpacing: -0.7, color: PAPER.ink },
  line: { ...typography.body, color: PAPER.words },
  button: { marginTop: spacing.md, minHeight: 38, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: PAPER.green },
  buttonText: { ...font('600'), fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
});
