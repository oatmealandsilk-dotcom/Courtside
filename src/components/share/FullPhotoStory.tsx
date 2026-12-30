import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { BrandMark } from '@/components/BrandMark';
import { headSource, resultWord, scoreLine, sourceLabel } from '@/features/activity/format';
import { postShare } from '@/features/activity/healthShare';
import { formatDistance } from '@/features/activity/workouts';
import { postZones, zoneColors } from '@/features/activity/zones';
import type { SessionStory } from '@/features/share/sessionStory';
import type { MediaCrop } from '@/data/types';
import { cropLayer } from '@/lib/crop';
import { duration } from '@/lib/format';
import { colors, font, withAlpha, wordmarkFont } from '@/theme';

/*
 * "Story" (Dec 14, owner, of the New post picture C: "I really like the
 * concept of c, maybe make that an option of display for when we share to
 * like Instagram"). Behind storyFullLook.ts.
 *
 * The player's photo fills the whole story, and the photo leads (his note on
 * the first version, which carried about eighteen small things: "It's a little
 * too busy tho, find a way to make it a bit less busy"). Low on it, with no
 * card: the post's title, small; one big thing, a match's score or else the
 * time; one quiet line of at most two numbers, the time under a score or else
 * the average and the max; the five heart rate zones as one thin bar with no
 * words; and the CourtSide mark. No calories, no names, no minutes: those are
 * on the post and on the other designs.
 *
 * Where a tracker's numbers came from stays, as small as the mark's row
 * allows: a picture with a tracker's numbers on it, its time included, says
 * so (sessionStory.ts).
 *
 * How it differs from Photo: Photo is the session's small stamp in the
 * photo's corner, in a court's colours if you like; this has no stamp and no
 * colours, and it carries the post's own title and the zones, which Photo
 * never shows.
 *
 * Only what the post shares is drawn (the post carries nothing else, see
 * sessionStory.ts): no heart rate shared, no average, max or bar, just the
 * title and the time. With no photo yet it is a court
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

/** The big line's size, how small a long score may get before it takes two lines, and how wide a character is. */
const BIG = 54;
const BIG_LEAST = 33;
const CHAR = 0.53;
/** A score's: figures and dashes are wider than a time's letters, and its sets stand further apart (at 0.53 a three-set score lost its last set to "…"). */
const SCORE_CHAR = 0.61;

/** The big line's words and size: a score too long for one line breaks between two sets, never inside one. */
function bigLine(words: string): { text: string; size: number } {
  const fit = (line: string) => Math.min(BIG, ROW / (line.length * SCORE_CHAR));
  const sets = words.split(' ');
  if (fit(words) >= BIG_LEAST || sets.length < 3) return { text: words, size: fit(words) };
  const half = Math.ceil(sets.length / 2);
  const lines = [sets.slice(0, half).join(' '), sets.slice(half).join(' ')];
  return { text: lines.join('\n'), size: Math.min(...lines.map(fit)) };
}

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

export function FullPhotoStory({ story, width, photo, crop, onPhotoLoad, bare = false }: {
  story: SessionStory;
  width: number;
  photo?: string;
  /** It is a clip's cover, cut like this (lib/crop). */
  crop?: MediaCrop;
  onPhotoLoad?: (ok: boolean) => void;
  /** "See-through background" (Dec 19): the words alone on nothing, no photo, court or shade behind them. */
  bare?: boolean;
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
  const time = duration(s.minutes);
  const far = s.workout ? formatDistance(s.distanceM) : null;

  // One thing is big: the score when there is one, else the time.
  const main = score ? bigLine(score) : { text: time, size: Math.min(BIG, ROW / (time.length * CHAR)) };
  // And one quiet line, two numbers at the most.
  const quiet = (score ? [time] : [
    result || null,
    far,
    s.avgHr ? `${s.avgHr} avg` : null,
    s.maxHr ? `${s.maxHr} max` : null,
  ]).filter((x): x is string => !!x).slice(0, 2);

  // A soft lift under the words, for a photo that is bright right where they start.
  const lift: TextStyle = { color: colors.onMedia, textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 0.6 * u }, textShadowRadius: 5 * u };
  const small: TextStyle = { ...font('500'), fontSize: 16 * u, lineHeight: 21 * u, letterSpacing: -0.15 * u, ...lift };
  const lines = main.text.split('\n').length;
  // About how tall the words and their shade come out (with a one-line title), so the shade is as deep at the title
  // whether there is little or much under it.
  const tall = RISE + 24 + main.size * 1.06 * lines + (headSource(s) ? 19 : 0) + (quiet.length ? 24 : 0) + (zones ? 16 : 0) + 33 + FOOT;

  return (
    <View collapsable={false} style={{ width, height, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: bare ? undefined : colors.court }}>
      {bare ? null : source ? (
        <View style={{ position: 'absolute', left: -u, right: -u, top: -u, bottom: -u }}><Image source={source} resizeMode="cover" style={cropLayer(crop, 9 / 16)} onLoad={() => onPhotoLoad?.(true)} onError={() => onPhotoLoad?.(false)} /></View>
      ) : <CourtAbove u={u} />}

      <View style={{ paddingHorizontal: SIDE * u, paddingTop: RISE * u, paddingBottom: FOOT * u }}>
        {/* From nothing above the title to half by its first line, then a steady shade behind the numbers. A hair
            bigger than its window: a browser's picture-maker draws a gradient's last row again along its first,
            a thin line across the photo. */}
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, bare && { opacity: 0 }]}>
          <LinearGradient colors={[shade(0), shade(0.2), shade(0.56), shade(0.66), shade(0.7), shade(0.6)]} locations={[0, (RISE * 0.45) / tall, (RISE + 2) / tall, (RISE + 46) / tall, (tall - FOOT) / tall, 1]} style={{ position: 'absolute', left: -2 * u, right: -2 * u, top: -2 * u, bottom: -2 * u }} />
        </View>

        <Text allowFontScaling={false} numberOfLines={2} style={[lift, font('600'), { fontSize: 18 * u, lineHeight: 24 * u, letterSpacing: -0.3 * u }]}>{story.title}</Text>
        {headSource(s) ? <Text allowFontScaling={false} numberOfLines={1} style={[lift, font('600'), { fontSize: 14 * u, lineHeight: 19 * u }]}>{headSource(s)}</Text> : null}
        {/* A wider space between two sets, so each reads on its own. Pulled left by the room a big digit keeps on its own left, so its edge lines up with the small words'. */}
        <Text allowFontScaling={false} numberOfLines={lines} style={[lift, font('600'), { marginLeft: -main.size * 0.025 * u, marginRight: -SIDE * u, fontSize: main.size * u, lineHeight: main.size * 1.06 * u, letterSpacing: -main.size * (score ? 0.02 : 0.035) * u }]}>{score ? main.text.replace(/ /g, '\u2002') : main.text}</Text>
        {quiet.length ? (
          <View style={[styles.row, { marginTop: 3 * u, gap: 16 * u }]}>
            {quiet.map((q) => <Text key={q} allowFontScaling={false} numberOfLines={1} style={small}>{q}</Text>)}
          </View>
        ) : null}

        {zones ? <ZoneBar zones={zones} u={u} /> : null}

        <View style={[styles.foot, { marginTop: 16 * u, gap: 4.5 * u }]}>
          <BrandMark size={15 * u} color={colors.onMedia} weight={2.2} />
          <Text allowFontScaling={false} style={[lift, wordmarkFont('700'), { fontSize: 13.5 * u, lineHeight: 17 * u, letterSpacing: -0.3 * u }]}>CourtSide</Text>
          <View style={styles.grow} />
          {s.activityId && s.source && !headSource(s) ? <Text allowFontScaling={false} numberOfLines={1} style={[lift, font('500'), { fontSize: 10.5 * u, lineHeight: 17 * u }]}>{sourceLabel(s.source)}</Text> : null}
        </View>
      </View>
    </View>
  );
}

/** The five zones as one thin bar, easiest first, each part as long as its minutes. A zone with none is left out. */
function ZoneBar({ zones, u }: { zones: number[]; u: number }) {
  const fills = zoneColors('story');
  return (
    <View style={[styles.row, { marginTop: 12 * u, height: 4 * u, gap: 2 * u, borderRadius: 2 * u, overflow: 'hidden' }]}>
      {zones.map((m, i) => (m ? <View key={i} style={{ flexGrow: m, flexBasis: 0, minWidth: 4 * u, backgroundColor: fills[i] }} /> : null))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  foot: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
