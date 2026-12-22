import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Screen, Toggle } from '@/components/ui';
import { useApp } from '@/store/AppContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { openLegal } from '@/lib/legal';
import { askWhoSeesYou, canChooseVisibility, onTeenMap, visibilityLabel } from '@/features/players/mapPrivacy';
import { audienceValue } from '@/features/activity/autoLogSharing';
import { cityBoardOn } from '@/features/cityBoard/flag';
import { notKnownAdult } from '@/features/players/age';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { mapWords } from '@/features/players/mapPeople';
import { COURT_DETECT_ON } from '@/features/places/courtDetect';

// At /privacy-center, never /privacy: on the website /privacy is the policy's own page (public/privacy.html), so a
// reload or a shared link of this page brought the policy up instead (sweep Dec 15, round 2).
export default function PrivacyCentre() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, users, blockedIds, mutedIds, actions, mapLive, mapVisibility, teenMap, prefs, contactsFindableLive, cityBoardsVisible, cityBoards, autoLogSharing } = useApp();
  // City boards (migration 196), admins first, once the database has the switch. Your sessions count for your city
  // either way; off, nobody sees your name or clips there. A teen too (migration 197; owner, Oct 28: "Ok it shows
  // mutual"): a teen is named only to friends who follow each other with them, never to anyone else, and can say no.
  const teenBoards = !!currentUser && notKnownAdult(currentUser);
  const showCityBoards = cityBoardOn(currentUser) && !!currentUser && cityBoardsVisible !== null;
  const boardCity = Object.values(cityBoards).find((e) => e.board?.me.cityName)?.board?.me.cityName ?? null;
  const receipts = currentUser?.readReceiptsEnabled !== false;
  const boardsOn = cityBoardsVisible !== false;
  // Counted as their pages list them: the players this device has loaded (a count of 3 opened a list of 2, sweep Dec 15).
  const blockedCount = blockedIds.filter((id) => users.some((u) => u.id === id)).length;
  const mutedCount = mutedIds.filter((id) => users.some((u) => u.id === id)).length;
  // The whole row is the switch, as in Settings: a press anywhere along it flips it, and the switch drawn in it only
  // shows it (tapping the words did nothing, sweep Dec 15).
  const switchRow = (label: string, on: boolean, flip: (next: boolean) => void, children: React.ReactNode) => (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={() => flip(!on)}
      style={({ pressed }) => [styles.row, styles.rowBorder, pressed && styles.rowPressed]}
    >
      {children}
      <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Toggle value={on} onChange={flip} accessibilityLabel={label} />
      </View>
    </Pressable>
  );
  const link = (icon: keyof typeof Ionicons.glyphMap, label: string, value: string | undefined, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="link" onPress={onPress} style={({ pressed }) => [styles.row, styles.rowBorder, pressed && { backgroundColor: colors.surfaceAlt }]}>
      <Ionicons name={icon} size={19} color={colors.textMuted} />
      <Text style={styles.rowLabel}>{label}</Text>
      {value ? <Text style={styles.rowDetail}>{value}</Text> : null}
      <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
    </Pressable>
  );

  return (
    <Screen title="Privacy" compactTitle onBack={() => goBack()}>
      <Text style={styles.sectionTitle}>Your controls</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Ionicons name="lock-closed-outline" size={19} color={colors.textMuted} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={styles.rowLabel}>Private account</Text>
            <Text style={styles.rowDetail}>Only followers see your posts</Text>
          </View>
          <Toggle value={!!currentUser?.isPrivate} onChange={actions.setPrivateAccount} accessibilityLabel="Private account" />
        </View>
        {switchRow('Read receipts', receipts, (next) => {
          (next ? haptics.tap : haptics.untap)();
          actions.setReadReceiptsEnabled(next);
        }, (
          <>
            <Ionicons name="checkmark-done-outline" size={19} color={colors.textMuted} />
            <Text style={styles.rowLabel}>Read receipts</Text>
          </>
        ))}
        {/* Oct 4: the same switch as in Settings (migration 89), shown once the database has it. */}
        {contactsFindableLive ? switchRow('Let people find me from their contacts', prefs.contactsFindable, (next) => actions.setPref('contactsFindable', next), (
          <>
            <Ionicons name="person-add-outline" size={19} color={colors.textMuted} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={styles.rowLabel}>Let people find me from their contacts</Text>
              <Text style={styles.rowDetail}>By your phone number or email</Text>
            </View>
          </>
        )) : null}
        {showCityBoards ? switchRow('Show me on city boards', boardsOn, (next) => {
          (next ? haptics.tap : haptics.untap)();
          // Not saved: the switch goes back, and says why (as Read receipts does).
          void actions.setCityBoardsVisible(next).then((ok) => {
            if (!ok) showToast({ title: 'Couldn’t change city boards', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
          });
        }, (
          <>
            <Ionicons name="podium-outline" size={19} color={colors.textMuted} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={styles.rowLabel}>Show me on city boards</Text>
              <Text style={styles.rowDetail}>
                {teenBoards
                  ? `Only friends who follow each other with you see your name there. Your sessions always count for ${boardCity ?? 'your city'}. Off: friends don’t see you either.`
                  : `Your sessions always count for ${boardCity ?? 'your city'}. Off: your name and clips stay off the boards.`}
              </Text>
            </View>
          </>
        )) : null}
        {/* Who sees your check-ins on the map (migration 189): Friends or No one. A teen too (78, 119). */}
        {canChooseVisibility(mapLive, currentUser, teenMap) ? link('location-outline', mapWords('Who can see you on the map', 'Who can see where you play'), visibilityLabel(mapVisibility, onTeenMap(currentUser, teenMap)), () => { void askWhoSeesYou('manage'); }) : null}
        {/* Court detection (Dec 22): light up courts you're at, offer to log sessions. iPhone app only (COURT_DETECT_ON). */}
        {COURT_DETECT_ON && currentUser ? link('locate-outline', 'Court detection', undefined, () => router.push('/court-detect')) : null}
        {link('close-circle-outline', 'Blocked', String(blockedCount || 'None'), () => router.push('/blocked'))}
        {link('volume-mute-outline', 'Muted', String(mutedCount || 'None'), () => router.push('/muted'))}
        {link('time-outline', 'Your activity', undefined, () => router.push('/activity'))}
        {/* Who sees the tennis your tracker logs for you (migration 193): "Not chosen" (only you) until chosen. */}
        {autoLogSharing !== undefined ? link('pulse-outline', 'Sessions that log themselves', audienceValue(autoLogSharing, currentUser), () => router.push('/auto-log-sharing')) : null}
      </View>

      {/* Flyby (migration 130): what "I'm playing here" leaves behind, said plainly. */}
      <Text style={styles.sectionTitle}>Courts</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Ionicons name="people-outline" size={19} color={colors.textMuted} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={styles.rowLabel}>“I’m playing here” is kept for 2 days</Text>
            <Text style={styles.rowDetail}>So friends who were at the same court that day can see you in Flyby. Never a time, only morning, afternoon or evening. Location off, or {mapWords('No one on the map', 'Who can see where you play set to No one')}, it’s gone; activity status off, it isn’t shown. After that, a court’s visit count on city boards may hold one more, with no name.</Text>
          </View>
        </View>
      </View>

      <Pressable accessibilityRole="link" onPress={() => openLegal('privacy')} hitSlop={8} style={styles.policy}>
        <Text style={styles.policyText}>{isSupabaseConfigured ? 'Read the full privacy policy' : 'Demo build: nothing leaves this device. Privacy policy'}</Text>
        <Ionicons name="open-outline" size={14} color={colors.textFaint} />
      </Pressable>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  // Quiet, the way Settings reads: short labels, the value at the right,
  // flat grouped lists with a hairline edge instead of a raised shadow.
  sectionTitle: { ...typography.small, color: colors.textFaint, paddingHorizontal: spacing.sm, paddingTop: spacing.lg, paddingBottom: 6 },
  card: { borderRadius: corner(16), backgroundColor: colors.surface, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 10, minHeight: 48 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  rowLabel: { ...typography.body, fontSize: 15, color: colors.text, flex: 1 },
  rowDetail: { ...typography.small, fontSize: 14, color: colors.textFaint },
  policy: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingTop: spacing.xl, paddingBottom: spacing.lg },
  policyText: { ...typography.small, color: colors.textFaint },
});
