import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Screen, Toggle } from '@/components/ui';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { notKnownAdult } from '@/features/players/age';
import { seenWords } from '@/features/players/mapPeople';
import {
  COURT_DETECT_ON, LIGHT_AFTER_MIN, LOG_AFTER_MIN, askCourtAlerts, askCourtLocation, detectMode, onCourtDetectChange, readCourtDetect, saveCourtDetect,
  type CourtDetectPrefs, type DetectMode,
} from '@/features/places/courtDetect';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';

/*
 * Settings → Privacy center → Court detection (Dec 22; src/features/places/courtDetect). Two switches, both off until
 * turned on here. Turning one on is the yes: Apple's own Location prompt comes straight from that tap (While Using,
 * then "Change to Always Allow?"), never at launch and never behind a card with Not now (Apple 5.1.1(iv)). Each
 * says what it does in a line; the line under them says how it works on this phone now, and how to change that.
 */
export default function CourtDetectScreen() {
  // Switched off for everyone (COURT_DETECT_ON): an old link lands on the Privacy center.
  return COURT_DETECT_ON ? <CourtDetect /> : <Redirect href="/privacy-center" />;
}

function CourtDetect() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, mapVisibility } = useApp();
  const [prefs, setPrefs] = useState<CourtDetectPrefs | null>(null);
  const [mode, setMode] = useState<DetectMode | 'denied'>('off');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setPrefs({ ...(await readCourtDetect()) });
    setMode(await detectMode());
  }, []);
  useEffect(() => {
    void refresh();
    // Back from the phone's Settings (Location changed there): the line under the switches says what is true now.
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    const off = onCourtDetectChange(() => { void refresh(); });
    return () => { sub.remove(); off(); };
  }, [refresh]);

  const flip = async (key: keyof CourtDetectPrefs, next: boolean) => {
    if (!prefs || busy) return;
    if (!next) {
      haptics.untap();
      await saveCourtDetect({ ...prefs, [key]: false });
      return;
    }
    if (key === 'lightUp' && currentUser && notKnownAdult(currentUser)) {
      showToast({ title: 'Lighting up courts is for players 18 and over', icon: 'information-circle-outline' });
      return;
    }
    if (key === 'lightUp' && mapVisibility === 'none') {
      showToast({ title: seenWords('You chose No one on the map', 'You chose No one'), body: 'Change it in Privacy first, then turn this on.', icon: 'information-circle-outline' });
      return;
    }
    setBusy(true);
    try {
      const got = await askCourtLocation();
      if (got === 'denied') { setMode('denied'); return; }
      // Session offers come as an alert; asked here, from this tap (with alerts off they wait in the app instead).
      if (key === 'logSessions') {
        await askCourtAlerts();
      }
      haptics.tap();
      await saveCourtDetect({ ...prefs, [key]: true });
    } finally {
      setBusy(false);
    }
  };

  const row = (key: keyof CourtDetectPrefs, icon: keyof typeof Ionicons.glyphMap, label: string, detail: string, first = false) => {
    const on = !!prefs?.[key];
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={detail}
        accessibilityState={{ checked: on, busy }}
        aria-checked={on}
        onPress={() => { void flip(key, !on); }}
        style={({ pressed }) => [styles.row, !first && styles.rowBorder, pressed && styles.rowPressed]}
      >
        <Ionicons name={icon} size={19} color={colors.textMuted} style={styles.rowIcon} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.rowLabel}>{label}</Text>
          <Text style={styles.rowDetail}>{detail}</Text>
        </View>
        <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Toggle value={on} onChange={() => undefined} accessibilityLabel={label} />
        </View>
      </Pressable>
    );
  };

  const anyOn = !!prefs && (prefs.lightUp || prefs.logSessions);
  const how = mode === 'denied'
    ? { icon: 'alert-circle-outline' as const, line: 'Location is off for CourtSide, so nothing can be noticed. Turn it on in your phone’s Settings.', settings: true }
    : !anyOn ? null
      : mode === 'pocket'
        ? { icon: 'checkmark-circle-outline' as const, line: 'Works with CourtSide closed (Location: Always). Your phone only wakes it when you reach or leave a court.', settings: false }
        : { icon: 'phone-portrait-outline' as const, line: 'Works while CourtSide is open. To have it work with the app closed, set Location to Always for CourtSide.', settings: true };

  return (
    <Screen title="Court detection" compactTitle onBack={() => goBack()}>
      <Text style={styles.lead}>Let CourtSide notice when you’re at a tennis court. Both are off until you turn them on.</Text>
      <View style={styles.card}>
        {row('lightUp', 'flashlight-outline', 'Light up courts I’m at',
          `After ${LIGHT_AFTER_MIN} minutes at a court, it glows on the map and counts you, with no name. Friends see it’s you only if you tap “I’m playing here”.`, true)}
        {row('logSessions', 'tennisball-outline', 'Offer to log my sessions',
          `Leave a court after ${LOG_AFTER_MIN} minutes or more and you’re asked “Log your tennis?”. Nothing is posted or shared by itself.`)}
      </View>
      {how ? (
        <View style={styles.how}>
          <Ionicons name={how.icon} size={16} color={colors.textMuted} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={styles.howText}>{how.line}</Text>
            {how.settings ? (
              <Pressable accessibilityRole="link" onPress={() => { void Linking.openSettings().catch(() => undefined); }} hitSlop={8}>
                <Text style={styles.howLink}>Open Settings</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      <Text style={styles.note}>
        Your location is checked only to see whether you’re at a court. Where you are is never kept, sold or used for ads, and leaving a court takes you off it at once. Turning these off stops it straight away.
      </Text>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  lead: { ...typography.body, fontSize: 15, color: colors.textMuted, paddingHorizontal: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.md },
  card: { borderRadius: corner(16), backgroundColor: colors.surface, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 12, minHeight: 56 },
  rowIcon: { alignSelf: 'flex-start', marginTop: 2 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  rowLabel: { ...typography.body, fontSize: 15, color: colors.text },
  rowDetail: { ...typography.small, fontSize: 13, lineHeight: 18, color: colors.textFaint },
  how: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingTop: spacing.md },
  howText: { ...typography.small, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  howLink: { ...typography.small, ...font('600'), fontSize: 13, color: colors.brand },
  note: { ...typography.small, fontSize: 13, lineHeight: 18, color: colors.textFaint, paddingHorizontal: spacing.sm, paddingTop: spacing.lg },
});
