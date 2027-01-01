import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { PickBox } from '@/components/PickEase';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image as ExpoImage } from 'expo-image';

import { CarouselMark } from '@/components/CarouselMark';
import { SwipePressable } from '@/components/SwipePressable';
import { Duration } from '@/components/session/Duration';
import { TileCover } from '@/components/TileCover';
import { ShadeGradient } from '@/components/ui/ShadeGradient';
import type { ID, Post } from '@/data/types';
import { isClipPost } from '@/features/posts/personPosts';
import { TileRemoved } from '@/features/moderation/RemovedNote';
import {
  activityLineOf, activityMonths, dayNumber, diaryRows, longDay, monthDays, shortWeekday, spokenActivity, useActivityView, weekdayAndDate,
  type ActivityItem, type ActivityMonth, type ActivityView,
} from '@/features/profile/activityLayout';
import { GRID_GAP } from '@/features/profile/profilePolish';
import { localDay } from '@/features/practice/stats';
import { colors, font, spacing, typography, withAlpha } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The sections slide sideways under a finger on a phone: a slide that starts on a row is never a tap on it. */
const Press = ({ style, ...rest }: Omit<React.ComponentProps<typeof SwipePressable>, 'style'> & { style?: StyleProp<ViewStyle> }) => (
  <SwipePressable {...rest} style={({ pressed }) => [style, pressed && { opacity: PRESS_DIM }]} />
);

/** A day of an hour or more is a deeper green than a shorter one. */
const LONG_DAY = 60;
/** The shades over a picture, under white words (black on media is the one colour outside the theme). */
const FOOT_SHADE = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)'] as const;
const HEAD_SHADE = ['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)'] as const;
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
  return (
    <View>
      {months.map((month, i) => (
        <View key={month.key} style={i > 0 && styles.nextMonth}>
          <View style={styles.head}>
            <View style={styles.headWords}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.month} accessibilityRole="header" numberOfLines={1}>{month.name}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{month.line}</Text>
            </View>
            {i === 0 ? <ViewSwitch view={view} onPick={setView} /> : null}
          </View>
          {view === 'list' ? <ListMonth month={month} onOpen={onOpen} /> : view === 'calendar' ? <CalendarMonth month={month} latest={i === 0} onOpen={onOpen} /> : <PhotoMonth month={month} onOpen={onOpen} />}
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
  return (
    <View style={styles.switch} accessibilityRole="radiogroup" accessibilityLabel="Layout">
      {VIEWS.map((v) => {
        const on = v.view === view;
        return (
          <Press key={v.view} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={v.label} hitSlop={{ top: 7, bottom: 7 }} onPress={() => onPick(v.view)} style={[styles.option, on && styles.optionOn]}>
            <Ionicons name={v.icon} size={18} color={on ? colors.bg : colors.textMuted} />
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

function ListMonth({ month, onOpen }: { month: ActivityMonth; onOpen: Open }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View>
      {month.items.map((item, i) => {
        // A second session on the same day leaves the date to the first.
        const sameDay = i > 0 && month.items[i - 1].day === item.day;
        return (
          <Press key={item.post.id} accessibilityRole="link" accessibilityLabel={spokenActivity(item)} onPress={() => onOpen(item.post)} style={styles.row}>
            <View style={styles.date}>
              {sameDay ? null : (
                <>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.dateNumber}>{dayNumber(item.day)}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.quiet}>{shortWeekday(item.day)}</Text>
                </>
              )}
            </View>
            <View style={[styles.rowBody, i > 0 && styles.rowLine]}>
              <SessionWords item={item} />
              {item.picture ? (
                <View style={styles.thumb}>
                  <TileCover accessibilityIgnoresInvertColors uri={item.picture} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={item.post.id} transition={120} />
                  <Marks post={item.post} small />
                </View>
              ) : null}
            </View>
          </Press>
        );
      })}
    </View>
  );
}

function SessionWords({ item, date = false }: { item: ActivityItem; /** The date in place of the time and place. */ date?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.words}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title} numberOfLines={2}>{item.title}</Text>
      {item.post.removed
        ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, { color: colors.danger }]} numberOfLines={1}>Removed</Text>
        : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{date ? weekdayAndDate(item.day) : activityLineOf(item)}</Text>}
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
            if (!items) return <View key={d} style={styles.dayRing}><View style={[styles.day, styles.dayEmpty]}><Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.dayNumber, styles.dayNumberEmpty, day > today && styles.dayAhead]}>{dayNumber(day)}</Text></View></View>;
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
                  style={[styles.day, styles.dayFilled, { backgroundColor: withAlpha(colors.brand, minutes >= LONG_DAY ? 0.42 : 0.18) }]}
                >
                  {pictured ? (
                    <>
                      <TileCover accessibilityIgnoresInvertColors uri={pictured.picture} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={pictured.post.id} transition={120} />
                      <ShadeGradient pointerEvents="none" colors={HEAD_SHADE} style={styles.dayShade} />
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
          <TileCover accessibilityIgnoresInvertColors uri={item.picture} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={item.post.id} transition={120} />
          <Marks post={item.post} small />
        </View>
      ) : null}
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet} numberOfLines={1}>{longDay(item.day)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.title} numberOfLines={2}>{item.title}</Text>
        <Duration minutes={item.session.minutes} size={30} color={colors.text} unitColor={colors.textMuted} style={styles.pickedTime} />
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
            <SessionWords item={row.item} date />
            <Duration minutes={row.item.session.minutes} size={22} color={colors.text} unitColor={colors.textMuted} />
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
      {shape === 'half' ? <TileCover {...picture} uri={item.picture} /> : <ExpoImage {...picture} source={{ uri: item.picture }} />}
      <ShadeGradient pointerEvents="none" colors={FOOT_SHADE} style={styles.photoShade} />
      <View pointerEvents="none" style={styles.photoWords}>
        <Duration minutes={item.session.minutes} size={shape === 'big' ? 44 : 28} color={colors.onMedia} unitColor={colors.onMedia} />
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
          <View style={styles.date}><View style={[styles.ghost, styles.ghostDate]} /></View>
          <View style={styles.rowBody}><View style={styles.words}><View style={[styles.ghost, styles.ghostTitle]} /><View style={[styles.ghost, styles.ghostLine]} /></View></View>
        </View>
      ))}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  nextMonth: { marginTop: spacing.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: 10 },
  headWords: { flex: 1, minWidth: 0, gap: 1 },
  month: { ...font('500'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: colors.text },
  quiet: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  title: { ...font('500'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.text },
  words: { flex: 1, minWidth: 0, gap: 1 },
  switch: { flexDirection: 'row', padding: 3, borderRadius: corner(18), backgroundColor: colors.surfaceAlt },
  option: { width: 40, height: 30, borderRadius: corner(15), alignItems: 'center', justifyContent: 'center' },
  optionOn: { backgroundColor: colors.text },
  play: { position: 'absolute', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },

  row: { flexDirection: 'row', minHeight: 74 },
  date: { width: 42, justifyContent: 'center' },
  dateNumber: { ...font('400'), fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.text, fontVariant: ['tabular-nums'] },
  rowBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  thumb: { width: 54, height: 54, borderRadius: corner(10), overflow: 'hidden', backgroundColor: colors.surfaceAlt },

  week: { flexDirection: 'row', gap: 5, marginBottom: 5 },
  weekday: { flex: 1, textAlign: 'center', ...font('400'), fontSize: 12, lineHeight: 16, color: colors.textMuted },
  dayGap: { flex: 1 },
  day: { flex: 1, height: 60, borderRadius: corner(10), overflow: 'hidden', paddingHorizontal: 4, paddingVertical: 4 },
  dayEmpty: { backgroundColor: colors.surface },
  dayFilled: { justifyContent: 'space-between' },
  // Every column the same width: the padding is the square's, inside it, never the column's own.
  // The ring is drawn outside the square, in the gap, so picking a day moves nothing.
  dayRing: { flex: 1, minWidth: 0, height: 60, borderRadius: corner(10) },
  dayRingOn: { outlineWidth: 1.5, outlineColor: colors.text, outlineStyle: 'solid', outlineOffset: 1 },
  dayShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 34 },
  dayNumber: { ...font('500'), fontSize: 13, lineHeight: 17, color: colors.text, fontVariant: ['tabular-nums'] },
  dayNumberEmpty: { ...font('400'), color: colors.textMuted },
  dayAhead: { opacity: 0.5 },
  dayTime: { ...font('400'), fontSize: 11, lineHeight: 14, letterSpacing: -0.3, color: colors.text },
  pickedDay: { marginTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  pickedPhoto: { width: 92, height: 112, borderRadius: corner(12), overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  pickedTime: { marginTop: 4 },

  diary: { gap: GRID_GAP },
  pair: { flexDirection: 'row', gap: GRID_GAP },
  photo: { overflow: 'hidden', backgroundColor: colors.surfaceAlt, justifyContent: 'flex-end' },
  photoBig: { aspectRatio: 1, maxHeight: TALLEST, width: '100%' },
  photoWide: { aspectRatio: 1.6, maxHeight: TALLEST, width: '100%' },
  photoHalf: { flex: 1, aspectRatio: 3 / 4 },
  photoShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '65%' },
  photoWords: { padding: spacing.md, gap: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: 10 },

  loading: { paddingTop: spacing.sm },
  ghost: { backgroundColor: colors.surfaceAlt, borderRadius: corner(6) },
  ghostDate: { width: 24, height: 24 },
  ghostTitle: { width: '55%', height: 14 },
  ghostLine: { width: '35%', height: 12, marginTop: 6 },
});
