import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { HitStageWide, youSeat } from '@/components/hits/HitStage';
import { InkButton } from '@/components/plain/Plain';
import { StillComing } from '@/components/StillComing';
import { Screen } from '@/components/ui';
import { SoftGround } from '@/components/ui/SoftGround';
import { spotsFor } from '@/features/hits/audience';
import { CLOCK, hitWhen } from '@/features/hits/format';
import { freeWords, timesAhead } from '@/features/hits/freeTimes';
import { groupBars } from '@/features/hits/groupHit';
import { useHitFilter, withinWords } from '@/features/hits/hitFilter';
import { courtKind, type Seat } from '@/features/hits/seats';
import { useFoundHits } from '@/features/hits/useFindHit';
import { notKnownAdult } from '@/features/players/age';
import { useLoadedSurface } from '@/features/players/courts';
import { goBack } from '@/lib/goBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { colors, font, pageIsDark, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

const COURT_H = 206;

/**
 * Find a hit, from the + menu: two choices, join one that is up near you or say when you're free (Dec 31, owner's pick of
 * three, "Two choices", then "Make things intuitive and make ppl want to, don't make stuff look like a spreadsheet"). Each
 * opens its own page: the hits one court at a time (app/hits-near), and When are you free? (app/free-times).
 */
export default function FindHit() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, currentUser, users, freeTimes: savedTimes, freeTimesReady, feedGroups, actions } = useApp();
  const { filter, read } = useHitFilter(currentUserId);
  // Every day, whatever was picked on the courts' page: this is the count of what is up.
  const every = useMemo(() => ({ ...filter, when: 'any' as const }), [filter]);
  const { hits, from, pending } = useFoundHits(every);
  const arriving = useStillLoading();
  const loading = !read || pending || (arriving && (!currentUserId || !users.length));
  const { loadFreeTimes } = actions;
  useEffect(() => { if (currentUserId) void loadFreeTimes(); }, [currentUserId, loadFreeTimes]);
  // "Just this week" with nothing left of it reads as none.
  const freeTimes = savedTimes && timesAhead(savedTimes).length ? savedTimes : null;
  const [width, setWidth] = useState(0);

  // One you could join, soonest first; one you are already in is no news.
  const isIn = (x: (typeof hits)[number]) => x.hit.joinedIds.includes(currentUserId ?? '');
  const open = hits.filter((x) => !isIn(x) && spotsFor(x.hit, currentUserId) > 0 && !groupBars(x.hit, currentUserId, feedGroups));
  const inAll = hits.every(isIn);
  const next = (open[0] ?? hits[0])?.hit;
  const surface = courtKind(useLoadedSurface(next?.place.flexible ? undefined : next?.place.id));
  const author = next ? byId(users).get(next.authorId) : undefined;
  const placeless = !from && !hits.length;
  const them: Seat | undefined = author ? { user: author, name: author.name.split(' ')[0] } : undefined;
  const join = hits.length
    ? { title: 'Join a hit near you', line: open.length ? `${open.length} ${open.length === 1 ? 'is' : 'are'} up${from ? ` ${withinWords(filter.miles)}` : ''}. The next is ${hitWhen(next!.startsAt).replace(/^To/, 'to').replace(CLOCK, ' at $1')}.` : inAll ? 'You’re in every one near you.' : 'None has a spot for you right now.', button: 'See who’s playing', go: () => router.push('/hits-near') }
    : placeless
      ? { title: 'Where do you play?', line: 'Add your town to see the hits near you.', button: 'Add your town', go: () => router.push('/edit-profile') }
      : { title: 'No hits near you yet', line: 'Put one up and players near you can join.', button: 'Schedule a hit', go: () => router.push('/hit-request/new') };
  const teen = !!currentUser && notKnownAdult(currentUser);
  const free = freeTimes
    ? { title: 'You’re free', line: `${freeWords(freeTimes)}. ${teen ? 'Your Up to hit turns on by itself then.' : 'We’ll tell you when a hit fits.'}`, button: 'Change my times' }
    : { title: hits.length ? 'None at the right time?' : 'Let the hits come to you', line: teen ? 'Say when you like to play, and your Up to hit turns on by itself.' : 'Say when you like to play. We’ll tell you when a hit fits.', button: 'Say when I’m free' };

  return (
    <Screen title="Find a hit" onBack={() => goBack('/discuss')}>
      <View style={styles.cards} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        <View style={styles.card}>
          <Pressable accessible={false} disabled={loading} onPress={join.go} style={({ pressed }) => [styles.court, pressed && { opacity: PRESS_DIM }]}>
            {width ? <HitStageWide surface={surface} width={width} height={COURT_H} left={them ?? (loading ? undefined : youSeat(currentUser))} right={loading ? undefined : them && !open.length ? (inAll ? youSeat(currentUser) : { kind: 'taken' }) : { kind: 'open', mine: !!them }} /> : null}
          </Pressable>
          <View style={styles.body}>
            {loading ? <View style={styles.loading}>{arriving ? <StillComing /> : <CourtSpinner size={28} />}</View> : (
              <>
                <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{join.title}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{join.line}</Text>
                <InkButton tone="brand" label={join.button} onPress={join.go} style={styles.button} />
              </>
            )}
          </View>
        </View>
        {freeTimesReady ? (
          <View style={styles.card}>
            <SoftGround dark={pageIsDark()} />
            <View style={styles.body}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>{free.title}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{free.line}</Text>
              <InkButton tone="quiet" label={free.button} onPress={() => router.push('/free-times')} style={[styles.button, styles.onGlow]} />
            </View>
          </View>
        ) : null}
        <Pressable accessibilityRole="link" onPress={() => router.push('/players-near')} style={({ pressed }) => [styles.players, pressed && { opacity: PRESS_DIM }]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playersText}>See players near you</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.brand} />
        </Pressable>
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  cards: { gap: spacing.md, width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: spacing.sm },
  card: { borderRadius: corner(26), overflow: 'hidden', backgroundColor: colors.bgElevated },
  court: { height: COURT_H },
  body: { padding: 20 },
  loading: { minHeight: 122, alignItems: 'center', justifyContent: 'center' },
  title: { ...font('600'), fontSize: 22, lineHeight: 27, letterSpacing: -0.6, color: colors.text },
  line: { ...typography.body, fontSize: 15, lineHeight: 21, color: colors.textMuted, marginTop: 4 },
  button: { marginTop: spacing.lg, alignSelf: 'stretch' },
  onGlow: { backgroundColor: colors.bg },
  players: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  playersText: { ...typography.bodyStrong, ...font('600'), color: colors.brand },
});
