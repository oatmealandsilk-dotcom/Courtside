import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Press } from '@/components/Press';
import type { HitRequest } from '@/data/types';
import { shownName } from '@/features/people/shownName';
import { usePostsOf } from '@/features/posts/useLoads';
import { localDay } from '@/features/practice/stats';
import { stageSize } from '@/features/share/storyImage';
import { usePictureShare } from '@/features/share/usePictureShare';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { font, spacing, typography, wordmarkFont } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { MonthMark, PAPER, markHeight } from './MonthMark';
import { ENOUGH, PLACES, monthDays, monthName, monthPhotos, monthToShow, toGo } from './month';

/** Wider than this (a computer), it stands in the middle. */
const MEASURE = 480;

/**
 * Your month (Dec 31, owner, of the mark made of photos: good "for smth in the app"): each photo you post takes the next
 * of six places. While it fills, one way to add to it; full, or once the month is over, one way to share it.
 */
export default function MonthPage() {
  const params = useLocalSearchParams<{ month?: string }>();
  const { currentUserId: me, currentUser, users, sessions, posts, stories, sessionTags, blockedIds, blockedMeIds, ready, actions } = useApp();
  const insets = useSafeAreaInsets();
  // Opened by its own address, the app holds only the newest few of your posts.
  const own = usePostsOf(me);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? '') ? params.month! : me ? monthToShow(me, posts) : '';
  const photos = useMemo(() => (me && month ? monthPhotos(me, posts, month) : []), [me, posts, month]);
  // The hits of that year, for who it was with: the app itself holds only the ones still ahead.
  const [hits, setHits] = useState<HitRequest[]>([]);
  const year = Number(month.slice(0, 4));
  useEffect(() => {
    if (!me || !ready || !year) return undefined;
    let on = true;
    void actions.recentHits(year).then((list) => { if (on) setHits(list); });
    return () => { on = false; };
  }, [me, ready, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const { days, mostly } = useMemo(() => (me && month ? monthDays(me, month, { sessions, posts, stories, hitRequests: hits, sessionTags, leaveOut: [...blockedIds, ...blockedMeIds] }) : { days: 0, mostly: undefined }), [me, month, sessions, posts, stories, hits, sessionTags, blockedIds, blockedMeIds]);
  const mate = mostly ? users.find((u) => u.id === mostly) : undefined;
  const { card, busy, share, onPhoto } = usePictureShare(photos.length, 'My month on CourtSide');

  const past = month < localDay(new Date()).slice(0, 7);
  const done = photos.length === PLACES || (past && photos.length >= ENOUGH);
  const played = days ? `${days} ${days === 1 ? 'day' : 'days'} on court` : '';
  const title = done || past ? `Your ${monthName(month)}` : `${monthName(month)} so far`;
  const line = done ? `${played}${played && mate ? `, most of them with ${shownName(mate).split(' ')[0]}` : ''}${played ? '.' : ''}` : past ? `${played || 'Nothing'}${played ? '.' : ' logged that month.'}` : toGo(photos.length);

  const foot = Math.max(insets.bottom, spacing.lg);
  const W = Math.min(size.w, MEASURE);
  const room = size.h - insets.top - 56 - 150 - 130 - foot;
  const mark = Math.max(110, Math.min(W - 72, (room * 920) / 1220));
  const here = ready && own.state !== 'loading' && size.w > 0 && !!month;
  const stage = stageSize();
  const u = stage.width / 360;
  return (
    <View style={styles.page} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      <StatusBar style="dark" />
      {!here ? <View style={styles.middle}><CourtSpinner size={34} /></View> : (
        <>
          {done ? (
            <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.away, stage]}>
              <View ref={card} collapsable={false} style={[stage, { overflow: 'hidden', backgroundColor: PAPER.base }]}>
                <View style={{ position: 'absolute', left: 27 * u, top: 73 * u }}><MonthMark photos={photos} width={306 * u} cut onPhoto={onPhoto} /></View>
                <Text style={{ position: 'absolute', left: 27 * u, top: 502 * u, ...font('500'), fontSize: 34 * u, lineHeight: 41 * u, letterSpacing: -1.1 * u, color: PAPER.ink }}>My {monthName(month)}</Text>
                <Text style={{ position: 'absolute', left: 27 * u, top: 545 * u, ...font('400'), fontSize: 15 * u, lineHeight: 21 * u, color: PAPER.words }}>{[played, currentUser?.handle ? `@${currentUser.handle}` : ''].filter(Boolean).join(' · ')}</Text>
                <Text style={{ position: 'absolute', left: 27 * u, bottom: 34 * u, ...wordmarkFont('700'), fontSize: 17 * u, lineHeight: 23 * u, color: PAPER.green }}>CourtSide</Text>
              </View>
            </View>
          ) : null}
          <View style={[styles.body, { width: W, top: insets.top + 56 + Math.max(0, (room - markHeight(mark)) / 2) }]}>
            <View accessible accessibilityRole="image" accessibilityLabel={`The CourtSide logo with ${photos.length} of ${PLACES} photos in it`}><MonthMark photos={photos} width={mark} next={!past} /></View>
            <View style={{ width: Math.max(mark, W - 72) }}>
              <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.title, { fontSize: Math.min(42, (W - 72) / 7.8) }]}>{title}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
            </View>
          </View>
          <View style={[styles.foot, { paddingBottom: foot }]}>
            {done ? <PaperButton label="Share" spoken={`Share your ${monthName(month)}`} busy={busy} onPress={() => { void share(); }} />
              : past ? <PaperButton label="See this month" onPress={() => router.setParams({ month: localDay(new Date()).slice(0, 7) })} />
                : <PaperButton label="Add a photo" onPress={() => router.push('/compose')} />}
          </View>
        </>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack('/profile-details')} style={({ pressed }) => [styles.close, { top: insets.top + 6 }, pressed && styles.dim]}>
        <Ionicons name="close" size={26} color={PAPER.words} />
      </Pressable>
    </View>
  );
}

/** The ink button on the beige, which is the same in dark mode, where the app's own ink turns pale. */
function PaperButton({ label, spoken, busy = false, onPress }: { label: string; spoken?: string; busy?: boolean; onPress: () => void }) {
  return (
    <Press dip reach={false} accessibilityRole="button" accessibilityLabel={spoken ?? label} accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={onPress} style={styles.button}>
      {busy ? <CourtSpinner size={22} ink="#FFFFFF" /> : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.buttonText}>{label}</Text>}
    </Press>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: PAPER.ink },
  buttonText: { ...font('600'), fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  page: { flex: 1, overflow: 'hidden', backgroundColor: PAPER.base },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  away: { position: 'absolute', left: -5000, top: 0 },
  body: { position: 'absolute', alignSelf: 'center', alignItems: 'center', gap: 28 },
  title: { ...font('500'), fontSize: 42, lineHeight: 50, letterSpacing: -1.5, color: PAPER.ink },
  line: { ...typography.body, fontSize: 17, lineHeight: 24, color: PAPER.words, marginTop: 6 },
  foot: { position: 'absolute', bottom: 0, width: '100%', maxWidth: MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl },
  close: { position: 'absolute', left: spacing.sm, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: PRESS_DIM },
});
