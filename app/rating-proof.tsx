import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button, EmptyState, Screen } from '@/components/ui';
import { CourtSpinner } from '@/components/CourtSpinner';
import { RatingProofField } from '@/components/RatingProofField';
import { goToTab } from '@/features/navigation/startTab';
import { proofLinkKept, proofLinkOk } from '@/features/players/ratingProof';
import { ratingText } from '@/features/players/tennisProfile';
import { goBack } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { setupLook } from '@/components/setup/SetupBits';
import { TextScale } from '@/theme/textScale';

/**
 * Your rating's link (Dec 16, owner: "any utr above 10 needs to link their utr or usta profile"; migration 241): opened
 * from the Profile card that asks once. Your number, who sees it, and the one box for your UTR or USTA profile link.
 * Sending it puts the check in front of an admin; once they approve it, the number shows on your profile for everyone.
 */
export default function RatingProof() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const profile = currentUser?.profile;
  const claim = profile?.ratingClaim;
  const [link, setLink] = useState(claim?.status === 'pending' ? claim.link ?? '' : '');
  const back = () => goBack('/profile');

  if (!currentUser || !profile) {
    return <Screen title="Your rating link" compactTitle onBack={back}><View style={styles.wait}><CourtSpinner size={28} /></View></Screen>;
  }
  if (!claim) {
    return (
      <Screen title="Your rating link" compactTitle onBack={back}>
        <EmptyState icon="checkmark-circle-outline" title="Nothing to check" body="Your rating shows on your profile." action={{ label: 'Go to your profile', onPress: () => goToTab('/profile') }} />
      </Screen>
    );
  }

  const system = profile.skillSystem === 'UTR' ? 'UTR' : 'NTRP';
  const ok = proofLinkOk(link);
  const same = ok && proofLinkKept(link) === claim.link && claim.status === 'pending';
  const send = () => {
    if (!ok || same) return;
    // Not sent (this session could not read your check): said so, and the page stays open to try again.
    if (!actions.sendRatingLink(link)) {
      showToast({ title: 'Couldn’t send your link', body: 'Check your connection, then try again.', icon: 'alert-circle-outline' });
      return;
    }
    showToast({ title: 'Link sent', body: system === 'UTR' ? 'We’ll check it soon. Until then, it shows as “Not verified”.' : 'We’ll check it soon. Until then, your profile doesn’t show your number.', icon: 'checkmark-circle-outline' });
    back();
  };
  const shown = claim.status === 'pending' ? 'Being checked' : claim.status === 'declined' ? 'Not approved' : 'Waiting for your link';

  return (
    <Screen title="Your rating link" compactTitle onBack={back}>
      <View style={styles.page}>
        {/* Your number and where it stands, as two rows of one list. */}
        <View style={styles.inset}>
          <View style={styles.row}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>Your rating</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowValue}>{`${system} ${ratingText(profile)}`}</Text>
          </View>
          <View style={styles.hairline} />
          <View style={styles.row}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowLabel}>On your profile</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.rowValue, styles.rowMuted]}>{shown}</Text>
          </View>
        </View>
        <RatingProofField value={link} onChangeText={setLink} claim={claim} system={system} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Only CourtSide’s team sees your link, to check your rating.</Text>
        <View style={styles.actions}>
          <Button label={same ? 'Sent' : 'Send link'} onPress={send} disabled={!ok || same} full />
          <Button label="Change my rating" variant="ghost" onPress={() => router.push('/edit-profile')} full />
        </View>
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  wait: { paddingVertical: 48, alignItems: 'center' },
  page: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  inset: { ...setupLook.inset },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: spacing.lg, gap: spacing.md },
  rowLabel: { ...typography.body, color: colors.textMuted, flex: 1 },
  rowValue: { ...typography.body, ...font('600'), color: colors.text, fontVariant: ['tabular-nums'] },
  rowMuted: { ...font('500'), color: colors.textMuted },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: spacing.lg },
  lead: { ...typography.small, lineHeight: 19, color: colors.textMuted },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
