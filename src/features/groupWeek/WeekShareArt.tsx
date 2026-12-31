import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/BrandMark';
import type { FeedGroup } from '@/data/types';
import { AskGlow } from '@/features/onboarding/ask/AskGlow';
import { weekRange } from '@/features/recap/recap';
import { colors, font, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { wall, type GroupWeekData, type WeekPhoto } from './groupWeek';

const BASE = 360;
/** How tall the photos stand: the streak and the web address each keep a line of their own under them. */
const TALL = 306;

/**
 * The group's week as a story picture (9:16), photographed out of sight (storyImage.ts). It leaves the app, so it carries
 * only your own photos, the group's name and its streak: nobody else's name, face or photo, no court and no time. Never the
 * group's hours: people added theirs for the group to see.
 */
export function WeekShareArt({ week, group, photos, width }: { week: GroupWeekData; group: FeedGroup; photos: WeekPhoto[]; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const k = width / BASE;
  const high = (BASE * 16) / 9;
  const boxes = wall(photos.map(() => 0.85), { x: 0, y: 0, w: 304, h: TALL });
  return (
    <View style={{ width, height: high * k, backgroundColor: colors.bg, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: BASE, height: high, transform: [{ translateX: (width - BASE) / 2 }, { translateY: (high * k - high) / 2 }, { scale: k }] }}>
        <AskGlow strength={1.5} />
        <View style={styles.inner}>
          <Text style={styles.name}>{group.name}</Text>
          <Text style={styles.quiet}>Our week, {weekRange(week.week)}</Text>
          {photos.length ? <View style={styles.photos}>{photos.map((p, i) => <Image key={p.key} source={{ uri: p.uri }} resizeMode="cover" style={{ position: 'absolute', left: boxes[i].x, top: boxes[i].y, width: boxes[i].w, height: boxes[i].h, borderRadius: 12 }} />)}</View> : null}
          {week.streak ? (
            <View style={photos.length ? styles.line : styles.alone}>
              <Text style={[styles.number, !photos.length && styles.big]}>{week.streak}</Text>
              <Text style={[styles.quiet, !photos.length && styles.words]}>{week.streak === 1 ? 'week, everyone played' : 'weeks in a row'}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.mark}><BrandMark size={18} /><Text style={styles.site}>courtsidebase.com</Text></View>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // Clear of the strips Instagram covers with its own buttons.
  inner: { position: 'absolute', left: 28, right: 28, top: 84 },
  name: { ...typography.display, fontSize: 26, color: colors.text },
  quiet: { ...typography.small, color: colors.textMuted },
  photos: { height: TALL, marginTop: 18 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 12 },
  // No photo of your own that week: the streak is the picture.
  alone: { marginTop: 84 },
  number: { ...font('600'), fontSize: 30, lineHeight: 36, letterSpacing: -1, color: colors.text, fontVariant: ['tabular-nums'] },
  big: { fontSize: 148, lineHeight: 156, letterSpacing: -7 },
  words: { ...typography.heading, color: colors.text },
  mark: { position: 'absolute', left: 28, right: 28, bottom: 92, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  site: { ...typography.smallStrong, color: colors.textMuted },
});
