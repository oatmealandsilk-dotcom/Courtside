import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

import { declinedWords } from '@/features/players/ratingProof';
import { ratingText } from '@/features/players/tennisProfile';
import * as haptics from '@/lib/haptics';
import { PRESS_DIM } from '@/theme/press';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';

/** Where "Not now" is kept, per account: the state it was said to, so a later "not approved" still asks once. */
const laterKey = (me: string) => `courtside-rating-link-later:${me}`;

/**
 * The one calm ask on your own Profile (Dec 16; migration 241) when your rating is above the line and has no link yet,
 * or an admin turned the link down: "Add your rating link". It opens the rating's own page. Not now puts it away for
 * good on this phone (Edit profile still has the box); a "not approved" that comes later asks once more. Never a push
 * alert or an email. The same card as Profile's "Connect your watch".
 */
export function RatingProofCard() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const claim = currentUser?.profile.ratingClaim;
  const asks = claim && claim.status !== 'pending' ? claim.status : null;
  const me = currentUser?.id;
  // What Not now was said to (null: not read yet).
  const [later, setLater] = useState<string | null>(null);
  useEffect(() => {
    if (!me) return undefined;
    let live = true;
    AsyncStorage.getItem(laterKey(me)).then((v) => { if (live) setLater(v ?? ''); }, () => { if (live) setLater(''); });
    return () => { live = false; };
  }, [me]);
  if (!currentUser || !asks || later === null || later === asks) return null;
  const close = () => {
    haptics.tap();
    setLater(asks);
    void AsyncStorage.setItem(laterKey(currentUser.id), asks).catch(() => undefined);
  };
  const p = currentUser.profile;
  const number = `${p.skillSystem === 'UTR' ? 'UTR' : 'NTRP'} ${ratingText(p)}`;
  const title = asks === 'declined' ? 'Your rating wasn’t approved' : 'Add your rating link';
  const line = asks === 'declined'
    ? declinedWords(claim?.note)
    : p.skillSystem === 'UTR' ? `Your ${number} shows as “Not verified” until we check your UTR profile.`
    : `Only you see your ${number} until we check your UTR or USTA profile.`;
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${title}. ${line}`} onPress={() => router.push('/rating-proof')} style={({ pressed }) => [styles.rowMain, pressed && { opacity: PRESS_DIM }]}>
        <Ionicons name="link-outline" size={20} color={colors.brand} />
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowTitle}>{title}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowMeta}>{line}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Not now: add your rating link later" hitSlop={6} onPress={close} style={({ pressed }) => [styles.notNow, pressed && { opacity: PRESS_DIM }]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.notNowText}>Not now</Text>
      </Pressable>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The same card as Profile's "Connect your watch" (features/activity/ConnectCard).
  row: { marginTop: 16, borderRadius: corner(16), backgroundColor: colors.brandDim, flexDirection: 'row', alignItems: 'center' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingLeft: 14 },
  rowTitle: { ...typography.smallStrong, fontSize: 14, color: colors.text },
  rowMeta: { fontSize: 12, color: colors.textMuted, lineHeight: 19 },
  notNow: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  notNowText: { ...typography.smallStrong, fontSize: 13, color: colors.textMuted },
});
