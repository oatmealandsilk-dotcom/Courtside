import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';

import { Avatar } from '@/components/ui';
import { SAMPLE_SESSION } from '@/features/welcome/sampleSession';
import { duration } from '@/lib/format';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography, withAlpha } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * "Welcome shows a real post" (features/inspo/welcome, on for everyone since Dec 15): the welcome's second moment as a
 * session in the feed. Made-up Sam Rivera (never a real account), when and where, the title, the feed's stacked
 * numbers (the same label / figure / unit sizes as a card in Activities), the court picture edge to edge, then the
 * heart, the comment bubble and who liked it. A picture, not a post: nothing on it is pressed (the stage's swipe and
 * hold stay as they are).
 *
 * `bleed`: how far the picture runs out past the words on each side (the page's margin on a phone, so it meets the
 * screen's edges; 0 in the wide column). The picture takes whatever height the stage leaves.
 */
export function WelcomePost({ bleed }: { bleed: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const s = SAMPLE_SESSION;
  const stats = [
    { label: 'Time', value: duration(s.minutes) },
    { label: 'Max heart rate', value: String(s.maxHr), unit: 'bpm' },
    { label: 'Avg', value: String(s.avgHr), unit: 'bpm' },
  ];
  return (
    <View style={styles.post}>
      <View style={styles.head}>
        <Avatar name="Sam Rivera" seed="welcome-sam" size={40} />
        <View style={styles.headWords}>
          <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>Sam Rivera</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>Today at 6:10pm · Griffith Park</Text>
        </View>
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.title}>Evening practice</Text>
      <View style={styles.stats}>
        {stats.map((x) => (
          <View key={x.label} style={styles.stat}>
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{x.label}</Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.value}>
              {x.value}{x.unit ? <Text style={styles.unit}>{` ${x.unit}`}</Text> : null}
            </Text>
          </View>
        ))}
      </View>
      <View style={[styles.photo, { marginHorizontal: -bleed }]}>
        <CourtPicture />
      </View>
      <View style={styles.actions}>
        <Ionicons name="heart-outline" size={24} color={colors.text} />
        <Ionicons name="chatbubble-outline" size={22} color={colors.text} />
        <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.likes}>
          <Text style={styles.likesName}>Maya Chen</Text> and 11 others
        </Text>
      </View>
    </View>
  );
}

/** The picture's own drawing box; it is cropped to cover whatever frame it gets, the court kept at the foot. */
const PW = 402;
const PH = 384;
/** Where the court's lines run: x at the far baseline (y 185) and where they leave the picture (y 384). */
const FAR = 185;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const at = (top: number, bottom: number, y: number) => lerp(top, bottom, (y - FAR) / (PH - FAR));

/**
 * An evening court, drawn rather than photographed (no pictures ship with the app): a warm sky, hills, the trees, the
 * grass and a hard court seen from behind the baseline, its net and a ball. A picture, so it looks the same on every
 * court theme, as a photo would: its colours are the theme's own picture-steady ones (the court-surface colours,
 * Courts near you's blue hard, terracotta clay and green grass, white over a picture, the net's near-black), which
 * every theme keeps, never the page's brand colours.
 */
function CourtPicture() {
  const { theme } = useTheme();
  // The theme's name in the ids: iOS keeps a gradient by id and would not repaint one whose colours changed.
  const id = `welcome-sky-${theme.replace(/[^a-zA-Z0-9]/g, '')}`;
  const line = colors.onMedia;
  const outerL = (y: number) => at(104, 37, y);
  const outerR = (y: number) => at(298, 365, y);
  const singleL = (y: number) => at(126, 75, y);
  const singleR = (y: number) => at(276, 327, y);
  const service = 246;
  const netTop = 266;
  const netFoot = 289;
  const near = 376;
  const mid = (singleL(service) + singleR(service)) / 2;
  const netL = outerL(netTop) - 6;
  const netR = outerR(netTop) + 6;
  const mesh: number[] = [];
  for (let x = netL + 6; x < netR - 2; x += 10) mesh.push(x);
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="xMidYMax slice">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.surfaceClay} stopOpacity={0.5} />
          <Stop offset="1" stopColor={colors.surfaceClay} stopOpacity={0.34} />
        </LinearGradient>
      </Defs>
      {/* The sky: white warmed by the clay colour, deeper at the top, and a little gold. */}
      <Rect x={0} y={0} width={PW} height={150} fill={line} />
      <Rect x={0} y={0} width={PW} height={150} fill={`url(#${id})`} />
      <Rect x={0} y={0} width={PW} height={150} fill={colors.sun} fillOpacity={0.16} />
      {/* Hills. */}
      <Polygon points={`0,115 60,85 116,105 181,70 236,100 296,76 352,95 ${PW},81 ${PW},147 0,147`} fill={colors.surfaceClay} fillOpacity={0.3} />
      <Polygon points={`0,115 60,85 116,105 181,70 236,100 296,76 352,95 ${PW},81 ${PW},147 0,147`} fill={colors.surfaceGrass} fillOpacity={0.14} />
      {/* The grass round the court, then the trees behind the fence. */}
      <Rect x={0} y={146} width={PW} height={PH - 146} fill={line} />
      <Rect x={0} y={146} width={PW} height={PH - 146} fill={colors.surfaceGrass} fillOpacity={0.8} />
      <Rect x={0} y={146} width={PW} height={26} fill={colors.checker} fillOpacity={0.18} />
      {/* The court. */}
      <Polygon points={`${outerL(FAR)},${FAR} ${outerR(FAR)},${FAR} ${outerR(PH + 2)},${PH + 2} ${outerL(PH + 2)},${PH + 2}`} fill={colors.surfaceHard} />
      <Path
        d={[
          `M${outerL(FAR)} ${FAR} L${outerR(FAR)} ${FAR}`,
          `M${outerL(FAR)} ${FAR} L${outerL(PH + 2)} ${PH + 2}`,
          `M${outerR(FAR)} ${FAR} L${outerR(PH + 2)} ${PH + 2}`,
          `M${singleL(FAR)} ${FAR} L${singleL(PH + 2)} ${PH + 2}`,
          `M${singleR(FAR)} ${FAR} L${singleR(PH + 2)} ${PH + 2}`,
          `M${singleL(service)} ${service} L${singleR(service)} ${service}`,
          `M${mid} ${service} L${mid} ${near}`,
          `M${outerL(near)} ${near} L${outerR(near)} ${near}`,
        ].join(' ')}
        stroke={line}
        strokeWidth={2.4}
        strokeLinecap="square"
        fill="none"
      />
      {/* The net: its white band, the mesh, the dark cord at its foot. */}
      {mesh.map((x) => <Line key={x} x1={x} y1={netTop} x2={x} y2={netFoot} stroke={withAlpha(colors.checker, 0.55)} strokeWidth={0.8} />)}
      <Line x1={mid} y1={netTop} x2={mid} y2={netFoot} stroke={line} strokeWidth={1.6} />
      <Rect x={netL} y={netTop - 1.5} width={netR - netL} height={3} fill={line} />
      <Rect x={netL} y={netFoot - 2} width={netR - netL} height={5} fill={colors.checker} />
      {/* A ball. */}
      <Circle cx={261} cy={347} r={4.6} fill={line} />
      <Circle cx={261} cy={347} r={4.6} fill={colors.sun} fillOpacity={0.3} />
    </Svg>
  );
}

const styleDefinitions = StyleSheet.create({
  // Never past the stage: with a larger text size the picture gives up its height first. Not cut here: its own
  // clipping stopped the picture at the words' margins; the welcome's layer cuts it, at the screen's edges.
  post: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  headWords: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...font('600'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.text },
  meta: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  title: { ...typography.heading, lineHeight: 22, color: colors.text, marginTop: spacing.md },
  // Under a larger text size the three wrap to a second line, as the feed's do, rather than cut a word.
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: spacing.sm, marginTop: 10 },
  stat: { minWidth: 0, flexShrink: 1 },
  label: { ...typography.small, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  value: { ...font('500'), fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: colors.text, fontVariant: ['tabular-nums'] },
  unit: { ...font('400'), fontSize: 13, letterSpacing: 0, color: colors.textMuted },
  // The picture takes the room the stage leaves.
  photo: { flex: 1, minHeight: 0, marginTop: 14, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 44, marginTop: 2 },
  likes: { ...typography.small, lineHeight: 18, color: colors.textMuted, flexShrink: 1, marginLeft: 2 },
  likesName: { ...font('600'), color: colors.text },
});
