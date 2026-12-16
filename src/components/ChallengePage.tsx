import { PRESS_DIM } from '@/theme/press';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { ChallengeEntries } from '@/components/ChallengeEntries';
import { Wash } from '@/components/Wash';
import { challengeFor, entriesFor, timeLeft, type Challenge } from '@/features/challenge/weekly';
import { useDemotedPosts } from '@/features/feed/demoted';
import { useTagPosting } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { corner } from '@/theme/look';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { shownName } from '@/features/people/shownName';

/**
 * Enters the challenge: the Create box opens straight onto your videos (a
 * challenge takes a clip, nothing else), with the tag already in the caption.
 */
export const enterChallenge = (challenge: Challenge) => router.push({ pathname: '/compose', params: { challenge: challenge.tag } });

/**
 * This week's challenge, as a page of the Home feed: the prompt, the top
 * three entries so far, and a way in. Its top clips follow it in the feed.
 */
export function ChallengePage({ challenge, snug = false }: { challenge: Challenge; /** As TipPage's: as tall as its words, with even air. */ snug?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { posts, users } = useApp();
  // One an admin pushed to the bottom stands after all the others (never your own: the list leaves those out).
  const demoted = useDemotedPosts();
  const entries = useMemo(() => entriesFor(challenge, posts, demoted), [challenge, posts, demoted]);
  // Its top three: never one pushed to the bottom (unless there is nothing else to show).
  const featured = useMemo(() => entries.filter((p) => !demoted.has(p.id)), [entries, demoted]);
  // Your clip for it is still going up: the button says so (and waits) until
  // it lands and joins the entries, so it is not entered twice.
  const posting = useTagPosting(challenge.tag);
  const last = useMemo(() => {
    const previous = challengeFor(challenge.startsAt, -1);
    // Never one an admin pushed to the bottom: it is not featured, so it never "wins" either.
    const winner = entriesFor(previous, posts, demoted).find((p) => !demoted.has(p.id));
    const who = winner ? users.find((u) => u.id === winner.authorId) : undefined;
    return who ? { title: previous.title, who: shownName(who) } : null;
  }, [challenge, posts, users, demoted]);
  return (
    <View style={styles.page}>
      <Wash height={460} />
      <View style={[styles.center, snug && styles.snug]}>
        <View style={styles.column}>
          <View style={styles.head}>
            <View style={styles.eyebrow}>
              <Ionicons name="trophy-outline" size={14} color={colors.brand} />
              <Text style={styles.eyebrowText}>Weekly challenge · {timeLeft(challenge)}</Text>
            </View>
            <Text style={styles.title}>{challenge.title}</Text>
            <Text style={styles.lead}>{challenge.ask} Post a clip with <Text style={styles.tag}>#{challenge.tag}</Text> in the caption. The most-liked are featured here.</Text>
          </View>
          {entries.length ? (
            <ChallengeEntries entries={(featured.length ? featured : entries).slice(0, 3)} />
          ) : noBoxes(47) ? (
            // No boxes: the same line as plain words, no dashed box or icon around it.
            <Text style={styles.plainEmpty}>No entries yet. Yours could be the first.</Text>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="videocam-outline" size={20} color={colors.textFaint} />
              <Text style={styles.emptyText}>No entries yet. Yours could be the first.</Text>
            </View>
          )}
          {noBoxes(47) ? (
            // No boxes: ink, sized to its words, and See all as words.
            <View style={styles.plainActions}>
              <InkButton label={posting ? 'Your entry is posting…' : 'Enter with a clip'} accessibilityLabel={posting ? 'Your entry is posting' : `Enter the ${challenge.title} challenge with a clip`} disabled={posting} onPress={() => enterChallenge(challenge)} />
              {entries.length ? <TextAction label={entries.length > 3 ? `All ${entries.length}` : 'See all'} accessibilityLabel={`See all ${entries.length} entries`} onPress={() => router.push('/challenge')} /> : null}
            </View>
          ) : (
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={posting ? 'Your entry is posting' : `Enter the ${challenge.title} challenge with a clip`}
              accessibilityState={{ disabled: posting }}
              disabled={posting}
              onPress={() => enterChallenge(challenge)}
              style={({ pressed }) => [styles.primary, posting && styles.primaryBusy, pressed && { opacity: PRESS_DIM }]}
            >
              <Ionicons name={posting ? 'cloud-upload-outline' : 'add'} size={18} color={colors.brandInk} />
              <Text style={styles.primaryText} numberOfLines={1}>{posting ? 'Your entry is posting…' : 'Enter with a clip'}</Text>
            </Pressable>
            {entries.length ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`See all ${entries.length} entries`} onPress={() => router.push('/challenge')} style={({ pressed }) => [styles.secondary, pressed && { opacity: PRESS_DIM }]}>
                <Text style={styles.secondaryText}>{entries.length > 3 ? `All ${entries.length}` : 'See all'}</Text>
              </Pressable>
            ) : null}
          </View>
          )}
          {last ? <Text style={styles.last}>Last week, {last.title.toLowerCase()}: won by {last.who}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, alignSelf: 'stretch', backgroundColor: colors.bg, overflow: 'hidden' },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl },
  snug: { paddingVertical: spacing.xl },
  column: { alignSelf: 'center', width: '100%', maxWidth: 460, gap: spacing.lg },
  head: { gap: spacing.sm },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrowText: { ...typography.smallStrong, color: colors.brand },
  title: { ...typography.display, color: colors.text },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  tag: { ...font('600'), color: colors.text },
  empty: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg, borderRadius: corner(20), borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
  emptyText: { ...typography.small, color: colors.textMuted, flex: 1 },
  plainEmpty: { ...typography.body, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.sm },
  // The answer a generous step under the words (the column's 16 and 8 more), the words a tight group above it.
  plainActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  primary: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.brand },
  primaryBusy: { opacity: 0.6 },
  primaryText: { ...typography.bodyStrong, color: colors.brandInk },
  secondary: { height: 48, paddingHorizontal: 20, borderRadius: buttonShape.radius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...typography.bodyStrong, color: colors.text },
  last: { ...typography.caption, color: colors.textFaint, textAlign: 'center', letterSpacing: 0 },
});
