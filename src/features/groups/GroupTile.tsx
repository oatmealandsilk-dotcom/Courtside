import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { GroupLook } from '@/data/types';
import { groupIcon, tileColors } from '@/features/groups/look';
import { firstSign } from '@/lib/format';
import { faceAt } from '@/lib/smallCover';
import { colors, font } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { corner as lookCorner } from '@/theme/look';

/*
 * A group's face: a soft tile in the group's colour with its icon or its
 * initials, the way a chat group without a photo shows its letters, or its
 * photo (migration 73). With no look at all it is the soft green tile with
 * initials it always was. "Wakefield crew" is WC; a short name like "RRC"
 * keeps all its letters; one longer word keeps its first. The same tile on
 * the Feed's empty group, Find groups, the Groups list, a group's page, an
 * invite in a chat and the Start a group preview.
 */

const first = (word: string) => Array.from(word)[0] ?? '';

export function groupInitials(name: string): string {
  // Each word without the marks and emoji round it: "(RRC)" is RRC, "Smith & sons" SS. A name of nothing else shows its first emoji.
  const words = name.normalize('NFC').split(/\s+/).flatMap((word) => word.match(/[\p{L}\p{N}](?:.*[\p{L}\p{N}])?\p{M}*/u)?.[0] ?? []);
  if (!words.length) return firstSign(name) || '·';
  if (words.length === 1) {
    const w = words[0];
    return (w.length <= 3 ? w : first(w)).toUpperCase();
  }
  return (first(words[0]) + first(words[1])).toUpperCase();
}

/**
 * `picture`: the tile as the group's own picture at the head of its page (no boxes), the way a
 * contact's poster fills its frame: the icon drawn large, and no hairline round a tile of colour, so it
 * reads as the group's face rather than an icon set on a plate. A photo keeps its hairline (a photo's edge).
 */
export function GroupTile({ name, size = 48, look, picture = false }: { name: string; size?: number; look?: GroupLook | null; picture?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const corner = lookCorner(Math.round(size * 0.3));
  const box = { width: size, height: size, borderRadius: corner };
  const bare = picture ? styles.bare : null;
  if (look?.photoUrl) {
    return (
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.tile, styles.photoTile, box]}>
        <ExpoImage source={{ uri: faceAt(look.photoUrl, size) }} contentFit="cover" recyclingKey={look.photoUrl} transition={120} style={StyleSheet.absoluteFill} />
      </View>
    );
  }
  const { ground, ink } = tileColors(look);
  const drawn = groupIcon(look?.emoji);
  if (drawn) {
    return (
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.tile, box, { backgroundColor: ground }, bare]}>
        <Ionicons name={drawn.icon} size={Math.round(size * (picture ? 0.5 : 0.44))} color={ink} />
      </View>
    );
  }
  const letters = groupInitials(name);
  // Three letters need a touch less size to sit inside the tile with room around them.
  const fontSize = Math.round(size * (letters.length > 2 ? 0.3 : 0.36));
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.tile, box, { backgroundColor: ground }, bare]}>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.letters, { fontSize, letterSpacing: fontSize * -0.02, color: ink }]} numberOfLines={1}>{letters}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  tile: { backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  photoTile: { backgroundColor: colors.surfaceAlt },
  bare: { borderWidth: 0 },
  letters: { ...font('700'), color: colors.brand },
});
