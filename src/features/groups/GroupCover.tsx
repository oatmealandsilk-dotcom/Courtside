import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CropFit } from '@/components/CropFit';
import type { GroupLook, MediaCrop } from '@/data/types';
import { groupInitials } from '@/features/groups/GroupTile';
import { groupIcon, lookTint } from '@/features/groups/look';
import { colors, font, radius, spacing, typography, withAlpha } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** The head of a group's page, the same picture as its card in Messages: its photo (or its colour), its name and one line. */
export function GroupCover({ name, look, photo, crop, line }: { name: string; look?: GroupLook; photo?: string; /** The photo is a clip's, cut like this. */ crop?: MediaCrop; line: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const icon = groupIcon(look?.emoji);
  return (
    <View style={[styles.cover, { backgroundColor: lookTint(look) }]}>
      {photo ? <CropFit crop={crop}><ExpoImage source={{ uri: photo }} contentFit="cover" recyclingKey={photo} transition={120} style={StyleSheet.absoluteFill} /></CropFit>
        : icon ? <Ionicons name={icon.icon} size={150} color={withAlpha(colors.onMedia, 0.22)} style={styles.mark} />
        : <Text maxFontSizeMultiplier={1} style={[styles.mark, styles.letters]}>{groupInitials(name)}</Text>}
      {/* White words over any picture, in any theme. */}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.2)', 'rgba(0,0,0,0.72)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={2}>{name}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{line}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  cover: { minHeight: 200, borderRadius: radius.xl, overflow: 'hidden', justifyContent: 'flex-end', padding: spacing.lg, gap: 3, marginTop: spacing.sm },
  mark: { position: 'absolute', right: -14, top: 14 },
  letters: { ...font('700'), fontSize: 130, lineHeight: 140, letterSpacing: -5, color: withAlpha(colors.onMedia, 0.22) },
  name: { ...font('700'), fontSize: 26, lineHeight: 31, letterSpacing: -0.4, color: colors.onMedia },
  line: { ...typography.body, fontSize: 15, color: 'rgba(255,255,255,0.88)' },
});
