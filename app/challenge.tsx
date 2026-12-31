import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { ChallengeEntries } from '@/components/ChallengeEntries';
import { enterChallenge } from '@/components/ChallengePage';
import { EmptyState, Screen } from '@/components/ui';
import { useChallenge } from '@/features/challenge/useChallenge';
import { entriesFor, timeLeft } from '@/features/challenge/weekly';
import { useDemotedPosts } from '@/features/feed/demoted';
import { goBack } from '@/lib/goBack';
import { useTagPosting } from '@/lib/uploads';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { InkButton, PlainPage } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** Every entry in this week's challenge, in its standing, with a way to enter. */
export default function ChallengeScreen() {
  const styles = useThemedStyles(styleDefinitions);
  const { posts } = useApp();
  const challenge = useChallenge();
  // One an admin pushed to the bottom stands after all the others (never your own: the list leaves those out).
  const demoted = useDemotedPosts();
  const entries = useMemo(() => entriesFor(challenge, posts, demoted), [challenge, posts, demoted]);
  // Your clip for it is still going up: it joins the list once it lands, and
  // until then the button says so (and waits), so it is not entered twice.
  const posting = useTagPosting(challenge.tag);
  return (
    <Screen title={challenge.title} compactTitle onBack={() => goBack()} fill={noBoxes(47) && !entries.length}>
      <View style={[styles.body, noBoxes(47) && !entries.length && styles.plainBody]}>
        <View style={styles.head}>
          <View style={styles.eyebrow}>
            <Ionicons name="trophy-outline" size={14} color={colors.brand} />
            <Text style={styles.eyebrowText}>Weekly challenge · {timeLeft(challenge)} · {entries.length} {entries.length === 1 ? 'entry' : 'entries'}</Text>
          </View>
          <Text style={styles.lead}>{challenge.ask} Post a clip with <Text style={styles.tag}>#{challenge.tag}</Text> in the caption. The most-liked are featured on the feed.</Text>
          {noBoxes(47) ? (
            // No boxes: ink, sized to its words, at the left under the words; no green slab.
            <View style={styles.plainRow}>
              <InkButton label={posting ? 'Your entry is posting…' : 'Enter with a clip'} accessibilityLabel={posting ? 'Your entry is posting' : `Enter the ${challenge.title} challenge with a clip`} disabled={posting} onPress={() => enterChallenge(challenge)} />
            </View>
          ) : (
          <Press
            accessibilityRole="button"
            accessibilityLabel={posting ? 'Your entry is posting' : `Enter the ${challenge.title} challenge with a clip`}
            accessibilityState={{ disabled: posting }}
            disabled={posting}
            onPress={() => enterChallenge(challenge)}
            style={[styles.primary, posting && styles.primaryBusy]}
          >
            <Ionicons name={posting ? 'cloud-upload-outline' : 'add'} size={18} color={posting ? colors.textMuted : colors.bg} />
            <Text style={[styles.primaryText, posting && styles.primaryTextBusy]}>{posting ? 'Your entry is posting…' : 'Enter with a clip'}</Text>
          </Press>
          )}
        </View>
        {entries.length ? <ChallengeEntries entries={entries} /> : noBoxes(47) ? (
          // No boxes (owner, Nov 28: "47 does not have to avoid the middle"): with no entries, the rest of the page is
          // one statement, so it sits centred in the space under the challenge, at that space's optical middle.
          <PlainPage center>
            <EmptyState spot={47} flush icon="videocam-outline" title={posting ? 'Yours is on its way' : 'No entries yet'} body={posting ? 'It shows here as soon as it has posted.' : 'Yours could be the first.'} />
          </PlainPage>
        ) : <EmptyState spot={47} icon="videocam-outline" title={posting ? 'Yours is on its way' : 'No entries yet'} body={posting ? 'It shows here as soon as it has posted.' : 'Yours could be the first.'} />}
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { gap: spacing.xl, paddingBottom: spacing.xxl },
  head: { gap: spacing.md },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrowText: { ...typography.smallStrong, color: colors.brand },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  tag: { ...font('600'), color: colors.text },
  // Dec 22 polish: painted as every other filled primary (ui/Button): the soft top edge and the small lift under it.
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text },
  // Not to be pressed while one posts: quiet grey, as every button that waits, never a faded black one.
  primaryBusy: { backgroundColor: colors.surfaceAlt },
  primaryTextBusy: { color: colors.textMuted },
  plainRow: { alignItems: 'flex-start', marginTop: spacing.sm },
  plainBody: { flexGrow: 1, paddingBottom: 0 },
  primaryText: { ...typography.bodyStrong, color: colors.bg },
});
