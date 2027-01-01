import React, { useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Press } from '@/components/Press';
import { appStoreUrl, noteAppTap } from '@/features/guest/campaign';
import * as haptics from '@/lib/haptics';
import { copyLink } from '@/lib/shareOutside';
import { buttonShape, colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/**
 * Where a friend's invite link lands in an iPhone's browser (Dec 31): it went
 * to "Create your account" on the website, which said neither who invited
 * them nor that there is an app. The App Store passes nothing on to the app,
 * so the name to type at "Who invited you?" is here, with Copy. A group's link (Dec 31) has its short code there instead,
 * which brings them into the group as well.
 */
export function InvitedOnIphone({ handle, group, onWebsite }: { handle: string; /** A group's link: its code, and whose group it is when the server says. */ group?: { code: string; by?: string }; onWebsite: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  // In capitals, which are easier to read out to someone; the app reads either.
  const shown = group ? group.code.toUpperCase() : handle;
  const [copied, setCopied] = useState(false);
  const get = () => { noteAppTap(); void Linking.openURL(appStoreUrl()); };
  const copy = async () => { if (await copyLink(shown)) { haptics.tap(); setCopied(true); } };
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.fill}>
      {/* The invite's own picture, square, its words at its foot: a short screen takes from the top, never the words. */}
      <View style={styles.photoBox}>
        <Image source={{ uri: '/waitlist/invite.jpg' }} style={styles.photo} accessibilityIgnoresInvertColors accessibilityLabel="You’re invited. Tennis is better with friends. Two players about to shake hands on court." />
      </View>
      <View style={styles.words}>
        <Text style={styles.title}>{group ? (group.by ? `Join ${group.by}’s hitting group` : 'Join their hitting group') : `Get CourtSide to play with @${handle}`}</Text>
        <View style={styles.code}>
          <View style={styles.codeWords}>
            <Text style={styles.codeAsk}>{group ? 'Code for “Who invited you?”' : 'When it asks who invited you'}</Text>
            <Text style={[styles.codeName, group && styles.codeWide]} selectable accessibilityLabel={group ? `Your group code: ${shown.split('').join(' ')}` : undefined}>{shown}</Text>
          </View>
          <Press accessibilityRole="button" accessibilityLabel={`Copy ${shown}`} onPress={() => void copy()} style={styles.copy}>
            <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
          </Press>
        </View>
        <Press accessibilityRole="link" accessibilityLabel="Get the iPhone app" onPress={get} style={styles.primary}>
          <Text style={styles.primaryText}>Get the iPhone app</Text>
        </Press>
        <Press accessibilityRole="link" accessibilityLabel="Use the website instead" onPress={onWebsite} style={styles.quiet}>
          <Text style={styles.quietText}>Use the website instead</Text>
        </Press>
      </View>
    </ScrollView>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  // An iPad's browser gets this too: a phone's width, in the middle.
  fill: { minHeight: '100%', maxHeight: '100%', width: '100%', maxWidth: 480, alignSelf: 'center' },
  photoBox: { width: '100%', aspectRatio: 1, flexShrink: 1, minHeight: 180, overflow: 'hidden', justifyContent: 'flex-end' },
  photo: { width: '100%', aspectRatio: 1, flexShrink: 0 },
  words: { padding: spacing.xl, paddingBottom: spacing.lg },
  title: { ...typography.title, color: colors.text },
  code: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg, marginBottom: spacing.md, padding: spacing.md, paddingLeft: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  codeWords: { flex: 1, minWidth: 0 },
  codeAsk: { ...typography.small, color: colors.textMuted },
  codeName: { ...typography.heading, color: colors.text, marginTop: 2 },
  codeWide: { letterSpacing: 2 },
  copy: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  copyText: { ...typography.bodyStrong, color: colors.text },
  primary: { height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text },
  primaryText: { ...typography.bodyStrong, color: colors.bg },
  quiet: { minHeight: 44, marginTop: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...typography.bodyStrong, color: colors.textMuted },
});
