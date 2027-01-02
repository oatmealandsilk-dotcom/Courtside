import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassFill, liquidGlass } from '@/components/ui/Glass';

import { levelBadge } from '@/lib/badges';
import { isOfficial } from '@/features/players/official';
import { markSaid, ratingHidden, ratingMark } from '@/features/players/ratingProof';
import { markWords } from '@/components/RatingMarkWords';
import { useTheme } from '@/theme/ThemeProvider';
import type { PlayerProfile } from '@/data/types';
import { colors, font, pageIsDark, radius } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * Each rating system keeps one colour wherever it shows: UTR blue, NTRP
 * green, ITF clay. Fixed on purpose rather than theme slots: the court themes
 * repaint their blue and green slots (London's is purple, New York's yellow),
 * and the badge must still say which system it is at a glance. Over a picture
 * the colour is a light tint on a dark frosted chip, so it holds up on a blue
 * court or green grass alike.
 */
// On a light page each is deep enough to read at this size on its own faint fill (4.5:1).
const SYSTEM_INK: Record<string, { light: string; dark: string; media: string }> = {
  // A clear, saturated blue (not steel): UTR's own colour should read at a glance.
  UTR: { light: '#1F67B4', dark: '#7DBEF5', media: '#6EC1FF' },
  NTRP: { light: '#366F43', dark: '#88C697', media: '#A3DFAE' },
  ITF: { light: '#925A37', dark: '#D9A07E', media: '#F2BC96' },
};

/**
 * A player's level, as a soft tag: a faint fill of the band's colour with the
 * system ("UTR") set small and the number set bold, so the number is what
 * reads. Over a clip it is the frosted dark chip every reels feed uses.
 */
export const LevelPill = React.memo(function LevelPill({ profile, userId, small = false, onMedia = false, plain = false, neutral = false, stacked = false, style }: { profile: PlayerProfile; /** Whose level: an official CourtSide account shows none (features/players/official). */ userId?: string; small?: boolean; onMedia?: boolean; /** The quieter Profile (features/profile/profileQuiet): the same words as plain text on the page, no tinted tag. */ plain?: boolean; /** The Profile looks in between (profileQuiet mid2/mid3): the tag in the page's grey, its words in ink, no system colour. */ neutral?: boolean; /** In a narrow column (the map's tray, a small card): the word after the number ("Not verified") goes on its own line under the tag, which would otherwise run into the next player's. */ stacked?: boolean; style?: StyleProp<ViewStyle> }) {
  // Without this the pill keeps the colours of whichever theme it first drew in.
  useTheme();
  if (isOfficial(userId)) return null;
  // Someone's rating waiting for its check (migration 241): nothing, rather than a number nobody approved.
  if (ratingHidden(profile)) return null;
  const badge = levelBadge(profile);
  const space = badge.label.indexOf(' ');
  const system = space > 0 ? badge.label.slice(0, space) : '';
  const value = space > 0 ? badge.label.slice(space + 1) : badge.label;
  // Your own number while its check is open: a quiet word after it ("Checking"), which only you ever see. A high UTR's
  // mark for everyone (migration 250): "Not verified" until an admin approves it, then "✓ 10 verified".
  const mark = ratingMark(profile);
  const said = mark ? `${badge.label}, ${markSaid(mark)}` : badge.label;
  if (stacked && mark) {
    return (
      <View accessible accessibilityLabel={said} style={[styles.stack, style]}>
        <LevelPill profile={unmarked(profile)} userId={userId} small={small} onMedia={onMedia} plain={plain} neutral={neutral} style={styles.stackPill} />
        <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.mark, styles.markUnder, { color: onMedia ? MARK_ON_MEDIA : colors.textMuted }]}>{markWords(mark, 10, onMedia ? MARK_ON_MEDIA : colors.textMuted)}</Text>
      </View>
    );
  }
  if (plain) {
    return (
      <Text accessibilityLabel={said} maxFontSizeMultiplier={TextScale.CARD} style={[styles.plain, { color: colors.text }]}>
        {system ? <Text style={{ color: colors.textMuted }}>{`${system} `}</Text> : null}{value}
        {mark ? <Text style={[styles.markPlain, { color: colors.textMuted }]}>{'  ·  '}{markWords(mark, 13, colors.textMuted)}</Text> : null}
      </Text>
    );
  }
  if (neutral && !onMedia) {
    return (
      <View accessible accessibilityLabel={said} style={[styles.pill, small && styles.small, { backgroundColor: colors.surfaceAlt }, style]}>
        {system ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.system, small && styles.systemSmall, { color: colors.textMuted }]}>{system}</Text> : null}
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.value, small && styles.valueSmall, { color: colors.text }]}>{value}</Text>
        {mark ? <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.mark, { color: colors.textMuted }]}>{'· '}{markWords(mark, 10, colors.textMuted)}</Text> : null}
      </View>
    );
  }
  const system_ = SYSTEM_INK[system] ?? SYSTEM_INK.NTRP;
  const tone = onMedia ? system_.media : pageIsDark() ? system_.dark : system_.light;
  // Over a picture the number is white and the system wears its colour; on a page both do.
  const ink = onMedia ? '#FFFFFF' : tone;
  return (
    <View
      accessible
      accessibilityLabel={said}
      style={[styles.pill, small && styles.small, onMedia ? [styles.frost, liquidGlass && styles.frostLiquid] : { backgroundColor: tintFill(tone) }, style]}
    >
      {onMedia ? <GlassFill radius={10} tint={tone} strength={0.18} fill="rgba(16, 18, 17, 0.38)" /> : null}
      {system ? <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.system, small && styles.systemSmall, { color: onMedia ? tone : ink }, onMedia && styles.systemOnMedia, onMedia && small && styles.systemOnMediaSmall]}>{system}</Text> : null}
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.value, small && styles.valueSmall, { color: ink }]}>{value}</Text>
      {mark ? <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.mark, { color: onMedia ? MARK_ON_MEDIA : colors.textMuted }]}>{'· '}{markWords(mark, 10, onMedia ? MARK_ON_MEDIA : colors.textMuted)}</Text> : null}
    </View>
  );
});

/** The same rating with no word after it, for the tag whose word is drawn under it. */
function unmarked(profile: PlayerProfile): PlayerProfile {
  return { ...profile, ratingCheck: undefined, ratingClaim: undefined, ratingUnverified: undefined, ratingVerified: undefined };
}

/** The small word after the number over a picture: white, a step back from the number's. */
const MARK_ON_MEDIA = 'rgba(255, 255, 255, 0.82)';

/** Over a picture, the chip's rim wears the system's colour faintly, so the colour reads before the letters do. */
function edge(tint: string): string {
  return /^#[0-9a-f]{6}$/i.test(tint) ? `${tint}80` : 'rgba(255, 255, 255, 0.26)';
}

/** The system's colour at a whisper, for the tag's fill. */
function tintFill(tint: string): string {
  return /^#[0-9a-f]{6}$/i.test(tint) ? `${tint}26` : colors.surfaceAlt;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 21,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
    // Never wider than the row it is in: the word after the number shortens instead of running under a button.
    maxWidth: '100%',
  },
  small: { height: 19, paddingHorizontal: 7 },
  // Dark enough to hold its colours on any frame, a blue court or green grass included.
  // The sound button's glass (Oct 4): dark frost, a white hairline, the system's colour only in its letters.
  frost: { backgroundColor: 'rgba(16, 18, 17, 0.38)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255, 255, 255, 0.3)', overflow: 'hidden' },
  frostLiquid: { backgroundColor: 'transparent' },
  // Smaller and lighter than the number, never faded: at this size a fade took it to 3:1.
  system: { ...font('600'), fontSize: 10.5, letterSpacing: 0.3 },
  systemSmall: { fontSize: 10 },
  // Over a picture the system's word is a touch bigger (11.5 from 10.5, Nov 27) so it reads over video; it keeps its colour.
  systemOnMedia: { fontSize: 11.5 },
  systemOnMediaSmall: { fontSize: 11 },
  value: { ...font('700'), fontSize: 12.5, fontVariant: ['tabular-nums'] },
  valueSmall: { fontSize: 12 },
  // Plain (the quieter Profile): the system in the muted ink, the number in the text's, one line at the body's size.
  plain: { ...font('500'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, fontVariant: ['tabular-nums'] },
  // Your own number's check (migration 241), or a high UTR's Not verified / Verified (250): the word after it, quieter
  // than the number, at the system's size.
  mark: { ...font('500'), fontSize: 10.5, letterSpacing: 0.2, marginLeft: 1, flexShrink: 1 },
  // Stacked: the tag, and its word centred under it, never wider than the column it stands in.
  stack: { alignItems: 'center', maxWidth: '100%' },
  stackPill: { alignSelf: 'center' },
  markUnder: { marginLeft: 0, marginTop: 2 },
  markPlain: { ...font('400'), fontSize: 14 },
});
