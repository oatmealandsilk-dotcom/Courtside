import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from 'expo-router/build/react-navigation/core/useIsFocused';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import { InkButton } from '@/components/plain/Plain';
import { Avatar } from '@/components/ui';
import { SOFT, SOFT_DARK, SoftGround } from '@/components/ui/SoftGround';
import { WrappedCard } from '@/components/WrappedCard';
import type { HitRequest, User } from '@/data/types';
import { shownName } from '@/features/people/shownName';
import { usePostsOf } from '@/features/posts/useLoads';
import { useShapes } from '@/features/groupWeek/useGroupWeek';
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
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { CARD, across, acrossFew, cardLay, grid, isWide, photoMs, whole, type Box } from './yearLayout';
import { wrappedYear, yearInTennis, type YearInTennis, type YearPhoto } from './yearInTennis';

/** Wider than this (a computer), it plays in the middle. */
const MEASURE = 480;
const ALL_MS = 2500;
const LIKED_MS = 2500;
const PEOPLE_MS = 2600;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Part = 'photos' | 'all' | 'liked' | 'people' | 'end';
/** One thing on the page: a photo (`i`), or one of the parts after them. */
interface Step { part: Part; i: number; ms: number }

/**
 * Your year in tennis: twelve photos (Dec 31, 2026, owner, of three moving looks: "b twelve photos is the one that's
 * good"). Your most-liked photo of each month, whole, one after the other, each going up to its place in the row; then all
 * of them together, the most liked of the year, who you played with, and the picture you share, which the same photos make.
 * Someone with photos from only a few months sees their best ones; with none, the numbers. A part with nothing in it is
 * left out. Tap to go on, hold to stop, the left edge to go back.
 */
export default function YearPage() {
  const styles = useThemedStyles(styleDefinitions);
  const { dark } = useTheme();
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
  const uris = useMemo(() => data?.photos.map((p) => p.uri), [data]);
  const read = useShapes(uris);
  // And the first photo is in before it starts; the others come in while it plays.
  const [first, setFirst] = useState(false);
  useEffect(() => {
    if (!uris) return undefined;
    if (!uris.length) { setFirst(true); return undefined; }
    let on = true;
    const go = () => { if (on) setFirst(true); };
    const t = setTimeout(go, 4000);
    void Image.prefetch(uris[0]).then(go, go);
    void Image.prefetch(uris.slice(1)).catch(() => undefined);
    return () => { on = false; clearTimeout(t); };
  }, [uris]);
  const ground = dark ? SOFT_DARK.base : SOFT.base;
  return (
    <View style={[styles.page, { backgroundColor: ground }]} {...barEdges(ground, ground)}>
      {focused ? <StatusBar style={dark ? 'light' : 'dark'} animated /> : null}
      <SoftGround dark={dark} />
      {data && currentUser && read && first
        // A cropped clip's cover is shown as its card is: the part its author kept.
        ? <Playing data={data} me={currentUser} shapes={data.photos.map((p, i) => (cropped(p.post.crop) ? cardShape(p.post.orientation) : read[i] ?? 1))} />
        : <View style={styles.middle}><CourtSpinner size={28} /></View>}
    </View>
  );
}

const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const count = (n: number, one: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : `${one}s`}`;

function Playing({ data, me, shapes }: { data: YearInTennis; me: User; shapes: number[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { users, blockedIds } = useApp();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const photos = data.photos;
  const n = photos.length;
  /** One a month: named by the month. Otherwise a few of the best: named by the day. */
  const monthly = new Set(photos.map((p) => p.month)).size === n && n > 3;
  const liked = n > 1 && data.topPost ? photos.reduce((best, p, i) => (p.post.likedBy.length > photos[best].post.likedBy.length ? i : best), 0) : -1;
  const people = useMemo(() => data.partners.flatMap((p) => { const user = users.find((u) => u.id === p.id); return user ? [{ user, days: p.days }] : []; }), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const steps = useMemo<Step[]>(() => [
    ...photos.map((_, i): Step => ({ part: 'photos', i, ms: photoMs(i, n, i === liked) })),
    ...(n > 1 ? [{ part: 'all', i: 0, ms: ALL_MS } as const] : []),
    ...(liked >= 0 ? [{ part: 'liked', i: liked, ms: LIKED_MS } as const] : []),
    ...(data.days && people.length ? [{ part: 'people', i: 0, ms: PEOPLE_MS } as const] : []),
    { part: 'end', i: 0, ms: 0 },
  ], [photos, n, liked, people.length, data.days]);
  const parts = useMemo(() => [...new Set(steps.map((s) => s.part))].filter((p) => p !== 'end'), [steps]);
  const [at, setAt] = useState(0);
  // Each time a step starts it is told apart, so going back to one plays it again.
  const [turn, setTurn] = useState(0);
  const step = steps[at];
  const { part, ms: long } = step;
  const ended = part === 'end';

  // The clock: what is left of the step on show, stopped while a finger holds it. The photos share one line at the top.
  const fill = useSharedValue(0);
  const [held, setHeld] = useState(false);
  const left = useRef({ turn: -1, ms: 0 });
  const laid = size.w > 0;
  const photosMs = steps.reduce((sum, s) => sum + (s.part === 'photos' ? s.ms : 0), 0);
  const before = part === 'photos' ? steps.slice(0, at).reduce((sum, s) => sum + s.ms, 0) / photosMs : 0;
  const after = part === 'photos' ? before + long / photosMs : 1;
  const to = useCallback((next: number) => { setAt(next); setTurn((k) => k + 1); }, []);
  useEffect(() => {
    if (!laid || ended) return undefined;
    if (left.current.turn !== turn) { left.current = { turn, ms: long }; fill.value = before; }
    if (held) return undefined;
    const from = Date.now();
    const ms = left.current.ms;
    fill.value = withTiming(after, { duration: ms, easing: Easing.linear });
    const t = setTimeout(() => to(Math.min(steps.length - 1, at + 1)), ms);
    return () => { clearTimeout(t); cancelAnimation(fill); left.current.ms = Math.max(120, ms - (Date.now() - from)); };
  }, [turn, held, laid, long, ended]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each photo is felt as it comes in.
  useEffect(() => { if (laid && part === 'photos' && at) haptics.tick(); }, [turn, laid]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (by: number) => { if (part !== 'photos') haptics.tick(); to(Math.min(steps.length - 1, Math.max(0, at + by))); };
  const pressed = useRef(0);

  // The picture you share is drawn out of sight from the end of the photos on, so its own copies of them are in by the time
  // Share is tapped; tapped sooner, it waits for them, though not for long.
  const card = useRef<View>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { if (part !== 'photos') setDrawn(true); }, [part]);
  const loaded = useRef(new Set<number>());
  const stage = stageSize();
  const picture = async () => {
    for (let waited = 0; waited < 5000 && loaded.current.size < n; waited += 100) await new Promise((done) => { setTimeout(done, 100); });
    return card.current;
  };

  const W = Math.min(size.w, MEASURE);
  const H = size.h;
  const top = insets.top + 20;
  const foot = Math.max(insets.bottom, spacing.md);
  const wide = useMemo(() => isWide(shapes), [shapes]);
  const lay = useMemo(() => {
    const room = { x: spacing.lg, w: W - spacing.lg * 2 };
    const from = top + HEAD + 14;
    // The photo on show stands at the foot of the page, under the ones already seen, which fill their places from the top.
    const base = H - Math.max(foot - 15, spacing.lg) - 3;
    const cols = across(wide);
    const stand = Math.min((room.w * 2) / 3, H * 0.29);
    const cells = grid(n, { ...room, y: from, h: base - stand - spacing.md - from }, wide, cols, { x: 11, y: 14 }, LABEL);
    const now = shapes.map((s, i) => {
      // An upright one takes the height that is left under the rows with something in them.
      const last = cells[Math.floor(i / cols) * cols];
      const y = s >= 1 ? base - stand : Math.min(base - stand, last.y + last.h + LABEL + spacing.md);
      return whole(s, { ...room, y, h: base - y }, true);
    });
    // The end: the card the photos make, and Share under it.
    const buttons = 78 + foot;
    const cardTop = insets.top + 58;
    const cardW = Math.min(W - 40, ((H - buttons - cardTop) * CARD.w) / CARD.h);
    const u = cardW / CARD.w;
    const card = { x: (W - cardW) / 2, y: cardTop + Math.max(0, (H - buttons - cardTop - cardW * (CARD.h / CARD.w)) / 2), w: cardW, h: cardW * (CARD.h / CARD.w) };
    return {
      cells,
      now,
      // A few of them open out; twelve stay where they are.
      all: n > 6 ? cells : grid(n, { ...room, y: from, h: H - from - foot - LABEL }, wide, acrossFew(n, wide), { x: 11, y: 14 }, LABEL),
      liked: shapes.map((s) => whole(s, { ...room, y: from, h: Math.min(H - from - foot - 40, (H * 0.44 - from) * 2) })),
      card,
      last: cardLay(n, wide, CARD.h).spots.map((b): Box => ({ x: card.x + b.x * u, y: card.y + b.y * u, w: b.w * u, h: b.h * u })),
      u,
    };
  }, [shapes, wide, W, H, top, foot, n, insets.top]);

  const place = (i: number): Place => {
    if (part === 'photos') return i < step.i ? { ...lay.cells[i], o: 1, r: 8, how: 'fly', wait: 0, ms: 420 } : { ...lay.now[i], o: i === step.i ? 1 : 0, r: 16, how: 'rise', wait: i ? 80 : 0, ms: Math.min(450, step.ms * 0.8) };
    if (part === 'all') return { ...lay.all[i], o: 1, r: 8, how: 'fly', wait: 0, ms: 420 };
    if (part === 'liked') return i === step.i ? { ...lay.liked[i], o: 1, r: 16, how: 'glide', wait: 0, ms: 550 } : { ...lay.all[i], o: 0.1, r: 8, how: 'glide', wait: 0, ms: 550 };
    if (part === 'people') return { ...(i === liked ? lay.liked[i] : lay.all[i]), o: 0, r: 8, how: 'glide', wait: 0, ms: 300 };
    return { ...lay.last[i], o: 1, r: 7 * lay.u, how: 'pop', wait: 250 + i * 45, ms: 450 };
  };
  const name = (p: YearPhoto) => (monthly ? MONTHS[p.month] : longDay(p.day));
  const under = (i: number) => (part === 'photos' && i < step.i ? lay.cells[i] : part === 'all' ? lay.all[i] : null);

  const now = photos[step.i];
  const tagged = now?.post.taggedUserIds?.find((id) => id !== me.id && !blockedIds.includes(id));
  const mate = tagged ? users.find((u) => u.id === tagged) : undefined;
  const withWho = mate ? shownName(mate).split(' ')[0] : '';
  const month = now ? data.months[now.month] : undefined;
  return (
    <View style={styles.page} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      {laid ? (
        <View style={[styles.column, { width: W }]}>
          {drawn && data.days ? (
            <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.away, stage]}>
              <View ref={card} collapsable={false} style={stage}><WrappedCard year={data} me={me} width={stage.width} wide={wide} onPhoto={(i) => { loaded.current.add(i); }} /></View>
            </View>
          ) : null}
          {ended ? (
            <Animated.View entering={FadeInDown.duration(700).easing(EASE_OUT)} style={[styles.card, { left: lay.card.x, top: lay.card.y, width: lay.card.w, height: lay.card.h }]}>
              {data.days ? <View style={styles.cardIn}><WrappedCard year={data} me={me} width={lay.card.w} wide={wide} page /></View> : null}
            </Animated.View>
          ) : null}
          {photos.map((p, i) => <Photo key={p.post.id} photo={p} to={place(i)} front={part !== 'end' && i === step.i && (part === 'photos' || part === 'liked')} />)}
          {photos.map((p, i) => {
            const b = under(i);
            return b ? (
              <Animated.View key={`${p.post.id}${n > 6 ? '' : part}`} pointerEvents="none" entering={FadeIn.delay(330).duration(250)} exiting={FadeOut.duration(300)} style={[styles.label, { left: b.x + 1, width: b.w + 10, top: b.y + b.h + 5 }]}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={styles.labelText}>{monthly ? MONTHS[p.month].slice(0, 3) : new Date(`${p.day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}{monthly && wide ? <Text style={styles.labelQuiet}> {count(data.months[p.month].days, 'day')}</Text> : null}</Text>
              </Animated.View>
            ) : null;
          })}
          {part === 'liked' && now ? (
            <Animated.View pointerEvents="none" exiting={FadeOut.duration(200)} style={[styles.likes, { left: lay.liked[step.i].x + lay.liked[step.i].w - 92, top: lay.liked[step.i].y + lay.liked[step.i].h - 21 }]}>
              <Pop wait={650} ms={500} from={0} quick>
              <View style={styles.likesIn}><Ionicons name="heart" size={18} color="#FFFFFF" /><Text maxFontSizeMultiplier={1.15} style={styles.likesText}>{compactNumber(now.post.likedBy.length)}</Text></View>
              </Pop>
            </Animated.View>
          ) : null}
          {part === 'people' ? <People key={turn} people={people} y={H * 0.41} width={W} /> : null}

          {!ended ? (
            <>
              <Pressable
                accessibilityRole="button" accessibilityLabel="Next"
                onPressIn={() => { pressed.current = Date.now(); setHeld(true); }}
                onPressOut={() => setHeld(false)}
                // (A long press is a hold: letting go carries on from where it was.)
                onPress={(e) => { if (Date.now() - pressed.current < 260) go((e.nativeEvent as { locationX?: number }).locationX !== undefined && e.nativeEvent.locationX < W * 0.28 ? -1 : 1); }}
                style={StyleSheet.absoluteFill}
              />
              <View pointerEvents="none" style={[styles.head, { top }]}>
                {part === 'photos' && now && month ? <Head big={name(now)} line={monthly ? [count(month.days, 'day'), month.hours ? count(month.hours, 'hour') : ''].filter(Boolean).join(', ') : ''} />
                  : part === 'all' ? <Total key={turn} n={data.days} year={data.year} short={W < 360} />
                    : <Animated.View key={part} entering={FadeIn.duration(260)}><Head big={part === 'liked' ? 'Your most-liked photo' : 'Who you played with'} line={part === 'liked' && now ? `${MONTHS[now.month]}${withWho ? `, with ${withWho}` : ''}` : ''} small /></Animated.View>}
              </View>
              <Animated.View pointerEvents="none" exiting={FadeOut.duration(200)} style={[styles.bar, { top: insets.top + spacing.sm }]}>
                {parts.map((p, i) => <Segment key={p} state={i < parts.indexOf(part) ? 'done' : p === part ? 'now' : 'next'} fill={fill} />)}
              </Animated.View>
            </>
          ) : <End data={data} picture={picture} foot={foot} />}

          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack('/')} style={({ pressed: down }) => [styles.close, { top: insets.top + 14 }, down && styles.dim]}>
            <Ionicons name="close" size={26} color={styles.ink.color} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** The words over the photos, and the line of days under them. */
const HEAD = 68;
/** A photo's own words under it. */
const LABEL = 21;

/**
 * How a photo goes to its place. `rise`: up from a little below, onto the page. `fly`: up into its place, over the others, and it
 * settles there. `glide`: straight there. `pop`: a little small, then there.
 */
interface Place extends Box { /** How much of it shows. */ o: number; /** Its corners. */ r: number; how: 'rise' | 'fly' | 'glide' | 'pop'; wait: number; ms: number }
type Pose = Box & { o: number; r: number };
const same = (a: Place, b: Place) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.o === b.o && a.r === b.r && a.how === b.how;

/** Slow, quick, slow. */
function inOut(p: number) { 'worklet'; return p < 0.5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2; }
function out(p: number) { 'worklet'; return 1 - (1 - p) ** 4; }
/** There, a touch past it, and back. */
function settle(p: number, quick: boolean) { 'worklet'; return p >= 1 ? 1 : 1 - Math.exp((quick ? -7 : -6.5) * p) * Math.cos((quick ? 10 : 5) * p); }

/** Where a photo is, `t` ms after it was sent from `a` to `b`. */
function poseAt(a: Pose, b: Place, t: number): Pose {
  'worklet';
  const p = Math.min(1, Math.max(0, (t - b.wait) / b.ms));
  if (b.how === 'rise') {
    const q = out(p);
    return { x: b.x, y: b.y + 44 * (1 - q), w: b.w, h: b.h, r: b.r, o: b.o ? Math.min(1, q * 3) : 0 };
  }
  if (b.how === 'pop') {
    const q = settle(p, false);
    const s = 0.75 + 0.25 * q;
    return { x: b.x + (b.w * (1 - s)) / 2, y: b.y + (b.h * (1 - s)) / 2, w: b.w * s, h: b.h * s, r: b.r, o: Math.min(1, p === 0 ? 0 : q * 3) };
  }
  const q = inOut(p);
  let y = a.y + (b.y - a.y) * q;
  if (b.how === 'fly' && (a.y !== b.y || a.x !== b.x)) {
    y -= 30 * Math.sin(q * Math.PI);
    const after = (t - b.wait - b.ms) / 1000;
    if (after > 0 && after < 0.6) y += 4 * Math.exp(-9 * after) * Math.sin(after * 25);
  }
  return { x: a.x + (b.x - a.x) * q, y, w: a.w + (b.w - a.w) * q, h: a.h + (b.h - a.h) * q, r: a.r + (b.r - a.r) * q, o: a.o + (b.o - a.o) * q };
}

/** One photo, the same one all the way through. */
const Photo = React.memo(function Photo({ photo, to, front }: { photo: YearPhoto; to: Place; front: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const start: Pose = { x: to.x, y: to.y, w: to.w, h: to.h, r: to.r, o: 0 };
  const way = useSharedValue<{ a: Pose; b: Place }>({ a: start, b: { ...to, o: 0 } });
  const t = useSharedValue(0);
  // Kept here too, with when it set off: from wherever it is now, it goes on to the next place (a quick tap).
  const sent = useRef({ a: start, b: { ...to, o: 0 } as Place, at: 0 });
  useEffect(() => {
    const now = poseAt(sent.current.a, sent.current.b, Date.now() - sent.current.at);
    const long = to.wait + to.ms + 600;
    sent.current = { a: now, b: to, at: Date.now() };
    t.value = 0;
    way.value = { a: now, b: to };
    t.value = withTiming(long, { duration: long, easing: Easing.linear });
  }, [to.x, to.y, to.w, to.h, to.o, to.how]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => {
    const p = poseAt(way.value.a, way.value.b, t.value);
    return { opacity: p.o, width: p.w, height: p.h, borderRadius: p.r, transform: [{ translateX: p.x }, { translateY: p.y }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.photo, front && styles.front, style]}>
      {/* Drawn from the whole picture at every size, so nothing blinks as it grows and shrinks. */}
      <Image source={{ uri: photo.uri }} contentFit="cover" allowDownscaling={false} accessibilityLabel={`Your photo from ${longDay(photo.day)}`} style={cropped(photo.post.crop) ? cardCropLayer(photo.post) : StyleSheet.absoluteFill} />
    </Animated.View>
  );
}, (a, b) => a.photo === b.photo && a.front === b.front && same(a.to, b.to));

/** Something small arriving: up from `rise` below, from this much of its size. */
function Pop({ wait, ms, from, rise = 0, quick = false, children }: { wait: number; ms: number; from: number; rise?: number; quick?: boolean; children: React.ReactNode }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withTiming(wait + ms, { duration: wait + ms, easing: Easing.linear }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (t.value - wait) / ms));
    const q = p === 0 ? 0 : settle(p, quick);
    return { opacity: Math.min(1, Math.max(0, q * 3)), transform: [{ translateY: rise * (1 - q) }, { scale: Math.max(0.01, from + (1 - from) * q) }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

function Head({ big, line, small }: { big: string; line: string; small?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={small ? styles.title : styles.month}>{big}</Text>
      {line ? <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.headLine}>{line}</Text> : null}
    </>
  );
}

/** Every day of it, counted up as the photos open out. */
function Total({ n, year, short }: { n: number; year: number; /** No room for the year beside it. */ short: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const from = Date.now();
    const run = () => {
      const p = Math.min(1, (Date.now() - from) / 1000);
      setShown(Math.round(n * (1 - (1 - p) ** 4)));
      if (p < 1) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [n]);
  return (
    <View accessible accessibilityLabel={`${count(n, 'day')} on court in ${year}`} style={styles.total}>
      <Text maxFontSizeMultiplier={1.1} style={styles.number}>{shown}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} style={styles.words}>{n === 1 ? 'day' : 'days'} on court{short ? '' : ` in ${year}`}</Text>
    </View>
  );
}

function People({ people, y, width }: { people: { user: User; days: number }[]; y: number; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View pointerEvents="none" style={[styles.people, { top: y - 70 }]}>
      {people.map((p, i) => (
        <Animated.View key={p.user.id} exiting={FadeOut.duration(250)} style={styles.person}>
          <Pop wait={150 + i * 160} ms={550} from={0.6} rise={50}><View style={styles.ring}><Avatar name={p.user.name} seed={p.user.avatarSeed} uri={p.user.avatarUrl} size={Math.min(96, (width - spacing.md * 2) / 3 - 17)} /></View></Pop>
          <Animated.View entering={FadeIn.delay(500 + i * 160).duration(300)} style={styles.personWords}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.personName}>{shownName(p.user).split(' ')[0]}</Text>
            <Text maxFontSizeMultiplier={1.15} style={styles.line}>{count(p.days, 'time')}</Text>
          </Animated.View>
        </Animated.View>
      ))}
    </View>
  );
}

function Segment({ state, fill }: { state: 'done' | 'now' | 'next'; fill: SharedValue<number> }) {
  const styles = useThemedStyles(styleDefinitions);
  const run = useAnimatedStyle(() => ({ width: `${(state === 'done' ? 1 : state === 'now' ? fill.value : 0) * 100}%` }), [state]);
  return <View style={styles.segment}><Animated.View style={[styles.segmentOn, run]} /></View>;
}

function End({ data, picture, foot }: { data: YearInTennis; /** The picture itself, once its photos are in. */ picture: () => Promise<View | null>; foot: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const [busy, setBusy] = useState(false);
  // In a browser the picture's drawing kit comes down now, so Share is instant.
  useEffect(() => { warmShareCard(); }, []);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try { const said = await shareCard(await picture(), `My ${data.year} in tennis`); if (said) showToast({ title: said }); else haptics.commit(); }
    catch (e) { showToast({ title: e instanceof Error && e.message ? e.message : 'The picture could not be made. Try again.', icon: 'alert-circle-outline' }); }
    finally { setBusy(false); }
  };
  if (!data.days) {
    return (
      <Animated.View entering={FadeIn.duration(320)} style={styles.empty}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.15} style={styles.title}>{data.year < new Date().getFullYear() ? `Nothing logged in ${data.year}` : 'Your year starts here'}</Text>
        <Text maxFontSizeMultiplier={1.2} style={[styles.line, styles.emptyLine]}>Log a session or post a photo, and it shows up here.</Text>
        <InkButton label="Log a session" onPress={() => router.push('/log-session')} style={styles.button} />
      </Animated.View>
    );
  }
  return (
    <>
      <Animated.View entering={FadeInDown.delay(700).duration(450).easing(EASE_OUT)} style={[styles.under, { paddingBottom: foot }]}>
        <InkButton label="Share your year" loading={busy} onPress={() => { void share(); }} />
      </Animated.View>
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', overflow: 'hidden', alignSelf: 'stretch' },
  middle: { flex: 1, justifyContent: 'center' },
  column: { flex: 1, overflow: 'hidden' },
  dim: { opacity: PRESS_DIM },
  ink: { color: colors.text },
  bar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  segmentOn: { height: 3, borderRadius: 2, backgroundColor: colors.text },
  close: { position: 'absolute', right: spacing.sm, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  head: { position: 'absolute', left: spacing.lg, right: 56, height: HEAD, justifyContent: 'flex-start' },
  month: { ...typography.display, ...font('600'), fontSize: 34, lineHeight: 40, letterSpacing: -0.7, color: colors.text },
  title: { ...typography.title, ...font('600'), fontSize: 24, lineHeight: 30, color: colors.text },
  headLine: { ...typography.body, fontSize: 17, lineHeight: 23, color: colors.textMuted },
  line: { ...typography.body, lineHeight: 21, color: colors.textMuted },
  total: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginRight: -14 },
  number: { ...typography.display, ...font('600'), fontSize: 76, lineHeight: 76, letterSpacing: -3, color: colors.text, fontVariant: ['tabular-nums'] },
  words: { ...typography.bodyStrong, flex: 1, color: colors.text },
  photo: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', backgroundColor: colors.border },
  front: { zIndex: 2 },
  label: { position: 'absolute', height: LABEL },
  labelText: { ...typography.smallStrong, lineHeight: 18, color: colors.text },
  labelQuiet: { ...font('400'), color: colors.textMuted },
  likes: { position: 'absolute', zIndex: 3, width: 80, alignItems: 'flex-end' },
  likesIn: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingHorizontal: 15, borderRadius: 21, backgroundColor: '#B4553A' },
  likesText: { ...font('600'), fontSize: 17, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  people: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'center' },
  person: { flex: 1, maxWidth: 140, alignItems: 'center' },
  // A white rim, as a print has, in every theme.
  ring: { padding: 2.5, borderRadius: 60, backgroundColor: 'rgba(255, 255, 255, 1)', boxShadow: '0px 3px 10px rgba(15, 20, 25, 0.22)' },
  personWords: { alignItems: 'center', marginTop: 14 },
  personName: { ...typography.heading, color: colors.text },
  card: { position: 'absolute' },
  cardIn: { borderRadius: corner(22), overflow: 'hidden', boxShadow: '0px 14px 40px rgba(40, 30, 20, 0.16)' },
  under: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: 0 },
  empty: { position: 'absolute', left: spacing.xl, right: spacing.xl, top: '36%' },
  emptyLine: { marginTop: spacing.xs },
  button: { marginTop: spacing.xl },
  away: { position: 'absolute', left: -10000, top: 0 },
});
