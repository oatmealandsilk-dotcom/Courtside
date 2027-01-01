import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Screen, Toggle } from '@/components/ui';
import { usePhotoBank } from '@/features/photoBank';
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
import { plainList } from '@/components/plain/settingsCard';
import { seenWords } from '@/features/players/mapPeople';
import { COURT_DETECT_ON } from '@/features/places/courtDetect';

// At /privacy-center, never /privacy: on the website /privacy is the policy's own page (public/privacy.html), so a
// reload or a shared link of this page brought the policy up instead (sweep Dec 15, round 2).
export default function PrivacyCentre() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, users, blockedIds, mutedIds, restComing, actions, mapLive, mapVisibility, teenMap, prefs, contactsFindableLive, cityBoardsVisible, cityBoards, autoLogSharing } = useApp();
  // City boards (migration 196), admins first, once the database has the switch. Your sessions count for your city
  // either way; off, nobody sees your name or clips there. A teen too (migration 197; owner, Oct 28: "Ok it shows
  // mutual"): a teen is named only to friends who follow each other with them, never to anyone else, and can say no.
  const teenBoards = !!currentUser && notKnownAdult(currentUser);
  const showCityBoards = cityBoardOn(currentUser) && !!currentUser && cityBoardsVisible !== null;
  const boardCity = Object.values(cityBoards).find((e) => e.board?.me.cityName)?.board?.me.cityName ?? null;
  const bank = usePhotoBank();
  const receipts = currentUser?.readReceiptsEnabled !== false;
  const boardsOn = cityBoardsVisible !== false;
  // Counted as their pages list them: the players this device has loaded (a count of 3 opened a list of 2, sweep Dec 15).
  // (While most of the players are still on their way, `restComing`, everyone on the list counts: "None" was not true then.)
  const blockedCount = restComing ? blockedIds.length : blockedIds.filter((id) => users.some((u) => u.id === id)).length;
  const mutedCount = restComing ? mutedIds.length : mutedIds.filter((id) => users.some((u) => u.id === id)).length;
  // The whole row is the switch, as in Settings: a press anywhere along it flips it, and the switch drawn in it only
  // shows it (tapping the words did nothing, sweep Dec 15).
  // Dec 22 polish: Settings' own row (app/settings.tsx), so the page it opens reads as part of it: the icon in a
  // fixed lead, and the words own the hairline, which runs from their left edge rather than across the icon.
  const lead = (icon: keyof typeof Ionicons.glyphMap, top = false) => (
    <View style={[styles.lead, top && styles.leadTop]}><Ionicons name={icon} size={20} color={colors.textMuted} /></View>
  );
  const switchRow = (icon: keyof typeof Ionicons.glyphMap, label: string, on: boolean, flip: (next: boolean) => void, words: React.ReactNode) => (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={() => flip(!on)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {lead(icon)}
      <View style={[styles.rowBody, styles.rowLine]}>
        {words}
        <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Toggle value={on} onChange={flip} accessibilityLabel={label} />
        </View>
      </View>
    </Pressable>
  );
  const link = (icon: keyof typeof Ionicons.glyphMap, label: string, value: string | undefined, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="link" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      {lead(icon)}
      <View style={[styles.rowBody, styles.rowLine]}>
        <Text style={styles.rowLabel}>{label}</Text>
        {value ? <Text style={styles.rowValue} numberOfLines={1}>{value}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </View>
    </Pressable>
  );

  return (
    <Screen title="Privacy center" compactTitle onBack={() => goBack()}>
      {/* A visitor (a public page) has no account for these to change. */}
      {currentUser ? <Text accessibilityRole="header" style={[styles.sectionTitle, styles.firstTitle]}>Your controls</Text> : null}
      {currentUser ? <View style={styles.card}>
        <View style={styles.row}>
          {lead('lock-closed-outline')}
          <View style={styles.rowBody}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Private account</Text>
              <Text style={styles.rowDetail}>Only followers see your posts</Text>
            </View>
            <Toggle value={!!currentUser?.isPrivate} onChange={actions.setPrivateAccount} accessibilityLabel="Private account" />
          </View>
        </View>
        {switchRow('checkmark-done-outline', 'Read receipts', receipts, (next) => {
          (next ? haptics.tap : haptics.untap)();
          actions.setReadReceiptsEnabled(next);
        }, <Text style={styles.rowLabel}>Read receipts</Text>)}
        {/* Oct 4: the same switch as in Settings (migration 89), shown once the database has it. */}
        {contactsFindableLive ? switchRow('person-add-outline', 'Let people find me from their contacts', prefs.contactsFindable, (next) => actions.setPref('contactsFindable', next), (
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Let people find me from their contacts</Text>
            <Text style={styles.rowDetail}>By your phone number or email</Text>
          </View>
        )) : null}
        {showCityBoards ? switchRow('podium-outline', 'Show me on city boards', boardsOn, (next) => {
          (next ? haptics.tap : haptics.untap)();
          // Not saved: the switch goes back, and says why (as Read receipts does).
          void actions.setCityBoardsVisible(next).then((ok) => {
            if (!ok) showToast({ title: 'Couldn’t change city boards', body: 'Check your connection and try again.', icon: 'cloud-offline-outline' });
          });
        }, (
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Show me on city boards</Text>
            <Text style={styles.rowDetail}>
              {teenBoards
                ? `Only friends who follow each other with you see your name there. Your sessions always count for ${boardCity ?? 'your city'}. Off: friends don’t see you either.`
                : `Your sessions always count for ${boardCity ?? 'your city'}. Off: your name and clips stay off the boards.`}
            </Text>
          </View>
        )) : null}
        {/* Who sees your check-ins on the map (migration 189): Friends or No one. A teen too (78, 119). */}
        {canChooseVisibility(mapLive, currentUser, teenMap) ? link('location-outline', seenWords('Who can see you on the map', 'Who can see where you play'), visibilityLabel(mapVisibility, onTeenMap(currentUser, teenMap)), () => { void askWhoSeesYou('manage'); }) : null}
        {/* Court detection (Dec 22): light up courts you're at, offer to log sessions. iPhone app only (COURT_DETECT_ON). */}
        {COURT_DETECT_ON && currentUser ? link('locate-outline', 'Court detection', undefined, () => router.push('/court-detect')) : null}
        {/* Its switch is at the top of its own page (migration 312). */}
        {bank.status === 'ready' || bank.status === 'failed' ? link('images-outline', 'Photo bank on your profile', bank.status === 'failed' ? undefined : bank.open ? 'On' : 'Off', () => router.push('/photo-bank')) : null}
        {link('close-circle-outline', 'Blocked', String(blockedCount || 'None'), () => router.push('/blocked'))}
        {link('volume-mute-outline', 'Muted', String(mutedCount || 'None'), () => router.push('/muted'))}
        {link('time-outline', 'Your activity', undefined, () => router.push('/activity'))}
        {/* Who sees the tennis your tracker logs for you (migration 193): "Not chosen" (only you) until chosen. */}
        {autoLogSharing !== undefined ? link('pulse-outline', 'Sessions that log themselves', audienceValue(autoLogSharing, currentUser), () => router.push('/auto-log-sharing')) : null}
      </View> : null}

      {/* Flyby (migration 130): what "I'm playing here" leaves behind, said plainly. */}
      <Text accessibilityRole="header" style={[styles.sectionTitle, !currentUser && styles.firstTitle]}>Courts</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          {/* A paragraph, not a switch: its icon sits level with the first line rather than halfway down the words. */}
          {lead('people-outline', true)}
          <View style={styles.rowBody}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>“I’m playing here” is kept for 2 days</Text>
              <Text style={styles.rowDetail}>So friends who were at the same court that day can see you in Flyby: morning, afternoon or evening, never a time. Turn location off, or set {seenWords('who can see you on the map', 'who can see where you play')} to No one, and it’s gone. With activity status off, it isn’t shown. After the 2 days, a court’s visit count on city boards may hold one more, with no name.</Text>
            </View>
          </View>
        </View>
      </View>

      <Press accessibilityRole="link" onPress={() => openLegal('privacy')} hitSlop={8} style={styles.policy}>
        <Text style={styles.policyText}>{isSupabaseConfigured ? 'Read the full privacy policy' : 'Demo build: nothing leaves this device. Privacy policy'}</Text>
        <Ionicons name="open-outline" size={14} color={colors.textFaint} />
      </Press>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  // Dec 22 polish: Settings' grouped list exactly (app/settings.tsx): its section heads, its card, its rows with the
  // hairline inset past the icons, its value at the right. The page had drifted into a look of its own (square-ish
  // 16 corners, regular-weight heads, full-width rules, a 14pt line under each label that sat off the type scale).
  sectionTitle: { ...typography.bodyStrong, color: colors.text, paddingTop: spacing.xxl, paddingBottom: spacing.xs },
  // The page's first head starts right under its title: the room between two groups there read as something missing.
  firstTitle: { paddingTop: spacing.md },
  card: plainList,
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: spacing.lg },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  lead: { width: 26, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  // Level with the first line of a long paragraph (the row's top padding).
  leadTop: { justifyContent: 'flex-start', paddingTop: 11 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 50, paddingVertical: 11, paddingRight: spacing.lg },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowText: { flex: 1, gap: 1 },
  rowLabel: { ...typography.body, color: colors.text, flex: 1 },
  rowDetail: { ...typography.small, lineHeight: 18, color: colors.textFaint },
  // The values here are a word or two ("No one", "Not chosen"): shown whole while the label wraps beside them, and
  // never more than about half the row, so the label always keeps its room.
  rowValue: { ...typography.body, color: colors.textMuted, maxWidth: '45%', flexShrink: 0 },
  policy: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingTop: spacing.xl, paddingBottom: spacing.lg },
  policyText: { ...typography.small, color: colors.textFaint },
});
