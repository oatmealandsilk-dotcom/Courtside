import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { CourtSpinner } from '@/components/CourtSpinner';
import { InkButton, PlainNote, TextAction } from '@/components/plain/Plain';
import { Avatar, Screen } from '@/components/ui';
import type { FeedGroup, HitRequest, ID, PracticeGroup } from '@/data/types';
import { nextGroupHit, nextHitIn } from '@/features/hits/nextHit';
import { hitWhen } from '@/features/hits/format';
import { useJoinHere } from '@/features/hits/useJoinHere';
import { canSeeHitAt } from '@/features/hits/visible';
import { AskGlow } from '@/features/onboarding/ask/AskGlow';
import { shownName } from '@/features/people/shownName';
import { hoursSpoken, hoursWords, split } from '@/features/practiceGroup/hours';
import { exportStory, stageSize, warmStory } from '@/features/share/storyImage';
import { weekRange } from '@/features/recap/recap';
import { CLOCK_TIME, inWords } from '@/lib/format';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { beatsOf, framed, wall, worthShowing, type Beat, type Box, type GroupWeekData, type WeekPhoto } from './groupWeek';
import { HopBall, type Hop } from './HopBall';
import { KeptScene, keptMs } from './KeptScene';
import { WeekShareArt } from './WeekShareArt';
import { groupWeekSeen } from './seen';
import { useGroupWeek, useMyGroup, useShapes } from './useGroupWeek';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The page never gets wider than this on a computer. */
const MEASURE = 480;

/* How long each part stays, in ms, unless it is tapped on or held. */
const PHOTO_MS = 2700;
const PAIR_MS = 3300;
/** The week standing up, then a bounce a day. */
const RISE_MS = 700;
const HOP_MS = 330;
const WEEK_MS = RISE_MS + 7 * HOP_MS + 2100;

/**
 * Your group's week (Dec 30, owner: "like weekly recap with the group", "super satisfying to watch"; he picked the moving
 * clip of it that evening). One scene that changes, never slides: each photo of the week is one object from first to last.
 * It fills the page, drops into its day, stands up in the week as the ball counts it, and ends on the card you can share.
 * What it says comes from groupWeek.ts. Tap to go on, hold to stop, the left edge to go back.
 */
export default function GroupWeek() {
  const mine = useMyGroup();
  const styles = useThemedStyles(styleDefinitions);
  if (mine === undefined) return <View style={[styles.page, styles.middle]}><CourtSpinner size={28} /></View>;
  if (!mine) return <Nothing title="You’re not in a practice group yet" body="Start one, and every week you play together ends up here." label="Go to Groups" onPress={() => router.replace('/groups')} />;
  return <Read key={mine.group.id} {...mine} />;
}

function Nothing({ title, body, label, onPress }: { title: string; body: string; label: string; onPress: () => void }) {
  return (
    <Screen title="Your group’s week" compactTitle onBack={() => goBack('/practice-group')} bar={false}>
      <PlainNote size="md" title={title} body={body} action={{ label, onPress }} />
    </Screen>
  );
}

function Read({ practice, group }: { practice: PracticeGroup; group: FeedGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, actions } = useApp();
  // Who that week counted for comes with the days they picked: waited for a moment, so nobody appears and goes again.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAsked(true), 2500);
    void Promise.resolve(actions.loadPracticePlans(group.id)).finally(() => setAsked(true));
    return () => clearTimeout(t);
  }, [group.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = useGroupWeek({ practice, group });
  // What it opened with is what it plays: a like coming in halfway changes nothing on screen.
  const kept = useRef<GroupWeekData | undefined>(undefined);
  if (!kept.current && now) kept.current = now;
  const week = kept.current;
  const shapes = useShapes(week?.photos.map((p) => p.uri));
  useEffect(() => { if (week && currentUserId) groupWeekSeen(currentUserId, week.week); }, [week, currentUserId]);
  if (!week || !shapes || !asked) return <View style={[styles.page, styles.middle]}><CourtSpinner size={28} /></View>;
  if (!worthShowing(week)) return <Nothing title="Nothing from last week yet" body="Post a photo when you play. It lands in your group’s week." label="Open your group" onPress={() => goBack('/practice-group')} />;
  return <Playing week={week} shapes={shapes} group={group} practice={practice} />;
}

type Part = { kind: 'photo'; beat: number } | { kind: 'week' } | { kind: 'kept' } | { kind: 'end' };

function Playing({ week, shapes, group, practice }: { week: GroupWeekData; shapes: number[]; group: FeedGroup; practice: PracticeGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { currentUserId, currentUser, users, practicePlans } = useApp();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const beats = useMemo(() => beatsOf(week.photos, shapes), [week, shapes]);
  // Whoever that week counted for: someone who came in since had no days to play in it.
  const [people] = useState(() => {
    const plans = practicePlans && practicePlans !== 'off' && practicePlans.groupId === group.id ? practicePlans.rows : [];
    return practice.rows.filter((r) => r.counts && plans.find((p) => p.id === r.id)?.last !== false).map((r) => r.id);
  });
  const parts = useMemo<Part[]>(() => [
    ...beats.map((_, beat): Part => ({ kind: 'photo', beat })),
    ...(week.photos.length || week.minutes ? [{ kind: 'week' } as Part] : []),
    ...(week.streak ? [{ kind: 'kept' } as Part] : []),
    { kind: 'end' },
  ], [beats, week]);
  const [at, setAt] = useState(0);
  const part = parts[at];
  const ended = part.kind === 'end';
  const long = part.kind === 'photo' ? (beats[part.beat].photos.length > 1 ? PAIR_MS : PHOTO_MS) : part.kind === 'week' ? WEEK_MS : part.kind === 'kept' ? keptMs(people.length) : 0;

  // The clock: what is left of the part on show, stopped while a finger holds it.
  const fill = useSharedValue(0);
  const [held, setHeld] = useState(false);
  const left = useRef({ at: -1, ms: 0 });
  const laid = size.w > 0;
  useEffect(() => {
    if (!laid || ended) return undefined;
    if (left.current.at !== at) { left.current = { at, ms: long }; fill.value = 0; }
    if (held) return undefined;
    const from = Date.now();
    const ms = left.current.ms;
    fill.value = withTiming(1, { duration: ms, easing: Easing.linear });
    const t = setTimeout(() => setAt((n) => Math.min(parts.length - 1, n + 1)), ms);
    return () => { clearTimeout(t); cancelAnimation(fill); left.current.ms = Math.max(120, ms - (Date.now() - from)); };
  }, [at, held, laid, long, ended, parts.length, fill]);
  const go = (by: number) => { haptics.tick(); setAt((n) => Math.min(parts.length - 1, Math.max(0, n + by))); };
  const pressed = useRef(0);
  const close = useCallback(() => goBack('/practice-group'), []);

  const W = Math.min(size.w, MEASURE);
  const H = size.h;
  const lay = useMemo(() => {
    const foot = Math.max(insets.bottom, spacing.md);
    const pitch = (W - spacing.xl) / 7;
    const slotW = Math.min(52, pitch - 9);
    const slotH = slotW * 1.27;
    const dayX = (d: number) => spacing.md + pitch * d + (pitch - slotW) / 2;
    const slotY = H - foot - 26 - slotH;
    const top = insets.top + spacing.sm + 15;
    const room: Box = { x: spacing.lg, y: top + 60, w: W - spacing.lg * 2, h: slotY - spacing.lg - (top + 60) };
    // The week standing up: every photo of a day is a share of that day's column.
    const base = H - foot - 34;
    const most = Math.max(1, ...LETTERS.map((_, d) => week.photos.filter((p) => p.day === d).length));
    const each = Math.min(118, (base - (top + 225)) / most);
    // The card at the end, with room under it for the next hit and the button.
    const cardW = Math.min(W - spacing.lg * 2, 420);
    const under = 200 + foot;
    const cardTop = insets.top + 60;
    const wallH = Math.max(120, Math.min(cardW * 1.12, H - under - cardTop - 76 - spacing.sm * 2));
    const card: Box = { x: (W - cardW) / 2, y: cardTop, w: cardW, h: (week.photos.length ? wallH + spacing.sm : 0) + 76 };
    const walls = wall(shapes, { x: card.x + spacing.sm, y: card.y + spacing.sm, w: card.w - spacing.sm * 2, h: wallH });
    const spots = beats.map((b) => framed(b.photos.map((i) => shapes[i]), room));
    return { pitch, slotW, slotH, dayX, slotY, top, base, each, card, walls, spots, foot };
  }, [W, H, insets.top, insets.bottom, week, shapes, beats]);

  /** Where a photo is while this part is on. */
  const place = (i: number): Place => {
    const beat = beats.findIndex((b) => b.photos.includes(i));
    const n = beats[beat].photos.indexOf(i);
    const day = week.photos[i].day;
    const before = week.photos.slice(0, i).filter((p) => p.day === day).length;
    const x = lay.dayX(day);
    if (part.kind === 'photo' && beat === part.beat) return { ...lay.spots[beat][n], r: 16, o: 1, how: 'come', wait: n * 160 };
    if (part.kind === 'photo' && beat > part.beat) { const s = lay.spots[beat][n]; return { x: s.x, y: H + 20, w: s.w, h: s.h, r: 16, o: 0, how: 'hide', wait: 0 }; }
    if (part.kind === 'photo') return { x, y: lay.slotY - Math.min(before, 3) * 3, w: lay.slotW, h: lay.slotH, r: 9, o: 1, how: 'drop', wait: n * 90 };
    const column = { x, y: lay.base - (before + 1) * lay.each, w: lay.slotW, h: lay.each - 3, r: 8 };
    if (part.kind === 'week') return { ...column, o: 1, how: 'rise', wait: 0 };
    if (part.kind === 'kept') return { ...column, o: 0, how: 'fade', wait: 0 };
    return { ...lay.walls[i], r: 7, o: 1, how: 'wall', wait: 200 + i * 45 };
  };

  const minutes = week.minutes;
  const hops = useMemo<Hop[]>(() => LETTERS.map((_, d) => {
    const n = week.photos.filter((p) => p.day === d).length;
    return { x: lay.dayX(d) + lay.slotW / 2, y: lay.base - n * lay.each - (n ? 2 : -2), soft: !n };
  }), [lay, week]);

  const beat = part.kind === 'photo' ? beats[part.beat] : null;
  return (
    <View style={styles.page} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      <AskGlow strength={1.4} />
      {laid ? (
        <View style={[styles.column, { width: W }]}>
          {!ended ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={beat ? `${sayWho(beat)}. Next` : 'Next'}
              onPressIn={() => { pressed.current = Date.now(); setHeld(true); }}
              onPressOut={() => setHeld(false)}
              // (A long press is a hold: letting go carries on from where it was.)
              onPress={(e) => { if (Date.now() - pressed.current < 260) go((e.nativeEvent as { locationX?: number }).locationX !== undefined && e.nativeEvent.locationX < W * 0.28 ? -1 : 1); }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}

          {/* The week along the foot: seven days waiting for their photos, then the ground the week stands on. */}
          {part.kind === 'photo' || part.kind === 'week' ? (
            <Animated.View pointerEvents="none" entering={FadeInDown.delay(150).duration(420).easing(EASE_OUT)} exiting={FadeOut.duration(200)} style={StyleSheet.absoluteFill}>
              {LETTERS.map((l, d) => {
                const has = part.kind === 'week' ? week.photos.some((p) => p.day === d) : beats.slice(0, at).some((b) => b.day === d);
                return (
                  <React.Fragment key={d}>
                    {part.kind === 'photo' ? <View style={[styles.slot, { left: lay.dayX(d), top: lay.slotY, width: lay.slotW, height: lay.slotH }]} /> : <View style={[styles.ground, { left: lay.dayX(d), top: lay.base, width: lay.slotW }]} />}
                    <Text maxFontSizeMultiplier={1.1} style={[styles.letter, has && styles.letterOn, { left: lay.dayX(d) - 10, width: lay.slotW + 20, top: H - lay.foot - 20 }]}>{l}</Text>
                  </React.Fragment>
                );
              })}
            </Animated.View>
          ) : null}

          {/* The card the week ends as, under its photos. */}
          {ended ? <Animated.View pointerEvents="none" entering={FadeInDown.duration(480).easing(EASE_OUT)} style={[styles.card, { left: lay.card.x, top: lay.card.y, width: lay.card.w, height: lay.card.h }]} /> : null}

          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {week.photos.map((p, i) => <Photo key={p.key} photo={p} to={place(i)} z={part.kind === 'photo' && beat!.photos.includes(i) ? 40 : 10 + i} />)}
          </View>

          {part.kind === 'photo' && beat ? (
            <Animated.View key={at} pointerEvents="none" entering={FadeInDown.duration(300).easing(EASE_OUT)} exiting={FadeOut.duration(140)} style={[styles.who, { top: lay.top + 8 }]}>
              <Who beat={beat} narrow={W < 360} />
            </Animated.View>
          ) : null}

          {part.kind === 'week' ? (
            <>
              <Animated.View pointerEvents="none" entering={FadeIn.delay(250).duration(300)} exiting={FadeOut.duration(160)} style={[styles.sum, { top: lay.top + spacing.lg }]} accessible accessibilityLabel={minutes ? `${hoursSpoken(minutes)} on court` : `${week.photos.length} photos`}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.over}>{minutes ? 'On court last week, together' : 'Your group’s week in photos'}</Text>
                <CountUp to={minutes ?? week.photos.length} hours={!!minutes} wait={RISE_MS} ms={7 * HOP_MS} />
                {week.more ? <Animated.Text entering={FadeInDown.delay(RISE_MS + 7 * HOP_MS + 150).duration(360).easing(EASE_OUT)} maxFontSizeMultiplier={TextScale.CARD} style={styles.more}>{hoursWords(week.more)} more than the week before</Animated.Text> : null}
              </Animated.View>
              <HopBall hops={hops} wait={RISE_MS} every={HOP_MS} from={{ x: -30, y: lay.base - 260 }} off={{ x: W + 40, y: lay.base - 240 }} />
            </>
          ) : null}

          {part.kind === 'kept' ? <KeptScene width={W} height={H} top={lay.top} people={people} streak={week.streak} /> : null}

          {/* How far through it is. */}
          {!ended ? (
            <Animated.View pointerEvents="none" exiting={FadeOut.duration(200)} style={[styles.bar, { top: insets.top + spacing.sm }]}>
              {parts.slice(0, -1).map((_, i) => <Segment key={i} state={i < at ? 'done' : i === at ? 'now' : 'next'} fill={fill} />)}
            </Animated.View>
          ) : null}

          {ended ? <End week={week} group={group} card={lay.card} foot={lay.foot} /> : null}

          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={close} style={({ pressed: down }) => [styles.close, { top: ended ? insets.top + spacing.sm : lay.top + 6 }, down && styles.dim]}>
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  function sayWho(b: Beat) {
    const a = b.post.authorId === currentUserId ? currentUser : users.find((u) => u.id === b.post.authorId);
    return `${a ? shownName(a) : 'A member'}, ${DAY_NAMES[b.day]}`;
  }
}

function Who({ beat, narrow }: { beat: Beat; narrow: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, currentUser, users } = useApp();
  const you = beat.post.authorId === currentUserId;
  const author = you ? currentUser : users.find((u) => u.id === beat.post.authorId);
  const name = you ? 'You' : author ? shownName(author) : 'A member';
  const words = beat.post.body?.trim().split('\n')[0];
  return (
    <>
      <Avatar uri={author?.avatarUrl} name={author?.name ?? name} seed={author?.avatarSeed ?? beat.post.authorId} size={38} />
      <View style={styles.whoWords}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.name}>{name}<Text style={styles.when}>  {DAY_NAMES[beat.day]}{narrow ? '' : `, ${inWords(new Date(beat.post.createdAt), CLOCK_TIME)}`}</Text></Text>
        {words ? <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.said}>{words}</Text> : null}
      </View>
    </>
  );
}

/* ------------------------------ A photo, all the way through ------------------------------ */

type How = 'come' | 'hide' | 'drop' | 'rise' | 'fade' | 'wall';
interface Place extends Box { r: number; o: number; how: How; wait: number }

/** The way to the next place: how long, across, and up and down. A drop lifts a little first, then falls into its day. */
const LIFT = Easing.bezier(0.5, -0.28, 0.65, 1);
const WAYS: Record<How, { ms: number; x: ReturnType<typeof Easing.bezier> | typeof EASE_OUT; y: ReturnType<typeof Easing.bezier> | typeof EASE_OUT }> = {
  come: { ms: 560, x: EASE_OUT, y: Easing.bezier(0.16, 1, 0.3, 1) },
  hide: { ms: 300, x: EASE_OUT, y: EASE_OUT },
  drop: { ms: 520, x: Easing.bezier(0.6, 0, 0.3, 1), y: LIFT },
  rise: { ms: 620, x: EASE_OUT, y: Easing.bezier(0.3, 1.25, 0.5, 1) },
  fade: { ms: 260, x: EASE_OUT, y: EASE_OUT },
  wall: { ms: 560, x: EASE_OUT, y: Easing.bezier(0.3, 1.18, 0.5, 1) },
};

const Photo = React.memo(function Photo({ photo, to, z }: { photo: WeekPhoto; to: Place; z: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const x = useSharedValue(to.x);
  const y = useSharedValue(to.how === 'come' ? to.y + 40 : to.y);
  const w = useSharedValue(to.w);
  const h = useSharedValue(to.h);
  const r = useSharedValue(to.r);
  const o = useSharedValue(0);
  const tilt = useSharedValue(0);
  const push = useSharedValue(1);
  useEffect(() => {
    const way = WAYS[to.how];
    // (`any`-free: each value has its own curve and the same start and length.)
    const move = (v: number, easing: (typeof way)['x'], ms = way.ms) => withDelay(to.wait, withTiming(v, { duration: ms, easing }));
    x.value = move(to.x, way.x);
    y.value = move(to.y, way.y);
    w.value = move(to.w, way.x);
    h.value = move(to.h, way.x);
    r.value = move(to.r, way.x);
    o.value = move(to.o, EASE_OUT, to.how === 'come' || to.how === 'wall' ? 140 : 240);
    tilt.value = 0;
    if (to.how === 'drop') { tilt.value = withDelay(to.wait, withTiming(1, { duration: way.ms, easing: Easing.linear })); const t = setTimeout(haptics.landed, to.wait + way.ms - 30); push.value = withTiming(1, { duration: 200 }); return () => clearTimeout(t); }
    // Never quite still while it is looked at.
    push.value = to.how === 'come' ? withDelay(to.wait + 200, withTiming(1.035, { duration: 3400, easing: Easing.linear })) : withTiming(1, { duration: 200 });
    return undefined;
  }, [to.x, to.y, to.w, to.h, to.how, to.wait]); // eslint-disable-line react-hooks/exhaustive-deps
  const side = photo.day % 2 ? 1 : -1;
  const box = useAnimatedStyle(() => ({ width: w.value, height: h.value, borderRadius: r.value, opacity: o.value, transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${side * 6 * Math.sin(tilt.value * Math.PI)}deg` }] }));
  const inside = useAnimatedStyle(() => ({ transform: [{ scale: push.value }] }));
  return (
    <Animated.View style={[styles.photo, { zIndex: z }, box]}>
      <Animated.View style={[StyleSheet.absoluteFill, inside]}><ExpoImage source={{ uri: photo.uri }} contentFit="cover" style={StyleSheet.absoluteFill} /></Animated.View>
    </Animated.View>
  );
}, (a, b) => a.z === b.z && a.photo === b.photo && a.to.how === b.to.how && a.to.x === b.to.x && a.to.y === b.to.y && a.to.w === b.to.w && a.to.h === b.to.h);

/* ------------------------------ Small parts ------------------------------ */

function Segment({ state, fill }: { state: 'done' | 'now' | 'next'; fill: ReturnType<typeof useSharedValue<number>> }) {
  const styles = useThemedStyles(styleDefinitions);
  const run = useAnimatedStyle(() => ({ width: `${(state === 'done' ? 1 : state === 'now' ? fill.value : 0) * 100}%` }), [state]);
  return <View style={styles.segment}><Animated.View style={[styles.segmentOn, run]} /></View>;
}

/** The number, running up as the ball crosses the week. */
function CountUp({ to, hours, wait, ms }: { to: number; hours: boolean; wait: number; ms: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const [n, setN] = useState(0);
  useEffect(() => {
    let frame = 0;
    const from = Date.now() + wait;
    const step = () => {
      const p = Math.min(1, Math.max(0, (Date.now() - from) / ms));
      setN(Math.round(to * (1 - (1 - p) ** 1.6)));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, wait, ms]);
  const { h, m } = split(n);
  return (
    <Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={styles.number}>
      {hours ? <>{h}<Text style={styles.unit}>h </Text>{String(m).padStart(2, '0')}<Text style={styles.unit}>m</Text></> : <>{n}<Text style={styles.unit}> {n === 1 ? 'photo' : 'photos'}</Text></>}
    </Text>
  );
}

/* ------------------------------ The card, and what comes next ------------------------------ */

function useNextHit(group: FeedGroup): HitRequest | undefined {
  const { conversations, messages, hitRequests, blockedIds, mutedIds, followingIds, currentUserId, seeing, users } = useApp();
  const usersById = useMemo(() => byId(users), [users]);
  const chat = conversations.find((c) => c.feedGroupId === group.id);
  return nextGroupHit(
    group,
    chat ? nextHitIn(chat, messages.filter((m) => m.conversationId === chat.id && !blockedIds.includes(m.senderId)), hitRequests) : undefined,
    hitRequests,
    (h) => !blockedIds.includes(h.authorId) && !mutedIds.includes(h.authorId) && canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing }),
    currentUserId,
  );
}

function End({ week, group, card, foot }: { week: GroupWeekData; group: FeedGroup; card: Box; foot: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId } = useApp();
  const hit = useNextHit(group);
  const [busy, setBusy] = useState(false);
  const stage = useRef<View>(null);
  const size = stageSize();
  useEffect(() => { warmStory(); }, []);
  // Only your own photos leave the app: the others posted theirs for the group, not for your Instagram.
  const own = useMemo(() => week.photos.filter((p) => p.uri && p.post.authorId === currentUserId), [week, currentUserId]);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const said = await exportStory(stage.current, 'more', 'Our week on CourtSide', { sticker: false, top: colors.bg.slice(0, 7), bottom: colors.bg.slice(0, 7) });
      if (said) showToast({ title: said });
      else haptics.commit();
    } catch (e) {
      showToast({ title: e instanceof Error && e.message ? e.message : 'The picture could not be made. Try again.', icon: 'alert-circle-outline' });
    } finally { setBusy(false); }
  };
  const setUp = () => router.push({ pathname: '/hit-request/new', params: { group: group.id } });
  const others = week.photos.length > own.length;
  return (
    <>
      <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stage, size]}>
        <View ref={stage} collapsable={false} style={size}><WeekShareArt week={week} group={group} photos={own} width={size.width} /></View>
      </View>
      <Animated.View entering={FadeIn.delay(260).duration(320)} pointerEvents="none" style={[styles.cardWords, { left: card.x + spacing.lg, width: card.w - spacing.lg * 2, top: card.y + card.h - 76 }]}>
        <View style={styles.whoWords}>
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.cardTitle}>{group.name}</Text>
          <Text numberOfLines={2} maxFontSizeMultiplier={1.15} style={styles.quiet}>{weekRange(week.week)}{week.streak > 1 ? `, ${week.streak} weeks in a row` : ''}</Text>
        </View>
        {week.minutes ? <Text maxFontSizeMultiplier={1.1} style={styles.cardNumber}>{hoursWords(week.minutes)}</Text> : null}
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(620).duration(420).easing(EASE_OUT)} style={[styles.under, { top: card.y + card.h + spacing.lg, paddingBottom: foot + spacing.sm }]}>
        {hit ? <NextHit hit={hit} /> : (
          <View style={styles.next}>
            <View style={styles.whoWords}>
              <Text maxFontSizeMultiplier={1.2} style={styles.name}>Same again this week?</Text>
              <Text maxFontSizeMultiplier={1.2} style={styles.quiet}>Pick a time and your group sees it</Text>
            </View>
            <InkButton small label="Set up a hit" onPress={setUp} />
          </View>
        )}
        <View style={styles.fill} />
        {own.length || week.streak ? (
          <>
            <InkButton tone={'quiet'} label="Share this week" loading={busy} onPress={() => { void share(); }} />
            {others ? <Text maxFontSizeMultiplier={1.2} style={styles.only}>{own.length ? 'Only your own photos go on the picture.' : 'The picture has your group’s name and streak, not other people’s photos.'}</Text> : null}
          </>
        ) : null}
      </Animated.View>
    </>
  );
}

/** Your group's next hit, with "I'm in" on it while there is room and you aren't. */
function NextHit({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, users } = useApp();
  const { busy, join } = useJoinHere(hit);
  const inIt = hit.authorId === currentUserId || (!!currentUserId && hit.joinedIds.includes(currentUserId));
  const full = hit.joinedIds.length + (hit.hiddenJoins ?? 0) >= hit.spots;
  const first = (id: ID) => users.find((u) => u.id === id)?.name.split(' ')[0];
  const who = [hit.authorId, ...hit.joinedIds].filter((id) => id !== currentUserId).map(first).filter(Boolean) as string[];
  const names = who.length > 2 ? `${who[0]}, ${who[1]} and ${who.length - 2} more` : who.join(' and ');
  const open = () => router.push(`/hit-request/${hit.id}`);
  return (
    <View style={styles.next}>
      <View style={styles.whoWords}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.name}>{hitWhen(hit.startsAt)}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.quiet}>{names ? `${names} ${who.length > 1 ? 'are' : 'is'} in, ` : ''}{hit.place.name}</Text>
      </View>
      {inIt ? <TextAction small label="You’re in" accessibilityLabel="You’re in. Open the hit" tone="brand" onPress={open} />
        : full ? <TextAction small label="See it" onPress={open} />
          : <InkButton small label="I’m in" loading={busy} onPress={() => { void join(); }} />}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', overflow: 'hidden' },
  middle: { justifyContent: 'center' },
  column: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
  dim: { opacity: PRESS_DIM },
  slot: { position: 'absolute', borderRadius: 9, backgroundColor: colors.surfaceAlt },
  ground: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: colors.border },
  letter: { ...typography.smallStrong, position: 'absolute', textAlign: 'center', color: colors.textFaint },
  letterOn: { color: colors.text },
  photo: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  bar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  segmentOn: { height: 3, borderRadius: 2, backgroundColor: colors.text },
  close: { position: 'absolute', right: spacing.sm, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 60 },
  who: { position: 'absolute', left: spacing.lg, right: 60, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  whoWords: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...typography.bodyStrong, lineHeight: 20, color: colors.text },
  when: { ...typography.body, color: colors.textMuted },
  said: { ...typography.body, lineHeight: 20, color: colors.text },
  sum: { position: 'absolute', left: spacing.xl, right: 60 },
  over: { ...typography.body, color: colors.textMuted },
  number: { ...typography.display, ...font('600'), fontSize: 72, lineHeight: 84, letterSpacing: -2.8, color: colors.text, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 34, letterSpacing: -0.6 },
  more: { ...typography.bodyStrong, color: colors.brand },
  card: { position: 'absolute', borderRadius: corner(24), backgroundColor: colors.surface, boxShadow: '0px 12px 36px rgba(42, 36, 24, 0.13)' },
  cardWords: { position: 'absolute', height: 76, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardTitle: { ...typography.heading, color: colors.text },
  cardNumber: { ...typography.title, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  under: { position: 'absolute', left: spacing.xl, right: spacing.xl, bottom: 0, gap: spacing.sm },
  next: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  only: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  stage: { position: 'absolute', left: -10000, top: 0 },
});
