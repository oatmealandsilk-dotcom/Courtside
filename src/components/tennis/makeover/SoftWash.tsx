import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '@/theme/ThemeProvider';
import { colors, pageIsDark, withAlpha } from '@/theme';
import { corner } from '@/theme/look';

/*
 * The Tennis profile's soft wash (Dec 16, owner: "Add a little bit of the gradient though for the card", and of the
 * Profile tab's section "a tiny bit of gradient too ... it can just be like edge to edge of the screen"). One tint for
 * both, from the theme: on a light page the court's own pale tint (colors.brandDim: mint on Clean, sky in Melbourne,
 * sand in Paris, sage in London), on a dark page its court colour at a whisper (green on Night, blue in New York, whose
 * yellow would turn the navy muddy). Faint enough that the words on it keep the page's contrast. Nothing on it moves.
 */

/** The wash's colour and how strong it is at its fullest, for the page's theme. */
function tint(): { hex: string; full: number } {
  return pageIsDark() ? { hex: colors.court, full: 0.16 } : { hex: colors.brandDim, full: 1 };
}

/** B's This week card: rounded, the tint strongest at its top-left corner, fading toward the bottom-right. */
export function WashCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  useTheme();
  const { hex, full } = tint();
  return (
    <View style={[styles.card, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(hex, full), withAlpha(hex, full * 0.5), withAlpha(hex, full * 0.18)]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

/**
 * The Profile tab's Tennis profile section: a band of the same tint behind it, from one edge of the screen to the
 * other (`bleed` is the page's side margin it reaches past), no box, corner or edge. It fades in from nothing at the
 * section's top and back out at its bottom, so it has no line of its own. Put it first in the section.
 */
export function WashBand({ bleed }: { bleed: number }) {
  useTheme();
  const { hex, full } = tint();
  const clear = withAlpha(hex, 0);
  const band = withAlpha(hex, full * 0.7);
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[clear, band, band, clear]}
      locations={[0, 0.3, 0.7, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={[styles.band, { left: -bleed, right: -bleed }]}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: corner(20), overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0 },
});
