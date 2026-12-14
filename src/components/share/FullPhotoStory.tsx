import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { BrandMark } from '@/components/BrandMark';
import type { ID } from '@/data/types';
import { onCourtWord, resultWord, scoreLine, sourceLabel } from '@/features/activity/format';
import { postShare } from '@/features/activity/healthShare';
import { scoreScale } from '@/features/activity/score';
import { sessionPeople } from '@/features/activity/sessionTags';
import { formatDistance } from '@/features/activity/workouts';
import { postZones, ZONE_NAMES, zoneColors } from '@/features/activity/zones';
import type { SessionStory } from '@/features/share/sessionStory';
import { duration } from '@/lib/format';
import { colors, font, withAlpha, wordmarkFont } from '@/theme';

/*
 * "Story" (Dec 14, owner, of the New post picture C: "I really like the
 * concept of c, maybe make that an option of display for when we share to
 * like Instagram"). Behind storyFullLook.ts.
 *
 * The player's photo fills the whole story. Low on it, straight on the photo
 * with no card: the post's title, who it was with, a match's score, then one
 * line of numbers (time, average, max, calories), the five heart rate zones
 * as one bar with each zone's minutes under its part, and a last small line
 * with the CourtSide mark and where the numbers came from.
 *
 * How it differs from Photo: Photo is the session's small stamp in the
 * photo's corner, in a court's colours if you like; this has no stamp and no
 * colours, the words run the photo's full width, and it carries the post's
 * own title and the zones, which Photo never shows.
 *
 * Only what the post shares is drawn (the post carries nothing else, see
 * sessionStory.ts): no heart rate shared, no average, max or zones; nothing
 * shared, the time alone ("1h 24m on court"). With no photo yet it is a court
 * from above, so there is still a whole picture behind "Choose a photo".
 *
 * Everything keeps clear of what Instagram lays over a story (about the top
 * 13% and the foot 17%). Sizes are in units of a 360-wide story (`u`), and
 * the shading is a plain gradient, which every picture-maker keeps.
 */

/** The shade under the words: a deep blue-black, the New post picture's own. */
const shade = (a: number) => `rgba(6, 22, 30, ${a})`;
/** How far the shade reaches above the title, and the room kept under the last line. */
const RISE = 92;
const FOOT = 104;
const SIDE = 20;
const ROW = 360 - SIDE * 2;

/** The least a zone's part can be, so its name and minutes fit under it (easiest first), and the gap between two. */
const ZONE_LEAST = [31, 31, 59, 30, 31];
const ZONE_GAP = 3;

/**
 * How wide each zone's part is: in step with its minutes, except that a zone
 * too short for its own name under it gets just the room for the name, taken
 * evenly from the longer ones.
 */
function zoneWidths(zones: number[]): number[] {
  const room = ROW - ZONE_GAP * 4;
  const held = zones.map(() => false);
  for (;;) {
    const left = room - ZONE_LEAST.reduce((sum, w, i) => sum + (held[i] ? w : 0), 0);
    const minutes = zones.reduce((sum, m, i) => sum + (held[i] ? 0 : m), 0);
    const widths = zones.map((m, i) => (held[i] ? ZONE_LEAST[i] : minutes ? (m / minutes) * left : 0));
    const short = widths.findIndex((w, i) => !held[i] && w < ZONE_LEAST[i]);
    if (short < 0) return widths;
    held[short] = true;
  }
}

/** "1,197": a thousands comma, the same on every phone. */
const grouped = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** How far above the title the stand-in court's baseline sits. */
const BASELINE = 16;

/**
 * The court from above that stands in until there is a photo, in a real
 * court's proportions. It fills what the words leave, measured from its
 * baseline up, so its lines never run through the title, however many lines
 * the words take.
 */
function CourtAbove({ u }: { u: number }) {
  const line = { position: 'absolute' as const, backgroundColor: withAlpha(colors.onMedia, 0.5) };
  const w = Math.max(1, 2 * u);
  const foot = 8; // One foot of court, so half of it (39 feet) is 312 of the story's 640.
  const [left, right] = [180 - 18 * foot, 180 + 18 * foot];
  const inner = 4.5 * foot;
  return (
    <View style={{ flex: 1, marginBottom: (BASELINE - RISE) * u, overflow: 'hidden' }}>
      {[left, left + inner, right - inner, right].map((x) => <View key={x} style={[line, { left: x * u - w / 2, top: 0, bottom: 0, width: w }]} />)}
      <View style={[line, { left: left * u - w / 2, bottom: 0, width: (right - left) * u + w, height: w * 1.6 }]} />
      <View style={[line, { left: (left + inner) * u, bottom: 18 * foot * u, width: (right - left - inner * 2) * u, height: w }]} />
      <View style={[line, { left: 180 * u - w / 2, bottom: 18 * foot * u, width: w, height: 42 * foot * u }]} />
      {/* The net, a little wider than the court. */}
      <View style={[line, { left: (left - 12) * u, bottom: 39 * foot * u, width: (right - left + 24) * u, height: w * 1.6, backgroundColor: colors.onMedia }]} />
    </View>
  );
}

export function FullPhotoStory({ story, width, photo, hidden = [], onPhotoLoad }: {
  story: SessionStory;
  width: number;
  photo?: string;
  hidden?: ID[];
  onPhotoLoad?: (ok: boolean) => void;
}) {
  const u = width / 360;
  const height = Math.round((width * 16) / 9);
  // One source object per photo: a new one each draw makes a browser load it again.
  const source = useMemo(() => (photo ? { uri: photo } : undefined), [photo]);
  const s = story.session;
  const shared = postShare(s);
  const zones = shared.includes('zones') ? postZones(s) : null;
  const score = scoreLine(s);
  const result = resultWord(s);
  const { opponents, partners } = sessionPeople(s, hidden);
  const lead = [...opponents, ...partners][0];
  const others = opponents.length + partners.length - 1;
  const far = s.workout ? formatDistance(s.distanceM) : null;

  // One line, so four at the most: a run's distance takes the average's place.
  const numbers: { value: string; unit: string }[] = [
    far ? { value: far.split(' ')[0], unit: far.split(' ').slice(1).join(' ') } : null,
    s.avgHr && !(far && s.maxHr) ? { value: `${s.avgHr}`, unit: 'avg' } : null,
    s.maxHr ? { value: `${s.maxHr}`, unit: 'max' } : null,
    s.kcal ? { value: grouped(s.kcal), unit: 'cal' } : null,
  ].filter((x): x is { value: string; unit: string } => !!x);
  const full = numbers.length >= 3;

  // A soft lift under the words, for a photo that is bright right where they start.
  const lift: TextStyle = { color: colors.onMedia, textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 0.6 * u }, textShadowRadius: 5 * u };
  const big: TextStyle = { ...font('600'), fontSize: 21 * u, lineHeight: 27 * u, letterSpacing: -0.45 * u, ...lift };
  const small: TextStyle = { ...font('500'), fontSize: 13.5 * u, lineHeight: 18 * u, ...lift };
  const tiny: TextStyle = { ...font('500'), fontSize: 12 * u, lineHeight: 15.5 * u, ...lift };
  const scoreWords = [result, score].filter(Boolean).join('  ');
  // About how tall the words and their shade come out (with a one-line title), so the shade is as deep at the title
  // whether there is little or much under it.
  const tall = RISE + 30 + (lead ? 19 : 0) + (scoreWords ? 31 : 0) + 36 + (zones ? 55 : 0) + 31 + FOOT;
  const scoreK = score ? scoreScale(score, 18) : 1;

  return (
    <View collapsable={false} style={{ width, height, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: colors.court }}>
      {source ? (
        <Image source={source} resizeMode="cover" style={{ position: 'absolute', left: -u, right: -u, top: -u, bottom: -u }} onLoad={() => onPhotoLoad?.(true)} onError={() => onPhotoLoad?.(false)} />
      ) : <CourtAbove u={u} />}

      <View style={{ paddingHorizontal: SIDE * u, paddingTop: RISE * u, paddingBottom: FOOT * u }}>
        {/* From nothing above the title to half by its first line, then a steady shade behind the numbers. A hair
            bigger than its window: a browser's picture-maker draws a gradient's last row again along its first,
            a thin line across the photo. */}
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          <LinearGradient colors={[shade(0), shade(0.18), shade(0.5), shade(0.66), shade(0.7), shade(0.6)]} locations={[0, (RISE * 0.45) / tall, (RISE + 2) / tall, (RISE + 46) / tall, (tall - FOOT) / tall, 1]} style={{ position: 'absolute', left: -2 * u, right: -2 * u, top: -2 * u, bottom: -2 * u }} />
        </View>

        <Text allowFontScaling={false} numberOfLines={2} style={[lift, font('600'), { fontSize: 25 * u, lineHeight: 30 * u, letterSpacing: -0.55 * u }]}>{story.title}</Text>
        {lead ? (
          <Text allowFontScaling={false} numberOfLines={1} style={[small, { marginTop: 1 * u }]}>{opponents.length ? 'vs' : 'with'} {lead.name}{others > 0 ? ` +${others}` : ''}</Text>
        ) : null}
        {scoreWords ? (
          <Text allowFontScaling={false} numberOfLines={2} style={[big, { marginTop: 8 * u, fontSize: 21 * u * scoreK, lineHeight: 27 * u * scoreK }]}>{scoreWords}</Text>
        ) : null}

        {/* The time first, then what the post shares, spread over the whole line once there is enough to fill it. */}
        <View style={[styles.row, { marginTop: (scoreWords ? 5 : 9) * u, justifyContent: full ? 'space-between' : 'flex-start', gap: full ? 0 : 26 * u }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={big}>{duration(s.minutes)}{numbers.length ? null : <Text style={small}> {onCourtWord(s)}</Text>}</Text>
          {numbers.map((n) => (
            <Text key={n.unit} allowFontScaling={false} numberOfLines={1} style={big}>{n.value}<Text style={[small, { letterSpacing: 0 }]}> {n.unit}</Text></Text>
          ))}
        </View>

        {zones ? <Zones zones={zones} u={u} tiny={tiny} /> : null}

        <View style={[styles.foot, { marginTop: (zones ? 15 : 12) * u, gap: 5 * u }]}>
          <BrandMark size={17 * u} color={colors.onMedia} weight={1.7} />
          <Text allowFontScaling={false} style={[lift, wordmarkFont('700'), { fontSize: 15 * u, lineHeight: 19 * u, letterSpacing: -0.35 * u }]}>CourtSide</Text>
          <View style={styles.grow} />
          {s.activityId && s.source ? <Text allowFontScaling={false} numberOfLines={1} style={tiny}>{sourceLabel(s.source)}</Text> : null}
        </View>
      </View>
    </View>
  );
}

/** The five zones as one bar, easiest first, each part as long as its minutes, with its minutes and name under it. */
function Zones({ zones, u, tiny }: { zones: number[]; u: number; tiny: TextStyle }) {
  const fills = zoneColors('story');
  const widths = zoneWidths(zones);
  return (
    <View style={[styles.row, { marginTop: 11 * u, gap: ZONE_GAP * u }]}>
      {[...ZONE_NAMES].reverse().map((z, i) => (
        <View key={z.n} style={{ width: widths[i] * u }}>
          <View
            style={{
              height: 8 * u, marginBottom: 5 * u, borderRadius: 2.2 * u,
              // A zone with no minutes keeps its place, empty.
              backgroundColor: zones[i] ? fills[i] : withAlpha(colors.onMedia, 0.22),
              ...(i === 0 ? { borderTopLeftRadius: 4 * u, borderBottomLeftRadius: 4 * u } : null),
              ...(i === 4 ? { borderTopRightRadius: 4 * u, borderBottomRightRadius: 4 * u } : null),
            }}
          />
          <Text allowFontScaling={false} numberOfLines={1} style={[tiny, font('600')]}>{zones[i]}m</Text>
          <Text allowFontScaling={false} numberOfLines={1} style={tiny}>{z.name}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  foot: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
