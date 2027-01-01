import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar } from '@/components/ui';
import { SOFT, SOFT_DARK, SoftGround } from '@/components/ui/SoftGround';
import { Duration } from '@/components/session/Duration';
import { Submit } from '@/components/sheet/SheetForm';
import type { User } from '@/data/types';
import { ordinal } from '@/features/cityBoard/board';
import { hitSheet, inHit, matesOf, namesInWords, weekOnCourt } from '@/features/hits/plays';
import { FlameRise } from '@/features/streak/FlameRise';
import { streakNow } from '@/features/streak/streak';
import { localDay } from '@/features/practice/stats';
import { useMyHit } from '@/features/hits/useMyHit';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { font, pageIsDark, spacing, typography } from '@/theme';

/** The time counts up over this long; today's tick lands as it stops, with a beat under the finger. */
const COUNT_MS = 900;
const TICK_AT = 1050;
/** Left alone, the page goes on to the flame by itself after this long; Continue goes sooner. */
const FLAME_AT = 3600;
const rise = (at: number) => FadeInDown.delay(at).duration(320).easing(EASE_OUT);

/**
 * "Good hit, Robert." (Dec 31, Robert: "give you a little rewarding feeling like good job on the hit"): once a hit is
 * logged, by you or by someone in it. Who it was with and how many times now, how long you were on court, and this week
 * with today ticked. On the day's first session today's tick then grows into your streak's flame (features/streak/FlameRise).
 * Continue goes on to how long and a note (app/hit-sheet), then to sharing it.
 */
export default function GoodHit() {
  const { hit: hitId } = useLocalSearchParams<{ hit?: string }>();
  const { currentUserId: me, currentUser, users, sessions, posts, stories, hitPlays, blockedIds, blockedMeIds, actions } = useApp();
  const insets = useSafeAreaInsets();
  const dark = pageIsDark();
  const ink = dark ? SOFT_DARK : SOFT;
  const hit = useMyHit(hitId);
  const play = hitId ? hitPlays[hitId] : undefined;
  const session = sessions.find((s) => s.userId === me && !!hitId && (s.id === play?.sessionId || s.hitId === hitId));
  const mates = hit ? matesOf(hit, me, [...blockedIds, ...blockedMeIds]).map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u) : [];
  const mate = mates.length === 1 ? mates[0] : undefined;
  // Opened cold (its phone alert): asked for, and waited for a moment.
  const [waited, setWaited] = useState(false);
  useEffect(() => { void actions.loadHitPlays(); const t = setTimeout(() => setWaited(true), 6000); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Hits with the same person, this one included: this year's and last year's, as the server has them.
  const [times, setTimes] = useState<number | null>(null);
  const mateId = mate?.id;
  useEffect(() => {
    if (!mateId || !me) return undefined;
    let on = true;
    const year = new Date().getFullYear();
    void Promise.all([actions.recentHits(year), actions.recentHits(year - 1)]).then((lists) => {
      const seen = new Set(lists.flat().filter((h) => inHit(h, me) && Date.parse(h.startsAt) <= Date.now() && (h.authorId === mateId || h.joinedIds.includes(mateId)) && hitPlays[h.id]?.said !== 'no').map((h) => h.id));
      if (hitId) seen.add(hitId);
      if (on) setTimes(seen.size);
    });
    return () => { on = false; };
  }, [mateId, me]); // eslint-disable-line react-hooks/exhaustive-deps

  const week = useMemo(() => (me ? weekOnCourt(sessions, me) : []), [sessions, me]);
  const days = week.filter((d) => d.on).length;
  const [ticked, setTicked] = useState(false);
  const here = !!session;
  useEffect(() => {
    if (!here) return undefined;
    const t = setTimeout(() => { setTicked(true); haptics.reward(); }, TICK_AT);
    return () => clearTimeout(t);
  }, [here]);

  // The flame, for the session that lit it: today's, and the first of the day (a second hit finds it lit already).
  const first = !!session && session.day === localDay(new Date()) && !sessions.some((s) => s.userId === me && s.day === session.day && s.id !== session.id);
  const streak = useMemo(() => (me && first ? streakNow(me, sessions, posts, stories) : null), [me, first, sessions, posts, stories]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [flame, setFlame] = useState<{ from: { x: number; y: number } | null } | null>(null);
  const page = useRef<View>(null);
  const todayDot = useRef<View>(null);
  const toSheet = () => router.replace(hitSheet(hitId!, 'after'));
  const next = () => {
    if (!streak?.today || !size.w) { toSheet(); return; }
    const dot = todayDot.current;
    if (!dot || !page.current) { setFlame({ from: null }); return; }
    page.current.measureInWindow((px, py) => dot.measureInWindow((x, y, w, h) => {
      const at = { x: x - px + w / 2, y: y - py + h / 2 };
      setFlame({ from: w && at.y > 0 && at.y < size.h ? at : null });
    }));
  };
  const byThem = play?.said === 'logged';
  const nextNow = useRef(next);
  nextNow.current = next;
  // By itself, unless someone else said you played: that one waits for your answer.
  const goesOn = !!streak?.today && !byThem && !flame;
  useEffect(() => {
    if (!goesOn) return undefined;
    const t = setTimeout(() => nextNow.current(), FLAME_AT);
    return () => clearTimeout(t);
  }, [goesOn]);

  const you = currentUser?.name.split(' ')[0] ?? '';
  const withLine = mate ? (times === null ? ' ' : times > 1 ? `Your ${ordinal(times)} with ${mate.name.split(' ')[0]}` : `Your first with ${mate.name.split(' ')[0]}`)
    : mates.length ? `With ${mates.length > 3 ? `${mates.length} others` : namesInWords(mates.map((u) => u.name.split(' ')[0]))}` : hit?.place.name ?? '';
  const sessionDay = session?.day;
  const wasnt = () => confirm({
    title: 'You weren’t there?', message: 'It comes out of your log. Nobody is told.', confirmLabel: 'Take it out', destructive: true,
    onConfirm: () => { void actions.hitDidntHappen(hitId!).then((said) => { if (said.ok) goBack(); else showToast({ title: 'That didn’t save. Try again.', icon: 'alert-circle-outline' }); }); },
  });

  return (
    <View ref={page} collapsable={false} style={styles.page} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      <SoftGround dark={dark} strength={0.5} />
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack()} style={({ pressed }) => [styles.close, { top: insets.top + 6 }, pressed && styles.pressed]}>
        <Ionicons name="close" size={24} color={ink.words} />
      </Pressable>
      {!session ? (
        <View style={styles.middle}>{waited ? <Text style={[styles.small, { color: ink.words }]}>This hit isn’t in your log.</Text> : <CourtSpinner size={34} />}</View>
      ) : flame && streak ? (
        <FlameRise key="flame" streak={streak} width={size.w} height={size.h} insetTop={insets.top} foot={Math.max(insets.bottom, spacing.lg)} from={flame.from} dark={dark} onContinue={toSheet} />
      ) : (
        <Reanimated.View key="good" exiting={FadeOut.duration(260)} style={styles.all}>
          <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 56 }]} showsVerticalScrollIndicator={false}>
            <Reanimated.View entering={rise(0)} style={styles.faces}>
              {[...(currentUser ? [currentUser] : []), ...mates].slice(0, 5).map((u, i) => <Avatar key={u.id} name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={mates.length > 2 ? 60 : 76} style={[{ borderWidth: 3, borderColor: ink.base }, i > 0 && styles.over]} />)}
            </Reanimated.View>
            <Reanimated.View entering={rise(80)} style={styles.words}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, { color: ink.ink }]}>{you ? `Good hit, ${you}.` : 'Good hit.'}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, { color: ink.words }]}>{withLine}</Text>
            </Reanimated.View>
            <Reanimated.View entering={rise(160)} style={styles.time}>
              <Duration minutes={session.minutes} size={72} color={ink.ink} unitColor={ink.words} play delay={160} duration={COUNT_MS} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, { color: ink.words }]}>on court</Text>
            </Reanimated.View>
            <Reanimated.View entering={rise(240)} style={styles.week}>
              <View accessible accessibilityLabel={`${days} ${days === 1 ? 'day' : 'days'} on court this week`} style={styles.days}>
                {week.map((d) => {
                  // This hit's own day waits for its tick.
                  const on = d.on && (d.day !== sessionDay || ticked);
                  return (
                    <View key={d.day} style={styles.day}>
                      <View ref={d.today ? todayDot : undefined} collapsable={false} style={[styles.dot, { borderColor: dark ? '#2C3631' : '#DDDCD3' }]}>
                        {on ? <Reanimated.View entering={FadeIn.duration(220)} style={[styles.dotOn, { backgroundColor: ink.green }]}><Ionicons name="checkmark" size={17} color={ink.base} /></Reanimated.View> : null}
                      </View>
                      <Text maxFontSizeMultiplier={1.1} style={[styles.letter, { color: d.today ? ink.ink : ink.words }]}>{d.letter}</Text>
                    </View>
                  );
                })}
              </View>
              {days ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, { color: ink.words }]}>{`${days} ${days === 1 ? 'day' : 'days'} on court this week`}</Text> : null}
            </Reanimated.View>
          </ScrollView>
          <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
            <Submit label="Continue" onPress={next} />
            {byThem ? <Pressable accessibilityRole="button" onPress={wasnt} style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quietText, { color: ink.words }]}>I wasn’t there</Text></Pressable> : null}
          </View>
        </Reanimated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  all: { flex: 1 },
  close: { position: 'absolute', right: spacing.lg, zIndex: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl },
  faces: { flexDirection: 'row' },
  over: { marginLeft: -14 },
  words: { alignItems: 'center', gap: 6 },
  title: { ...font('600'), fontSize: 34, lineHeight: 40, letterSpacing: -1, textAlign: 'center' },
  line: { ...typography.body, fontSize: 17, textAlign: 'center' },
  time: { alignItems: 'center' },
  small: { ...typography.body, textAlign: 'center' },
  week: { alignItems: 'center', gap: spacing.md },
  days: { flexDirection: 'row', gap: 10 },
  day: { alignItems: 'center', gap: 6 },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5 },
  dotOn: { position: 'absolute', top: -1.5, left: -1.5, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  letter: { ...font('500'), fontSize: 12 },
  foot: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  quietText: { ...typography.bodyStrong },
  pressed: { opacity: PRESS_DIM },
});
