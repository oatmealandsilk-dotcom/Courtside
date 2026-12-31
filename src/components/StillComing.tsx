import React, { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { CourtSpinner } from '@/components/CourtSpinner';
import { TextAction } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import { leaveGently } from '@/components/SignOutCurtain';
import { EmptyState } from '@/components/ui';
import { leaveOnPurpose } from '@/features/guest/leaving';
import { useLoadFailed } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';

/**
 * What a page shows while the account is still on its way (`useStillLoading`): the wheel, and, once that load has
 * failed (no connection), that it couldn't load, with Try again. Never the wheel for good, and never "not found"
 * about something that was simply not read. `onDark`: white words, for a page that is always black.
 */
export function StillComing({ onDark }: { onDark?: boolean }) {
  const failed = useLoadFailed();
  const { actions } = useApp();
  const [trying, setTrying] = useState(false);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const again = () => {
    if (trying) return;
    setTrying(true);
    void actions.retryLoad().catch(() => undefined).finally(() => { if (here.current) setTrying(false); });
  };
  if (!failed || trying) return <View style={onDark ? styles.fill : styles.wait}><CourtSpinner size={28} ink={onDark ? 'white' : undefined} /></View>;
  if (!onDark) return <EmptyState icon="cloud-offline-outline" title="Couldn’t load this" body="Check your connection and try again." action={{ label: 'Try again', onPress: again }} />;
  return (
    <View style={styles.fill}>
      <Text accessibilityRole="header" style={styles.title}>Couldn’t load this</Text>
      <Text style={styles.body}>Check your connection and try again.</Text>
      <Press accessibilityRole="button" onPress={again} hitSlop={8} style={styles.again}><Text style={styles.againText}>Try again</Text></Press>
    </View>
  );
}

/** The same, over a whole page (AppShell's `accountAway`). */
export function AccountAway() {
  const failed = useLoadFailed();
  const { actions } = useApp();
  // A wait this long may be a connection that never answers: logging out is offered then too.
  const [long, setLong] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLong(true), 8000); return () => clearTimeout(t); }, []);
  const cover = useRef<View>(null);
  // The website: the page under it takes no keys and is not read out. (On a phone the cover is a modal to VoiceOver.)
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const page = (cover.current as unknown as HTMLElement | null)?.previousElementSibling;
    page?.setAttribute('inert', '');
    return () => page?.removeAttribute('inert');
  }, []);
  // Every page is under it, Settings' way in too, so logging out is offered here, as on the start page (app/index).
  return (
    <View ref={cover} accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.over, { backgroundColor: colors.bg }]}>
      <StillComing />
      {failed || long ? <View style={styles.out}><TextAction label="Log out" onPress={() => leaveGently(() => { leaveOnPurpose('/sign-in'); actions.signOut(); router.replace('/sign-in'); }, actions.loginOff)} /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  over: { justifyContent: 'center' },
  out: { alignItems: 'center' },
  wait: { paddingVertical: 60, alignItems: 'center' },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl },
  title: { ...typography.heading, color: colors.onMedia, textAlign: 'center' },
  body: { ...typography.body, color: colors.onMedia, opacity: 0.8, textAlign: 'center' },
  again: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
  againText: { ...typography.body, ...font('600'), color: colors.onMedia },
});
