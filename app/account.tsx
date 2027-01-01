import { useThemedStyles } from '@/theme/ThemeProvider';
import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { webHitArea } from '@/lib/webHitArea';
import Animated, { FadeIn } from 'react-native-reanimated';
import { BrandMark } from '@/components/BrandMark';
import { Wash } from '@/components/Wash';
import { SheetTitle, Submit } from '@/components/sheet/SheetForm';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, Button, Field, Screen } from '@/components/ui';
import { isSupabaseConfigured } from '@/lib/supabase';
import { authErrorKept, authErrorWords, forgetAuthError } from '@/lib/authError';
import { show as showToast } from '@/lib/toast';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { formatDate } from '@/lib/format';
import { useApp } from '@/store/AppContext';
import { confirm } from '@/lib/confirm';
import { leaveOnPurpose, stayedSignedIn } from '@/features/guest/leaving';
import { useAiCoachOn } from '@/features/aiCoach/switch';
import { usePaidBooking } from '@/features/coaching/bookings';
import { useGateSpace } from '@/lib/useGateSpace';
import { KeyboardScrollContext, useKeyboardReveal } from '@/lib/keyboardScroll';
import { KEYBOARD_ROOM, useKeyboardRoom } from '@/lib/keyboardRoom';
import { StatusShade } from '@/components/StatusShade';
import { colors, radius, spacing, typography } from '@/theme';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { TextScale } from '@/theme/textScale';
import { SwipeArea } from '@/features/navigation/swipePress';
import { corner } from '@/theme/look';
import { InkButton, PLAIN_ABOVE, PLAIN_BELOW, plainText } from '@/components/plain/Plain';
import { forced } from '@/features/noBoxes/demoForce';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** No boxes (features/noBoxes, #20): "Password updated" as plain words, no tick tile. */
const PLAIN = noBoxes(20);

type Sheet = 'password' | 'email' | 'delete' | null;

/** `?reset=` once its link turned out to be used already, or too old. */
const EXPIRED = 'expired';

/**
 * Account centre — the account itself, as distinct from the profile people
 * see. Who you sign in as, how, what we hold, and the two irreversible
 * buttons at the bottom.
 */
export default function AccountCentre() {
  const { reset } = useLocalSearchParams<{ reset?: string }>();
  // What an emailed link or a Google link that didn't go through left on the address (kept by AppShell as the page loads).
  const [linkError, setLinkError] = useState(authErrorKept);
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, actions } = useApp();
  const aiCoachOn = useAiCoachOn();
  const paidBooking = usePaidBooking();
  const [info, setInfo] = useState<Awaited<ReturnType<typeof actions.accountInfo>>>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  // The sheets clear Android's navigation bar, and a message meanwhile shows as the phone's own alert (modalSheet).
  const sheetBottom = useModalSheetBottom(sheet !== null, spacing.xxl);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  // One clock for the notice: a second one said within its time keeps its own full time, not what was left of the first's.
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [email, setEmail] = useState('');
  const [confirmWord, setConfirmWord] = useState('');

  useEffect(() => {
    let current = true;
    const land = (next: Awaited<ReturnType<typeof actions.accountInfo>>) => { if (current) setInfo(next); };
    // The login saved on this phone shows at once, then the server's answer lands on top; with no signal the saved one stays.
    actions.accountInfo(land).then(land).catch(() => undefined);
    return () => { current = false; };
  }, [actions, currentUser?.id]);

  // Said once, here: left behind, the sign-in page said it another day. Not before the account is known, or the sign-in page
  // this may turn into would have nothing to say.
  const signedIn = !!currentUser;
  useEffect(() => {
    if (!signedIn || !linkError) return;
    forgetAuthError();
    // Off the address too (the router keeps its #words as '#', and would put them back at the next change: emptied, since one
    // taken away is written as "#undefined"), or a reload would say it again. A reset link says so instead: reloaded, its page
    // must not turn into the form, as if the link had worked.
    router.setParams({ '#': '', ...(reset ? { reset: EXPIRED } : null) } as never);
    if (reset) return;
    fail(authErrorWords(linkError));
    setLinkError(null);
  }, [signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const say = (text: string) => { setNotice(text); setError(''); clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(''), 3000); };
  // What went wrong shows in the pop-up it happened in. With none open (Log out everywhere, Link Google), or that one
  // closed since, it is a toast: kept, it turned up later inside the next pop-up opened.
  const sheetNow = useRef(sheet);
  sheetNow.current = sheet;
  const fail = (words: string, from: Sheet = null) => {
    if (from && sheetNow.current === from) setError(words);
    else showToast({ title: words, icon: 'alert-circle-outline', long: true });
  };
  const openSheet = (next: Sheet) => { setError(''); setSheet(next); };
  // Not while what was tapped in it is on its way (as a tap beside it already waited): closed by its × after "Delete my
  // account", it looked called off, and went through.
  const closeSheet = () => { if (!busy) setSheet(null); };
  // The pop-up last opened, still drawn while it fades away: emptied the moment it closed, its words went first and a
  // blank band faded after them (sweep Dec 15). The next one opened takes its place.
  const lastSheet = useRef<Sheet>(null);
  if (sheet) lastSheet.current = sheet;
  const shownSheet = sheet ?? lastSheet.current;
  const run = async (work: () => Promise<void>, done?: string) => {
    const from = sheet;
    setBusy(true);
    setError('');
    try {
      await work();
      // The pop-up it was asked in, never one opened since with something typed in it.
      setSheet((now) => (now === from ? null : now));
      if (done) say(done);
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Something went wrong.', from);
    } finally {
      setBusy(false);
    }
  };
  // Log out everywhere and Delete account end on another page, so what they did is said there, as a toast: said here,
  // on a page already gone, it never showed (sweep Dec 15). On the website that page lands without the guest check
  // asking to join first (features/guest/leaving).
  const leave = (to: string, work: () => Promise<void>, done: string) => run(async () => {
    leaveOnPurpose(to);
    try { await work(); } catch (err) { stayedSignedIn(); throw err; }
    router.replace(to);
    showToast({ title: done });
  });

  // Link Google. On a phone the Google sheet has already closed (linked or
  // not) by the time this resolves, so the row and the line under the title
  // say which at once; before, they said to follow a prompt that had gone,
  // and the row said Link until the page was opened again. On the web the
  // page itself goes to Google and comes back here.
  const linkGoogle = async () => {
    if (Platform.OS === 'web') { await run(() => actions.linkGoogle(), 'Follow the Google prompt to finish linking.'); return; }
    setBusy(true);
    setError('');
    try {
      await actions.linkGoogle();
      const next = await actions.accountInfo().catch(() => null);
      if (next) setInfo(next);
      say(next?.providers.includes('google') ? 'Google linked.' : 'Google wasn’t linked.');
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const hasGoogle = info?.providers.includes('google') ?? false;
  const hasEmail = info?.providers.includes('email') ?? false;
  // Not even a saved login to go by: the rows are named plainly, never guessed. (The demo has no login at all.)
  const known = !!info || !isSupabaseConfigured;
  // On an iPhone, deleting an account made with Apple asks Apple to confirm once more (so CourtSide leaves the Apple ID too).
  const appleConfirm = Platform.OS === 'ios' && (info?.providers.includes('apple') ?? false);

  // Your lessons are read only where they show, so they are asked for here, to be in the file by the time it is wanted.
  const { loadLessons } = actions;
  useEffect(() => { void loadLessons(); }, [loadLessons]);
  const download = async () => {
    const data = JSON.stringify(actions.exportData(), null, 2);
    if (Platform.OS === 'web') {
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `courtside-${currentUser?.handle ?? 'me'}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      // A toast, where it is seen: the notice line sits above the Profile card, out of view from this row (sweep Dec 15).
      showToast({ title: 'Your data is downloading', icon: 'download-outline' });
      return;
    }
    // A phone shares it as a file. Android's plain share sends only words: the
    // whole file pasted into a message, and for a big account too long for
    // Android to hand over at all. An iPhone's sent the words and a broken link
    // with them (sweep Dec 15). So it goes as a file, the way a post's original does (Oct 5).
    try {
      const file = new File(Paths.cache, `courtside-${currentUser?.handle ?? 'me'}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(data);
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'My CourtSide data' });
    } catch {
      fail('Your data couldn’t be prepared. Try again in a moment.');
    }
  };

  const row = (icon: keyof typeof Ionicons.glyphMap, label: string, detail?: string, onPress?: () => void, danger = false, index = 0) => (
    <Pressable
      key={label}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && onPress ? { backgroundColor: colors.surfaceAlt } : null]}
    >
      <View style={styles.lead}><Ionicons name={icon} size={19} color={danger ? colors.danger : colors.textMuted} /></View>
      <View style={[styles.rowBody, index > 0 && styles.rowBorder]}>
        {/* With large text the label may take a second line, and the value beside it gives way first (cut with …):
            it was the label that was cut, so the row no longer said what it was (sweep Dec 15). */}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[detail ? styles.rowLabelBeside : styles.rowLabel, danger && { color: colors.danger }]} numberOfLines={2}>{label}</Text>
        {detail ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowDetail} numberOfLines={1}>{detail}</Text> : null}
        {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.textFaint} /> : null}
      </View>
    </Pressable>
  );

  // Straight off the reset email: a page of its own, not a sheet over settings. A link that was used already, or is too old,
  // changes nothing: said here, never the form as if it had worked.
  if (reset && (linkError || reset === EXPIRED) && currentUser) return <MissingReset onChange={() => { setLinkError(null); router.setParams({ reset: undefined, '#': '' } as never); setPassword(''); setPassword2(''); openSheet('password'); }} />;
  if (reset) return <ResetPage email={info?.email} onSave={(pw) => actions.changePassword(pw)} />;

  return (
    <Screen title="Account center" compactTitle onBack={() => goBack()}>
      {currentUser ? (
        <View style={styles.hero}>
          <Avatar name={currentUser.name} seed={currentUser.avatarSeed} uri={currentUser.avatarUrl} size={48} />
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.heroName}>{currentUser.name}</Text>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.heroMeta}>@{currentUser.handle}</Text>
          </View>
        </View>
      ) : null}

      {!isSupabaseConfigured ? <Text style={styles.demo}>This is the demo build. There is no real account behind this screen, so the login and password options do nothing.</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionTitle}>Profile</Text>
      <View style={styles.card}>
        {row('person-outline', 'Name, bio and city', undefined, () => router.push('/edit-profile'), false, 0)}
        {row('at-outline', 'Username', `@${currentUser?.handle ?? ''}`, () => router.push('/change-handle'), false, 1)}
        {row('mail-outline', 'Email', info?.email ? (info.emailConfirmed ? info.email : 'Not confirmed') : undefined, isSupabaseConfigured ? () => { setEmail(info?.email ?? ''); openSheet('email'); } : undefined, false, 2)}
        {/* The birthday is optional (Oct 17, Apple 5.1.1(v)): skipped, it can be added here later.
            Once given it is kept and cannot be changed (set_birth_date keeps the first date). */}
        {row('gift-outline', 'Birthday', currentUser?.ageGroup ? 'Added, private' : 'Optional · Add', !currentUser?.ageGroup ? () => router.push('/birthday?from=settings') : undefined, false, 3)}
      </View>

      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionTitle}>Login</Text>
      <View style={styles.card}>
        {row('key-outline', !known ? 'Password' : hasEmail ? 'Change password' : 'Set a password', undefined, isSupabaseConfigured ? () => { setPassword(''); setPassword2(''); openSheet('password'); } : undefined, false, 0)}
        {/* Android (Oct 5): linking Google there would bring the login back in an address any
            Android app can claim, so the row only shows once it is linked (on an iPhone or the website). */}
        {Platform.OS !== 'android' || hasGoogle ? row('logo-google', 'Google', !known ? undefined : hasGoogle ? 'Connected' : 'Link', known && !hasGoogle && isSupabaseConfigured ? () => { void linkGoogle(); } : undefined, false, 1) : null}
        {row('time-outline', 'Last login', info?.lastSignInAt ? formatDate(info.lastSignInAt) : undefined, undefined, false, 2)}
        {row('log-out-outline', 'Log out everywhere', undefined, () => confirm({ title: 'Log out everywhere?', message: "You’ll be logged out on every phone and computer, this one included.", confirmLabel: 'Log out', destructive: true, onConfirm: () => leave('/sign-in', () => actions.signOutEverywhere(), 'Logged out everywhere') }), false, 3)}
      </View>

      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionTitle}>Your data</Text>
      <View style={styles.card}>
        {/* Payments and Coach memory only show once there is something behind them: paid booking
            open to this person, and the AI coach switched on (confirmed, not just "not off yet").
            Nothing here says "coming soon" (App Review 2.1, Oct 5). */}
        {[
          row('shield-checkmark-outline', 'Privacy center', undefined, () => router.push('/privacy-center'), false, 0),
          paidBooking ? row('card-outline', 'Payments', undefined, () => router.push('/payments'), false, 1) : null,
          aiCoachOn === true ? row('document-text-outline', 'Coach memory', undefined, () => router.push('/coach-memory'), false, 1) : null,
          row('download-outline', 'Download your data', undefined, () => { void download(); }, false, 1),
        ].filter(Boolean)}
      </View>

      <View style={[styles.card, { marginTop: spacing.xl }]}>
        {row('swap-horizontal-outline', 'Switch account', undefined, () => router.push('/accounts'), false, 0)}
        {row('trash-outline', 'Delete account', undefined, () => { setConfirmWord(''); openSheet('delete'); }, true, 1)}
      </View>

      <Modal visible={sheet !== null} transparent animationType="fade" onRequestClose={closeSheet}><SwipeArea on={false}>
        {/* The dimmed page behind is its own button, beside the sheet rather than around it:
            wrapped around it, a click in a password box also counted as a click on the page and closed the sheet. */}
        {/* Android (edge to edge) does not shrink the sheet's window for the keyboard either, so it is lifted the same way. */}
        <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={styles.backdrop}>
          <Pressable accessibilityLabel="Close" onPress={closeSheet} style={StyleSheet.absoluteFill} />
          <View style={[styles.sheet, { paddingBottom: sheetBottom }]}>
            <Wash height={240} strength={0.8} />
            {shownSheet === 'password' ? (
              <>
                <SheetTitle title={hasEmail || !known ? 'Change password' : 'Set a password'} line={info?.email ? `Create a new password for ${info.email}.` : undefined} lines={2} onClose={closeSheet} />
                <View style={styles.sheetBody}>
                  <PasswordFields password={password} again={password2} onPassword={setPassword} onAgain={setPassword2} onSubmit={() => { if (!busy && password.length >= 6 && password === password2) void run(() => actions.changePassword(password), 'Password updated.'); }} />
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <Submit label="Update password" busy={busy} disabled={password.length < 6 || password !== password2} onPress={() => { void run(() => actions.changePassword(password), 'Password updated.'); }} />
                </View>
              </>
            ) : null}
            {shownSheet === 'email' ? (
              <>
                <SheetTitle title="Change email" line="We send a link to the new address. If your old address gets one too, tap both: the change needs each of them." lines={3} onClose={closeSheet} />
                <View style={styles.sheetBody}>
                  <Field soft value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="New email" />
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <Submit label="Send the link" busy={busy} disabled={!email.includes('@') || email.trim() === info?.email} onPress={() => { void run(() => actions.changeEmail(email), 'Check your new email for a link to tap, and your old one too.'); }} />
                </View>
              </>
            ) : null}
            {shownSheet === 'delete' ? (
              <>
                <SheetTitle title="Delete your account?" line="This can’t be undone." onClose={closeSheet} />
                <View style={styles.sheetBody}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sheetNote}>Your profile, posts, clips, Instants, questions and messages are removed for good.{paidBooking ? ' Coaches keep records of paid sessions.' : ''} Type DELETE to confirm.{appleConfirm ? ' Apple then asks you to log in once more, so CourtSide is also removed from your Apple ID.' : ''}</Text>
                  <Field soft value={confirmWord} onChangeText={setConfirmWord} autoCapitalize="characters" autoCorrect={false} placeholder="DELETE" />
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <Button label="Delete my account" variant="danger" loading={busy} disabled={confirmWord.trim().toUpperCase() !== 'DELETE'} onPress={() => leave('/', () => actions.deleteAccount(), 'Account deleted')} full />
                </View>
              </>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </SwipeArea></Modal>
    </Screen>
  );
}

/** Two soft fields and two live ticks, so it is plain when the password will do. */
function PasswordFields({ password, again, onPassword, onAgain, onSubmit }: { password: string; again: string; onPassword: (v: string) => void; onAgain: (v: string) => void; onSubmit: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const [show, setShow] = useState(false);
  const long = password.length >= 6;
  const same = password.length > 0 && password === again;
  const tick = (ok: boolean, label: string) => (
    <View style={styles.tick}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={ok ? colors.brand : colors.textFaint} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.tickText, ok && styles.tickTextOn]}>{label}</Text>
    </View>
  );
  return (
    <View style={{ gap: spacing.md }}>
      <Field soft value={password} onChangeText={onPassword} secureTextEntry={!show} autoCapitalize="none" placeholder="New password" />
      <Field soft value={again} onChangeText={onAgain} secureTextEntry={!show} autoCapitalize="none" placeholder="Confirm new password" onSubmitEditing={onSubmit} />
      <View style={styles.ticks}>
        <View style={{ gap: 6 }}>
          {tick(long, 'At least 6 characters')}
          {tick(same, 'Passwords match')}
        </View>
        <Press accessibilityRole="button" accessibilityLabel={show ? 'Hide passwords' : 'Show passwords'} hitSlop={8} onPress={() => setShow((v) => !v)} style={styles.show}>
          <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={17} color={colors.textMuted} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.showText}>{show ? 'Hide' : 'Show'}</Text>
        </Press>
      </View>
    </View>
  );
}

/** A reset link that no longer works, opened while logged in. */
function MissingReset({ onChange }: { onChange: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  return (
    <View style={styles.page}>
      <Wash height={420} strength={0.85} />
      <View style={[styles.pageScroll, { flex: 1, paddingTop: space.top, paddingBottom: space.bottom }]}>
        <View style={styles.column}>
          <View style={{ gap: spacing.lg }}>
            <BrandMark size={42} />
            <View style={{ gap: 6 }}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.pageTitle}>This link has expired</Text>
              <Text style={styles.pageLine}>Each link from a password email works once, for a short while. You’re still logged in, so you can change your password here.</Text>
            </View>
          </View>
          <View style={{ gap: spacing.lg }}>
            <Submit page label="Change password" onPress={onChange} />
            <Press reach={false} accessibilityRole="button" onPress={() => router.replace('/')} hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }} style={[{ alignSelf: 'center' }, webHitArea(14, 8)]}>
              <Text style={styles.notNow}>Not now</Text>
            </Press>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * Where the reset email lands: one calm page in the sign-in page's look, the
 * mark, two fields, and then a clear "saved" with the way into the app.
 */
function ResetPage({ email, onSave }: { email?: string; onSave: (password: string) => Promise<void> }) {
  const styles = useThemedStyles(styleDefinitions);
  // No header bar here either: the same clearance from the status bar and home bar as sign-in.
  const space = useGateSpace();
  // The phone scrolls the box you tapped above the keyboard, as every Screen does.
  const keyboard = useKeyboardReveal();
  // Android: room under the fields for the keyboard (see keyboardRoom).
  const keyboardRoom = useKeyboardRoom(space.bottom);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(() => forced('reset-done'));
  const ok = password.length >= 6 && password === again;
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setError('');
    try { await onSave(password); setDone(true); }
    catch (err) { setError(err instanceof Error ? err.message : 'That didn’t save. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <KeyboardScrollContext.Provider value={keyboard.reveal}>
    <View style={styles.page}>
      <Wash height={420} strength={0.85} />
      <ScrollView
        ref={keyboard.scroller}
        onScroll={keyboard.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.pageScroll, PLAIN && done && styles.plainScroll, { paddingTop: space.top, paddingBottom: space.bottom }]}
        keyboardShouldPersistTaps="handled"
        // The keyboard adds room below the fields, so the box you tapped and the
        // Update button can be scrolled clear of it; a drag down puts it away.
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        keyboardDismissMode={Platform.OS === 'android' ? 'on-drag' : 'interactive'}
      >
        {/* No boxes: the done page states one thing, placed at the optical middle (as PlainPage places it). */}
        {PLAIN && done ? <View style={styles.plainAbove} /> : null}
        <Animated.View key={done ? 'done' : 'form'} entering={FadeIn.duration(320)} style={[styles.column, PLAIN && done && styles.plainColumn]}>
          {done ? (
            <>
              {PLAIN ? null : <View style={styles.doneIcon}><Ionicons name="checkmark" size={30} color={colors.brand} /></View>}
              <View style={PLAIN ? null : { gap: 6 }}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.pageTitle, PLAIN && styles.plainTitle]}>Password updated</Text>
                <Text style={[styles.pageLine, PLAIN && styles.plainLine]}>You’re all set. Use your new password the next time you log in{email ? ` with ${email}` : ''}.</Text>
              </View>
              {/* No boxes: a page, so its one way on sits at the left under the words. */}
              {PLAIN ? <View style={styles.plainActions}><InkButton label="Continue to CourtSide" onPress={() => router.replace('/')} /></View> : <Submit label="Continue to CourtSide" onPress={() => router.replace('/')} />}
            </>
          ) : (
            <>
              <View style={{ gap: spacing.lg }}>
                <BrandMark size={42} />
                <View style={{ gap: 6 }}>
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.pageTitle}>Reset your password</Text>
                  <Text style={styles.pageLine}>{email ? `Create a new password for ${email}.` : 'Create a new password for your CourtSide account.'}</Text>
                </View>
              </View>
              <View style={{ gap: spacing.lg }}>
                <PasswordFields password={password} again={again} onPassword={setPassword} onAgain={setAgain} onSubmit={() => { void save(); }} />
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Submit page label="Update password" busy={busy} disabled={!ok} onPress={() => { void save(); }} />
                {/* A finger's height to hit, drawn where it was: hitSlop on a phone, padding on the website (which ignores it). */}
                <Press reach={false} accessibilityRole="button" onPress={() => router.replace('/')} hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }} style={[{ alignSelf: 'center' }, webHitArea(14, 8)]}>
                  <Text style={styles.notNow}>Cancel</Text>
                </Press>
              </View>
            </>
          )}
        </Animated.View>
        {PLAIN && done ? <View style={styles.plainBelow} /> : null}
        {KEYBOARD_ROOM ? <Animated.View pointerEvents="none" style={keyboardRoom} /> : null}
      </ScrollView>
      <StatusShade wash={{ height: 420, strength: 0.85 }} />
    </View>
    </KeyboardScrollContext.Provider>
  );
}

const styleDefinitions = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.sm },
  heroName: { ...typography.heading, color: colors.text },
  heroMeta: { ...typography.small, color: colors.textMuted },
  demo: { ...typography.small, color: colors.textFaint, lineHeight: 19, paddingBottom: spacing.md },
  notice: { ...typography.small, color: colors.success, paddingBottom: spacing.sm },
  // Quiet, the way Settings reads: short labels, the value at the right,
  // flat grouped lists with a hairline edge instead of a raised shadow.
  sectionTitle: { ...typography.bodyStrong, color: colors.text, paddingTop: spacing.xxl, paddingBottom: spacing.xs },
  // Dec 22 polish: Settings' own card and row (settingsCard; its 26-wide icon column, 50-tall rows and 16 at the right), so
  // the chevrons and values line up with the page this one opens from instead of sitting 4 further right.
  card: plainList,
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: spacing.lg },
  lead: { width: 26, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 50, paddingVertical: 11, paddingRight: spacing.lg },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowLabel: { ...typography.body, fontSize: 15, color: colors.text, flex: 1 },
  // Beside a value: as wide as its words, so the value is what shrinks when the two don't fit (rowDetail's flexShrink).
  rowLabelBeside: { ...typography.body, fontSize: 15, color: colors.text, flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  rowDetail: { ...typography.small, fontSize: 14, color: colors.textFaint, maxWidth: '55%', flexShrink: 1000, minWidth: 0 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: corner(24), borderTopRightRadius: corner(24), paddingTop: spacing.lg, paddingBottom: spacing.xxl, maxWidth: 520, width: '100%', alignSelf: 'center', overflow: 'hidden' },
  sheetBody: { padding: spacing.lg, gap: spacing.lg },
  ticks: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 4 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tickText: { ...typography.small, color: colors.textFaint },
  tickTextOn: { color: colors.text },
  show: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2 },
  showText: { ...typography.smallStrong, color: colors.textMuted },
  page: { flex: 1, backgroundColor: colors.bg },
  // Top and bottom padding come from useGateSpace, clear of the status bar and the home bar.
  pageScroll: { flexGrow: 1, paddingHorizontal: spacing.xl, justifyContent: 'center' },
  column: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: spacing.xxl },
  // Dec 22 polish: the display style as it is (30): DESIGN caps a screen title at 30 (it was 32).
  pageTitle: { ...typography.display, color: colors.text },
  pageLine: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted },
  // The done page: the page's headline, its line 8 under it, the way on 24 under that.
  plainTitle: { ...plainText.titleXl },
  plainLine: { ...plainText.bodyLg },
  plainActions: { alignItems: 'flex-start', marginTop: spacing.xl },
  plainColumn: { gap: 0 },
  plainScroll: { justifyContent: 'flex-start' },
  plainAbove: PLAIN_ABOVE,
  plainBelow: PLAIN_BELOW,
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  notNow: { ...typography.smallStrong, fontSize: 14, color: colors.textMuted },
  sheetNote: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  error: { ...typography.small, color: colors.danger },
});
