import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Path } from 'react-native-svg';

import { DragSheet } from '@/components/DragSheet';
import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import { inviteLink, printedInviteLink } from '@/features/invite/referral';
import { qrPath } from '@/features/invite/qr';
import { notKnownAdult } from '@/features/players/age';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { copyLink, shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { webHitArea } from '@/lib/webHitArea';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, radius, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** A QR code is black on white in every theme: a camera reads the other way round badly, or not at all. */
const QR_INK = '#111111';
const QR_PAPER = '#FFFFFF';
/** The blank squares a camera needs around a code. */
const QUIET = 3;

/**
 * Share CourtSide (Dec 31, owner: "there should be an easy way to share the
 * app itself"): one tap from Profile. Your code for someone standing next to
 * you, and one button that sends your link to anyone else. Both are your own
 * invite link, so whoever joins through either is counted as yours; who
 * joined, and an affiliate's earnings, stay on Invites (app/invite.tsx).
 */
export default function ShareApp() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const { width, height } = useWindowDimensions();
  const [closeSignal, setCloseSignal] = useState(0);
  const [copied, setCopied] = useState(false);
  // The sheet rises once, to what is in it.
  const [contentH, setContentH] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const handle = currentUser?.handle ?? '';
  const link = handle ? inviteLink(handle) : '';
  const qr = useMemo(() => (handle ? qrPath(printedInviteLink(handle)) : null), [handle]);
  // As big as fits with the buttons under it, so it scans from arm's length.
  const side = Math.min(260, width - 120, Math.max(180, height - 440));

  const share = async () => {
    if (!link || !currentUser) return;
    try {
      const said = await shareOutside(notKnownAdult(currentUser) ? 'Join me on CourtSide' : 'Hit with me on CourtSide', link);
      if (said === null) return;
      haptics.commit();
      if (said) showToast({ title: said, icon: 'link-outline' });
    } catch { /* the sheet was closed */ }
  };
  const copy = async () => {
    if (!link) return;
    if (!(await copyLink(link))) { showToast({ title: `Copy this link: ${link}`, icon: 'link-outline' }); return; }
    haptics.tap();
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <DragSheet fitContent peekFraction={0.94} waitForFit contentHeight={contentH || undefined} closeSignal={closeSignal} onDismissed={() => goBack('/profile')} header={
      <View style={styles.header}>
        <Text style={styles.heading}>Share CourtSide</Text>
        <Press reach={false} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={webHitArea(11)} onPress={() => setCloseSignal((n) => n + 1)}>
          <Ionicons name="close" size={22} color={colors.textMuted} />
        </Press>
      </View>
    }>
      <ScrollView contentContainerStyle={styles.body} onContentSizeChange={(_, h) => setContentH(Math.ceil(h))}>
        {qr && currentUser ? (
          <View accessible accessibilityRole="image" accessibilityLabel="Your code. A friend scans it with their camera to join CourtSide." style={styles.card}>
            <Svg width={side} height={side} viewBox={`${-QUIET} ${-QUIET} ${qr.size + QUIET * 2} ${qr.size + QUIET * 2}`}>
              <Path d={qr.d} fill={QR_INK} />
            </Svg>
            <View style={styles.who}>
              <Avatar name={currentUser.name} seed={currentUser.avatarSeed} uri={currentUser.avatarUrl} size={28} />
              <Text style={styles.name} numberOfLines={1}>@{handle}</Text>
            </View>
          </View>
        ) : null}
        <Text style={styles.line}>With a friend? They scan this with their camera.</Text>
        <Press accessibilityRole="button" accessibilityLabel="Send your link" onPress={() => void share()} style={styles.primary}>
          <Ionicons name="paper-plane-outline" size={16} color={colors.bg} />
          <Text style={styles.primaryText}>Send your link</Text>
        </Press>
        <Press accessibilityRole="button" accessibilityLabel="Copy your link" onPress={() => void copy()} style={styles.quiet}>
          <Text style={styles.quietText}>{copied ? 'Copied' : 'Copy link'}</Text>
        </Press>
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  heading: { ...typography.title, color: colors.text },
  body: { alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  card: { alignItems: 'center', backgroundColor: QR_PAPER, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.lg },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  name: { ...typography.bodyStrong, color: QR_INK, flexShrink: 1 },
  line: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md, marginBottom: spacing.lg },
  primary: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text },
  primaryText: { ...typography.bodyStrong, color: colors.bg },
  quiet: { minHeight: 44, minWidth: 120, marginTop: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...typography.bodyStrong, color: colors.textMuted },
});
