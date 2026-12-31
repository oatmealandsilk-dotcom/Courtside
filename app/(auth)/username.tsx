import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { catchSecondTap } from '@/components/ConfirmHost';
import { SetupFooter } from '@/components/setup/SetupBits';
import type { HandleStatus } from '@/data/remote';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { AskInput } from '@/features/onboarding/ask/AskBits';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { useAsksUsername } from '@/features/onboarding/asksUsername';
import { useSetupCount } from '@/features/onboarding/setupCount';
import * as haptics from '@/lib/haptics';
import { useBrowserBack } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';

/** Only what a username may hold, as it is typed: lowercase letters, numbers, underscores (as on app/change-handle). */
const clean = (text: string) => text.toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '').slice(0, 24);
const FITS = /^[a-z0-9_]{3,24}$/;
/** How long a save may take before the page stops waiting for it. */
const SAVE_MS = 15000;

/**
 * Setup's username page (Dec 31, owner: "Why don't we have an option to change username", "Somewhere in the setup"): after
 * the questions, before the photo. Someone who joins with Google or Apple is given one made from their email and was never
 * told; here it is, theirs to keep with one tap or to change. Changing it is the same change as later on Edit profile, by
 * the same rules (once every 30 days, the old one held for 14).
 *
 * Typed theirs on the sign-up form, or changed it already: straight on.
 */
export default function UsernameStep() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const asks = useAsksUsername();
  // Once it has asked it stays until they go on: a saved change is an answer, not a reason to vanish.
  const asked = useRef(false);
  if (asks) asked.current = true;
  const setupCount = useSetupCount('username', true, asked.current);
  // The browser's Back stays here: the page under this one is setup's start, which would skip the rest of setup.
  useBrowserBack(() => true);

  const current = currentUser?.handle ?? '';
  // Undefined: not touched yet, so the box shows the one they have.
  const [typed, setTyped] = useState<string | undefined>();
  const handle = typed ?? current;
  const handleNow = useRef(handle);
  handleNow.current = handle;
  const changed = handle !== current;
  const [status, setStatus] = useState<HandleStatus | null | 'checking'>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const going = useRef(false);

  // The live check: a beat after typing stops, ask whether it is free.
  useEffect(() => {
    setError('');
    if (!handle || handle === current) { setStatus(null); return undefined; }
    if (!FITS.test(handle)) { setStatus('invalid'); return undefined; }
    setStatus('checking');
    let stale = false;
    const timer = setTimeout(() => { void actions.checkHandle(handle).then((s) => { if (!stale) setStatus(s); }); }, 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [handle, current, actions]);

  // The next page's own button stands right where this one's did: a double tap's second is let go.
  const onward = () => { if (going.current) return; going.current = true; Keyboard.dismiss(); router.replace('/photo'); catchSecondTap(); };

  if (!currentUser || (asks === undefined && !asked.current)) return <View style={styles.root} />;
  if (!asked.current) return <Redirect href="/photo" />;

  // Status null: the live check could not be made, and the server has the last word. 'yours': it was saved, but the answer
  // was lost on the way; asked again, the server says yes and changes nothing.
  const ready = !changed || (FITS.test(handle) && (status === 'ok' || status === 'yours' || status === null));
  const go = async () => {
    if (!ready || busy || going.current) return;
    if (!changed) { onward(); return; }
    setBusy(true);
    setError('');
    try {
      // On a line that hangs, the page's buttons come back: there is no other way off it. A late yes still counts.
      let late: ReturnType<typeof setTimeout> | undefined;
      const tooLong = new Promise<never>((_, fail) => { late = setTimeout(() => fail(new Error('Couldn’t reach CourtSide. Check your connection and try again.')), SAVE_MS); });
      await Promise.race([actions.changeHandle(handle), tooLong]).finally(() => clearTimeout(late));
      onward();
    } catch (e) {
      haptics.untap();
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
      setBusy(false);
      // Taken between the check and the save: asked again, so it is never called free and taken on one page.
      void actions.checkHandle(handle).then((s) => { if (handleNow.current !== handle) return; setStatus(s); if (s === 'taken' || s === 'held') setError(''); });
    }
  };

  const bad = error
    || (!changed || !handle ? ''
      : status === 'taken' || status === 'held' ? `@${handle} is taken. Try another.`
      : status === 'words' ? BLOCKED_WORDS_NOTE
      : status === 'invalid' && handle.length >= 3 ? 'Use 3 to 24 letters, numbers or underscores.' : '');
  const note = bad ? bad
    : changed && handle.length < 3 ? 'Use at least 3 letters, numbers or underscores.'
    : changed && status === 'checking' ? 'Checking…'
    : changed && status === 'ok' ? `@${handle} is free. You can change it again in 30 days.`
    : changed ? 'After this, you can change it again in 30 days.'
    : 'You can change it later in Edit profile.';

  return (
    <AskPage
      count={setupCount}
      step="username"
      title="Pick your username"
      lead="It’s how friends find and tag you."
      foot={(under) => (
        <SetupFooter
          edge={under}
          primary={{ label: 'Continue', onPress: () => void go(), disabled: !ready, loading: busy }}
          // The way past one that is taken, or will not save.
          link={changed && !busy ? { label: `Keep @${current}`, onPress: () => { setTyped(undefined); onward(); } } : undefined}
        />
      )}
    >
      <View style={styles.box}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.at} accessibilityElementsHidden importantForAccessibility="no" aria-hidden>@</Text>
        <View style={styles.input}>
          <AskInput
            accessibilityLabel="Username"
            placeholder="username"
            value={handle}
            onChangeText={(t) => setTyped(clean(t))}
            editable={!busy}
            wrong={!!bad}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            maxLength={25}
            returnKeyType="done"
            onSubmitEditing={() => void go()}
            right={status === 'checking' ? <ActivityIndicator size="small" color={colors.textFaint} /> : changed && status === 'ok' && !error ? <Ionicons name="checkmark-circle" size={22} color={colors.success} /> : null}
          />
        </View>
      </View>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.note, !!bad && styles.bad]}>{note}</Text>
    </AskPage>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  box: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  at: { ...font('400'), fontSize: 24, letterSpacing: -0.4, color: colors.textMuted },
  input: { flex: 1, minWidth: 0 },
  note: { ...typography.small, lineHeight: 20, color: colors.textMuted, marginTop: spacing.md },
  bad: { color: colors.danger },
});
