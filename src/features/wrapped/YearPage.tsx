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
import { CARD, cardGrid, grid, photoMs, whole, type Box } from './yearLayout';
import { wrappedYear, yearInTennis, type YearInTennis, type YearPhoto } from './yearInTennis';

/** Wider than this (a computer), it plays in the middle. */
const MEASURE = 480;
const ALL_MS = 2700;
const LIKED_MS = 2500;
const PEOPLE_MS = 2700;
const GLIDE = Easing.bezier(0.5, 0, 0.15, 1);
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
  const { users } = useApp();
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
  const top = insets.top + 34;
  const foot = Math.max(insets.bottom, spacing.md);
  const lay = useMemo(() => {
    const room = { x: spacing.lg, w: W - spacing.lg * 2 };
    const from = top + HEAD + spacing.md;
    // The ones already seen stand small along the top, in one row or two.
    const tall = Math.min(70, H * 0.083);
    const wide = Math.min(tall * 0.8, (room.w - 5 * 8) / 6);
    const rowGap = (room.w - wide * 6) / 5;
    const row = photos.map((_, i): Box => ({ x: room.x + (i % 6) * (wide + rowGap), y: from + Math.floor(i / 6) * (wide * 1.25 + LABEL + 6), w: wide, h: wide * 1.25 }));
    const under = n > 1 ? from + Math.ceil(n / 6) * (wide * 1.25 + LABEL + 6) + 4 : from;
    const big = (r: Box) => shapes.map((s) => whole(s, r));
    // The end: the picture you share, and what to do with it under it.
    const buttons = 124 + foot;
    const cardTop = insets.top + spacing.md;
    const cardW = Math.min(W - spacing.lg * 2, ((H - buttons - cardTop) * CARD.w) / CARD.h);
    const u = cardW / CARD.w;
    const card = { x: (W - cardW) / 2, y: cardTop, w: cardW, h: cardW * (CARD.h / CARD.w) };
    return {
      row,
      now: big({ ...room, y: under, h: H - under - foot - spacing.md }),
      all: grid(n, { ...room, y: from, h: H - from - foot }, 10, LABEL),
      liked: big({ ...room, y: from, h: H - from - foot - spacing.xxl }),
      card,
      last: cardGrid(n).map((b): Box => ({ x: card.x + b.x * u, y: card.y + b.y * u, w: b.w * u, h: b.h * u })),
      u,
    };
  }, [photos, shapes, W, H, top, foot, n, insets.top]);

  const place = (i: number): Place => {
    if (part === 'photos') return i < step.i ? { ...lay.row[i], o: 1, r: 7 } : { ...lay.now[i], o: i === step.i ? 1 : 0, r: 16 };
    if (part === 'all') return { ...lay.all[i], o: 1, r: 10, wait: i * 22 };
    if (part === 'liked') return i === step.i ? { ...lay.liked[i], o: 1, r: 16 } : { ...lay.all[i], o: 0, r: 10 };
    if (part === 'people') return { ...lay.all[i], o: 0, r: 10 };
    return { ...lay.last[i], o: 1, r: 8 * lay.u, wait: 160 + i * 30 };
  };
  const name = (p: YearPhoto) => (monthly ? MONTHS[p.month] : longDay(p.day));
  const under = (i: number) => (part === 'photos' && i < step.i ? lay.row[i] : part === 'all' ? lay.all[i] : null);

  const now = photos[step.i];
  const month = now ? data.months[now.month] : undefined;
  return (
    <View style={styles.page} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      {laid ? (
        <View style={[styles.column, { width: W }]}>
          {drawn && data.days ? (
            <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.away, stage]}>
              <View ref={card} collapsable={false} style={stage}><WrappedCard year={data} me={me} width={stage.width} onPhoto={(i) => { loaded.current.add(i); }} /></View>
            </View>
          ) : null}
          {ended ? (
            <Animated.View entering={FadeInDown.duration(420).easing(EASE_OUT)} style={[styles.card, { left: lay.card.x, top: lay.card.y, width: lay.card.w, height: lay.card.h }]}>
              {data.days ? <View style={styles.cardIn}><WrappedCard year={data} me={me} width={lay.card.w} bare /></View> : null}
            </Animated.View>
          ) : null}
          {photos.map((p, i) => <Photo key={p.post.id} photo={p} to={place(i)} front={part !== 'end' && i === step.i && (part === 'photos' || part === 'liked')} />)}
          {photos.map((p, i) => {
            const b = under(i);
            return b ? (
              <Animated.View key={`${p.post.id}${part}`} pointerEvents="none" entering={FadeIn.delay(part === 'all' ? 420 : 300).duration(240)} exiting={FadeOut.duration(120)} style={[styles.label, { left: b.x - 4, width: b.w + 8, top: b.y + b.h + 3 }]}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={styles.labelText}>{monthly ? MONTHS[p.month].slice(0, 3) : new Date(`${p.day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}{part === 'all' && monthly ? <Text style={styles.labelQuiet}> {count(data.months[p.month].days, 'day')}</Text> : null}</Text>
              </Animated.View>
            ) : null;
          })}
          {part === 'liked' && now ? (
            <Animated.View pointerEvents="none" entering={FadeIn.delay(420).duration(240)} exiting={FadeOut.duration(140)} style={[styles.likes, { left: lay.liked[step.i].x + lay.liked[step.i].w - 92, top: lay.liked[step.i].y + lay.liked[step.i].h - 22 }]}>
              <View style={styles.likesIn}><Ionicons name="heart" size={18} color="#FFFFFF" /><Text maxFontSizeMultiplier={1.15} style={styles.likesText}>{compactNumber(now.post.likedBy.length)}</Text></View>
            </Animated.View>
          ) : null}
          {part === 'people' ? <People key={turn} people={people} y={H * 0.42} width={W} /> : null}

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
                  : part === 'all' ? <Total key={turn} n={data.days} year={data.year} />
                    : <Animated.View key={part} entering={FadeIn.duration(260)}><Head big={part === 'liked' ? 'Your most-liked photo' : 'Who you played with'} line={part === 'liked' && now ? longDay(now.day) : ''} small /></Animated.View>}
              </View>
              <Animated.View pointerEvents="none" exiting={FadeOut.duration(200)} style={[styles.bar, { top: insets.top + spacing.sm }]}>
                {parts.map((p, i) => <Segment key={p} state={i < parts.indexOf(part) ? 'done' : p === part ? 'now' : 'next'} fill={fill} />)}
              </Animated.View>
            </>
          ) : <End data={data} picture={picture} again={steps.length > 1 ? () => to(0) : undefined} foot={foot} />}

          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack('/')} style={({ pressed: down }) => [styles.close, { top: insets.top + (ended ? spacing.lg : 22) }, ended && { right: lay.card.x + 6 }, down && styles.dim]}>
            <Ionicons name="close" size={26} color={ended && data.days ? SOFT.ink : styles.ink.color} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** The words over the photos, and the line of days under them. */
const HEAD = 66;
/** A photo's own words under it. */
const LABEL = 22;

interface Place extends Box { /** How much of it shows. */ o: number; /** Its corners. */ r: number; wait?: number }
const same = (a: Place, b: Place) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.o === b.o && a.r === b.r;

/** One photo, the same one all the way through: it comes up from a little below, and glides to each place it is given after. */
const Photo = React.memo(function Photo({ photo, to, front }: { photo: YearPhoto; to: Place; front: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const x = useSharedValue(to.x);
  const y = useSharedValue(to.y);
  const w = useSharedValue(to.w);
  const h = useSharedValue(to.h);
  const r = useSharedValue(to.r);
  const o = useSharedValue(0);
  const shown = useRef(false);
  useEffect(() => {
    if (!to.o) {
      o.value = withTiming(0, { duration: shown.current ? 240 : 0 });
      shown.current = false;
      return;
    }
    const wait = to.wait ?? 0;
    const move = (v: number) => withDelay(wait, withTiming(v, { duration: 460, easing: GLIDE }));
    if (shown.current) { x.value = move(to.x); y.value = move(to.y); w.value = move(to.w); h.value = move(to.h); r.value = move(to.r); } else {
      x.value = to.x; w.value = to.w; h.value = to.h; r.value = to.r;
      y.value = to.y + 40;
      y.value = withDelay(wait, withTiming(to.y, { duration: 380, easing: Easing.bezier(0.2, 0.9, 0.3, 1) }));
    }
    o.value = withDelay(wait, withTiming(1, { duration: 110 }));
    shown.current = true;
  }, [to.x, to.y, to.w, to.h, to.o]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ opacity: o.value, width: w.value, height: h.value, borderRadius: r.value, transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.photo, front && styles.front, style]}>
      {/* Drawn from the whole picture at every size, so nothing blinks as it grows and shrinks. */}
      <Image source={{ uri: photo.uri }} contentFit="cover" allowDownscaling={false} accessibilityLabel={`Your photo from ${longDay(photo.day)}`} style={cropped(photo.post.crop) ? cardCropLayer(photo.post) : StyleSheet.absoluteFill} />
    </Animated.View>
  );
}, (a, b) => a.photo === b.photo && a.front === b.front && same(a.to, b.to));

function Head({ big, line, small }: { big: string; line: string; small?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={small ? styles.title : styles.month}>{big}</Text>
      {line ? <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.line}>{line}</Text> : null}
    </>
  );
}

/** Every day of it, counted up as the photos open out. */
function Total({ n, year }: { n: number; year: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const from = Date.now();
    const run = () => {
      const p = Math.min(1, (Date.now() - from) / 900);
      setShown(Math.round(n * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [n]);
  return (
    <View accessible accessibilityLabel={`${count(n, 'day')} playing in ${year}`} style={styles.total}>
      <Text maxFontSizeMultiplier={1.1} style={styles.number}>{shown}</Text>
      <Text maxFontSizeMultiplier={1.15} style={styles.words}>{n === 1 ? 'day' : 'days'} playing in {year}</Text>
    </View>
  );
}

function People({ people, y, width }: { people: { user: User; days: number }[]; y: number; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View pointerEvents="none" style={[styles.people, { top: y - 70 }]}>
      {people.map((p, i) => (
        <Animated.View key={p.user.id} entering={FadeInDown.delay(120 + i * 130).duration(380).easing(EASE_OUT)} exiting={FadeOut.duration(140)} style={styles.person}>
          <Avatar name={p.user.name} seed={p.user.avatarSeed} uri={p.user.avatarUrl} size={Math.min(92, (width - spacing.md * 2) / 3 - 12)} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.personName}>{shownName(p.user).split(' ')[0]}</Text>
          <Text maxFontSizeMultiplier={1.15} style={styles.line}>{count(p.days, 'day')}</Text>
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

function End({ data, picture, again, foot }: { data: YearInTennis; /** The picture itself, once its photos are in. */ picture: () => Promise<View | null>; again?: () => void; foot: number }) {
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
      <Animated.View entering={SlideInDown.delay(200).duration(420).easing(EASE_OUT)} style={[styles.under, { paddingBottom: foot }]}>
        <InkButton label="Share your year" loading={busy} onPress={() => { void share(); }} />
        {again ? <TextAction label="Watch again" tone="muted" onPress={again} style={styles.again} /> : null}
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
  head: { position: 'absolute', left: spacing.lg, right: 56, height: HEAD, justifyContent: 'center' },
  month: { ...typography.display, ...font('600'), fontSize: 34, lineHeight: 40, letterSpacing: -1, color: colors.text },
  title: { ...typography.title, ...font('600'), fontSize: 24, lineHeight: 30, color: colors.text },
  line: { ...typography.body, lineHeight: 21, color: colors.textMuted },
  total: { flexDirection: 'row', alignItems: 'baseline', gap: 9 },
  number: { ...typography.display, ...font('600'), fontSize: 60, lineHeight: 66, letterSpacing: -2.2, color: colors.text, fontVariant: ['tabular-nums'] },
  words: { ...typography.heading, flex: 1, color: colors.text },
  photo: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', backgroundColor: colors.border },
  front: { zIndex: 2 },
  label: { position: 'absolute', height: LABEL, alignItems: 'center' },
  labelText: { ...typography.smallStrong, lineHeight: 18, color: colors.text },
  labelQuiet: { ...font('400'), color: colors.textMuted },
  likes: { position: 'absolute', zIndex: 3, width: 80, alignItems: 'flex-end' },
  likesIn: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingHorizontal: 15, borderRadius: 21, backgroundColor: '#B4553A' },
  likesText: { ...font('600'), fontSize: 17, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  people: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'center' },
  person: { flex: 1, maxWidth: 140, alignItems: 'center' },
  personName: { ...typography.heading, marginTop: spacing.md, color: colors.text },
  card: { position: 'absolute' },
  cardIn: { borderRadius: corner(22), overflow: 'hidden', boxShadow: '0px 14px 40px rgba(40, 30, 20, 0.16)' },
  under: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: 0 },
  again: { alignSelf: 'center', marginTop: spacing.sm },
  empty: { position: 'absolute', left: spacing.xl, right: spacing.xl, top: '36%' },
  emptyLine: { marginTop: spacing.xs },
  button: { marginTop: spacing.xl },
  away: { position: 'absolute', left: -10000, top: 0 },
});
