import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { Post, SessionDetail } from '@/data/types';
import { TileCover } from '@/components/TileCover';
import { Duration } from '@/components/session/Duration';
import { inlineStats } from '@/features/activity/feedLooks/ActivitiesList';
import { postWords } from '@/features/activity/postTitle';
import { dayWords, resultWord, scoreLine, whatWord } from '@/features/activity/format';
import { localDay } from '@/features/practice/stats';
import { duration } from '@/lib/format';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography, withAlpha } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { PRESS_DIM } from '@/theme/press';
import type { ProfileActivityLook } from './activityLook';

/**
 * The Activity section's other looks (features/profile/activityLook): everything but today's grid, which stays in
 * Profile itself ('courts' only swaps its grey session tile for CourtTile below). Each session opens as a grid tile
 * does (`onOpen`).
 */

/** A session's photo or clip cover, when it has one. */
export const photoOf = (p: Post): string | undefined => p.thumbnailUrl ?? p.imageUrl;
export const hasPhoto = (p: Post) => !!photoOf(p) || !!p.imageUrls?.length || !!p.videoUrl || p.kind === 'clip';
const titleOf = (p: Post, s: SessionDetail) => postWords(p).title ?? whatWord(s);
const dayOf = (p: Post, s: SessionDetail) => s.day ?? localDay(p.createdAt);
const glyphOf = (s: SessionDetail): 'barbell-outline' | 'tennisball-outline' => (s.kind === 'fitness' ? 'barbell-outline' : 'tennisball-outline');
const spoken = (p: Post, s: SessionDetail) => `Open ${titleOf(p, s)}, ${dayWords(dayOf(p, s))}. ${inlineStats(s).map((x) => x.text).join('')}`;

/** The Monday a day's week starts on. */
function weekOf(day: string): string {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDay(d);
}
/** "This week", "Last week", or "Nov 30 – Dec 6". */
function weekName(start: string, now = new Date()): string {
  const thisWeek = weekOf(localDay(now));
  if (start === thisWeek) return 'This week';
  const last = new Date(`${thisWeek}T12:00:00`);
  last.setDate(last.getDate() - 7);
  if (start === localDay(last)) return 'Last week';
  const a = new Date(`${start}T12:00:00`);
  const b = new Date(a);
  b.setDate(b.getDate() + 6);
  const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' });
  return a.getMonth() === b.getMonth() ? `${month(a)} ${a.getDate()} – ${b.getDate()}` : `${month(a)} ${a.getDate()} – ${month(b)} ${b.getDate()}`;
}
/** "Mon 14": the weekday and the date, for a line inside its week. */
const weekDay = (day: string) => {
  const d = new Date(`${day}T12:00:00`);
  return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${d.getDate()}`;
};
/** "Dec 14", or Today / Yesterday. */
const shortWhen = (day: string) => {
  const words = dayWords(day);
  if (words === 'Today' || words === 'Yesterday') return words;
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

type Props = { look: Exclude<ProfileActivityLook, 'today' | 'courts'>; items: Post[]; width: number; onOpen: (p: Post) => void };

export function ActivityLayout({ look, items, width, onOpen }: Props) {
  const styles = useThemedStyles(styleDefinitions);
  const sessions = items.filter((p) => !!p.session);
  if (look === 'list') {
    return <View style={styles.list}>{sessions.map((p, i) => <SessionRow key={p.id} post={p} first={i === 0} onOpen={onOpen} />)}</View>;
  }
  if (look === 'split') {
    // The photos and clips are the grid above (Profile draws it); here, every session without one.
    const rest = sessions.filter((p) => !hasPhoto(p));
    if (!rest.length) return null;
    return <View style={styles.split}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headTitle}>Without a photo</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headLine}>{rest.length} sessions</Text>
      </View>
      {rest.map((p, i) => <LogLine key={p.id} post={p} first={i === 0} when={shortWhen(dayOf(p, p.session!))} onOpen={onOpen} />)}
    </View>;
  }
  if (look === 'weeks') {
    const weeks: { start: string; list: Post[] }[] = [];
    for (const p of sessions) {
      const start = weekOf(dayOf(p, p.session!));
      const last = weeks[weeks.length - 1];
      if (last && last.start === start) last.list.push(p);
      else weeks.push({ start, list: [p] });
    }
    return <View>
      {weeks.map(({ start, list }, w) => {
        const onCourt = list.filter((p) => p.session!.kind !== 'fitness').reduce((sum, p) => sum + p.session!.minutes, 0);
        return <View key={start} style={[styles.week, w === 0 && styles.weekFirst]}>
          <View style={styles.weekHead}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.weekName}>{weekName(start)}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.weekTotal}>{onCourt ? `${duration(onCourt)} on court` : ''}{onCourt ? ' · ' : ''}{list.length} {list.length === 1 ? 'session' : 'sessions'}</Text>
          </View>
          {list.map((p, i) => <LogLine key={p.id} post={p} first={i === 0} when={weekDay(dayOf(p, p.session!))} thumb onOpen={onOpen} />)}
        </View>;
      })}
    </View>;
  }
  // 'pairs': two across, each a picture with its title and day under it.
  const cardW = Math.floor((width - spacing.lg * 2 - PAIR_GAP) / 2);
  return <View style={styles.pairs}>
    {sessions.map((p) => <PairCard key={p.id} post={p} width={cardW} onOpen={onOpen} />)}
  </View>;
}

/** 'pairs': the photo (or, with none, how long it was, big, on a dim green with the sport's mark), then the title and the day. */
function PairCard({ post, width, onOpen }: { post: Post; width: number; onOpen: (p: Post) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const s = post.session!;
  const photo = photoOf(post);
  const score = scoreLine(s);
  // Under a photo: how long. Under the time drawn big: what else it had (the result and score, the heart rate, or the calories).
  const more = photo ? duration(s.minutes) : s.kind === 'match' ? [resultWord(s), score].filter(Boolean).join(' ') : s.avgHr ? `${s.avgHr} bpm` : s.kcal ? `${s.kcal} Cal` : '';
  return <Pressable accessibilityRole="link" accessibilityLabel={spoken(post, s)} onPress={() => onOpen(post)} style={({ pressed }) => [{ width }, pressed && styles.pressed]}>
    <View style={[styles.pairPic, { height: Math.round(width * 0.8) }]}>
      {photo
        ? <TileCover accessibilityIgnoresInvertColors uri={photo} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={post.id} transition={120} />
        : <View style={[StyleSheet.absoluteFill, styles.pairBlank]}>
          <Ionicons name={glyphOf(s)} size={18} color={colors.brand} />
          <Duration minutes={s.minutes} size={32} color={colors.text} unitColor={colors.textMuted} maxGrow={1} />
        </View>}
    </View>
    <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.pairTitle}>{titleOf(post, s)}</Text>
    <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.pairMeta}>{[shortWhen(dayOf(post, s)), more].filter(Boolean).join(' · ')}</Text>
  </Pressable>;
}

/** 'list': the photo small at the row's start (or the sport's mark on a dim green tile), the title, then the day and its numbers. */
function SessionRow({ post, first, onOpen }: { post: Post; first: boolean; onOpen: (p: Post) => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const s = post.session!;
  const photo = photoOf(post);
  return <Pressable accessibilityRole="link" accessibilityLabel={spoken(post, s)} onPress={() => onOpen(post)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    {photo
      ? <TileCover accessibilityIgnoresInvertColors uri={photo} style={styles.thumb} contentFit="cover" recyclingKey={post.id} transition={120} />
      : <View style={[styles.thumb, styles.thumbBlank]}><Ionicons name={glyphOf(s)} size={22} color={colors.brand} /></View>}
    <View style={[styles.rowWords, !first && styles.rowLine]}>
      <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.rowTitle}>{titleOf(post, s)}</Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.rowMeta}>
        {dayWords(dayOf(post, s))}{'  ·  '}
        {inlineStats(s).map((x, i) => <Text key={i} style={x.figure ? styles.figure : null}>{x.text}</Text>)}
      </Text>
    </View>
  </Pressable>;
}

/** 'split' and 'weeks': one line, the day, the title, (a small photo,) then the time or the score, in columns. */
function LogLine({ post, first, when, thumb = false, onOpen }: { post: Post; first: boolean; when: string; thumb?: boolean; onOpen: (p: Post) => void }) {
  // In a week the day is short ("Thu 17"); listed on its own it can be "Yesterday".
  const styles = useThemedStyles(styleDefinitions);
  const s = post.session!;
  const photo = thumb ? photoOf(post) : undefined;
  const result = s.kind === 'match' ? resultWord(s) : null;
  return <Pressable accessibilityRole="link" accessibilityLabel={spoken(post, s)} onPress={() => onOpen(post)} style={({ pressed }) => [styles.line, !first && styles.lineRule, pressed && styles.pressed]}>
    <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.lineWhen, thumb && styles.lineWhenShort]}>{when}</Text>
    <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.lineTitle}>{titleOf(post, s)}{result ? <Text style={styles.lineResult}>{`  ${result}`}</Text> : null}</Text>
    {/* Only a line with a photo has one: without, its title runs on to the time (the times still line up, on the right). */}
    {photo ? <TileCover accessibilityIgnoresInvertColors uri={photo} style={styles.lineThumb} contentFit="cover" recyclingKey={post.id} transition={120} /> : null}
    <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.lineTime}>{duration(s.minutes)}</Text>
  </Pressable>;
}

/**
 * 'courts': a session with no photo in the grid, in the court's own colour: what it was with the sport's mark at the
 * top, how long, big, at the foot, and between them a small court seen from above, side on, its lines faint (a workout
 * has none), never under the words. Words and lines in the ink that reads on that colour on every court (brandInk: the
 * court is the brand's green, or its city's colour).
 */
export function CourtTile({ session, width }: { session: SessionDetail; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const k = width / 120;
  const ink = colors.brandInk;
  const line = withAlpha(ink, 0.32);
  const result = resultWord(session);
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.court, padding: 10 * k, justifyContent: 'space-between' }]}>
    {/* The court, side on: the doubles outline, the singles lines, the net down the middle, the service boxes either side. */}
    {session.kind !== 'fitness' ? <View style={[styles.courtLines, { left: 10 * k, right: 10 * k, top: 40 * k, height: (width - 20 * k) / 2.1, borderColor: line }]}>
      <View style={[styles.courtSingles, { borderColor: line }]} />
      <View style={[styles.courtNet, { backgroundColor: line }]} />
      <View style={[styles.courtService, { left: '24%', borderColor: line }]} />
      <View style={[styles.courtService, { right: '24%', borderColor: line }]} />
      <View style={[styles.courtCentre, { backgroundColor: line }]} />
    </View> : null}
    <View style={styles.courtTop}>
      <Ionicons name={glyphOf(session)} size={13 * k} color={ink} />
      <Text numberOfLines={2} maxFontSizeMultiplier={1} style={[styles.courtWord, { fontSize: 11.5 * k, lineHeight: 14 * k, color: ink }]}>{[whatWord(session), result].filter(Boolean).join(' · ')}</Text>
    </View>
    <Duration minutes={session.minutes} size={28 * k} color={ink} unitColor={withAlpha(ink, 0.75)} maxGrow={1} />
  </View>;
}

const THUMB = 52;
const PAIR_GAP = spacing.md;

const styleDefinitions = StyleSheet.create({
  pressed: { opacity: PRESS_DIM },
  // 'list'
  list: { paddingTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  thumbBlank: { backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  rowWords: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', paddingVertical: 14, gap: 2 },
  // The hairline starts at the words, as every row on a hairline does (DESIGN.md).
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowTitle: { ...font('500'), fontSize: 15, lineHeight: 20, color: colors.text },
  rowMeta: { ...typography.small, lineHeight: 18, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  figure: { color: colors.text },
  // 'split' and 'weeks': one line each
  split: { marginTop: spacing.xl },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: spacing.sm },
  headTitle: { ...typography.heading, color: colors.text },
  headLine: { ...typography.small, color: colors.textMuted },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 10, gap: spacing.md },
  lineRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lineWhen: { ...typography.small, width: 70, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  lineWhenShort: { width: 50 },
  lineTitle: { ...typography.body, flex: 1, minWidth: 0, color: colors.text },
  lineResult: { ...typography.small, color: colors.textMuted },
  lineThumb: { width: 32, height: 32, borderRadius: 6, overflow: 'hidden' },
  lineTime: { ...font('500'), fontSize: 15, minWidth: 58, textAlign: 'right', color: colors.text, fontVariant: ['tabular-nums'] },
  week: { marginTop: spacing.xl },
  weekFirst: { marginTop: spacing.lg },
  weekHead: { paddingBottom: spacing.sm, gap: spacing.xs },
  weekName: { ...typography.heading, color: colors.text },
  weekTotal: { ...typography.small, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  // 'pairs'
  pairs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: PAIR_GAP, rowGap: spacing.lg, paddingTop: spacing.md },
  pairPic: { borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  pairBlank: { backgroundColor: colors.brandDim, padding: spacing.md, justifyContent: 'space-between' },
  pairTitle: { ...font('500'), fontSize: 15, lineHeight: 20, color: colors.text, marginTop: spacing.sm },
  pairMeta: { ...typography.small, lineHeight: 18, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  // 'courts'
  courtLines: { position: 'absolute', borderWidth: 1.5 },
  courtSingles: { position: 'absolute', left: 0, right: 0, top: '13%', bottom: '13%', borderTopWidth: 1.5, borderBottomWidth: 1.5 },
  courtNet: { position: 'absolute', top: -3, bottom: -3, left: '50%', width: 1.5, marginLeft: -0.75 },
  courtService: { position: 'absolute', top: '13%', bottom: '13%', width: 0, borderLeftWidth: 1.5 },
  courtCentre: { position: 'absolute', top: '50%', left: '24%', right: '24%', height: 1.5, marginTop: -0.75 },
  courtTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  courtWord: { ...font('600'), flexShrink: 1 },
});
