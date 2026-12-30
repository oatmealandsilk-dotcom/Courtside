import { useThemedStyles } from '@/theme/ThemeProvider';
import { Press } from '@/components/Press';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { useNewQuestions } from '@/features/coaching/useNewQuestions';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { relativeTime } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';

/** For a coach: every open question, the ones with no reply yet at the top. */
export default function CoachInbox() {
  const { actions } = useApp();
  useNewQuestions();
  return (
    <Screen title="Questions for coaches" subtitle="Unanswered first" compactTitle onBack={() => goBack('/coaches')} onRefresh={isDesktopBrowser() ? undefined : actions.refresh}>
      <QuestionsPanel />
    </Screen>
  );
}

/** Free questions from players, unanswered first: this page and the studio's Questions tab. */
export function QuestionsPanel() {
  const styles = useThemedStyles(styleDefinitions);
  const { coachQuestions, users, currentUserId } = useApp();
  // A coach's own question is not work for them. One marked answered whose answer is gone since waits again, as the Coaching
  // tab counts it and its own page says (sweep Dec 30).
  const list = [...coachQuestions]
    .filter((q) => q.authorId !== currentUserId && (!q.resolved || !q.replyIds.length) && !q.removed)
    .sort((a, b) => (a.replyIds.length - b.replyIds.length) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return (
    <>
      {list.length === 0 ? (
        <EmptyState icon="chatbubbles-outline" title="Nothing waiting" body="New questions from players land here." />
      ) : <View>{list.map((q, index) => {
        const author = users.find((u) => u.id === q.authorId);
        const open = q.replyIds.length === 0;
        return (
          <Press key={q.id} accessibilityRole="link" onPress={() => router.push(`/coach-question/${q.id}`)} style={[styles.row, index > 0 && styles.line]}>
            {/* The picture opens the player who asked; the rest of the row still opens the question (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
            <FaceLink userId={q.authorId} name={author?.name}><Avatar grey name={author?.name ?? '?'} seed={author?.avatarSeed ?? q.id} uri={author?.avatarUrl} size={44} /></FaceLink>
            <View style={styles.words}>
              <Text style={styles.title} numberOfLines={2}>{q.title}</Text>
              {/* The whole row is the question; the name is not a second door. */}
              <Text style={styles.meta}>{author?.name ?? 'Player'} · {relativeTime(q.createdAt)} · {open ? <Text style={styles.open}>No answer yet</Text> : `${q.replyIds.length} ${q.replyIds.length === 1 ? 'answer' : 'answers'}`}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </Press>
        );
      })}</View>}
    </>
  );
}

const styleDefinitions = StyleSheet.create({
  // A lesson's own row (features/lessons/LessonRow), so the studio's tabs read as one page.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 66, paddingVertical: spacing.md },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  words: { flex: 1, minWidth: 0, gap: 1 },
  title: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  meta: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  open: { ...font('600'), color: colors.text },
});
