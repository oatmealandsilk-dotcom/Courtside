import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/BrandMark';
import type { FeedGroup } from '@/data/types';
import { AskGlow } from '@/features/onboarding/ask/AskGlow';
import { hoursWords } from '@/features/practiceGroup/hours';
import { weekRange } from '@/features/recap/recap';
import { colors, font, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { wall, type GroupWeekData, type WeekPhoto } from './groupWeek';

const BASE = 360;

/**
 * The group's week as a story picture (9:16), photographed out of sight (storyImage.ts). It leaves the app, so it carries
 * only your own photos, the group's name and its numbers: nobody else's name, face or photo, no court and no time.
 */
export function WeekShareArt({ week, group, photos, width }: { week: GroupWeekData; group: FeedGroup; photos: WeekPhoto[]; width: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const k = width / BASE;
  const high = (BASE * 16) / 9;
  const boxes = wall(photos.map(() => 0.85), { x: 0, y: 0, w: 304, h: photos.length > 1 ? 330 : 360 });
  return (
    <View style={{ width, height: high * k, backgroundColor: colors.bg, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: BASE, height: high, transform: [{ translateX: (width - BASE) / 2 }, { translateY: (high * k - high) / 2 }, { scale: k }] }}>
        <AskGlow strength={1.5} />
        <View style={styles.inner}>
          <Text style={styles.name}>{group.name}</Text>
          <Text style={styles.quiet}>{weekRange(week.week)}</Text>
          {photos.length ? <View style={{ height: photos.length > 1 ? 330 : 360, marginTop: 18 }}>{photos.map((p, i) => <Image key={p.key} source={{ uri: p.uri }} resizeMode="cover" style={{ position: 'absolute', left: boxes[i].x, top: boxes[i].y, width: boxes[i].w, height: boxes[i].h, borderRadius: 12 }} />)}</View> : <View style={styles.space} />}
          <View style={styles.numbers}>
            {week.minutes ? <View><Text style={styles.number}>{hoursWords(week.minutes)}</Text><Text style={styles.quiet}>on court together</Text></View> : null}
            {week.streak ? <View><Text style={styles.number}>{week.streak}</Text><Text style={styles.quiet}>{week.streak === 1 ? 'week, everyone played' : 'weeks in a row'}</Text></View> : null}
          </View>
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
  space: { height: 90 },
  numbers: { flexDirection: 'row', gap: 32, marginTop: 20 },
  number: { ...font('600'), fontSize: 34, letterSpacing: -1.2, color: colors.text, fontVariant: ['tabular-nums'] },
  mark: { position: 'absolute', left: 28, right: 28, bottom: 92, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  site: { ...typography.smallStrong, color: colors.textMuted },
});
