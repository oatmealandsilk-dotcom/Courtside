import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Toggle } from '@/components/ui';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';

/**
 * An affiliate's own yes to their tracker proving the hits they play, for their points (migration 278; Dec 28, owner:
 * posting a session "with like fitness tracker thing because ... that's like tracked"). Off until they turn it on: health
 * data is only used for this with permission (Apple 5.1.3), and hits still count, for less, without it (5.1.2(i)).
 * Draws nothing until the server says there is a switch to show.
 */
export function TrackerProof() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    void actions.fetchTrackerProof().then((v) => { if (!gone) setOn(v); });
    return () => { gone = true; };
  }, [actions]);
  if (on === null) return null;

  const flip = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    setOn(next);
    try {
      setOn(await actions.setTrackerProof(next));
    } catch (e) {
      // The save may have landed and only its answer been lost: ask again before putting the switch back.
      const now = await actions.fetchTrackerProof();
      setOn(now ?? !next);
      showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'cloud-offline-outline' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text style={styles.title}>Prove hits with my tracker</Text>
        <Toggle value={on} onChange={(v) => { void flip(v); }} disabled={busy} accessibilityLabel="Prove hits with my tracker" />
      </View>
      <Text style={styles.text}>
        Hits you play earn affiliate points. With this on, CourtSide keeps which days your watch or band recorded tennis, with a heart rate, and which hits it was during. It backs up your hits, session posts and Up to hit days. Our admins never see your heart rate or times. Turn it off and we delete it, and those points go. Without it, a hit still counts for fewer points when you and the other player both say you played.
      </Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.xs, paddingHorizontal: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  title: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  text: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
});
