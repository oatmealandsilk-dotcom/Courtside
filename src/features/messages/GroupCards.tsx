import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';

import { pageSwipeStrip } from '@/components/PageSwipeBack';
import { Avatar } from '@/components/ui';
import { CropFit } from '@/components/CropFit';
import type { GroupLook, MediaCrop, User } from '@/data/types';
import { groupInitials } from '@/features/groups/GroupTile';
import { groupIcon, lookTint } from '@/features/groups/look';
import { colors, font, radius, spacing, typography, withAlpha } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

export interface GroupCardItem {
  key: string;
  name: string;
  look?: GroupLook;
  /** Its picture: its own photo, else the newest one in its feed. */
  photo?: string;
  /** That one is a clip's, cut like this. */
  crop?: MediaCrop;
  people: User[];
  /** The one thing worth knowing now: its next hit, what was just said, its streak. */
  line: string;
  typing?: boolean;
  /** Messages you have not read; -1 when you marked it unread yourself. */
  unread: number;
  muted: boolean;
  pinned: boolean;
  onOpen: () => void;
  onHold?: () => void;
}

/** A chat comes with its newest 40 messages, a few of them the chat's own lines ("Sam joined"): past this many new ones the true number is not known, so it says "30+". */
const MOST_NEW = 30;

/** Your groups, as pictures you flick through: each one opens its chat. */
export function GroupCards({ items }: { items: GroupCardItem[] }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <ScrollView horizontal {...pageSwipeStrip} showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.strip}>
      {items.map((g) => {
        const icon = groupIcon(g.look?.emoji);
        const fresh = g.unread !== 0 && !g.muted;
        const news = g.unread > MOST_NEW ? `${MOST_NEW}+ new` : g.unread > 0 ? `${g.unread} new` : 'New';
        return (
          <Pressable
            key={g.key}
            accessibilityRole="link"
            accessibilityLabel={`Open ${g.name}. ${g.line.replace('\n', ', ')}${g.pinned ? ', pinned' : ''}${g.muted ? ', muted' : ''}${g.unread ? ', new messages' : ''}`}
            accessibilityHint={g.onHold ? 'Hold for pin, mute and more' : undefined}
            onPress={g.onOpen}
            onLongPress={g.onHold}
            delayLongPress={400}
            style={({ pressed }) => [styles.card, { backgroundColor: lookTint(g.look) }, pressed && { opacity: PRESS_DIM }]}
          >
            {g.photo ? <CropFit crop={g.crop}><ExpoImage source={{ uri: g.photo }} contentFit="cover" recyclingKey={g.photo} transition={120} style={StyleSheet.absoluteFill} /></CropFit>
              // No picture yet: the group's colour, with its icon or letters large and faint behind the words.
              : icon ? <Ionicons name={icon.icon} size={96} color={withAlpha(colors.onMedia, 0.22)} style={styles.mark} />
              : <Text maxFontSizeMultiplier={1} style={[styles.mark, styles.letters]}>{groupInitials(g.name)}</Text>}
            {/* White words over any picture, in any theme. */}
            <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.12)', 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0.78)']} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
            <View style={styles.top}>
              <View style={styles.faces}>
                {g.people.slice(0, 3).map((u, i) => <View key={u.id} style={[styles.face, i > 0 && styles.faceOver]}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={24} /></View>)}
              </View>
              {fresh ? <View style={styles.badge}><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.badgeText}>{news}</Text></View>
                : g.muted ? <Ionicons name="notifications-off-outline" size={15} color={colors.onMedia} />
                : g.pinned ? <Ionicons name="pin" size={14} color={colors.onMedia} /> : null}
            </View>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={2}>{g.name}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, fresh && styles.lineNew]} numberOfLines={2}>{g.line}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styleDefinitions = StyleSheet.create({
  bleed: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  strip: { paddingHorizontal: spacing.lg, gap: spacing.md },
  card: { width: 164, minHeight: 196, borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'space-between', padding: spacing.md },
  mark: { position: 'absolute', right: -10, top: 34 },
  letters: { ...font('700'), fontSize: 84, lineHeight: 92, letterSpacing: -3, color: withAlpha(colors.onMedia, 0.22) },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  faces: { flexDirection: 'row' },
  face: { borderRadius: 14, borderWidth: 1.5, borderColor: colors.onMedia },
  faceOver: { marginLeft: -9 },
  badge: { paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: colors.brand, justifyContent: 'center' },
  badgeText: { ...typography.smallStrong, fontSize: 12, color: colors.brandInk },
  words: { gap: 2 },
  name: { ...font('700'), fontSize: 17, lineHeight: 21, letterSpacing: -0.2, color: colors.onMedia },
  line: { ...typography.small, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.86)' },
  lineNew: { ...font('600'), color: colors.onMedia },
});
