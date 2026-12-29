import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { DayStrip } from '@/components/hits/DayStrip';
import { PickBox, PickWords } from '@/components/PickEase';
import { Bone, Breathing } from '@/components/Skeleton';
import { Press } from '@/components/Press';
import { GlideHeight } from '@/components/ui';
import type { Coach } from '@/data/types';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { Head, Note } from '@/features/coaching/coachesFirst/Parts';
import { notKnownAdult } from '@/features/players/age';
import { openCourt } from '@/features/players/courtLink';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { byDay, dayDate, dayLong, dayTop, lengthWords, offerWords, priceWords, sharedWords, timeIn, zoneNote } from './times';
import { useLessonPage } from './useLessons';

/**
 * "Book a lesson" on a coach's page: where and how much, the days with room, that day's times. A tap on a time is the
 * whole choice; the next screen (app/book-lesson.tsx) only says it back. A visitor picks a time too and is asked to join
 * then, and comes back here. The coach sees the same, and a tap puts a lesson of their own in that time.
 */
export function LessonTimes({ coach, first, owner }: { coach: Coach; first: string; owner: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { isGuest, currentUser } = useApp();
  const { page, failed, again } = useLessonPage(coach.id);
  const [length, setLength] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  if (failed) return <Note title="Couldn’t load the lesson times" line="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />;
  if (page === undefined) return null;
  if (!page) return null;

  const offer = page.offers.find((o) => o.minutes === length) ?? page.offers.find((o) => o.minutes === 60) ?? page.offers[0];
  if (!offer) return null;
  const days = byDay(offer.times, page.tz);
  const at = Math.max(0, days.findIndex((d) => d.day === picked));
  const day = days[at];
  const { lat, lng } = page.place;
  const court = lat !== undefined && lng !== undefined ? { id: page.place.id, name: page.place.name, lat, lng } : null;
  const zone = zoneNote(page.tz);

  // Booked by adults (the server's rule too): a teen's parent does it from their own account.
  const barred = owner || isGuest || !currentUser || !notKnownAdult(currentUser) ? null
    : currentUser.ageGroup === 'teen' ? 'Lessons are booked by someone 18 or over. A parent can book this for you from their own account.' : 'Lessons are booked by someone 18 or over. If that’s you, add your birthday in Settings.';

  const choose = (start: string) => {
    if (owner) { router.push({ pathname: '/add-lesson', params: { start, minutes: String(offer.minutes) } }); return; }
    if (isGuest) { openJoinSheet(`book a lesson with ${first}`, { who: first, target: { href: `/coach/${coach.id}` } }); return; }
    router.push({ pathname: '/book-lesson', params: { coach: coach.id, start, minutes: String(offer.minutes) } });
  };

  return (
    <View testID="lesson-times">
      <Head title={owner ? 'Your open times' : 'Book a lesson'} />
      <View style={styles.about}>
        {court ? (
          <Press accessibilityRole="link" accessibilityLabel={`${page.place.name}. See the court`} onPress={() => openCourt(court)} hitSlop={8} style={styles.place}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.placeText}>{page.place.name}</Text>
          </Press>
        ) : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.placeText}>{page.place.name}</Text>}
        {page.offers.length === 1 ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{lengthWords(offer.minutes)}, {priceWords(offer.price).replace(/^A/, 'a')}{offer.price ? `, paid to ${owner ? 'you' : first} in person` : ''}</Text> : null}
        {page.note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{page.note}</Text> : null}
      </View>
      {page.offers.length > 1 ? (
        <View style={styles.offers} accessibilityRole="radiogroup" accessibilityLabel="How long">
          {page.offers.map((o) => {
            const on = o.minutes === offer.minutes;
            return (
              <Pressable key={o.minutes} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={offerWords(o)} onPress={() => { haptics.untap(); setLength(o.minutes); }} style={styles.offerHit}>
                {({ pressed }) => (
                  <PickBox style={[styles.offer, on && styles.offerOn, pressed && !on && styles.dim]}>
                    <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.offerText, on && styles.offerTextOn]}>{lengthWords(o.minutes)}</PickWords>
                    <PickWords maxFontSizeMultiplier={TextScale.CHROME} style={[styles.offerPrice, on && styles.offerPriceOn]}>{o.price === null ? 'Ask' : priceWords(o.price)}</PickWords>
                  </PickBox>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {sharedWords(offer) ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, page.offers.length > 1 && styles.zone]}>{sharedWords(offer)}</Text> : null}
      {barred ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.barred]}>{barred}</Text> : day ? (
        <>
          <View style={styles.days}>
            <DayStrip day={at} onDay={(i) => setPicked(days[i].day)} days={days.map((d) => ({ key: d.day, top: dayTop(d.day, page.tz), date: String(dayDate(d.day).getUTCDate()), a11y: `${dayLong(d.day)}, ${d.times.length} ${d.times.length === 1 ? 'time' : 'times'}` }))} />
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.dayName}>{dayLong(day.day)}</Text>
          <GlideHeight>
            <View style={styles.times}>
              {day.times.map((t) => (
                <Pressable key={t} accessibilityRole="button" accessibilityLabel={`${owner ? 'Add a lesson' : 'Book'} ${dayLong(day.day)} at ${timeIn(t, page.tz)}`} onPress={() => choose(t)} style={({ pressed }) => [styles.timeHit, pressed && styles.dim]}>
                  <View style={styles.time}><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.timeText}>{timeIn(t, page.tz)}</Text></View>
                </Pressable>
              ))}
            </View>
          </GlideHeight>
          {zone ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, styles.zone]}>{zone}</Text> : null}
        </>
      ) : (
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, styles.full]}>{owner ? 'Every time in the next three weeks is taken or off.' : `${first} is fully booked for the next three weeks. Send a message to ask about another time.`}</Text>
      )}
      {page.offers.length > 1 && page.offers.some((o) => o.price) ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, styles.zone]}>Paid to {owner ? 'you' : first} in person.</Text> : null}
    </View>
  );
}

/** Where the times will be, while a page opened from a link is still reading them. */
export function LessonTimesPlace() {
  return <Breathing><View style={{ paddingTop: 24, gap: 12 }}><Bone w={120} h={14} /><Bone w="60%" h={12} /><Bone h={60} r={14} /></View></Breathing>;
}

const styleDefinitions = StyleSheet.create({
  about: { paddingTop: 6, gap: 2 },
  place: { alignSelf: 'flex-start', maxWidth: '100%' },
  placeText: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  line: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  offers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.md },
  offerHit: { flexGrow: 1, flexBasis: 96, maxWidth: 200 },
  offer: { minHeight: 52, borderRadius: corner(14), backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  offerOn: { backgroundColor: colors.text },
  offerText: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.text },
  offerTextOn: { color: colors.bg },
  offerPrice: { ...font('400'), fontSize: 13, lineHeight: 17, color: colors.textMuted },
  offerPriceOn: { color: colors.bg },
  days: { paddingTop: spacing.md },
  dayName: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.text, paddingTop: spacing.md },
  // Three to a row and all one size, a day's last time too: each cell keeps half the gap on every side.
  times: { flexDirection: 'row', flexWrap: 'wrap', margin: -spacing.xs, paddingTop: spacing.sm },
  timeHit: { width: '33.333%', padding: spacing.xs },
  time: { minHeight: 46, borderRadius: corner(14), borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  timeText: { ...font('600'), fontSize: 16, letterSpacing: -0.2, color: colors.text, fontVariant: ['tabular-nums'] },
  dim: { opacity: PRESS_DIM },
  barred: { ...typography.body, lineHeight: 22, color: colors.text, paddingTop: spacing.md },
  zone: { paddingTop: spacing.sm },
  full: { paddingTop: spacing.md },
});
