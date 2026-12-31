import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from 'expo-router/build/react-navigation/core/useIsFocused';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, SlideInDown, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { WrappedCard } from '@/components/WrappedCard';
import type { HitRequest, Post, User } from '@/data/types';
import { courtOf } from '@/features/players/court/courtLook';
import { usePostsOf } from '@/features/posts/useLoads';
import { useShapes } from '@/features/groupWeek/useGroupWeek';
import { localDay } from '@/features/practice/stats';
import { shareCard, warmShareCard } from '@/features/share/shareCard';
import { stageSize } from '@/features/share/storyImage';
import { barEdges } from '@/lib/barTint';
import { cardCropLayer, cardShape, cropped } from '@/lib/crop';
import { compactNumber } from '@/lib/format';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { YearBall, type BallPlace } from './YearBall';
import { YearRally, rallyMs } from './YearRally';
import { ballSize, block, daysMs, landings, layYear, look, monthRows, onCourt, pullBack, scatter, seen, yearPhoto, yearShade, type Camera } from './yearCourt';
import { wrappedYear, yearInTennis, type YearInTennis } from './yearInTennis';

/** The page never gets wider than this on a computer. */
const MEASURE = 480;
/** What the photo's own edges look like, for the page round it and an iPhone browser's strips. */
const GROUND = '#0B120E';
const PART_MS = { best: 3600, months: 3600, streak: 3000, matches: 3200 } as const;
/** Two days running is most weeks: three is a streak. */
const STREAK = 3;

type Part = 'days' | 'best' | 'months' | 'streak' | 'matches' | 'people' | 'end';

/**
 * Your year in tennis, on your own court (Dec 31, 2026, owner: "Your year last time could look better"; before it, slides
 * of big numbers). Every day you played is a ball on the court, and the same balls tell the rest: they line up by month,
 * the longest streak hops, matches won lie on your side and lost on the other, then you rally with the people you played
 * most, and the court full of balls is the picture you share. One scene that changes, never slides. A part with nothing in
 * it is left out. Tap to go on, hold to stop, the left edge to go back.
 */
export default function YearPage() {
  const styles = useThemedStyles(styleDefinitions);
  const params = useLocalSearchParams<{ year?: string }>();
  const { currentUser, currentUserId, ready, sessions, posts, stories, sessionTags, blockedIds, actions } = useApp();
  const focused = useIsFocused();
  const year = /^\d{4}$/.test(params.year ?? '') ? Number(params.year) : wrappedYear() ?? new Date().getFullYear();
  // Opened by its own address, the app holds only the newest few of your posts: all of yours are asked for.
  const own = usePostsOf(currentUserId);
  // And your hits of that year: the app itself holds only the ones still ahead.
  const [hits, setHits] = useState<HitRequest[] | null>(null);
  // On a weak signal it plays with what is here rather than wait on and on.
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!currentUserId || !ready) return undefined;
    let on = true;
    const t = setTimeout(() => setLate(true), 4000);
    void actions.recentHits(year).then((list) => { if (on) setHits(list); });
    return () => { on = false; clearTimeout(t); };
  }, [currentUserId, ready, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const here = ready && !!currentUser && (late || (hits !== null && own.state !== 'loading'));
  // What it opened with is what it plays: a like coming in halfway moves nothing on screen.
  const kept = useRef<YearInTennis | null>(null);
  if (!kept.current && here && currentUserId) kept.current = yearInTennis(currentUserId, year, { sessions, posts, stories, hitRequests: hits ?? [], sessionTags, leaveOut: blockedIds });
  const data = kept.current;
  const cover = data?.topPost?.thumbnailUrl || data?.topPost?.imageUrl;
  const shapes = useShapes(data ? (cover ? [cover] : []) : undefined);
  return (
    <View style={styles.page} {...barEdges(GROUND, GROUND)}>
      {focused ? <StatusBar style="light" animated /> : null}
      {data && currentUser && shapes ? <Playing data={data} me={currentUser} cover={cover} shape={data.topPost && cropped(data.topPost.crop) ? cardShape(data.topPost.orientation) : shapes[0] ?? 1} /> : <View style={styles.middle}><CourtSpinner size={28} /></View>}
    </View>
  );
}

const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

function Playing({ data, me, cover, shape }: { data: YearInTennis; me: User; cover?: string; shape: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { users } = useApp();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [sheet, setSheet] = useState(0);
  const n = data.played.length;
  const best = data.topPost && (cover || data.topPost.body.trim()) ? data.topPost : undefined;
  const people = useMemo(() => data.partners.flatMap((p) => { const user = users.find((u) => u.id === p.id); return user ? [{ user, days: p.days }] : []; }), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const parts = useMemo<Part[]>(() => [
    ...(n ? ['days' as const] : []),
    ...(best ? ['best' as const] : []),
    // One or two days lined up say nothing more, nor does one month with no hours in it.
    ...(n > 2 && (data.hours || data.played[0].slice(0, 7) !== data.played[n - 1].slice(0, 7)) ? ['months' as const] : []),
    ...(data.longestStreak >= STREAK ? ['streak' as const] : []),
    ...(data.matchesWon || data.matchesLost ? ['matches' as const] : []),
    ...(n && people.length ? ['people' as const] : []),
    'end',
  ], [n, best, data, people]);
  const [at, setAt] = useState(0);
  // Each time a part starts it is told apart, so going back to one plays it again.
  const [turn, setTurn] = useState(0);
  const part = parts[at];
  const ended = part === 'end';
  const long = part === 'days' ? daysMs(n) : part === 'people' ? rallyMs(people.length) : ended ? 0 : PART_MS[part];

  // The clock: what is left of the part on show, stopped while a finger holds it.
  const fill = useSharedValue(0);
  const [held, setHeld] = useState(false);
  const left = useRef({ turn: -1, ms: 0 });
  const laid = size.w > 0;
  const to = useCallback((next: number) => { setAt(next); setTurn((k) => k + 1); }, []);
  useEffect(() => {
    if (!laid || ended) return undefined;
    if (left.current.turn !== turn) { left.current = { turn, ms: long }; fill.value = 0; }
    if (held) return undefined;
    const from = Date.now();
    const ms = left.current.ms;
    fill.value = withTiming(1, { duration: ms, easing: Easing.linear });
    const t = setTimeout(() => to(Math.min(parts.length - 1, at + 1)), ms);
    return () => { clearTimeout(t); cancelAnimation(fill); left.current.ms = Math.max(120, ms - (Date.now() - from)); };
  }, [turn, held, laid, long, ended]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (by: number) => { haptics.tick(); to(Math.min(parts.length - 1, Math.max(0, at + by))); };
  const pressed = useRef(0);

  const W = Math.min(size.w, MEASURE);
  const H = size.h;
  const photo = yearPhoto(courtOf(me));
  const top = insets.top + 126;
  const lay = useMemo(() => {
    const stage = layYear(photo, W, H, top, H - Math.max(insets.bottom, spacing.md) - 12);
    const ball = ballSize(n, stage.court.right - stage.court.left);
    // (The page can open on a short screen, where the court runs on past its foot: the balls stay where they can be seen.)
    const inView = { ...stage, court: { ...stage.court, foot: Math.min(stage.court.foot, H - 24) } };
    const spots = scatter(data.played, photo.court.net > 0 ? (stage.court.net - stage.court.top) / (inView.court.foot - stage.court.top) : 0.5).map((s) => onCourt(inView, s));
    return { stage: inView, ball, spots, months: n ? monthRows(data.played, inView, ball) : null, lands: landings(n) };
  }, [photo, W, H, top, insets.bottom, data, n]);

  // Matches can be more than the days they were on: a ball for each, the extra ones only there for that part.
  const { won, lost } = useMemo(() => {
    const size2 = Math.max(lay.ball, 13);
    return { won: block(data.matchesWon, lay.stage, size2, 'near'), lost: block(data.matchesLost, lay.stage, size2, 'far') };
  }, [data, lay]);
  const all = Math.max(n, won.length + lost.length);

  const place = (i: number): BallPlace => {
    const real = i < n;
    const rest = lay.spots[i] ?? { x: W / 2, y: lay.stage.court.net };
    const base = { ...rest, size: lay.ball, o: real ? 1 : 0 };
    if (part === 'days') return { ...base, how: 'land', wait: lay.lands[i] ?? 0 };
    const row = lay.months && real ? lay.months.spots[i] : null;
    if (part === 'months' && row) return { ...row, size: lay.months!.size, o: 1, how: 'roll', wait: (i / Math.max(1, n)) * 480 };
    if (part === 'streak' && row) {
      const k = data.streak.indexOf(data.played[i]);
      return k < 0 ? { ...row, size: lay.months!.size, o: 0.22, how: 'roll', wait: 0 } : { ...row, size: Math.max(lay.months!.size, 0), o: 1, how: 'hop', wait: 420 + k * Math.min(130, 1500 / data.streak.length) };
    }
    if (part === 'matches') {
      const spot = i < won.length ? won[i] : lost[i - won.length];
      return spot ? { ...spot, size: Math.max(lay.ball, 13), o: 1, how: 'roll', wait: (i / Math.max(1, won.length + lost.length)) * 420 } : { ...base, x: rest.x < W / 2 ? -60 : W + 60, o: 0, how: 'roll', wait: 0 };
    }
    // Off the court while it is played on.
    if (part === 'people') return { ...base, x: rest.x < W / 2 ? -80 : W + 80, o: 0, how: 'roll', wait: (i % 12) * 14 };
    return { ...base, how: 'roll', wait: part === 'end' ? (i / Math.max(1, all)) * 420 : 0 };
  };

  // The camera: close on the first day, back as the year fills; at the end up over the panel.
  const cam = useMemo(() => {
    const mid = { x: W / 2, y: H / 2 };
    const wide = look(lay.stage, W, H, mid, mid, 1);
    const close = n ? look(lay.stage, W, H, lay.spots[0], { x: W * 0.46, y: H * 0.56 }, 2.4) : wide;
    const court = lay.stage.court;
    const roomTop = insets.top + 58;
    const room = H - sheet - 20 - roomTop;
    const z = Math.min(1, room / (court.foot - court.top));
    const over = sheet ? look(lay.stage, W, H, { x: W / 2, y: court.top }, { x: W / 2, y: roomTop }, z) : wide;
    return { wide, close, over };
  }, [W, H, lay, n, sheet, insets.top]);

  const near = seen({ x: W / 2, y: Math.min(lay.stage.court.foot - 40, H - 90) }, cam.wide, W, H);
  // Their name stands over them, under the page's own words.
  const far = seen({ x: W / 2, y: lay.stage.court.top + 84 }, cam.wide, W, H);
  const months = part === 'months' || part === 'streak' ? lay.months : null;
  return (
    <View style={styles.page} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      {laid ? (
        <View style={[styles.column, { width: W }]}>
          <Stage part={part} turn={turn} cams={cam} count={n}>
            <Image source={photo.source} contentFit="fill" allowDownscaling={false} style={[styles.photo, lay.stage.photo]} />
            {/* A touch darker, so white words and lines read on it by day. */}
            <View style={[styles.photo, lay.stage.photo, { backgroundColor: yearShade(courtOf(me)) }]} />
            {Array.from({ length: all }, (_, i) => <YearBall key={i} to={place(i)} turn={(i * 137) % 360} part={`${part}${part === 'days' || part === 'streak' ? turn : ''}`} />)}
          </Stage>

          {!ended ? (
            <Pressable
              accessibilityRole="button" accessibilityLabel="Next"
              onPressIn={() => { pressed.current = Date.now(); setHeld(true); }}
              onPressOut={() => setHeld(false)}
              // (A long press is a hold: letting go carries on from where it was.)
              onPress={(e) => { if (Date.now() - pressed.current < 260) go((e.nativeEvent as { locationX?: number }).locationX !== undefined && e.nativeEvent.locationX < W * 0.28 ? -1 : 1); }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}

          {months ? (
            <Animated.View key="rows" pointerEvents="none" entering={FadeIn.delay(420).duration(320)} exiting={FadeOut.duration(160)} style={StyleSheet.absoluteFill}>
              {months.rows.map((r) => (
                <React.Fragment key={r.name}>
                  <Text maxFontSizeMultiplier={1.1} style={[styles.month, { right: W - lay.stage.court.left + 6, top: r.y - 9 }]}>{r.name}</Text>
                  {r.n ? <Text maxFontSizeMultiplier={1.1} style={[styles.month, { left: r.end, top: r.y - 9 }]}>{r.n}</Text> : null}
                </React.Fragment>
              ))}
            </Animated.View>
          ) : null}

          {part === 'matches' ? (
            <Animated.View pointerEvents="none" entering={FadeIn.delay(620).duration(300)} exiting={FadeOut.duration(160)} style={StyleSheet.absoluteFill}>
              {([[data.matchesWon, 'won', won], [data.matchesLost, 'lost', lost]] as const).map(([k, word, spots]) => (k ? <View key={word} style={[styles.tagRow, { top: Math.min(...spots.map((s) => s.y)) - 54 }]}><View style={fixed.tag}><Text maxFontSizeMultiplier={1.15} style={fixed.tagText}>{k} {word}</Text></View></View> : null))}
            </Animated.View>
          ) : null}

          {part === 'people' ? <YearRally key={turn} me={me} people={people} near={near} far={far} half={(lay.stage.court.right - lay.stage.court.left) / 2} /> : null}

          {best ? <Best post={best} cover={cover} shape={shape} open={part === 'best'} from={lay.spots[data.played.indexOf(localDay(best.createdAt))] ?? { x: W / 2, y: H / 2 }} width={W} height={H} top={top} /> : null}

          {!ended ? (
            <Animated.View key={part} pointerEvents="none" entering={FadeIn.duration(300)} exiting={FadeOut.duration(140)} style={[styles.head, { top: insets.top + 34 }]}>
              {part === 'days' ? <Landed key={turn} days={data.played} at={lay.lands} />
                : part === 'best' ? <Head words={best!.kind === 'clip' || best!.videoUrl ? 'Your most-liked shot' : cover ? 'Your most-liked photo' : 'Your most-liked post'} line={longDay(localDay(best!.createdAt))} />
                  : part === 'months' ? (data.hours ? <Head n={data.hours.toLocaleString('en-US')} words={data.hours === 1 ? 'hour on court' : 'hours on court'} /> : <Head n={String(n)} words="days playing" />)
                    : part === 'streak' ? <Head n={String(data.longestStreak)} words="days in a row" line={`${shortDay(data.streak[0])} to ${shortDay(data.streak[data.streak.length - 1])}`} />
                      : part === 'matches' ? <Head n={`${data.matchesWon}–${data.matchesLost}`} words="in matches" />
                        : <Head words="Who you played with most" />}
            </Animated.View>
          ) : null}

          {!ended ? (
            <Animated.View pointerEvents="none" exiting={FadeOut.duration(200)} style={[styles.bar, { top: insets.top + spacing.sm }]}>
              {parts.slice(0, -1).map((p, i) => <Segment key={p} state={i < at ? 'done' : i === at ? 'now' : 'next'} fill={fill} />)}
            </Animated.View>
          ) : null}

          {ended ? <End data={data} me={me} onHeight={setSheet} again={n ? () => to(0) : undefined} foot={insets.bottom} /> : null}

          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack('/')} style={({ pressed: down }) => [styles.close, { top: insets.top + (ended ? spacing.sm : 22) }, down && styles.dim]}>
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** The court and everything on it, moved as one by the camera. */
function Stage({ part, turn, cams, count, children }: { part: Part; turn: number; cams: Record<'wide' | 'close' | 'over', Camera>; count: number; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const first = part === 'days' ? cams.close : cams.wide;
  const x = useSharedValue(first.x);
  const y = useSharedValue(first.y);
  const z = useSharedValue(first.z);
  useEffect(() => {
    const aim = (c: Camera, wait: number, ms: number, easing = Easing.bezier(0.65, 0, 0.25, 1)) => {
      x.value = withDelay(wait, withTiming(c.x, { duration: ms, easing }));
      y.value = withDelay(wait, withTiming(c.y, { duration: ms, easing }));
      z.value = withDelay(wait, withTiming(c.z, { duration: ms, easing }));
    };
    if (part === 'days') {
      x.value = cams.close.x; y.value = cams.close.y; z.value = cams.close.z;
      aim(cams.wide, pullBack.wait, pullBack.ms(count));
    } else aim(part === 'end' ? cams.over : cams.wide, 0, 720);
  }, [part, turn, cams, count]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: z.value }] }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}><View style={styles.stage}>{children}</View></Animated.View>;
}

function Head({ n, words, line }: { n?: string; words: string; line?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!n) return <View style={styles.headAlone}><Text maxFontSizeMultiplier={1.15} style={styles.title}>{words}</Text>{line ? <Text maxFontSizeMultiplier={1.15} style={styles.line}>{line}</Text> : null}</View>;
  return (
    <View style={styles.headRow} accessible accessibilityLabel={`${n} ${words}${line ? `, ${line}` : ''}`}>
      <Text maxFontSizeMultiplier={1.1} style={styles.number}>{n}</Text>
      <View style={styles.beside}><Text maxFontSizeMultiplier={1.15} style={styles.words}>{words}</Text>{line ? <Text maxFontSizeMultiplier={1.15} style={styles.line}>{line}</Text> : null}</View>
    </View>
  );
}

/** The days counted as their balls land, each felt while they are few enough to feel. */
function Landed({ days, at }: { days: string[]; at: number[] }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let frame = 0;
    let was = 0;
    let felt = 0;
    const from = Date.now();
    const step = () => {
      const t = Date.now() - from;
      let k = was;
      while (k < at.length && at[k] <= t) k += 1;
      if (k !== was) {
        if (t - felt > 110) { felt = t; if (k < 9) haptics.landed(); else haptics.tick(); }
        was = k; setN(k);
      }
      if (k < at.length) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [at]);
  if (!n) return null;
  return n === 1 ? <Head n="1" words={longDay(days[0])} /> : <Head n={String(n)} words="days playing" />;
}

function Segment({ state, fill }: { state: 'done' | 'now' | 'next'; fill: SharedValue<number> }) {
  const styles = useThemedStyles(styleDefinitions);
  const run = useAnimatedStyle(() => ({ width: `${(state === 'done' ? 1 : state === 'now' ? fill.value : 0) * 100}%` }), [state]);
  return <View style={styles.segment}><Animated.View style={[styles.segmentOn, run]} /></View>;
}

/** Your most-liked post, whole, or the part its author kept: it grows out of its own day's ball and goes back into it. */
function Best({ post, cover, shape, open, from, width, height, top }: { post: Post; cover?: string; shape: number; open: boolean; from: { x: number; y: number }; width: number; height: number; top: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const room = { w: width - spacing.lg * 2, h: height - top - 90 };
  const w = cover ? Math.min(room.w, room.h * shape) : room.w;
  const h = cover ? w / shape : undefined;
  const p = useSharedValue(0);
  useEffect(() => { p.value = withDelay(open ? 120 : 0, withTiming(open ? 1 : 0, { duration: open ? 620 : 420, easing: open ? Easing.bezier(0.2, 1.05, 0.4, 1) : Easing.bezier(0.6, 0, 0.6, 1) })); }, [open, p]);
  const mid = { x: width / 2, y: top + (height - top) / 2 - 24 };
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 6), transform: [{ translateX: (from.x - mid.x) * (1 - p.value) }, { translateY: (from.y - mid.y) * (1 - p.value) }, { scale: 0.05 + 0.95 * p.value }] }));
  return (
    <View pointerEvents="none" style={[styles.bestAt, { top: mid.y - height / 2, height }]} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} aria-hidden={!open}>
      <Animated.View style={[{ width: w, height: h }, cover ? styles.print : fixed.note, style]}>
        {cover ? <View style={styles.printImage}><Image source={{ uri: cover }} contentFit="cover" style={cardCropLayer(post)} /></View> : <Text maxFontSizeMultiplier={1.15} numberOfLines={9} style={fixed.quote}>{post.body.trim()}</Text>}
        <View style={styles.likes}><Ionicons name="heart" size={16} color="#FFFFFF" /><Text maxFontSizeMultiplier={1.15} style={styles.likesText}>{compactNumber(post.likedBy.length)}</Text></View>
      </Animated.View>
    </View>
  );
}

function End({ data, me, onHeight, again, foot }: { data: YearInTennis; me: User; onHeight: (h: number) => void; again?: () => void; foot: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const card = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const stage = stageSize();
  // In a browser the picture's drawing kit comes down now, so Share is instant.
  useEffect(() => { warmShareCard(); }, []);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try { const said = await shareCard(card.current, `My ${data.year} in tennis`); if (said) showToast({ title: said }); else haptics.commit(); }
    catch (e) { showToast({ title: e instanceof Error && e.message ? e.message : 'The picture could not be made. Try again.', icon: 'alert-circle-outline' }); }
    finally { setBusy(false); }
  };
  const over = data.year < new Date().getFullYear();
  const line = [
    data.hours ? `${data.hours.toLocaleString('en-US')} ${data.hours === 1 ? 'hour' : 'hours'} on court` : null,
    data.clips ? `${data.clips} ${data.clips === 1 ? 'clip' : 'clips'}${data.views ? ` watched ${compactNumber(data.views)} ${data.views === 1 ? 'time' : 'times'}` : ''}` : null,
  ].filter(Boolean).join(', ');
  return (
    <>
      {data.days ? (
        <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.away, stage]}>
          <View ref={card} collapsable={false} style={stage}><WrappedCard year={data} me={me} width={stage.width} /></View>
        </View>
      ) : null}
      <Animated.View entering={SlideInDown.duration(460).easing(EASE_OUT)} onLayout={(e) => onHeight(Math.round(e.nativeEvent.layout.height))} style={[styles.sheet, { paddingBottom: Math.max(foot, spacing.md) + spacing.xs }]}>
        <Animated.View entering={FadeInDown.delay(180).duration(360).easing(EASE_OUT)}>
          {data.days ? (
            <>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.1} style={styles.total}>{data.days} {data.days === 1 ? 'day' : 'days'}</Text>
              <Text maxFontSizeMultiplier={1.2} style={styles.totalLine}>of tennis in {data.year}{line ? `. ${line[0].toUpperCase()}${line.slice(1)}.` : ''}</Text>
            </>
          ) : (
            <>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.15} style={styles.none}>{over ? `Nothing logged in ${data.year}` : 'Your court is empty so far'}</Text>
              <Text maxFontSizeMultiplier={1.2} style={styles.totalLine}>Every day you play leaves a ball here. Log a session and the first one lands.</Text>
            </>
          )}
        </Animated.View>
        {data.days ? <InkButton label="Share your year" loading={busy} onPress={() => { void share(); }} style={styles.button} /> : <InkButton label="Log a session" onPress={() => router.push('/log-session')} style={styles.button} />}
        {again ? <TextAction label="Watch again" tone="muted" onPress={again} style={styles.again} /> : null}
      </Animated.View>
    </>
  );
}

// The words over the photo are white in every theme: the photo is the same in all of them.
const ON = '#FFFFFF';
const LIFT = { textShadowColor: 'rgba(0, 0, 0, 0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 } as const;
/** White labels and paper over the photo, dark on light on a dark phone too: a themed sheet would turn them over. */
const fixed = StyleSheet.create({
  tag: { height: 32, paddingHorizontal: 13, justifyContent: 'center', borderRadius: 11, backgroundColor: ON, boxShadow: '0px 2px 10px rgba(0, 0, 0, 0.2)' },
  tagText: { ...font('600'), fontSize: 15, color: '#0F1419', fontVariant: ['tabular-nums'] },
  note: { borderRadius: corner(22), padding: spacing.xl, paddingBottom: spacing.xxl + spacing.md, backgroundColor: '#FFFEFB', boxShadow: '0px 14px 40px rgba(0, 0, 0, 0.36)' },
  quote: { ...typography.heading, fontSize: 22, lineHeight: 29, color: '#0F1419' },
});
const styleDefinitions = StyleSheet.create({
  page: { flex: 1, backgroundColor: GROUND, alignItems: 'center', overflow: 'hidden', alignSelf: 'stretch' },
  middle: { flex: 1, justifyContent: 'center' },
  column: { flex: 1, overflow: 'hidden' },
  stage: { flex: 1 },
  dim: { opacity: PRESS_DIM },
  photo: { position: 'absolute' },
  bar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255, 255, 255, 0.32)', overflow: 'hidden' },
  segmentOn: { height: 3, borderRadius: 2, backgroundColor: ON },
  close: { position: 'absolute', right: spacing.sm, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  head: { position: 'absolute', left: spacing.lg, right: 56, height: 80 },
  headRow: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 9 },
  headAlone: { flex: 1, justifyContent: 'flex-end', gap: 2, paddingBottom: 8 },
  beside: { flex: 1, paddingBottom: 13 },
  number: { ...typography.display, ...font('600'), ...LIFT, fontSize: 72, lineHeight: 80, letterSpacing: -2.8, color: ON, fontVariant: ['tabular-nums'] },
  title: { ...typography.title, ...LIFT, color: ON },
  words: { ...typography.bodyStrong, ...LIFT, fontSize: 17, lineHeight: 21, color: ON },
  line: { ...typography.body, ...LIFT, lineHeight: 20, color: ON },
  month: { ...typography.smallStrong, ...LIFT, position: 'absolute', lineHeight: 18, color: ON, fontVariant: ['tabular-nums'] },
  tagRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bestAt: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  print: { borderRadius: corner(18), backgroundColor: 'rgba(255, 255, 255, 0.14)', boxShadow: '0px 14px 40px rgba(0, 0, 0, 0.36)' },
  printImage: { ...StyleSheet.absoluteFill, borderRadius: corner(18), overflow: 'hidden' },
  likes: { position: 'absolute', right: 14, bottom: -16, flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: '#B4553A', boxShadow: '0px 6px 16px rgba(0, 0, 0, 0.3)' },
  likesText: { ...font('600'), fontSize: 16, color: ON, fontVariant: ['tabular-nums'] },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: spacing.xl, paddingHorizontal: spacing.xl, borderTopLeftRadius: corner(26), borderTopRightRadius: corner(26), backgroundColor: colors.bg, boxShadow: '0px -8px 32px rgba(0, 0, 0, 0.2)' },
  total: { ...typography.display, ...font('600'), fontSize: 52, lineHeight: 58, letterSpacing: -1.8, color: colors.text, fontVariant: ['tabular-nums'] },
  none: { ...typography.title, color: colors.text },
  totalLine: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  button: { marginTop: spacing.xl },
  again: { alignSelf: 'center', marginTop: spacing.sm },
  away: { position: 'absolute', left: -10000, top: 0 },
});
