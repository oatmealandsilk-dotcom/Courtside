import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { CropFit } from '@/components/CropFit';
import { InkButton } from '@/components/plain/Plain';
import { Duration } from '@/components/session/Duration';
import { TileCover } from '@/components/TileCover';
import type { FeedGroup, GroupHours, ID, Post } from '@/data/types';
import { shownName } from '@/features/people/shownName';
import { openGroupFeed } from '@/features/groups/openGroupFeed';
import { along, byThen, climb, hoursSpoken, lastDay, shortDay, smooth, sum } from '@/features/practiceGroup/hours';
import { pictureOf, useMemories } from '@/features/practiceGroup/useMemories';
import { tileCropLayer } from '@/lib/crop';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

const openMemory = (group: ID, id: ID) => router.push({ pathname: '/group-memory', params: { group, id } });

/**
 * The top of a practice group's page (Dec 27, owner: "Group number is sick but also find a way to include pics and
 * videos like memories"): the hours you have all played, the line they make against the eight weeks before, and the
 * group's own photos and videos on that line where they were posted. Nothing on a database without the number.
 */
export function GroupNumber({ hours, group }: { hours: GroupHours | null | 'off' | undefined; group: FeedGroup }) {
  const { memories, ready } = useMemories(group.id);
  if (!hours || hours === 'off' || hours.groupId !== group.id) return null;
  return (
    <>
      <TheNumber hours={hours} memories={memories} groupId={group.id} />
      {hours.on ? null : <AddYours group={group} />}
      <Memories memories={memories} ready={ready} group={group} />
    </>
  );
}

const PEOPLE = ['', '', 'the two of you', 'the three of you', 'the four of you'];

function TheNumber({ hours, memories, groupId }: { hours: GroupHours; memories: Post[]; groupId: ID }) {
  const styles = useThemedStyles(styleDefinitions);
  const total = sum(hours.weeks);
  // (Only someone else's hours in it so far, or someone you are blocked with: no number, one line or the question under it, the same words whichever it is.)
  const since = shortDay(hours.start);
  // Nobody has said yes yet, or nothing has been played: no zero to look at, just what it will be.
  if (!hours.shown) return hours.on ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>Your group’s hours show up here once more of you have played.</Text> : null;
  if (!total && !hours.before) {
    if (!hours.on) return null;
    return (
      <View style={styles.block}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Your group’s hours start here</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>
          {hours.countsFrom > hours.start && hours.countsFrom > shortKey(new Date()) ? 'Yours start adding up on Monday.' : 'Log your next session and the number starts.'}
        </Text>
      </View>
    );
  }
  const who = hours.people > 1 ? `between ${hours.on && PEOPLE[hours.people] ? PEOPLE[hours.people] : `${hours.people} people`}` : 'so far';
  const past = hours.weeks.slice(0, -1);
  const before = hours.before ? sum(hours.before) : 0;
  const stats = [
    { name: 'This week', n: hours.weeks[hours.weeks.length - 1] ?? 0 },
    ...(past.length > 1 ? [{ name: 'Average week', n: sum(past) / past.length }] : []),
    ...(before ? [{ name: 'Last time', n: before }] : []),
  ];
  return (
    <View>
      <View accessible accessibilityLabel={`${hoursSpoken(total)} on court ${who} since ${since}`}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.eyebrow}>On court {who}</Text>
        {/* The same number a session from WHOOP opens with (SessionSheet; owner, Dec 29: "more like the whoop one"). */}
        <Duration minutes={total} size={68} color={colors.text} unitColor={colors.textMuted} play delay={120} duration={900} seated />
      </View>
      {stats.length > 1 ? (
        <View style={styles.stats}>
          {stats.map((x) => (
            <View key={x.name} style={styles.stat} accessible accessibilityLabel={`${x.name}, ${hoursSpoken(Math.round(x.n))}`}>
              <Text maxFontSizeMultiplier={1.2} style={styles.statName}>{x.name}</Text>
              <Duration minutes={x.n} size={26} color={colors.text} unitColor={colors.textMuted} seated />
            </View>
          ))}
        </View>
      ) : null}
      <TheLine hours={hours} memories={memories} groupId={groupId} />
    </View>
  );
}

const shortKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PLOT = 176;
/** Room over the line for a picture standing on it, and for the words over the last one. */
const ABOVE = 58;
const PIN = 40;
const STEM = 12;

function TheLine({ hours, memories, groupId }: { hours: GroupHours; memories: Post[]; groupId: ID }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users } = useApp();
  const [width, setWidth] = useState(0);
  const now = Math.min(1, along(hours, Date.now()));
  const drawn = useMemo(() => {
    if (!width) return null;
    const mine = climb(hours.weeks, now);
    const theirs = hours.before ? climb(hours.before) : null;
    const top = Math.max(sum(hours.weeks), hours.before ? sum(hours.before) : 0, 60);
    const y = (v: number) => ABOVE + PLOT - (v / top) * PLOT;
    const path = (pts: [number, number][]) => {
      const f = smooth(pts);
      const end = pts[pts.length - 1][0];
      return Array.from({ length: 81 }, (_, i) => { const x = (end * i) / 80; return `${i ? 'L' : 'M'}${(x * width).toFixed(1)} ${y(f(x)).toFixed(1)}`; }).join('');
    };
    const at = smooth(mine);
    // The newest that fit side by side, each where it was posted on the line.
    const pins: { post: Post; x: number; y: number }[] = [];
    for (const post of memories) {
      const x = along(hours, Date.parse(post.createdAt));
      if (x < 0 || x > now) continue;
      const px = Math.min(width - PIN / 2, Math.max(PIN / 2, x * width));
      if (pins.length < 5 && pins.every((p) => Math.abs(p.x - px) >= PIN + 6)) pins.push({ post, x: px, y: y(at(Math.min(now, px / width))) });
    }
    const last = mine[mine.length - 1];
    return { mine: path(mine), theirs: theirs ? path(theirs) : null, dot: { x: last[0] * width, y: y(last[1]) }, was: theirs ? y(theirs[theirs.length - 1][1]) : 0, pins };
  }, [hours, memories, width, now]);
  const was = hours.before ? sum(hours.before) : 0;
  return (
    <View style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.plot}>
        {drawn ? (
          <>
            <Svg width={width} height={ABOVE + PLOT + 6} accessible={false}>
              <Line x1={0} x2={width} y1={ABOVE + PLOT} y2={ABOVE + PLOT} stroke={colors.border} strokeWidth={1} />
              {drawn.theirs ? <Path d={drawn.theirs} stroke={colors.borderStrong} strokeWidth={1.5} fill="none" strokeLinejoin="round" /> : null}
              <Path d={drawn.mine} stroke={colors.brand} strokeWidth={2.25} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              <Circle cx={Math.min(width - 5, Math.max(5, drawn.dot.x))} cy={drawn.dot.y} r={4.5} fill={colors.brand} />
            </Svg>
            {drawn.pins.map(({ post, x, y }) => {
              const who = users.find((u) => u.id === post.authorId);
              return (
                <Pressable
                  key={post.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${post.videoUrl ? 'Video' : 'Photo'} by ${who ? shownName(who) : 'a member'}, ${shortDay(new Date(post.createdAt))}`}
                  onPress={() => openMemory(groupId, post.id)}
                  style={({ pressed }) => [styles.pin, { left: x - PIN / 2, top: y - STEM - PIN - 2 }, pressed && styles.dim]}
                >
                  <View style={styles.pinRound}><TileCover uri={pictureOf(post)} contentFit="cover" style={tileCropLayer(post, 1)} /></View>
                  <View style={styles.stem} />
                </Pressable>
              );
            })}
          </>
        ) : null}
      </View>
      <View style={styles.ends} accessible accessibilityLabel={`${shortDay(hours.start)} to ${shortDay(lastDay(hours))}${was ? `. The eight weeks before came to ${hoursSpoken(was)}` : ''}`}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{shortDay(hours.start)}</Text>
        {was ? <View style={styles.key}><View style={styles.keyLine} /><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>Last time</Text></View> : null}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{shortDay(lastDay(hours))}</Text>
      </View>
    </View>
  );
}

/** Your own hours are never in it until you say so, once per practice group. */
function AddYours({ group }: { group: FeedGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [saving, setSaving] = useState(false);
  const add = async () => {
    setSaving(true);
    try { await actions.setGroupHours(group.id, { on: true }); } catch (e) {
      showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
    }
    setSaving(false);
  };
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Add your hours to the group’s number?</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>
        {group.name} sees one total for each week. People in it may be able to work out how long you played. This includes the weeks since you joined its streak, and you can take your hours out any time.
      </Text>
      <View style={styles.start}><InkButton label="Add my hours" onPress={() => { void add(); }} loading={saving} disabled={saving} /></View>
    </View>
  );
}

/** The newest three, the first one large; the rest are in the group's feed. */
function Memories({ memories, ready, group }: { memories: Post[]; ready: boolean; group: FeedGroup }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users } = useApp();
  if (!memories.length) {
    if (!ready) return null;
    return (
      <View style={styles.sectionRow}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, styles.fill]}>Photos and videos your group posts show up here.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Add a photo to ${group.name}`} hitSlop={12} onPress={() => router.push({ pathname: '/compose', params: { group: group.id } })} style={({ pressed }) => pressed && styles.dim}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Add one</Text>
        </Pressable>
      </View>
    );
  }
  const tile = (post: Post, style: object) => {
    const who = users.find((u) => u.id === post.authorId);
    return (
      <Pressable
        key={post.id}
        accessibilityRole="button"
        accessibilityLabel={`Open ${who ? shownName(who) : 'a member'}’s ${post.videoUrl ? 'video' : 'photo'}, ${shortDay(new Date(post.createdAt))}`}
        onPress={() => openMemory(group.id, post.id)}
        style={({ pressed }) => [styles.tile, style, pressed && styles.dim]}
      >
        <CropFit crop={post.crop}><TileCover uri={pictureOf(post)} contentFit="cover" style={StyleSheet.absoluteFill} /></CropFit>
        {post.videoUrl ? <View style={styles.play}><Ionicons name="play" size={13} color="#FFFFFF" /></View> : null}
      </Pressable>
    );
  };
  const [first, ...rest] = memories.slice(0, 3);
  return (
    <View style={styles.block}>
      <View style={styles.sectionRow}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.section}>Memories</Text>
        {memories.length > 3 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`See all of ${group.name}’s posts`} hitSlop={12} onPress={() => openGroupFeed(group.id, { onTop: true })} style={({ pressed }) => pressed && styles.dim}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quiet}>See all</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.grid}>
        {tile(first, styles.large)}
        {rest.length ? <View style={styles.column}>{rest.map((p) => tile(p, styles.fill))}</View> : null}
      </View>
    </View>
  );
}

/** "On court by the end of week 3", for a memory's own page. */
export const thenWords = (h: GroupHours, iso: string) => {
  const then = byThen(h, iso);
  return then && then.minutes ? { minutes: then.minutes, words: then.now ? 'On court so far' : `On court by the end of week ${then.week}` } : null;
};

const styleDefinitions = StyleSheet.create({
  block: { gap: spacing.md },
  title: { ...typography.display, fontSize: 26, lineHeight: 31, color: colors.text },
  // As the session sheet's: what it is, the number, then its numbers in a row with their names over them.
  eyebrow: { ...font('600'), fontSize: 15, lineHeight: 20, color: colors.textMuted, marginBottom: spacing.xs },
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: spacing.md, marginTop: spacing.lg },
  stat: { gap: 4 },
  statName: { ...font('500'), fontSize: 13, lineHeight: 16, color: colors.textMuted },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyLine: { width: 14, height: 1.5, backgroundColor: colors.borderStrong },
  chart: { marginTop: spacing.sm },
  plot: { height: ABOVE + PLOT + 6 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, marginTop: 6 },
  small: { ...typography.small, color: colors.textMuted },
  pin: { position: 'absolute', width: PIN, height: PIN + STEM, alignItems: 'center' },
  pinRound: { width: PIN, height: PIN, borderRadius: PIN / 2, overflow: 'hidden', borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.surfaceAlt },
  stem: { width: 1, height: STEM, backgroundColor: colors.brand },
  section: { ...typography.bodyStrong, color: colors.text },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  quiet: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  start: { alignItems: 'flex-start' },
  fill: { flex: 1 },
  grid: { flexDirection: 'row', gap: 3, height: 280, borderRadius: 14, overflow: 'hidden' },
  large: { flex: 2 },
  column: { flex: 1, gap: 3 },
  tile: { overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  play: { position: 'absolute', right: 8, bottom: 8, width: 26, height: 26, borderRadius: 13, paddingLeft: 2, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: PRESS_DIM },
});
