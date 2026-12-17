import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar } from '@/components/ui';
import { agoInWords } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * A post's newest comments beside its picture, in the website's spread (features/feed/postWide): in a list the last
 * few, on the post's own page more. Each, and "View all", opens the comments, where the rest and the replies are.
 * (It reads the app's comments itself, so the card it sits in is never drawn again for them.)
 */
export function SpreadComments({ postId, max }: { postId: string; max: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, comments } = useApp();
  const said = comments.filter((c) => c.postId === postId && !c.parentId && !c.removed && !c.hiddenByWords);
  if (!said.length) return null;
  const newest = said.slice(-max);
  const open = () => router.push({ pathname: '/comments', params: { kind: 'post', id: postId } });
  return (
    <View style={styles.comments}>
      {said.length > newest.length ? (
        <Pressable onPress={open} accessibilityRole="button" hitSlop={6} style={styles.moreTap}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.more}>{`View all ${said.length} comments`}</Text>
        </Pressable>
      ) : null}
      {newest.map((c) => {
        const who = users.find((u) => u.id === c.authorId);
        const name = who?.name?.trim() || who?.handle || 'Someone';
        return (
          <Pressable key={c.id} onPress={open} accessibilityRole="button" accessibilityLabel={`${name}: ${c.body}. Opens the comments`} style={styles.comment}>
            <Avatar name={name} seed={who?.avatarSeed ?? c.authorId} uri={who?.avatarUrl} size={28} />
            <View style={styles.words}>
              <Text numberOfLines={3} maxFontSizeMultiplier={TextScale.BODY} style={styles.text}>
                <Text style={styles.name}>{`${name} `}</Text>
                {c.body}
              </Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ago}>{agoInWords(c.createdAt)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  comments: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.lg, marginBottom: spacing.md, gap: spacing.md },
  moreTap: { alignSelf: 'flex-start' },
  more: { ...typography.small, color: colors.textMuted },
  comment: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  words: { flex: 1, minWidth: 0 },
  text: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.text },
  name: { ...typography.bodyStrong, fontSize: 14 },
  ago: { ...typography.small, fontSize: 12, color: colors.textMuted, marginTop: 2 },
});
