import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { InkButton } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import { Bone, Breathing } from '@/components/Skeleton';
import type { Coach } from '@/data/types';
import { Note } from '@/features/coaching/coachesFirst/Parts';
import { openCourt } from '@/features/players/courtLink';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { barredWords } from './barred';
import { Tile, Tiles, Title } from './look';
import { dayKey, dayLong, dayWords, offerWords, sharedWords, timeIn } from './times';
import { useLessonPage } from './useLessons';
import { usualOffer } from './week';

/** The next open times on a coach's page. */
const NEXT = 3;

/**
 * "Book a lesson" on a coach's page: where, how much, the next three open times and one button. Either opens the page
 * where it is booked (app/book-lesson.tsx), a time already picked when one was tapped. The coach sees the same, and a tap
 * puts a lesson of their own in that time.
 */
export function LessonTimes({ coach, first, owner }: { coach: Coach; first: string; owner: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { isGuest, currentUser } = useApp();
  const { page, failed, again } = useLessonPage(coach.id);
  if (failed) return <Note title="Couldn’t load the lesson times" line="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />;
  const offer = page ? usualOffer(page.offers) : undefined;
  if (!page || !offer) return null;

  const next = offer.times.slice(0, NEXT);
  const { lat, lng } = page.place;
  const court = lat !== undefined && lng !== undefined ? { id: page.place.id, name: page.place.name, lat, lng } : null;
  const barred = owner ? null : barredWords(currentUser, isGuest);
  const open = (start?: string) => {
    if (owner) { router.push(start ? { pathname: '/add-lesson', params: { start, minutes: String(offer.minutes) } } : '/coach-studio'); return; }
    router.push({ pathname: '/book-lesson', params: { coach: coach.id, ...(start ? { start, minutes: String(offer.minutes) } : null) } });
  };
  return (
    <View testID="lesson-times">
      <Title right={court ? (
        <Press accessibilityRole="link" accessibilityLabel={`${page.place.name}. See the court`} onPress={() => openCourt(court)} hitSlop={8} style={styles.place}>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.placeWord}>{page.place.name}</Text>
        </Press>
      ) : <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.line, styles.place]}>{page.place.name}</Text>}>{owner ? 'Your next open times' : 'Book a lesson'}</Title>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, styles.price]}>{[page.offers.map(offerWords).join(' or '), sharedWords(offer)].filter(Boolean).join('. ')}</Text>
      {barred ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.barred}>{barred}</Text> : next.length ? (
        <>
          <Tiles label="Next open times">
            {next.map((t) => <Tile key={t} radio={false} basis={90} words={timeIn(t, page.tz)} line={dayWords(dayKey(t, page.tz), page.tz)} a11y={`${owner ? 'Add a lesson' : 'Book'} ${dayLong(dayKey(t, page.tz))} at ${timeIn(t, page.tz)}`} onPress={() => open(t)} />)}
          </Tiles>
          <InkButton tone="brand" label={owner ? 'Open your studio' : 'Book a lesson'} onPress={() => open()} style={styles.go} />
        </>
      ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, styles.full]}>{owner ? 'Every time in the next three weeks is taken or off.' : `${first} is fully booked for the next three weeks. Send a message to ask about another time.`}</Text>}
    </View>
  );
}

/** Where the times will be, while a page opened from a link is still reading them. */
export function LessonTimesPlace() {
  return <Breathing><View style={{ paddingTop: 24, gap: 12 }}><Bone w={120} h={14} /><Bone w="60%" h={12} /><Bone h={52} r={12} /></View></Breathing>;
}

const styleDefinitions = StyleSheet.create({
  place: { flexShrink: 1, maxWidth: '60%' },
  placeWord: { ...typography.smallStrong, fontSize: 14, lineHeight: 19, color: colors.brand },
  line: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  price: { paddingBottom: spacing.sm },
  go: { alignSelf: 'stretch', marginTop: spacing.md },
  barred: { ...typography.body, lineHeight: 22, color: colors.text, paddingTop: spacing.md },
  full: { paddingTop: spacing.sm },
});
