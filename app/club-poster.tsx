import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { PosterPreview } from '@/components/PosterPreview';
import { Button, Field, Screen } from '@/components/ui';
import { posterHtml } from '@/features/invite/poster';
import { posterActions, printPoster, savePosterPdf } from '@/features/invite/printPoster';
import { printedInviteLink } from '@/features/invite/referral';
import { isMapCourtId } from '@/features/places/courtName';
import { goBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';

/**
 * A poster for the club notice board: "Looking for a hit at <your club>?"
 * with a QR code that is your own invite link, so the players who join from
 * it follow you. Opened for a court ("Print a poster for my court"), the
 * court's name is filled in and the code carries the court, so whoever
 * scans it lands on its page. Printed from the phone or saved as a PDF to
 * print elsewhere.
 */
export default function ClubPoster() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const params = useLocalSearchParams<{ court?: string; name?: string; lat?: string; lng?: string }>();
  const court = useMemo(() => {
    const lat = Number(params.lat); const lng = Number(params.lng);
    return isMapCourtId(params.court) && params.name && Number.isFinite(lat) && Number.isFinite(lng) ? { id: params.court, name: params.name, lat, lng } : null;
  }, [params.court, params.name, params.lat, params.lng]);
  const [club, setClub] = useState(court?.name ?? '');
  const [busy, setBusy] = useState<'print' | 'pdf' | null>(null);
  const [error, setError] = useState('');
  // The court travels in the code only while the name on the poster is still that court's.
  const link = currentUser ? printedInviteLink(currentUser.handle, court && club.trim() === court.name ? court : null) : 'https://app.courtsidebase.com/join';
  // The preview redraws once typing pauses, not on every letter.
  const [shown, setShown] = useState('');
  useEffect(() => { const t = setTimeout(() => setShown(club), 350); return () => clearTimeout(t); }, [club]);
  const preview = useMemo(() => posterHtml({ club: shown, link }), [shown, link]);

  const run = async (kind: 'print' | 'pdf') => {
    setBusy(kind);
    setError('');
    try {
      const page = posterHtml({ club, link });
      if (kind === 'pdf') await savePosterPdf(page, club.trim());
      else await printPoster(page);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'The poster could not be opened. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    // Compact, beside the back chevron, as every other page pushed over the app is (Dec 22 polish).
    <Screen title="Club poster" compactTitle onBack={() => goBack()}>
      <View style={styles.body}>
        <Text style={styles.lead}>For your club’s notice board. The QR code is your invite link: players who join from it follow you{court ? `, and land on ${court.name}’s page` : ''}.</Text>
        <Field label="Your club or courts" placeholder="e.g. Alder Park" value={club} onChangeText={setClub} autoCapitalize="words" autoCorrect={false} />
        <PosterPreview html={preview} />
        <View style={styles.actions}>
          {/* Each in a box of its own share of the row: Button draws its style on the pressable inside, where flex: 1
              never reached the row, so Print alone on the website sat at its words' width at the left (Dec 22 polish). */}
          {posterActions.includes('print') ? <View style={styles.action}><Button label="Print" onPress={() => { void run('print'); }} loading={busy === 'print'} disabled={busy !== null} full /></View> : null}
          {posterActions.includes('pdf') ? <View style={styles.action}><Button label="Save as PDF" variant="secondary" onPress={() => { void run('pdf'); }} loading={busy === 'pdf'} disabled={busy !== null} full /></View> : null}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : <Text style={styles.fine}>Prints on US Letter or A4. The strips at the bottom tear off.</Text>}
      </View>
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  body: { gap: spacing.lg, paddingBottom: spacing.xxl },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
  // A sentence, so the small style rather than caption (caption is for stamps and tile labels; Dec 22 polish).
  fine: { ...typography.small, lineHeight: 19, color: colors.textFaint, textAlign: 'center' },
  error: { ...typography.small, color: colors.danger, textAlign: 'center' },
});
