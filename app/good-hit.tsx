import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourtSpinner } from '@/components/CourtSpinner';
import { Avatar } from '@/components/ui';
import { SOFT, SOFT_DARK, SoftGround } from '@/components/ui/SoftGround';
import { Duration } from '@/components/session/Duration';
import { Submit } from '@/components/sheet/SheetForm';
import type { User } from '@/data/types';
import { ordinal } from '@/features/cityBoard/board';
import { hitSheet, inHit, matesOf, namesInWords, weekOnCourt } from '@/features/hits/plays';
import { flameStage, flameInk } from '@/features/streak/flameColor';
import { FlameMoment, LIGHT_MS, RISE_MS, type Spot } from '@/features/streak/FlameMoment';
import { FLAME_TALL } from '@/features/streak/flameShape';
import { flameLook } from '@/data/mock/monthPhotos';
import { streakLine, streakNow, streakTitle } from '@/features/streak/streak';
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
const FLAME_AT = 2600;
/** How long the flame stands in the middle before it goes back to its place. */
const STANDS = 3400;
const LOOK = flameLook();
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
  const [height, setHeight] = useState(0);
  // The flame: where it lights, where it goes, and whether it is up there.
  const [flame, setFlame] = useState<{ home: Spot; away: Spot; words: number; drop: number; up: boolean } | null>(null);
  const body = useRef<View>(null);
  const face = useRef<View>(null);
  const todayDot = useRef<View>(null);
  const weekRow = useRef<View>(null);
  const move = useSharedValue(0);
  const stage = flameStage(streak?.days ?? 0);
  const toSheet = () => router.replace(hitSheet(hitId!, 'after'));
  const light = async () => {
    const spot = (v: View | null) => new Promise<{ x: number; y: number; w: number; h: number } | null>((done) => { if (v) v.measureInWindow((x, y, w, h) => done({ x, y, w, h })); else done(null); });
    const [b, f, d, w] = await Promise.all([spot(body.current), spot(face.current), spot(todayDot.current), spot(weekRow.current)]);
    const from = LOOK === 1 ? f : d;
    if (!b || !from || !w || !from.w) { toSheet(); return; }
    const home = { x: from.x - b.x + from.w / 2, y: from.y - b.y + from.h / 2, r: from.w / 2 };
    // Over the week and its line of words, as big as the room lets it.
    const drop = Math.max(0, Math.min(110, b.h - (w.y - b.y) - w.h - 110));
    const words = w.y - b.y + drop - 104;
    const top = insets.top + 26;
    const r = Math.min({ clay: 62, blue: 64, purple: 66, gold: 68 }[stage], ((words - 18 - top) / (FLAME_TALL[stage] + 70)) * 46);
    setFlame({ home, away: { x: b.w / 2, y: words - 18 - (70 / 46) * r, r }, words, drop, up: LOOK !== 3 });
  };
  const next = () => { if (streak?.today && height && !flame) void light(); else toSheet(); };
  const byThem = play?.said === 'logged';
  const nextNow = useRef(next);
  nextNow.current = next;
  // By itself, unless someone else said you played: that one waits for your answer.
  const goesOn = !!streak?.today && !byThem && !flame;
  const up = !!flame?.up;
  // The face in the flame takes over from the one on the page once its picture is in.
  const [swapped, setSwapped] = useState(false);
  useEffect(() => {
    if (!up) return undefined;
    const swap = setTimeout(() => setSwapped(true), LIGHT_MS - 60);
    const beat = setTimeout(() => haptics.reward(), LIGHT_MS + RISE_MS - 150);
    const t = setTimeout(() => setFlame((was) => (was ? { ...was, up: false } : was)), LIGHT_MS + RISE_MS + STANDS);
    return () => { clearTimeout(swap); clearTimeout(beat); clearTimeout(t); };
  }, [up]);
  const drop = flame?.drop ?? 0;
  // The week makes room for it.
  const lower = useAnimatedStyle(() => ({ transform: [{ translateY: drop * move.value }] }), [drop]);
  const aside = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, move.value * 2.2) }));
  const said = useAnimatedStyle(() => ({ opacity: Math.max(0, move.value * 2.2 - 1.2), transform: [{ translateY: (1 - move.value) * 14 }] }));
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

  const photo = streak?.photo;
  const big = flame ? flame.away.r * 2 : 0;
  const tickStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, move.value * 3 - 1)) }));
  const held = flame && streak ? (
    <FlameMoment stage={stage} home={flame.home} away={flame.away} up={flame.up} move={move} low={LOOK === 1 ? 0.5 : LOOK === 2 ? 0.22 : 0.8}>
      {LOOK === 1 && currentUser ? <View style={{ width: big, height: big, borderRadius: big / 2, padding: big * 0.045, backgroundColor: ink.base }}><Avatar name={currentUser.name} seed={currentUser.avatarSeed} uri={currentUser.avatarUrl} size={big * 0.91} /></View> : (
        <View style={{ width: big, height: big, borderRadius: big / 2, overflow: 'hidden', backgroundColor: ink.green, borderWidth: LOOK === 2 ? big * 0.045 : 0, borderColor: ink.base }}>
          {LOOK === 2 && photo ? <Image source={{ uri: photo.uri }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
          <Reanimated.View style={[StyleSheet.absoluteFill, styles.middle, { backgroundColor: ink.green }, LOOK === 2 && tickStyle]}><Ionicons name="checkmark" size={big * 0.53} color={ink.base} /></Reanimated.View>
        </View>
      )}
    </FlameMoment>
  ) : null;

  return (
    <View style={styles.page} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <SoftGround dark={dark} strength={0.5} />
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack()} style={({ pressed }) => [styles.close, { top: insets.top + 6 }, pressed && styles.pressed]}>
        <Ionicons name="close" size={24} color={ink.words} />
      </Pressable>
      {!session ? (
        <View style={styles.middle}>{waited ? <Text style={[styles.small, { color: ink.words }]}>This hit isn’t in your log.</Text> : <CourtSpinner size={34} />}</View>
      ) : (
        <View style={styles.all}>
          <ScrollView contentContainerStyle={styles.grow} showsVerticalScrollIndicator={false}>
           <View ref={body} collapsable={false} style={[styles.body, { paddingTop: insets.top + 56 }]}>
            {flame && streak ? (
              <>
                {LOOK === 1 ? held : null}
                <Reanimated.View pointerEvents="none" style={[styles.said, { top: flame.words }, said]}>
                  <Text accessibilityLiveRegion="polite" adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.title, { color: ink.ink }]}>{streakTitle(streak.days)}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, { color: ink.words }]}>{streakLine(streak)}</Text>
                </Reanimated.View>
              </>
            ) : null}
            <Reanimated.View entering={rise(0)}><Reanimated.View style={[styles.faces, aside]}>
              {[...(currentUser ? [currentUser] : []), ...mates].slice(0, 5).map((u, i) => <Avatar key={u.id} name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={mates.length > 2 ? 60 : 76} style={[{ borderWidth: 3, borderColor: ink.base }]} />).map((a, i) => <View key={a.key} ref={i ? undefined : face} collapsable={false} style={[i > 0 && styles.over, !i && swapped && LOOK === 1 ? styles.gone : null]}>{a}</View>)}
            </Reanimated.View></Reanimated.View>
            <Reanimated.View entering={rise(80)}><Reanimated.View style={[styles.words, aside]}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, { color: ink.ink }]}>{you ? `Good hit, ${you}.` : 'Good hit.'}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, { color: ink.words }]}>{withLine}</Text>
            </Reanimated.View></Reanimated.View>
            <Reanimated.View entering={rise(160)}><Reanimated.View style={[styles.time, aside]}>
              <Duration minutes={session.minutes} size={72} color={ink.ink} unitColor={ink.words} play delay={160} duration={COUNT_MS} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, { color: ink.words }]}>on court</Text>
            </Reanimated.View></Reanimated.View>
            <Reanimated.View entering={rise(240)}><Reanimated.View style={[styles.week, lower]}>
              <View accessible accessibilityLabel={`${days} ${days === 1 ? 'day' : 'days'} on court this week`} ref={weekRow} collapsable={false} style={styles.days}>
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
              {/* Its line under the week, once the flame is lit: the same flame and words as by your name on Profile. */}
              {streak?.today ? <View style={styles.streak}>{flame && !flame.up ? <Reanimated.View entering={FadeIn.delay(LOOK === 3 ? 300 : 420).duration(300)} style={styles.streakIn}><Ionicons name="flame" size={16} color={flameInk(streak.days, dark)} /><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, { color: ink.ink }]}>{`${streak.days}-day streak`}</Text></Reanimated.View> : null}</View> : null}
            </Reanimated.View></Reanimated.View>
            {LOOK !== 1 ? held : null}
           </View>
          </ScrollView>
          <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
            <Submit label="Continue" onPress={next} />
            {byThem ? <Pressable accessibilityRole="button" onPress={wasnt} style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quietText, { color: ink.words }]}>I wasn’t there</Text></Pressable> : null}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  all: { flex: 1 },
  close: { position: 'absolute', right: spacing.lg, zIndex: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  grow: { flexGrow: 1 },
  said: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center', gap: 6 },
  gone: { opacity: 0 },
  streak: { height: 24, justifyContent: 'center' },
  streakIn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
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
