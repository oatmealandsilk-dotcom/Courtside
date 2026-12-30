import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/ui';
import { GalleryCardSpread } from '@/features/activity/feedLooks/ActivitiesList';
import { usePostWide } from '@/features/feed/postWide';
import { SpreadComments } from '@/features/feed/SpreadComments';
import type { Post } from '@/data/types';
import { goBack } from '@/lib/goBack';
import { useApp, useUsers } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { colors, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** Room above and below the picture on the page: the header and a margin under it. */
const AROUND = 150;
/** The picture's tallest, so a very tall window still leaves the words beside it in reach. */
const TALLEST = 760;

/**
 * A post's own page on the website in the wide looks (features/feed/postWide, Dec 17, owner: "is there a way to utilize
 * more of the screen when vewiing a psot/activity though"): the picture as large as the window allows on the left; who
 * posted it, the title and numbers, the words, its newest comments, the buttons and the box to comment in on the right.
 */
export function PostSpreadPage({ post }: { post: Post }) {
  const styles = useThemedStyles(styleDefinitions);
  const users = useUsers();
  // From the app itself: useComments answers only inside the tabs, and this page is opened over them, so it showed none.
  const { comments } = useApp();
  const { height } = useWindowDimensions();
  const wide = usePostWide();
  const author = byId(users).get(post.authorId);
  if (!author) return null;
  // Its count (beside the comment button) says it has some before the words of them have arrived.
  const any = post.commentIds.length > 0 || comments.some((c) => c.postId === post.id && !c.parentId && !c.removed && !c.hiddenByWords);
  const openComments = () => router.push({ pathname: '/comments', params: { kind: 'post', id: post.id } });
  const foot = (
    <Pressable onPress={openComments} accessibilityRole="button" style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.addText}>{any ? 'Add a comment…' : 'Be the first to comment…'}</Text>
    </Pressable>
  );
  return (
    <Screen title="Post" compactTitle onBack={() => goBack()} column={wide.column}>
      <View style={styles.page}>
        <GalleryCardSpread post={post} author={author} width={wide.inner} height={Math.min(TALLEST, Math.max(420, height - AROUND))} aside={<SpreadComments postId={post.id} max={6} from={comments} />} foot={foot} />
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { paddingTop: spacing.sm, paddingBottom: spacing.xxl },
  // Dec 22 polish: the pill field's own look (DESIGN, Inputs: surface fill, 1px hairline, fully round), from the radius
  // token, so it reads as the comment box it opens rather than a ring drawn on the page.
  add: { marginTop: spacing.md, minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  addText: { ...typography.body, fontSize: 14, color: colors.textMuted },
  pressed: { opacity: 0.6 },
});
