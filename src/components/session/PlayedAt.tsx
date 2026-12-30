import { PRESS_DIM } from '@/theme/press';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';

import { getPosition, isRoughFix } from '@/lib/geo';
import { fetchCourts, peekCourts, type Court } from '@/features/players/courts';
import { courtAt } from '@/features/places/courtReach';
import { LIT_DAYS } from '@/features/places/playedToday';
import { readCourtDetect } from '@/features/places/courtDetect';
import { localDay } from '@/features/practice/stats';
import * as haptics from '@/lib/haptics';
import { Section } from '@/components/sheet/SheetForm';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';

/** Where a session was played, and whether it lights that court (Dec 22). `cleared`, `switched`: the person took the court off, or moved the switch, themselves. */
export type PlayedAtValue = { court: { id: string; name: string } | null; light: boolean; cleared?: boolean; switched?: boolean };

/** The last answer to "Light it up", kept on this phone so it stays automatic once chosen. */
const LIGHT_KEY = 'courtside-light-logged';

/** Days between a session's day and today (0: today). */
const daysAgo = (day: string) => Math.round((Date.parse(`${localDay(new Date())}T12:00:00`) - Date.parse(`${day}T12:00:00`)) / 86_400_000);

/**
 * "Played at" on Log a session (Dec 22, owner: "If u log a session somewhere … it should light up the court you were
 * at cause it's prolly the court you were at … if you log a session manually … if it is [from today], then it will light
 * it up yellow"). The court comes from where the session came from (a hit, Court detection's "Log your tennis at…"), or,
 * for a session played today, from where the phone is now (courtAt, asked quietly, never prompting). × clears it.
 *
 * Under it, "Light it up": the court glows gold on the map for a few days, as a public post there does (court_played_today,
 * migration 260), with no name, face or count, to anyone. On only for adults, and the person's own choice: it starts on if
 * they turned on Light up courts I'm at (Court detection), else as they last left it, off the first time.
 */
export function PlayedAt({ day, adult, given, value, onChange }: {
  /** The session's day, YYYY-MM-DD (local). */
  day: string;
  /** Teens never light a court (the server refuses too). */
  adult: boolean;
  /** A court the session already has (a hit, Court detection). */
  given?: { id: string; name: string } | null;
  value: PlayedAtValue;
  onChange: (next: PlayedAtValue) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const [looked, setLooked] = useState(false);
  const ago = daysAgo(day);
  const recent = ago >= 0 && ago <= LIT_DAYS;
  const latest = useRef(value);
  latest.current = value;

  // The court: given, else (played today) where you are now. Asked once.
  useEffect(() => {
    let live = true;
    (async () => {
      let court = given ?? null;
      if (!court && ago === 0 && !latest.current.cleared) {
        const fix = await getPosition({ quiet: true, recentMs: 15 * 60_000 }).catch(() => null);
        // Never guessed from a spot that may be miles off (sweep Dec 30).
        if (fix?.ok && !isRoughFix(fix)) {
          const at = { lat: fix.lat, lng: fix.lng };
          const list = peekCourts(at) ?? (await fetchCourts(at).catch(() => [] as Court[]));
          const found = courtAt(at, list);
          if (found) court = { id: found.id, name: found.name || 'this court' };
        }
      }
      let light = false;
      if (adult) {
        const prefs = await readCourtDetect().catch(() => null);
        const last = await AsyncStorage.getItem(LIGHT_KEY).catch(() => null);
        light = prefs?.lightUp === true || last === '1';
      }
      // What the person chose here themselves stays, whatever the day is changed to.
      const { cleared, switched, light: chosen } = latest.current;
      if (live) { setLooked(true); onChange({ ...latest.current, court: cleared ? null : court, light: switched ? chosen : light }); }
    })();
    return () => { live = false; };
  }, [given?.id, ago === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!looked || !value.court) return null;
  const setLight = (on: boolean) => {
    haptics.tap();
    void AsyncStorage.setItem(LIGHT_KEY, on ? '1' : '0').catch(() => undefined);
    onChange({ ...value, light: on, switched: true });
  };
  const canLight = adult && recent;
  return (
    <Section title="Where">
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Ionicons name="location-outline" size={18} color={colors.brand} />
        <Text style={styles.name} numberOfLines={1}>{value.court.name}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Not at ${value.court.name}`}
          hitSlop={10}
          onPress={() => { haptics.untap(); onChange({ ...value, court: null, cleared: true }); }}
          style={({ pressed }) => [styles.x, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
      {canLight ? (
        <View style={styles.row}>
          <View style={styles.words}>
            <Text style={styles.label}>Light it up</Text>
            <Text style={styles.sub}>Glows gold on the map{ago === 0 ? ' today' : ''}, with no name on it.</Text>
          </View>
          <Switch
            accessibilityLabel={`Light up ${value.court.name}`}
            value={value.light}
            onValueChange={setLight}
            trackColor={{ false: colors.border, true: colors.brand }}
            thumbColor={colors.onMedia}
            {...(Platform.OS === 'web' ? { activeThumbColor: colors.onMedia } : null)}
          />
        </View>
      ) : null}
    </View>
    </Section>
  );
}

const styleDefinitions = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1, minWidth: 0 },
  x: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  label: { ...typography.body, color: colors.text },
  sub: { ...typography.small, color: colors.textMuted },
  pressed: { opacity: PRESS_DIM },
});
