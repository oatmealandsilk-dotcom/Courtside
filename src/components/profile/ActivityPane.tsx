import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PickBox } from '@/components/PickEase';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image as ExpoImage } from 'expo-image';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { HitGlyph } from '@/components/HitGlyph';
import { CarouselMark } from '@/components/CarouselMark';
import { CropFit } from '@/components/CropFit';
import { Press } from '@/components/Press';
import { Duration } from '@/components/session/Duration';
import { boardSides } from '@/components/session/ScoreBoard';
import { TileCover } from '@/components/TileCover';
import { Avatar } from '@/components/ui';
import { ShadeGradient } from '@/components/ui/ShadeGradient';
import type { ID, Post } from '@/data/types';
import { isClipPost } from '@/features/posts/personPosts';
import { sessionPeople } from '@/features/activity/sessionTags';
import { workoutIcon } from '@/features/activity/workouts';
import { TileRemoved } from '@/features/moderation/RemovedNote';
import {
  activityMonths, dayNumber, diaryRows, longDay, monthDays, placeWords, spokenActivity, useActivityView, weekdayAndDate,
  type ActivityItem, type ActivityMonth, type ActivityView,
} from '@/features/profile/activityLayout';
import { useMyId, useUsers } from '@/store/AppContext';
import { duration } from '@/lib/format';
import { localDay } from '@/features/practice/stats';
import { colors, font, pageIsDark, spacing, typography, withAlpha } from '@/theme';
import { tileCropLayer } from '@/lib/crop';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** A day of an hour or more is a deeper green than a shorter one. */
const LONG_DAY = 60;
/** The shades over a picture, under white words (black on media is the one colour outside the theme). */
const FOOT_SHADE = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.68)'] as const;
const DAY_VEIL = 'rgba(0,0,0,0.34)';
/** The times are set light: big, thin figures, so the pictures and names stay the loudest things. */
const LIGHT = { fontWeight: '300' } as const;
const REGULAR = { fontWeight: '400' } as const;
/** The switch's thumb: quick, no bounce, as the app's other sliding pills. */
const GLIDE = { duration: 220, easing: Easing.bezier(0.22, 0.61, 0.36, 1) };
const OPTION = 42;
/** The photo, face or drawing at the start of a line. */
const THUMB = 44;
/** No photo on a computer's wide column grows taller than this. */
const TALLEST = 520;

type Open = (post: Post) => void;

/**
 * Activity on a profile, yours or anyone's: the sessions they posted, month by month, as a list, a calendar or photos
 * first (features/profile/activityLayout). A session with no photo is a line of words or a green day, never an empty tile.
 */
export function ActivityPane({ posts, hidden, onOpen }: { posts: Post[]; /** People the viewer blocked: never named. */ hidden: ID[]; onOpen: Open }) {
  const styles = useThemedStyles(styleDefinitions);
  const [view, setView] = useActivityView();
  const months = useMemo(() => activityMonths(posts, hidden), [posts, hidden]);
  // Only a switch fades the new layout in; the page itself opens with it already there.
  const switched = useRef(false);
  const pick = (next: ActivityView) => { switched.current = true; setView(next); };
  return (
    <View>
      {months.map((month, i) => (
        <View key={month.key} style={i > 0 && styles.nextMonth}>
          <View style={styles.head}>
            <View style={styles.headWords}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.month} accessibilityRole="header" numberOfLines={1}>{month.name}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{month.line}</Text>
            </View>
            {i === 0 ? <ViewSwitch view={view} onPick={pick} /> : null}
          </View>
          <Animated.View key={view} entering={switched.current ? FadeIn.duration(180) : undefined}>
            {view === 'list' ? <ListMonth month={month} hidden={hidden} onOpen={onOpen} /> : view === 'calendar' ? <CalendarMonth month={month} latest={i === 0} onOpen={onOpen} /> : <PhotoMonth month={month} onOpen={onOpen} />}
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

const VIEWS: { view: ActivityView; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { view: 'list', icon: 'list-outline', label: 'Show as a list' },
  { view: 'calendar', icon: 'calendar-outline', label: 'Show as a calendar' },
  { view: 'photos', icon: 'images-outline', label: 'Show photos first' },
];

function ViewSwitch({ view, onPick }: { view: ActivityView; onPick: (next: ActivityView) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const at = VIEWS.findIndex((v) => v.view === view);
  const x = useSharedValue(at * OPTION);
  useEffect(() => { x.value = withTiming(at * OPTION, GLIDE); }, [at, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={styles.switch} accessibilityRole="radiogroup" accessibilityLabel="Layout">
      <Animated.View pointerEvents="none" style={[styles.thumbPill, pageIsDark() && styles.thumbPillDark, thumb]} />
      {VIEWS.map((v) => {
        const on = v.view === view;
        return (
          <Press key={v.view} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={v.label} hitSlop={{ top: 7, bottom: 7 }} onPress={() => onPick(v.view)} style={styles.option}>
            <Ionicons name={v.icon} size={19} color={on ? colors.text : colors.textFaint} />
          </Press>
        );
      })}
    </View>
  );
}

/** What sits on any of the pictures: a clip's play mark, several photos' mark, and "Removed" over one taken down. */
function Marks({ post, small = false }: { post: Post; small?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const inset = small ? 4 : 10;
  return (
    <>
      {isClipPost(post) ? <Ionicons name="play" size={small ? 12 : 16} color={colors.onMedia} style={[styles.play, { top: inset, right: inset }]} /> : null}
      <CarouselMark post={post} size={small ? 12 : 16} inset={inset} />
      {post.removed && !small ? <TileRemoved /> : null}
    </>
  );
}

/* -------------------------------------------------------------- the list */

function ListMonth({ month, hidden, onOpen }: { month: ActivityMonth; hidden: ID[]; onOpen: Open }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View>
      {month.items.map((item, i) => (
        <Press key={item.post.id} accessibilityRole="link" accessibilityLabel={spokenActivity(item)} onPress={() => onOpen(item.post)} style={i > 0 && styles.rowLine}>
          {hasBoard(item) ? <MatchRow item={item} hidden={hidden} /> : (
            <View style={styles.row}>
              <RowPicture item={item} hidden={hidden} />
              <SessionWords item={item} />
              <Duration minutes={item.session.minutes} size={22} textStyle={LIGHT} color={colors.text} unitColor={colors.textMuted} still />
            </View>
          )}
        </Press>
      ))}
    </View>
  );
}

/** A match with its score is drawn as a scoreboard; one with no score, or taken down, is a line like any session. */
const hasBoard = ({ post, session }: ActivityItem) => session.kind === 'match' && !!session.sets?.length && !post.removed;

/** A match in the list: the date and place on top, then a line for each side with their games, the winner's in ink. */
function MatchRow({ item, hidden }: { item: ActivityItem; hidden: ID[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const users = useUsers();
  const myId = useMyId();
  const { post, session } = item;
  const sets = session.sets ?? [];
  const { opponents, partners } = sessionPeople(session, hidden);
  const author = users.find((u) => u.id === post.authorId);
  const other = opponents[0];
  const stopped = session.ended?.how === 'stopped';
  const won = stopped ? undefined : session.won;
  const sides = boardSides(session, post.authorId === myId ? 'You' : author?.name ?? 'Player', hidden);
  const rows = [
    { name: sides.you, id: post.authorId, face: author?.name ?? 'Player', won: won === true, known: true },
    { name: sides.them, id: other?.id ?? 'opponent', face: other?.name || other?.handle || '', won: won === false, known: !!other },
  ];
  // Four or five sets need the width the faces take.
  const faces = sets.length < 4;
  const single = !partners.length && opponents.length <= 1;
  return (
    <View style={styles.match}>
      <View style={styles.matchTop}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{weekdayAndDate(item.day)}{stopped ? ', unfinished' : ''}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, styles.matchPlace]} numberOfLines={1}>{duration(Math.round(session.minutes))}{placeWords(item)}</Text>
      </View>
      <View style={styles.matchBody}>
        {item.picture ? (
          <View style={styles.matchPhoto}>
            <TileCover accessibilityIgnoresInvertColors uri={item.picture} style={tileCropLayer(item.post, 1)} contentFit="cover" recyclingKey={post.id} transition={120} />
            <Marks post={post} small />
          </View>
        ) : null}
        <View style={styles.sides}>
          {rows.map((row, side) => (
            <View key={side} style={styles.side}>
              {faces ? row.known
                ? <Avatar uri={users.find((u) => u.id === row.id)?.avatarUrl} name={row.face} seed={row.id} size={28} />
                : <View style={styles.nobody}><Ionicons name="person-outline" size={15} color={colors.textMuted} /></View> : null}
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.sideName, row.won && styles.sideWon]} numberOfLines={1}>{single ? row.name.split(' ')[0] : row.name}</Text>
              {session.ended?.how === 'retired' && session.ended.side === side ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.quiet}>ret.</Text> : null}
              <View style={styles.games}>
                {sets.map((set, n) => {
                  const [mine, theirs] = side ? [set[1], set[0]] : [set[0], set[1]];
                  const took = mine > theirs && !(stopped && n === sets.length - 1);
                  return (
                    <View key={n} style={[styles.game, Math.max(set[0], set[1]) > 9 && styles.gameWide]}>
                      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.gameNumber, took && styles.gameWon]}>{mine}</Text>
                      {set[2] !== undefined && mine < theirs ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.tiebreak}>{set[2]}</Text> : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** The start of a line, the same size on every one: the photo, else the face of who it was with, else a small drawing of what it was. */
function RowPicture({ item, hidden }: { item: ActivityItem; hidden: ID[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const users = useUsers();
  if (item.picture) {
    return (
      <View style={styles.thumb}>
        <TileCover accessibilityIgnoresInvertColors uri={item.picture} style={tileCropLayer(item.post, 1)} contentFit="cover" recyclingKey={item.post.id} transition={120} />
        <Marks post={item.post} small />
      </View>
    );
  }
  const { opponents, partners } = sessionPeople(item.session, hidden);
  const who = [...opponents, ...partners][0];
  const face = who ? users.find((u) => u.id === who.id) : undefined;
  return (
    <View style={[styles.thumb, styles.thumbQuiet]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {who ? <Avatar uri={face?.avatarUrl} name={who.name || who.handle} seed={who.id} size={THUMB} />
        : item.session.workout ? <Ionicons name={workoutIcon(item.session.workout)} size={20} color={colors.brand} />
        : <HitGlyph size={24} color={colors.brand} />}
    </View>
  );
}

function SessionWords({ item }: { item: ActivityItem }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.words}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title} numberOfLines={2}>{item.title}</Text>
      {item.post.removed
        ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, { color: colors.danger }]} numberOfLines={1}>Removed</Text>
        : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{weekdayAndDate(item.day)}</Text>}
    </View>
  );
}

/* ---------------------------------------------------------- the calendar */

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function CalendarMonth({ month, latest, onOpen }: { month: ActivityMonth; /** The newest month opens on its last session. */ latest: boolean; onOpen: Open }) {
  const styles = useThemedStyles(styleDefinitions);
  const byDay = useMemo(() => {
    const map = new Map<string, ActivityItem[]>();
    month.items.forEach((item) => { const list = map.get(item.day); if (list) list.push(item); else map.set(item.day, [item]); });
    return map;
  }, [month]);
  const [asked, setAsked] = useState<string | null>(null);
  // A day whose only session is deleted while it is picked falls back, never to an empty space.
  const picked = asked && byDay.has(asked) ? asked : latest ? month.items[0].day : null;
  const squares = monthDays(month.key);
  const weeks = Array.from({ length: Math.ceil(squares.length / 7) }, (_, w) => Array.from({ length: 7 }, (__, d) => squares[w * 7 + d] ?? null));
  const today = localDay(new Date());
  return (
    <View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((d, i) => <Text key={i} maxFontSizeMultiplier={TextScale.CHROME} style={styles.weekday}>{d}</Text>)}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((day, d) => {
            if (!day) return <View key={d} style={styles.dayGap} />;
            const items = byDay.get(day);
            if (!items) return <View key={d} style={styles.dayRing}><View style={styles.day}><Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayNumber, styles.dayNumberEmpty, day > today && styles.dayAhead]}>{dayNumber(day)}</Text></View></View>;
            const minutes = items.reduce((n, i) => n + i.session.minutes, 0);
            const pictured = items.find((i) => i.picture);
            const on = day === picked;
            return (
              <PickBox key={d} style={[styles.dayRing, on && styles.dayRingOn]}>
                <Press
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${longDay(day)}, ${items.map((i) => i.title).join(', ')}`}
                  onPress={() => setAsked(day)}
                  style={[styles.day, { backgroundColor: withAlpha(colors.brand, minutes >= LONG_DAY ? 0.3 : 0.14) }]}
                >
                  {pictured ? (
                    <>
                      <CropFit crop={pictured.post.crop}><TileCover accessibilityIgnoresInvertColors uri={pictured.picture} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={pictured.post.id} transition={120} /></CropFit>
                      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: DAY_VEIL }]} />
                    </>
                  ) : null}
                  <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayNumber, pictured && { color: colors.onMedia }]}>{dayNumber(day)}</Text>
                  {pictured ? null : <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.dayTime} numberOfLines={1}>{tinyTime(minutes)}</Text>}
                </Press>
              </PickBox>
            );
          })}
        </View>
      ))}
      {picked ? (
        <View style={styles.pickedDay}>
          {byDay.get(picked)!.map((item) => <PickedSession key={item.post.id} item={item} onOpen={onOpen} />)}
        </View>
      ) : null}
    </View>
  );
}

/** "1h05", "43m": a day's time, short enough for a square a seventh of a small phone wide. */
function tinyTime(minutes: number): string {
  const m = Math.round(minutes);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}

function PickedSession({ item, onOpen }: { item: ActivityItem; onOpen: Open }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Press accessibilityRole="link" accessibilityLabel={spokenActivity(item)} onPress={() => onOpen(item.post)} style={styles.picked}>
      {item.picture ? (
        <View style={styles.pickedPhoto}>
          <TileCover accessibilityIgnoresInvertColors uri={item.picture} style={tileCropLayer(item.post, 88 / 108)} contentFit="cover" recyclingKey={item.post.id} transition={120} />
          <Marks post={item.post} small />
        </View>
      ) : null}
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{longDay(item.day)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title} numberOfLines={2}>{item.title}</Text>
        <Duration minutes={item.session.minutes} size={30} textStyle={LIGHT} color={colors.text} unitColor={colors.textMuted} style={styles.pickedTime} />
        {item.post.removed ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, { color: colors.danger }]}>Removed</Text>
          : item.place ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{item.place}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Press>
  );
}

/* ----------------------------------------------------------- photos first */

function PhotoMonth({ month, onOpen }: { month: ActivityMonth; onOpen: Open }) {
  const styles = useThemedStyles(styleDefinitions);
  const rows = useMemo(() => diaryRows(month.items), [month]);
  return (
    <View style={styles.diary}>
      {rows.map((row, i) => {
        if (row.kind === 'pair') {
          return <View key={row.items[0].post.id} style={styles.pair}>{row.items.map((item) => <PhotoTile key={item.post.id} item={item} shape="half" onOpen={onOpen} />)}</View>;
        }
        if (row.kind !== 'line') return <PhotoTile key={row.item.post.id} item={row.item} shape={row.kind} onOpen={onOpen} />;
        return (
          <Press key={row.item.post.id} accessibilityRole="link" accessibilityLabel={spokenActivity(row.item)} onPress={() => onOpen(row.item.post)} style={[styles.line, i > 0 && rows[i - 1].kind === 'line' && styles.rowLine]}>
            <SessionWords item={row.item} />
            <Duration minutes={row.item.session.minutes} size={22} textStyle={REGULAR} color={colors.text} unitColor={colors.textMuted} />
          </Press>
        );
      })}
    </View>
  );
}

function PhotoTile({ item, shape, onOpen }: { item: ActivityItem; shape: 'big' | 'wide' | 'half'; onOpen: Open }) {
  const styles = useThemedStyles(styleDefinitions);
  const picture = { accessibilityIgnoresInvertColors: true, style: StyleSheet.absoluteFill, contentFit: 'cover' as const, recyclingKey: item.post.id, transition: 120 };
  return (
    <Press accessibilityRole="link" accessibilityLabel={spokenActivity(item)} onPress={() => onOpen(item.post)} style={[styles.photo, shape === 'big' ? styles.photoBig : shape === 'wide' ? styles.photoWide : styles.photoHalf]}>
      {/* The whole width needs the full cover; half of it, the small copy the grids use. */}
      <CropFit crop={item.post.crop}>{shape === 'half' ? <TileCover {...picture} uri={item.picture} /> : <ExpoImage {...picture} source={{ uri: item.picture }} />}</CropFit>
      <ShadeGradient pointerEvents="none" colors={FOOT_SHADE} style={styles.photoShade} />
      <View pointerEvents="none" style={styles.photoWords}>
        <Duration minutes={item.session.minutes} size={shape === 'big' ? 52 : 30} textStyle={shape === 'big' ? LIGHT : REGULAR} color={colors.onMedia} unitColor={colors.onMedia} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.title, { color: colors.onMedia }]} numberOfLines={shape === 'half' ? 2 : 1}>{item.title}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, { color: colors.onMedia }]} numberOfLines={1}>{weekdayAndDate(item.day)}</Text>
      </View>
      <Marks post={item.post} />
    </Press>
  );
}

/** While the sessions are on their way: quiet lines where they will be. */
export function ActivityLoading() {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessible accessibilityLabel="Loading" style={styles.loading}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={styles.row}>
          <View style={[styles.ghost, styles.thumb]} />
          <View style={styles.words}><View style={[styles.ghost, styles.ghostTitle]} /><View style={[styles.ghost, styles.ghostLine]} /></View>
        </View>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  nextMonth: { marginTop: spacing.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.md },
  headWords: { flex: 1, minWidth: 0, gap: 1 },
  month: { ...font('500'), fontSize: 24, lineHeight: 29, letterSpacing: -0.6, color: colors.text },
  quiet: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  title: { ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  words: { flex: 1, minWidth: 0, gap: 1 },
  switch: { flexDirection: 'row', padding: 3, borderRadius: corner(19), backgroundColor: colors.surfaceAlt },
  option: { width: OPTION, height: 32, alignItems: 'center', justifyContent: 'center' },
  thumbPill: { position: 'absolute', top: 3, left: 3, width: OPTION, height: 32, borderRadius: corner(16), backgroundColor: colors.bg, boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.1)' },
  // On a dark page a shade lighter than its track, where a shadow would not show.
  thumbPillDark: { backgroundColor: colors.border },
  play: { position: 'absolute', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 68, paddingVertical: 11 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  thumb: { width: THUMB, height: THUMB, borderRadius: corner(12), overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  thumbQuiet: { borderRadius: THUMB / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.brand, 0.07) },

  match: { paddingTop: 14, paddingBottom: 14, gap: spacing.sm },
  matchTop: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  matchPlace: { flexShrink: 1 },
  matchBody: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  matchPhoto: { width: 76, height: 76, borderRadius: corner(14), overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  sides: { flex: 1, minWidth: 0 },
  side: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38 },
  nobody: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  sideName: { flex: 1, minWidth: 0, ...font('400'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.textMuted },
  sideWon: { ...font('500'), color: colors.text },
  games: { flexDirection: 'row', gap: 10 },
  game: { width: 22, alignItems: 'center' },
  gameWide: { width: 30 },
  gameNumber: { ...font('400'), fontWeight: '300', fontSize: 23, lineHeight: 28, letterSpacing: -0.5, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  gameWon: { ...font('500'), color: colors.text },
  // Beside the games, out of the column's way, so every set lines up with the one under it.
  tiebreak: { position: 'absolute', right: -3, top: 0, ...font('500'), fontSize: 10, lineHeight: 13, color: colors.textMuted },

  week: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  weekday: { flex: 1, textAlign: 'center', ...font('400'), fontSize: 12, lineHeight: 16, color: colors.textMuted },
  dayGap: { flex: 1 },
  day: { flex: 1, height: 54, borderRadius: corner(13), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // Every column the same width: minWidth 0, so a longer time never widens its own.
  // The ring is drawn outside the square, in the gap, so picking a day moves nothing.
  dayRing: { flex: 1, minWidth: 0, height: 54, borderRadius: corner(13) },
  dayRingOn: { outlineWidth: 1.5, outlineColor: colors.text, outlineStyle: 'solid', outlineOffset: 1 },
  dayNumber: { ...font('500'), fontSize: 15, lineHeight: 19, color: colors.text, fontVariant: ['tabular-nums'] },
  dayNumberEmpty: { ...font('400'), color: colors.textMuted },
  dayAhead: { opacity: 0.5 },
  dayTime: { ...font('400'), fontSize: 11, lineHeight: 14, letterSpacing: -0.3, color: colors.text },
  pickedDay: { marginTop: spacing.sm, gap: spacing.sm },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: corner(20), backgroundColor: colors.surface },
  pickedPhoto: { width: 88, height: 108, borderRadius: corner(12), overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  pickedTime: { marginTop: 4 },

  diary: { gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
  photo: { overflow: 'hidden', borderRadius: corner(18), backgroundColor: colors.surfaceAlt, justifyContent: 'flex-end' },
  photoBig: { aspectRatio: 1, maxHeight: TALLEST, width: '100%' },
  photoWide: { aspectRatio: 1.6, maxHeight: TALLEST, width: '100%' },
  photoHalf: { flex: 1, aspectRatio: 3 / 4 },
  photoShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '65%' },
  photoWords: { padding: 14, gap: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: 10 },

  loading: { paddingTop: spacing.sm },
  ghost: { backgroundColor: colors.surfaceAlt, borderRadius: corner(6) },
  ghostTitle: { width: '55%', height: 14 },
  ghostLine: { width: '35%', height: 12, marginTop: 6 },
});
