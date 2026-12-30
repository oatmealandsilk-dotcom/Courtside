import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { agoInWords } from '@/lib/format';
import { asSentence } from '@/lib/spoken';
import type { Comment } from '@/data/types';
import { useComments, useUsers } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * A post's newest comments beside its picture, in the website's spread (features/feed/postWide): in a list the last
 * few, on the post's own page more. Each, and "View all", opens the comments, where the rest and the replies are.
 * `compact` (a tile, two across): each a line, its name and words, no face or time.
 * (It reads only the comments and the people, useComments / useUsers: the card it sits in is never drawn again for
 * them, and it is drawn again for nothing else.)
 * A comment that is only a photo says so.
 */
export function SpreadComments({ postId, max, compact = false, from }: { postId: string; max: number; compact?: boolean; /** The comments, on a page outside the tabs, where useComments has none (the post's own page). */ from?: Comment[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const inTab = useComments();
  const comments = from ?? inTab;
  const users = useUsers();
  const said = comments.filter((c) => c.postId === postId && !c.parentId && !c.removed && !c.hiddenByWords);
  if (!said.length) return null;
  const newest = said.slice(-max);
  const open = () => router.push({ pathname: '/comments', params: { kind: 'post', id: postId } });
  if (compact) {
    return (
      <View style={styles.compact}>
        {said.length > newest.length ? (
          <Press onPress={open} accessibilityRole="button" hitSlop={4} style={styles.moreTap}>
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.more}>{`View all ${said.length} comments`}</Text>
          </Press>
        ) : null}
        {newest.map((c) => {
          const who = byId(users).get(c.authorId);
          const name = who?.name?.trim() || who?.handle || 'Someone';
          return (
            <Press key={c.id} onPress={open} accessibilityRole="button" accessibilityLabel={`${name}: ${asSentence(c.body || 'A photo.')} Opens the comments`}>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.BODY} style={styles.text}>
                <Text style={styles.name}>{`${name} `}</Text>
                {c.body || 'Photo'}
              </Text>
            </Press>
          );
        })}
      </View>
    );
  }
  return (
    <View style={[styles.comments, from && styles.underLines]}>
      {said.length > newest.length ? (
        <Press onPress={open} accessibilityRole="button" hitSlop={6} style={styles.moreTap}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.more}>{`View all ${said.length} comments`}</Text>
        </Press>
      ) : null}
      {newest.map((c) => {
        const who = byId(users).get(c.authorId);
        const name = who?.name?.trim() || who?.handle || 'Someone';
        return (
          <Press key={c.id} onPress={open} accessibilityRole="button" accessibilityLabel={`${name}: ${asSentence(c.body || 'A photo.')} Opens the comments`} style={styles.comment}>
            {/* The picture opens who wrote it (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"); the rest of the row still opens the comments. */}
            <FaceLink userId={c.authorId} name={name}><Avatar name={name} seed={who?.avatarSeed ?? c.authorId} uri={who?.avatarUrl} size={28} /></FaceLink>
            <View style={styles.words}>
              <Text numberOfLines={3} maxFontSizeMultiplier={TextScale.BODY} style={styles.text}>
                <Text style={styles.name}>{`${name} `}</Text>
                {c.body || 'Photo'}
              </Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ago}>{agoInWords(c.createdAt)}</Text>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  comments: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.lg, marginBottom: spacing.md, gap: spacing.md },
  // On the post's own page its #tags and who played stand right above: air between them and the rule.
  underLines: { marginTop: spacing.md },
  moreTap: { alignSelf: 'flex-start' },
  compact: { marginTop: spacing.sm, gap: 3 },
  more: { ...typography.small, color: colors.textMuted },
  comment: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  words: { flex: 1, minWidth: 0 },
  text: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.text },
  name: { ...typography.bodyStrong, fontSize: 14 },
  ago: { ...typography.small, fontSize: 12, color: colors.textMuted, marginTop: 2 },
});
