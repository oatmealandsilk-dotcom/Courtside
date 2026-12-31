import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, EmptyState, Screen, SegmentedControl } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { SectionPager } from '@/components/SectionPager';
import { relativeTime } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { CourtSpinner } from '@/components/CourtSpinner';
import { useLikedPosts, useSavedPosts, useUpvotedThreads } from '@/features/posts/useLoads';
import { colors, spacing, typography } from '@/theme';
import { openPost } from '@/features/navigation/openPost';
import { openDiscussions } from '@/features/navigation/discussionsTab';
import { DISCUSSIONS_IN_FEED } from '@/features/feed/webNewFeed';
import { wayOn } from '@/lib/wayOn';
import { shownName } from '@/features/people/shownName';

type Section = 'likes' | 'upvotes' | 'saved';
const SECTIONS: Section[] = ['likes', 'upvotes', 'saved'];
/** A section not yet on show is built only to a screenful, for the part that slides in mid-swipe (D10 review). */
const PEEK = 12;

/** Everything you have done, newest first — the way Instagram's activity log works. */
export default function Activity() {
  const { width } = useWindowDimensions();
  const styles = useThemedStyles(styleDefinitions);
  const { posts, questions, users, currentUserId, saved, blockedIds, actions } = useApp();
  // Everything bookmarked, however far back, as Saved asks for it: without it the number here was short until Saved had been opened.
  const loads = useSavedPosts();
  // Every like and upvote, however far back, the same way: the counts and lists had only what this device held (sweep Dec 15).
  const likedLoads = useLikedPosts();
  const upvotedLoads = useUpvotedThreads();
  const [section, setSection] = useState<Section>('likes');
  const [opened, setOpened] = useState<ReadonlySet<Section>>(() => new Set(['likes']));
  useEffect(() => {
    setOpened((was) => (was.has(section) ? was : new Set([...was, section])));
  }, [section]);

  const me = currentUserId ?? '';
  const byDate = <T extends { createdAt: string }>(items: T[]) =>
    [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const likedPosts = byDate(posts.filter((p) => p.likedBy.includes(me)));
  // The threads this device holds (their votes as they are now), then those only the full list found.
  const held = new Set(questions.map((q) => q.id));
  const found = actions.upvotedThreads().filter((q) => !held.has(q.id) && !blockedIds.includes(q.authorId));
  const upvoted = byDate([...questions, ...found].filter((q) => q.votedBy[me] === 1));
  const savedPosts = byDate(posts.filter((p) => saved.postIds.includes(p.id) && !p.removed));
  const savedQuestions = byDate(questions.filter((q) => saved.questionIds.includes(q.id) && !q.removed));

  const author = (id: string) => users.find((u) => u.id === id);

  const postRow = (post: (typeof posts)[number], icon: keyof typeof Ionicons.glyphMap) => {
    const who = author(post.authorId);
    return (
      <Pressable key={post.id} accessibilityRole="link" onPress={() => openPost(post)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        {/* The picture opens whoever posted it; the rest of the row still opens the post (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
        <FaceLink userId={post.authorId} name={who?.name}><Avatar name={who?.name ?? '?'} seed={who?.avatarSeed ?? post.id} size={40} /></FaceLink>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title} numberOfLines={2}>{post.body.trim() || (post.kind === 'clip' ? 'A clip' : 'A post')}</Text>
          <Text style={styles.meta} numberOfLines={1}>{who ? `${shownName(who)} · ` : ''}{relativeTime(post.createdAt)}</Text>
        </View>
        <Ionicons name={icon} size={17} color={colors.textFaint} />
      </Pressable>
    );
  };

  const questionRow = (question: (typeof questions)[number], icon: keyof typeof Ionicons.glyphMap) => {
    const who = author(question.authorId);
    return (
      <Pressable key={question.id} accessibilityRole="link" onPress={() => router.push(`/question/${question.id}`)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        <FaceLink userId={question.authorId} name={who?.name}><Avatar name={who?.name ?? '?'} seed={who?.avatarSeed ?? question.id} size={40} /></FaceLink>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title} numberOfLines={2}>{question.title}</Text>
          <Text style={styles.meta} numberOfLines={1}>{who ? `${shownName(who)} · ` : ''}{relativeTime(question.createdAt)}</Text>
        </View>
        <Ionicons name={icon} size={17} color={colors.textFaint} />
      </Pressable>
    );
  };

  // Each with its own mark and a way on, as the Saved page has.
  const empties = {
    likes: { icon: 'heart-outline', title: 'No likes yet', body: 'Posts you like show up here.', action: wayOn.browseFeed },
    upvotes: { icon: 'arrow-up-outline', title: 'No upvotes yet', body: 'Threads you upvote show up here.', action: { label: DISCUSSIONS_IN_FEED ? 'Browse Discussions' : 'Browse Community', onPress: () => openDiscussions() } },
    saved: { icon: 'bookmark-outline', title: 'Nothing saved yet', body: 'Tap the bookmark on a post or thread to keep it.', action: wayOn.browseFeed },
  } as const;

  // Each section is its own pane, side by side, slid between (Oct 20 sweep, as Profile's sections do).
  const pane = (which: Section) => {
    const all =
      which === 'likes' ? likedPosts.map((p) => postRow(p, 'heart'))
      : which === 'upvotes' ? upvoted.map((q) => questionRow(q, 'arrow-up'))
      : [...savedPosts.map((p) => postRow(p, 'bookmark')), ...savedQuestions.map((q) => questionRow(q, 'bookmark'))];
    const rows = opened.has(which) ? all : all.slice(0, PEEK);
    const empty = empties[which];
    // Never "none" of something still on its way, or that could not be read.
    const asked = which === 'likes' ? likedLoads : which === 'upvotes' ? upvotedLoads : loads;
    const failed = which === 'likes' ? 'Couldn’t load your likes' : which === 'upvotes' ? 'Couldn’t load your upvotes' : 'Couldn’t load what you saved';
    if (!rows.length && asked.state === 'loading') return <View style={styles.wait}><CourtSpinner size={28} /></View>;
    if (!rows.length && asked.state === 'failed') return <EmptyState icon="cloud-offline-outline" title={failed} body="Check your connection and try again." action={{ label: 'Try again', onPress: asked.retry }} />;
    return <View>{rows.length ? rows : <EmptyState {...empty} />}</View>;
  };

  // On a small phone the dot goes, so "Upvotes 2" stays whole.
  const gap = width < 360 ? ' ' : ' · ';
  // A number only once all of them are here, as on Saved: never "0" of what is still on its way or could not be read. Known
  // once, it stays while they are asked for again.
  const known = useRef<Record<Section, boolean>>({ likes: false, upvotes: false, saved: false });
  if (likedLoads.state === 'done') known.current.likes = true;
  if (upvotedLoads.state === 'done') known.current.upvotes = true;
  if (loads.state === 'done') known.current.saved = true;
  const count = (which: Section, n: number) => (known.current[which] ? `${gap}${n}` : '');
  return (
    <Screen title="Your activity" compactTitle onBack={() => goBack()}>
      <View style={{ paddingBottom: spacing.lg }}>
        <SegmentedControl<Section>
          slide
          calm
          small={width < 360}
          value={section}
          onChange={setSection}
          segments={[
            { value: 'likes', label: `Likes${count('likes', likedPosts.length)}` },
            { value: 'upvotes', label: `Upvotes${count('upvotes', upvoted.length)}` },
            { value: 'saved', label: `Saved${count('saved', savedPosts.length + savedQuestions.length)}` },
          ]}
        />
      </View>
      {/* Each pane stays built once opened, so one swiped or tapped back to is there at once, never drawn again from the top. */}
      <SectionPager index={SECTIONS.indexOf(section)} panes={SECTIONS.map(pane)} depth={1} edgeBack slideOnTap keepMounted bleed={spacing.lg} onIndex={(i) => setSection(SECTIONS[i])} />
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  wait: { alignItems: 'center', paddingVertical: 60 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  // Under a finger, the tint Settings' rows take.
  rowPressed: { backgroundColor: colors.surfaceAlt },
  title: { ...typography.body, color: colors.text, lineHeight: 20 },
  meta: { ...typography.small, color: colors.textFaint },
});
