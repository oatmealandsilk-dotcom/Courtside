import { useThemedStyles } from '@/theme/ThemeProvider';
import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { BrandMark } from '@/components/BrandMark';
import { MAP_CREDITS } from '@/components/map/credits';
import { plainList } from '@/components/plain/settingsCard';
import { Screen } from '@/components/ui';
import { isSupabaseConfigured } from '@/lib/supabase';
import { openLegal } from '@/lib/legal';
import { colors, spacing, typography, font, wordmarkFont } from '@/theme';
import { forced } from '@/features/noBoxes/demoForce';

// The real version, from the app's own settings, so this never goes stale.
const VERSION = Constants.expoConfig?.version ?? '0.1.0';

export default function About() {
  // For the no-boxes pictures only (demo website, ?force=crash): this page breaks, to show "Something went wrong".
  if (forced('crash')) throw new Error('Demo: a page that breaks, for a picture');
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Screen title="About" compactTitle onBack={() => goBack()}>
      <View style={styles.hero}>
        <BrandMark size={56} />
        <Text style={styles.name}>CourtSide</Text>
        <Text style={styles.version}>Version {VERSION}{isSupabaseConfigured ? '' : ' · demo build'}</Text>
      </View>

      <Text style={styles.body}>
        Social media, discussion, and coaching for tennis players. Share your clips, ask the questions
        nobody answers well, find people to hit with, and learn from real coaches.
      </Text>

      <View style={styles.card}>
        {[
          { icon: 'help-circle-outline', label: 'Help', open: () => router.push('/help') },
          { icon: 'shield-checkmark-outline', label: 'Privacy center', open: () => router.push('/privacy-center') },
          { icon: 'ribbon-outline', label: 'Apply to be a coach', open: () => router.push('/coach-apply?from=app') },
          // A way to reach a person, which Help promises is here.
          { icon: 'mail-outline', label: 'Contact us', open: () => { void Linking.openURL('mailto:support@courtsidebase.com?subject=CourtSide'); }, external: true },
          // The documents themselves, a tap away whenever someone wants them,
          // not only at the moment of signing up. The rules in plain words first (Oct 5).
          { icon: 'book-outline', label: 'Community Guidelines', open: () => router.push('/guidelines') },
          { icon: 'document-text-outline', label: 'Terms of Use', open: () => openLegal('terms'), external: true },
          { icon: 'lock-closed-outline', label: 'Privacy Policy', open: () => openLegal('privacy'), external: true },
        ].map((row, index) => (
          <Pressable key={row.label} accessibilityRole="link" onPress={row.open} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
            <View style={styles.lead}><Ionicons name={row.icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.textMuted} /></View>
            <View style={[styles.rowBody, index > 0 && styles.rowBorder]}>
              <Text style={styles.rowLabel}>{row.label}</Text>
              <Ionicons name={row.external ? 'open-outline' : 'chevron-forward'} size={16} color={colors.textFaint} />
            </View>
          </Pressable>
        ))}
      </View>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Good to know</Text>
      <View style={styles.card}>
        {[
          'Training, injury, and nutrition content is general information, not medical advice.',
          'Coaches are verified by hand: credentials, ratings, and references.',
          isSupabaseConfigured ? 'Your account and what you post are saved securely so they follow you between devices.' : 'This build runs on sample data. Nothing leaves your device.',
        ].map((line, index) => (
          <View key={line} style={styles.item}>
            <View style={[styles.itemInner, index > 0 && styles.rowBorder]}>
              <Text style={styles.itemBody}>{line}</Text>
            </View>
          </View>
        ))}
      </View>

      <Text accessibilityRole="header" style={styles.sectionTitle}>Credits</Text>
      <View style={styles.card}>
        {MAP_CREDITS.map((c, index) => (
          <Pressable key={c.url} accessibilityRole="link" onPress={() => { void Linking.openURL(c.url); }} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
            <View style={styles.lead}><Ionicons name={index === 0 ? 'map-outline' : 'partly-sunny-outline'} size={20} color={colors.textMuted} /></View>
            <View style={[styles.rowBody, index > 0 && styles.rowBorder]}>
              <Text style={styles.rowLabel}>{c.label}</Text>
              <Ionicons name="open-outline" size={16} color={colors.textFaint} />
            </View>
          </Pressable>
        ))}
      </View>

      <Text style={styles.footer}>Made for people who would rather be on court.</Text>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
  name: { fontSize: 26, ...wordmarkFont('700'), color: colors.text, letterSpacing: -0.5 },
  version: { ...typography.small, color: colors.textFaint },
  body: { ...typography.body, color: colors.textMuted, lineHeight: 22, textAlign: 'center', paddingBottom: spacing.xl },
  // Dec 22 polish: Settings' section heads, on their edge (8 in from the card's), and Settings' rows: icons in its
  // muted ink and a fixed lead, the hairline running from the words rather than across the icons.
  sectionTitle: { ...typography.bodyStrong, color: colors.text, paddingTop: spacing.xxl, paddingBottom: spacing.xs },
  card: plainList,
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: spacing.lg },
  lead: { width: 26, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: spacing.md, paddingRight: spacing.lg },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // Under a finger, the tint Settings' rows take.
  rowPressed: { backgroundColor: colors.surfaceAlt },
  rowLabel: { ...typography.body, color: colors.text, flex: 1 },
  // Words only: the hairline runs from their left edge, as on the rows above.
  item: { paddingLeft: spacing.lg },
  itemInner: { paddingVertical: spacing.md, paddingRight: spacing.lg },
  itemBody: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  footer: { ...typography.caption, color: colors.textFaint, textAlign: 'center', paddingVertical: spacing.xxl, letterSpacing: 0 },
});
