import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, EmptyState, Screen, SegmentedControl } from '@/components/ui';
import { SectionPager } from '@/components/SectionPager';
import { relativeTime } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { CourtSpinner } from '@/components/CourtSpinner';
import { useSavedPosts } from '@/features/posts/useLoads';
import { colors, spacing, typography } from '@/theme';
import { openPost } from '@/features/navigation/openPost';
import { shownName } from '@/features/people/shownName';

type Section = 'likes' | 'upvotes' | 'saved';
const SECTIONS: Section[] = ['likes', 'upvotes', 'saved'];
/** A section not yet on show is built only to a screenful, for the part that slides in mid-swipe (D10 review). */
const PEEK = 12;

/** Everything you have done, newest first — the way Instagram's activity log works. */
export default function Activity() {
  const styles = useThemedStyles(styleDefinitions);
  const { posts, questions, users, currentUserId, saved } = useApp();
  // Everything bookmarked, however far back, as Saved asks for it: without it the number here was short until Saved had been opened.
  const loads = useSavedPosts();
  const [section, setSection] = useState<Section>('likes');
  const [opened, setOpened] = useState<ReadonlySet<Section>>(() => new Set(['likes']));
  useEffect(() => {
    setOpened((was) => (was.has(section) ? was : new Set([...was, section])));
  }, [section]);

  const me = currentUserId ?? '';
  const byDate = <T extends { createdAt: string }>(items: T[]) =>
    [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const likedPosts = byDate(posts.filter((p) => p.likedBy.includes(me)));
  const upvoted = byDate(questions.filter((q) => q.votedBy[me] === 1));
  const savedPosts = byDate(posts.filter((p) => saved.postIds.includes(p.id) && !p.removed));
  const savedQuestions = byDate(questions.filter((q) => saved.questionIds.includes(q.id) && !q.removed));

  const author = (id: string) => users.find((u) => u.id === id);

  const postRow = (post: (typeof posts)[number], icon: keyof typeof Ionicons.glyphMap) => {
    const who = author(post.authorId);
    return (
      <Pressable key={post.id} accessibilityRole="link" onPress={() => openPost(post)} style={styles.row}>
        <Avatar name={who?.name ?? '?'} seed={who?.avatarSeed ?? post.id} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title} numberOfLines={2}>{post.body}</Text>
          <Text style={styles.meta} numberOfLines={1}>{who ? `${shownName(who)} · ` : ''}{relativeTime(post.createdAt)}</Text>
        </View>
        <Ionicons name={icon} size={17} color={colors.textFaint} />
      </Pressable>
    );
  };

  const questionRow = (question: (typeof questions)[number], icon: keyof typeof Ionicons.glyphMap) => {
    const who = author(question.authorId);
    return (
      <Pressable key={question.id} accessibilityRole="link" onPress={() => router.push(`/question/${question.id}`)} style={styles.row}>
        <Avatar name={who?.name ?? '?'} seed={who?.avatarSeed ?? question.id} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title} numberOfLines={2}>{question.title}</Text>
          <Text style={styles.meta} numberOfLines={1}>{who ? `${shownName(who)} · ` : ''}{relativeTime(question.createdAt)}</Text>
        </View>
        <Ionicons name={icon} size={17} color={colors.textFaint} />
      </Pressable>
    );
  };

  const empties = {
    likes: { title: 'No likes yet', body: 'Posts you like show up here.' },
    upvotes: { title: 'No upvotes yet', body: 'Discussions you upvote show up here.' },
    saved: { title: 'Nothing saved', body: 'Tap the bookmark on a post or thread to keep it.' },
  };

  // Each section is its own pane, side by side, slid between (Oct 20 sweep, as Profile's sections do).
  const pane = (which: Section) => {
    const all =
      which === 'likes' ? likedPosts.map((p) => postRow(p, 'heart'))
      : which === 'upvotes' ? upvoted.map((q) => questionRow(q, 'arrow-up'))
      : [...savedPosts.map((p) => postRow(p, 'bookmark')), ...savedQuestions.map((q) => questionRow(q, 'bookmark'))];
    const rows = opened.has(which) ? all : all.slice(0, PEEK);
    const empty = empties[which];
    if (!rows.length && which === 'saved' && loads.state === 'loading') return <View style={styles.wait}><CourtSpinner size={28} /></View>;
    if (!rows.length && which === 'saved' && loads.state === 'failed') return <EmptyState icon="cloud-offline-outline" title="Couldn’t load your saved posts" body="Check your connection and try again." action={{ label: 'Try again', onPress: loads.retry }} />;
    return <View>{rows.length ? rows : <EmptyState icon="time-outline" title={empty.title} body={empty.body} />}</View>;
  };

  return (
    <Screen title="Your activity" compactTitle onBack={() => goBack()}>
      <View style={{ paddingBottom: spacing.lg }}>
        <SegmentedControl<Section>
          slide
          calm
          value={section}
          onChange={setSection}
          segments={[
            { value: 'likes', label: `Likes · ${likedPosts.length}` },
            { value: 'upvotes', label: `Upvotes · ${upvoted.length}` },
            { value: 'saved', label: `Saved · ${savedPosts.length + savedQuestions.length}` },
          ]}
        />
      </View>
      <SectionPager index={SECTIONS.indexOf(section)} panes={SECTIONS.map(pane)} depth={1} edgeBack slideOnTap bleed={spacing.lg} onIndex={(i) => setSection(SECTIONS[i])} />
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
  title: { ...typography.body, color: colors.text, lineHeight: 20 },
  meta: { ...typography.small, color: colors.textFaint },
});
