import { useThemedStyles } from '@/theme/ThemeProvider';
import { plainList } from '@/components/plain/settingsCard';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { PickBox, PickMark } from '@/components/PickEase';
import Ionicons from '@expo/vector-icons/Ionicons';
import { goBack } from '@/lib/goBack';

import { Screen } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import type { AutoLogAudience } from '@/data/types';
import { AUDIENCES, AUDIENCE_LABEL, AUDIENCE_LINE, friendsAtMost } from '@/features/activity/autoLogSharing';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';

/**
 * Settings → "Sessions that log themselves" (migration 193; owner, Oct 27:
 * "mutuals can see, no private, its just mutual or public", then "mutuals
 * default"). Who sees the tennis your tracker logs for you: Friends (people
 * you follow who follow you back), Public (whoever can see your posts) or
 * Only me. Under 18, or with no birthday given: Friends or Only me.
 *
 * A tap saves at once, for the sessions already logged too. Not chosen yet
 * (review, Oct 28): no circle is filled, and only you see them, so the tap
 * that releases them is never one on a circle that already looked chosen. It
 * is also the clear yes Apple Health's sessions wait for (Apple's 5.1.3).
 */
export default function AutoLogSharing() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, autoLogSharing, currentUser } = useApp();
  const friendsOnly = friendsAtMost(currentUser);
  const choices = AUDIENCES.filter((a) => !(friendsOnly && a === 'public'));
  // Not chosen yet: nothing filled (the note under the list says only you see them until you do).
  const now: AutoLogAudience | null = autoLogSharing ? (autoLogSharing === 'public' && friendsOnly ? 'mutuals' : autoLogSharing) : null;
  const [busy, setBusy] = useState<AutoLogAudience | null>(null);
  const [error, setError] = useState('');

  const save = async (v: AutoLogAudience) => {
    if (busy) return;
    setError('');
    // Already this, and chosen (never chosen: the tap is the choice, so it is saved).
    if (autoLogSharing === v) return;
    setBusy(v);
    const ok = await actions.setAutoLogSharing(v);
    setBusy(null);
    if (!ok) setError('Couldn’t save that. Try again.');
  };

  return (
    <Screen title="Sessions that log themselves" compactTitle onBack={() => goBack()}>
      <Text style={styles.lead}>Who sees the tennis your Apple Watch, WHOOP, Fitbit or other tracker logs for you.</Text>
      <View style={styles.card} accessibilityRole="radiogroup">
        {choices.map((c, i) => {
          const on = now === c;
          return (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, busy: busy === c }}
              accessibilityLabel={`${AUDIENCE_LABEL[c]}. ${AUDIENCE_LINE[c]}`}
              onPress={() => { void save(c); }}
              style={({ pressed }) => [styles.row, i > 0 && styles.rowBorder, pressed && { backgroundColor: colors.surfaceAlt }]}
            >
              <Ionicons name={ICON[c]} size={19} color={colors.textMuted} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={styles.rowLabel}>{AUDIENCE_LABEL[c]}</Text>
                <Text style={styles.rowDetail}>{AUDIENCE_LINE[c]}</Text>
              </View>
              {busy === c ? <ActivityIndicator size="small" color={colors.textMuted} /> : (
                <PickBox style={[styles.radio, on && styles.radioOn]}><PickMark on={on}><View style={styles.radioDot} /></PickMark></PickBox>
              )}
            </Pressable>
          );
        })}
      </View>
      <Fold open={!!error}><Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text></Fold>
      {/* Never chosen: only you see them until a tap here (or on "Tennis logged") chooses (migration 193). */}
      {/* (Chosen, the line folds away and the words under it glide up: they jumped.) */}
      <Fold open={autoLogSharing === null}><Text style={[styles.note, styles.after]}>You haven’t chosen yet. Until you do, only you see them.</Text></Fold>
      {friendsOnly ? <Text style={[styles.note, styles.after]}>Under 18, or with no birthday given, only people you follow who follow you back can see them.</Text> : null}
      <View style={styles.facts}>
        {FACTS.map((text) => <Text key={text} style={styles.note}>{text}</Text>)}
      </View>
    </Screen>
  );
}

const ICON: Record<AutoLogAudience, keyof typeof Ionicons.glyphMap> = { mutuals: 'swap-horizontal-outline', public: 'globe-outline', private: 'lock-closed-outline' };

/** What is shown, said plainly before it is chosen. */
const FACTS = [
  'Tennis of 20 minutes or more logs itself. It shows in Activities and on your profile as a session: when, how long, and your heart rate, heart-rate zones and calories, at any age. Never where you played.',
  'Post it from “Tennis logged” to add the score, a photo or the court. That post goes to everyone who can see your posts.',
  'Connecting Apple Health never chooses this for you.',
];

const styleDefinitions = StyleSheet.create({
  // Quiet, the way Settings and Privacy read: short labels, flat grouped lists with a hairline edge.
  lead: { ...typography.small, color: colors.textMuted, paddingTop: spacing.md, paddingBottom: spacing.sm, lineHeight: 19 },
  card: plainList,
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 10, minHeight: 56 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowLabel: { ...typography.body, fontSize: 15, color: colors.text },
  rowDetail: { ...typography.small, fontSize: 13, color: colors.textFaint },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.brand },
  error: { ...typography.small, color: colors.danger, paddingHorizontal: spacing.sm, paddingTop: spacing.sm },
  facts: { gap: spacing.sm, paddingTop: spacing.md },
  note: { ...typography.small, color: colors.textFaint, lineHeight: 19 },
  after: { paddingTop: spacing.sm },
});
