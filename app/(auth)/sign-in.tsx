import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { BirthDateField } from '@/components/BirthDateField';
import { OldEnoughCheck } from '@/components/OldEnoughCheck';
import { AskGlow } from '@/features/onboarding/ask/AskGlow';
import { blockDevice, carryBirthDate, dropCarriedBirthDate, isDeviceBlocked, toBirthDate, yearsOld } from '@/features/age/ageCheck';
import { readableInk } from '@/lib/badges';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Press } from '@/components/Press';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Submit } from '@/components/sheet/SheetForm';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { TermsCheck } from '@/components/TermsCheck';
import { Avatar, Button, Collapse, Field } from '@/components/ui';
import { GlideHeight } from '@/components/ui/GlideHeight';
import { isSupabaseConfigured } from '@/lib/supabase';
import { inAppBrowser, isAppleMobileBrowser } from '@/lib/browserDevice';
import { auth as remoteAuth, remote, WrongLogin, type HandleStatus } from '@/data/remote';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { Lingering, SigningInAs, SigningInWith } from '@/components/SigningInAs';
import { useLeave } from '@/components/LeaveCurtain';
import { handleFromText, peekReferrer, peekShareTarget, shareTargetParams } from '@/features/invite/referral';
import { savedCampaign } from '@/features/guest/campaignLabel';
import { useApp } from '@/store/AppContext';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGateSpace } from '@/lib/useGateSpace';
import { KeyboardScrollContext, useKeyboardReveal, useRevealOnFocus } from '@/lib/keyboardScroll';
import { KEYBOARD_ROOM, useKeyboardRoom } from '@/lib/keyboardRoom';
import { StepSwipe, useStaysPut } from '@/components/setup/StepSwipe';
import { useAndroidBack } from '@/lib/androidBack';
import { useBrowserBack } from '@/lib/goBack';
import { NAME_NOT_EMAIL, badName, hasEmail } from '@/lib/shownName';
import { looksEmpty } from '@/lib/looksEmpty';
import { authErrorKept, forgetAuthError } from '@/lib/authError';
import { StatusShade } from '@/components/StatusShade';
import { Welcome } from '@/features/welcome/Welcome';
import { GoogleMark, PhotoAbove, PhotoBeside, logInPhotoPlace } from '@/features/welcome/LogInPhoto';
import { buttonShape, colors, radius, spacing, typography, font, pageIsDark } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { preloadNearbyMap } from '@/components/NearbyMap';
import { InkButton, PLAIN_ABOVE, PLAIN_BELOW, PlainActions, TextAction, plainText } from '@/components/plain/Plain';
import { forced } from '@/features/noBoxes/demoForce';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { unaccented } from '@/features/search/words';

/** No boxes (features/noBoxes, #19): "Check your inbox" as plain words, the answers as words and one ink button. */
const PLAIN = noBoxes(19);

/** The sign-up email's code (Supabase's email code length, Authentication → Email). */
const CODE_LENGTH = 6;

type Mode = 'sign-in' | 'sign-up';

// The welcome and the form cross-fade into each other (Oct 22 sweep, item 1:
// the welcome used to cut to blank and the form fade up from nothing).
const PAGE_IN = FadeIn.duration(280);
const PAGE_OUT = FadeOut.duration(220);
// Sign in ⇄ sign up (item 29): the extra boxes fade, and everything under them glides.
const BOXES_IN = FadeIn.duration(240);
const BOXES_OUT = FadeOut.duration(150);
// On the web, Reanimated plays a layout transition as a translate plus a
// scale, so a box whose height changes would squash its fields and text for
// the length of the glide. There the boxes' own fades carry the change instead.
const GLIDE = Platform.OS === 'web' ? undefined : LinearTransition.duration(260);
// On the web a leaving layer is copied, and the welcome's own fade-ins restart
// at nothing inside the copy, so it would cut to blank. There it stays mounted
// and fades out itself (welcomeFade below).
const WEB = Platform.OS === 'web';
const WELCOME_OUT_MS = 220;

/** An email too long for a line of its own may break before its @, not in the middle of a word ("…club.co / m"). Any other stays whole and takes the next line. */
const emailLines = (email: string) => (email.length > 26 ? email.replace('@', '\u200B@') : email);

/** A username made from a name: "Alex Reed" → "alexreed", "Søren Łuk" → "sorenluk" (accents off, letters and numbers only, 20 at most); too short to use, nothing. */
function suggestedHandle(name: string): string {
  const handle = unaccented(name).replace(/[^a-z0-9]/g, '').slice(0, 20);
  return handle.length >= 3 ? handle : '';
}

/**
 * Email and password against Supabase. If the project is not configured the
 * old demo sign-in by handle takes over, so the fixtures still work anywhere.
 */
export default function SignIn() {
  const styles = useThemedStyles(styleDefinitions);
  const { actions, currentUserId, savedAccounts } = useApp();
  // Logins remembered on this device come first, like Instagram's picker;
  // "Add account" from the accounts page arrives with ?add=1 to skip it.
  // A shared link or an invite arrives with ?mode=create (or ?mode=sign-in):
  // they have already seen what CourtSide is, so the form opens straight away.
  const { add, mode: asked, open: carried, ref: carriedRef, src: carriedSrc } = useLocalSearchParams<{ add?: string; mode?: string; open?: string; ref?: string; src?: string }>();
  const [mode, setMode] = useState<Mode>(asked === 'create' ? 'sign-up' : 'sign-in');
  // Clear of the status bar at the top and the home bar at the bottom, the same as every page before the app.
  const space = useGateSpace();
  // The phone scrolls the box you tapped above the keyboard, as every Screen does.
  const keyboard = useKeyboardReveal();
  // Android: room under the form for the keyboard, so the lowest box can be scrolled clear of it.
  const keyboardRoom = useKeyboardRoom(space.bottom);
  const [useAnother, setUseAnother] = useState(false);
  const remembered = isSupabaseConfigured && !add && !useAnother && mode === 'sign-in' ? savedAccounts.filter((a) => a.id !== currentUserId) : [];
  const [switching, setSwitching] = useState<string | null>(null);
  // Continue with Apple or Google: the whole page answers, not the form's button.
  const [via, setVia] = useState<'apple' | 'google' | null>(null);
  // A first visit (no accounts on this device) opens on the welcome, not on a form.
  const [started, setStarted] = useState(asked === 'create' || asked === 'sign-in');
  // A link sent by email: the form gives way to a panel saying where it went.
  const [sent, setSent] = useState<{ kind: 'reset' | 'confirm'; to: string; from?: 'sign-up' | 'log-in' } | null>(() => (forced('inbox') ? { kind: 'confirm', to: 'you@example.com' } : null));
  const { leave, curtain } = useLeave();
  const switchingAccount = switching ? savedAccounts.find((a) => a.id === switching) ?? null : null;
  const pick = async (id: string) => {
    if (busy || switching) return;
    setSwitching(id);
    setError(null);
    try {
      await actions.switchAccount(id);
      // The account's picture settles into the page colour, then the app opens.
      leave(() => router.replace('/'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t switch accounts.');
      setSwitching(null);
      // A login that expired on this phone is dropped from the list; the email
      // form takes over, with its email filled in and the reason above the
      // button (with no saved login left, the first-visit welcome showed instead).
      if ((err as { expired?: boolean } | null)?.expired) {
        setStarted(true);
        setMode('sign-in');
        setEmail(savedAccounts.find((a) => a.id === id)?.email ?? '');
      }
    }
  };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Scrolled past the photo, the page is under the clock again: its strip and its ink come back.
  const [past, setPast] = useState(false);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [demoHandle, setDemoHandle] = useState('you');
  // A date of birth, if they give one, before the account exists, so a
  // child's details are never taken in. Optional since Oct 17 (Apple 5.1.1(v)):
  // left empty, "I'm 13 or older" is ticked instead.
  const [birth, setBirth] = useState({ month: '', day: '', year: '' });
  const [over13, setOver13] = useState(false);
  const birthBlank = !birth.month && !birth.day && !birth.year;
  // Starts unticked, every time: agreeing has to be something you did.
  const [agreed, setAgreed] = useState(false);
  const [ageBlocked, setAgeBlocked] = useState(false);
  useEffect(() => { void isDeviceBlocked().then(setAgeBlocked); }, []);
  const birthDate = toBirthDate(birth.month, birth.day, birth.year);
  const [busy, setBusy] = useState(false);
  // "Forgot password?" sending its email: its own flag, so the main button never says it is logging in.
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Apple and Google sit at the top of the form, so what went wrong with them is said up there too.
  const [providerError, setProviderError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Create account with an email that already has one: that email. The Log in form then says so at the top, and keeps
  // saying it after a try that fails (it was one small line over the button, gone on the next tap; owner, Dec 27).
  const [known, setKnown] = useState<string | null>(null);

  // Arrived from a player's invite link (the join page kept their handle):
  // say who, as the website does, on a line of its own under the title's.
  // Only once the server says that handle is a real account, so a made-up
  // link never puts a word on this page. The line's room is kept from the
  // moment a handle is found on the phone (a quick read), while the server
  // answers, so the form under it never moves when the words fade in; a
  // handle the server calls free leaves that room empty rather than pull the
  // form back up under a thumb.
  const [inviteRoom, setInviteRoom] = useState(false);
  const [invitedBy, setInvitedBy] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void peekReferrer().then(async (stored) => {
      // Opened in Safari from Instagram's browser (for Google), the invite is in this page's address, not yet in this browser's storage.
      const kept = stored ?? (WEB && typeof carriedRef === 'string' ? handleFromText(carriedRef) : null);
      const handle = kept && /^[a-z0-9_]{2,24}$/.test(kept) ? kept : null;
      if (!handle || !live) return;
      setInviteRoom(true);
      const real = !isSupabaseConfigured || ['taken', 'held'].includes((await remote.handleStatus(handle).catch(() => null)) ?? '');
      if (live && real) setInvitedBy(handle);
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  // Coming back from Google, the session can land a moment after this screen
  // draws; leave as soon as it does instead of sitting on an empty form.
  // Through the same curtain as submit/pick/apple, so the page settles out
  // instead of cutting (leave() is idempotent: one fade, one navigation).
  useEffect(() => {
    if (currentUserId) leave(() => router.replace('/'));
  }, [currentUserId, leave]);

  // Supabase reports a failed Google sign-in in the address bar, as
  // #error_description=…; the splash then forwards here with the bar
  // already cleared, so read it from the last address we came from.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const fromQuery = new URLSearchParams(window.location.search);
      const message = fromHash.get('error_description') || fromQuery.get('error_description') || authErrorKept();
      if (message) {
        const said = message.replace(/\+/g, ' ');
        // An emailed link (confirming an account, a new password, a new email)
        // that has expired or was used already comes back the same way as a
        // Google sign-in that failed: each is named for what it was.
        const fromEmail = /email link|otp/i.test(said) || /otp/i.test(fromHash.get('error_code') ?? '');
        setProviderError(fromEmail ? `That email link did not work: ${said}.` : `Google login did not go through: ${said}`);
        // The form, which shows it, opens straight away: the first-visit
        // welcome has no room for it, and its buttons would clear it.
        setStarted(true);
        forgetAuthError();
      }
    } catch { /* No storage, no message to show. */ }
  }, []);

  // The username follows the name until it is typed in itself (Oct 5): "Alex
  // Reed" offers @alexreed, and if that is taken, @alexreed2 and on. Typing
  // in the box makes it yours, and it stops following.
  const [handleTyped, setHandleTyped] = useState(false);
  const [handleTry, setHandleTry] = useState(0);
  const handleBase = suggestedHandle(name);
  useEffect(() => { setHandleTry(0); }, [handleBase]);
  useEffect(() => {
    if (handleTyped || mode !== 'sign-up') return;
    setHandle(handleBase ? (handleTry ? `${handleBase.slice(0, 18)}${handleTry + 1}` : handleBase) : '');
  }, [handleBase, handleTry, handleTyped, mode]);
  const cleanHandle = handle.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  // The live check on a new handle: a beat after typing stops, ask whether it is free.
  const [handleStatus, setHandleStatus] = useState<HandleStatus | null>(null);
  useEffect(() => {
    setHandleStatus(null);
    if (!isSupabaseConfigured || mode !== 'sign-up' || cleanHandle.length < 2) return;
    let stale = false;
    const timer = setTimeout(() => { void remote.handleStatus(cleanHandle).then((s) => { if (!stale) setHandleStatus(s); }); }, 400);
    return () => { stale = true; clearTimeout(timer); };
  }, [cleanHandle, mode]);
  const handleGone = handleStatus === 'taken' || handleStatus === 'held';
  // A suggested username already taken: the next one along, a few times, before leaving it to them.
  useEffect(() => {
    if (!handleTyped && (handleGone || handleStatus === 'words') && handleTry < 5) setHandleTry((n) => n + 1);
  }, [handleGone, handleStatus, handleTyped]); // eslint-disable-line react-hooks/exhaustive-deps
  // 3 to 20 characters: new handles need at least 3, and the sign-up itself keeps only the first 20.
  // 'words': CourtSide refuses words in it (migration 117); said here, so a new account is never quietly given another handle.
  const handleFits = /^[a-z0-9_]{3,20}$/.test(cleanHandle) && handleStatus !== 'invalid' && handleStatus !== 'words';
  // What is wrong with the username typed, once there is something wrong. A short one is only unfinished (the hint says how long).
  const handleProblem = handleGone ? `@${cleanHandle} is taken. Try another.`
    : cleanHandle.length > 20 || (handleStatus === 'invalid' && cleanHandle.length >= 3) ? 'Use 3 to 20 letters, numbers or underscores.'
    : handleStatus === 'words' ? BLOCKED_WORDS_NOTE
    : null;
  const ready = isSupabaseConfigured
    ? email.includes('@') && password.length >= 6 && (mode === 'sign-in' || (!badName(name) && handleFits && !handleGone && (!!birthDate || (birthBlank && over13)) && !ageBlocked && agreed))
    : demoHandle.trim().length > 0;

  // What a new account still needs, said on the grey button itself once something has been typed, in the form's own
  // order (a missed tick can be off the screen with the keyboard up). Never asks for the birthday, which is optional
  // (Apple 5.1.1(v)); a phone already turned away for age keeps "Create account", as nothing can be added there.
  // Create account in two short halves (Dec 25, owner: "even cleaner, a bit less AI"): how they log in, then who they are.
  // Only the drawing is split; everything typed stays, and nothing is sent until the second half's button.
  const [half, setHalf] = useState<'login' | 'you'>('login');
  const firstHalf = isSupabaseConfigured && mode === 'sign-up' && half === 'login';
  const secondHalf = isSupabaseConfigured && mode === 'sign-up' && half === 'you';
  const loginTyped = email.includes('@') && password.length >= 6;
  const toYou = () => { if (!loginTyped || busy || via) return; setError(null); setNotice(null); setHalf('you'); setShowPassword(false); setPast(false); keyboard.scroller.current?.scrollTo({ y: 0, animated: false }); };
  const anyTyped = !!name || handleTyped || !birthBlank || over13 || !!email || !!password || agreed;
  const missing = !isSupabaseConfigured || mode !== 'sign-up' || ageBlocked || !anyTyped ? undefined
    : looksEmpty(name) ? 'Add your name'
    : hasEmail(name) ? 'Use your name, not your email'
    : !cleanHandle ? 'Pick a username'
    : cleanHandle.length < 3 ? 'Username needs 3 characters'
    : !handleFits || handleGone ? 'Pick another username'
    // All three filled in and still no date (February 31st, a 13th month): it wants checking, not finishing.
    : !birthBlank && !birthDate ? (birth.month && birth.day && birth.year.length === 4 ? 'Check your birthday' : 'Finish your birthday')
    : birthBlank && !over13 ? 'Tick 13 or older to continue'
    : !email.includes('@') ? 'Add your email'
    : password.length < 6 ? 'Password needs 6 characters'
    : !agreed ? 'Agree to the terms to continue'
    : undefined;

  // Apple's own button, iPhone only, above Google: App Review asks for it wherever another company's sign-in is offered.
  const [appleReady, setAppleReady] = useState(false);
  useEffect(() => { if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleReady).catch(() => setAppleReady(false)); }, []);
  // Apple's button comes only in black or white: black on the light pages, white on the dark ones (Night, New York).
  const appleLook = readableInk(colors.bg) === '#FFFFFF' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK;
  // Inside Instagram's or Facebook's own browser Google refuses to sign anyone in (sweep Dec 15):
  // one plain line on how to open the page in the phone's browser takes the Google button's place.
  // Website only; the iPhone app never sees it.
  const [insideApp] = useState(inAppBrowser);
  const [ownBrowser] = useState(() => (isAppleMobileBrowser() ? 'Safari' : 'your browser'));
  // A birthday already typed on the sign-up form goes along with Apple or
  // Google, so the age check does not ask for it again once the account
  // opens. Too young stops here, the same as the form's own button.
  const carryBirthday = async (): Promise<'carried' | 'none' | 'too-young'> => {
    // Each tap starts clean: nothing an earlier tap (or someone else's) carried goes along.
    dropCarriedBirthDate();
    if (mode !== 'sign-up') return 'none';
    if (birthDate && yearsOld(birthDate) < 13) {
      await blockDevice();
      setAgeBlocked(true);
      setProviderError("Sorry, you can’t create a CourtSide account.");
      return 'too-young';
    }
    // A phone that has had an under-13 answer makes no new account, with or
    // without a date typed, the same as the form's own button. (Before, a new
    // Apple or Google account was made and then stuck on the birthday page.)
    if (ageBlocked || await isDeviceBlocked()) {
      setAgeBlocked(true);
      setProviderError("Sorry, you can’t create a CourtSide account.");
      return 'too-young';
    }
    if (!birthDate) return 'none';
    carryBirthDate(birthDate);
    return 'carried';
  };
  const apple = async () => {
    if (busy || resetting || via) return;
    setVia('apple');
    setError(null);
    setProviderError(null);
    setNotice(null);
    const carried = await carryBirthday();
    if (carried === 'too-young') { setVia(null); return; }
    try {
      if (await actions.signInWithApple()) { leave(() => router.replace('/')); return; }
      if (carried === 'carried') dropCarriedBirthDate();
      setVia(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!/cancel/i.test(message)) setProviderError(message);
      if (carried === 'carried') dropCarriedBirthDate();
      setVia(null);
    }
  };
  const google = async () => {
    if (busy || resetting || via) return;
    setVia('google');
    setError(null);
    setProviderError(null);
    setNotice(null);
    const carried = await carryBirthday();
    if (carried === 'too-young') { setVia(null); return; }
    try {
      const done = await actions.signInWithGoogle();
      // On the web a success leaves the page for Google's; on a phone the app opens here.
      if (done && Platform.OS !== 'web') { leave(() => router.replace('/')); return; }
      // Back from Google without a sign-in: say so on the phone, rather than leaving
      // the person on the form wondering whether it worked (one new player went
      // round again through "I already have an account" after this, Oct 1).
      if (!done) { if (carried === 'carried') dropCarriedBirthDate(); setVia(null); if (Platform.OS !== 'web') setProviderError('Google didn’t finish logging you in. Tap Google again to carry on.'); }
    } catch (err) {
      setProviderError(err instanceof Error ? err.message : 'Couldn’t log in with Google.');
      if (carried === 'carried') dropCarriedBirthDate();
      setVia(null);
    }
  };
  // Back from Google's page, a browser may show this one just as it was left: the form again, not "Logging in with Google".
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const shown = (e: PageTransitionEvent) => { if (e.persisted) setVia(null); };
    window.addEventListener('pageshow', shown);
    return () => window.removeEventListener('pageshow', shown);
  }, []);
  const forgot = async () => {
    if (busy || resetting) return;
    if (!email.includes('@')) { setError('Type your email above first, then tap Forgot password.'); return; }
    // From "Check your inbox" this is Resend email: said once it has gone, as Resend code says it.
    const again = !!sent;
    setResetting(true); setError(null); setNotice(null);
    try {
      await actions.requestPasswordReset(email);
      if (again) setNotice('Email sent again.');
      setSent({ kind: 'reset', to: email.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t send the reset email.');
    } finally { setResetting(false); }
  };

  const submit = async () => {
    if (!ready || busy || resetting) return;
    setBusy(true);
    // Signing in lands on Find Players: its map engine starts coming now, while the
    // button says "Signing in…", rather than once the page is already up (Oct 21).
    preloadNearbyMap();
    setError(null);
    setNotice(null);
    try {
      if (!isSupabaseConfigured) {
        await actions.signIn(demoHandle);
      } else if (mode === 'sign-in') {
        await actions.signIn(email, password);
      } else {
        // A birthday, or none with "I'm 13 or older" ticked (it rides on the
        // account, and the age check notes it as a skip: see AppShell).
        if (!birthDate && !(birthBlank && over13)) return;
        // Too young: no account is made, and this phone will not offer one again.
        if (birthDate && yearsOld(birthDate) < 13) { await blockDevice(); setAgeBlocked(true); return; }
        // The username's check has not answered yet (Create account tapped a moment after typing it): asked once more
        // now, so one already taken is said under the box, as the check says it, rather than the new account quietly
        // given another (sweep Dec 15). No answer at all (no connection) goes on as before.
        if (handleStatus === null) {
          const now = await remote.handleStatus(cleanHandle).catch(() => null);
          if (now === 'taken' || now === 'held' || now === 'words' || now === 'invalid') { setHandleStatus(now); return; }
        }
        // The birthday rides on the new account itself (see auth.signUp), so
        // nothing carried for Apple or Google earlier applies to this one.
        dropCarriedBirthDate();
        const result = await actions.signUp(email, password, name, cleanHandle, birthDate ?? undefined);
        if (result === 'confirm') {
          setSent({ kind: 'confirm', to: email.trim(), from: 'sign-up' });
          setMode('sign-in');
          return;
        }
        // The email may already have an account (said no more surely than that). No account was made, so the password
        // just typed only works if it happens to be that account's own: tried once here, and they are in. If not, the
        // Log in form says what happened, with the email kept and the password box empty, as that one does not work.
        // Not known to be wrong (no connection, too many tries): the password stays, and the reason is said.
        if (result === 'taken') {
          const opened = await actions.signIn(email, password).then(() => true as const, (err: unknown) => err);
          if (opened !== true) {
            setMode('sign-in');
            setHalf('login');
            setShowPassword(false);
            if (opened instanceof WrongLogin) setPassword('');
            else setError(opened instanceof Error ? opened.message : 'Couldn’t log in.');
            setKnown(email.trim());
            keyboard.scroller.current?.scrollTo({ y: 0, animated: false });
            return;
          }
        }
      }
      leave(() => router.replace('/'));
    } catch (err) {
      // An account whose email was never confirmed: on to the inbox page, which can send that email again.
      // A fresh code goes with it (the one from signing up may be long gone); if none can go yet, Resend is there.
      if (isSupabaseConfigured && mode === 'sign-in' && err instanceof Error && /confirm/i.test(err.message)) {
        setSent({ kind: 'confirm', to: email.trim(), from: 'log-in' });
        void remoteAuth.resendConfirmation(email).catch(() => undefined);
      }
      else {
        const words = err instanceof Error ? err.message : 'Couldn’t log in.';
        // The new password itself was turned down: its box is on the first half, so the page goes back to it to say so.
        if (mode === 'sign-up' && /^password\b/i.test(words)) {
          setHalf('login');
          setShowPassword(false);
          setPast(false);
          keyboard.scroller.current?.scrollTo({ y: 0, animated: false });
          setError(/weak|guess/i.test(words) ? 'That password is too easy to guess. Pick another one.' : words);
        } else setError(words);
      }
    } finally {
      setBusy(false);
    }
  };

  // Confirm email on (an owner switch in Supabase): the account waits for the
  // link in the email. Once it is tapped (here or anywhere), Continue signs in
  // with the email and password typed a moment ago, so nobody signs in twice.
  const canContinue = sent?.kind === 'confirm' && password.length >= 6;
  const confirmed = async () => {
    if (busy || !sent) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await actions.signIn(sent.to, password);
      leave(() => router.replace('/'));
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      // This page has no Forgot password or Google; the code from the email is the way in here.
      setError(err instanceof WrongLogin ? 'That password doesn’t match. Type the code from the email instead.' : /confirm/i.test(message) ? 'Not confirmed yet. Type the code from the email.' : message || 'Couldn’t log in.');
    } finally { setBusy(false); }
  };
  // The code from the email, typed (or filled in by the phone, or pasted) here: once all six digits are in,
  // it is checked by itself and the account opens, the same as Continue. A code tried once is not sent again
  // until it changes, so a wrong one does not go round.
  const [code, setCode] = useState('');
  const [codeFocused, setCodeFocused] = useState(false);
  const triedCode = useRef<string | null>(null);
  const codeBox = useRef<TextInput>(null);
  const revealCode = useRevealOnFocus();
  // A browser can't put the cursor in a box that is still fading in (autoFocus came to nothing there): it goes in once
  // the page has. A phone's own autoFocus is as it was.
  const askingCode = sent?.kind === 'confirm';
  useEffect(() => {
    if (!WEB || !askingCode) return undefined;
    const t = setTimeout(() => codeBox.current?.focus(), 300);
    return () => clearTimeout(t);
  }, [askingCode]);
  const confirmCode = async (value: string) => {
    if (busy || !sent || sent.kind !== 'confirm' || value.length !== CODE_LENGTH) return;
    triedCode.current = value;
    setBusy(true); setError(null); setNotice(null);
    try {
      await actions.confirmEmailCode(sent.to, value);
      leave(() => router.replace('/'));
    } catch (err) {
      // Confirmed with the link meanwhile (its code is used up then): the password typed a moment ago still gets them in.
      if (canContinue) {
        try { await actions.signIn(sent.to, password); leave(() => router.replace('/')); return; } catch { /* still not confirmed */ }
      }
      setError(err instanceof Error ? err.message : 'That code didn’t work. Check it, or tap Resend code for a new one.');
    } finally { setBusy(false); }
  };
  const typeCode = (text: string) => {
    // Digits only, so a pasted "123 456" or "123-456" works too.
    const digits = text.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (error && digits !== triedCode.current) setError(null);
    if (digits.length === CODE_LENGTH && digits !== triedCode.current) void confirmCode(digits);
  };
  // Confirmed with the email's link instead, on this phone: coming back to the app tries the login typed a moment
  // ago once, quietly, and carries on if the email is confirmed now. Still not confirmed, nothing is said.
  const quietTry = useRef(false);
  const away = useRef(false);
  const latest = useRef({ busy, password, signIn: actions.signIn, leave });
  latest.current = { busy, password, signIn: actions.signIn, leave };
  const confirmTo = sent?.kind === 'confirm' && canContinue && isSupabaseConfigured ? sent.to : null;
  useEffect(() => {
    if (!confirmTo) return undefined;
    away.current = false;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') { away.current = true; return; }
      if (!away.current) return;
      away.current = false;
      const now = latest.current;
      if (now.busy || quietTry.current) return;
      quietTry.current = true;
      now.signIn(confirmTo, now.password)
        .then(() => now.leave(() => router.replace('/')))
        .catch(() => undefined)
        .finally(() => { quietTry.current = false; });
    });
    return () => sub.remove();
  }, [confirmTo]);
  // Its own flag, so "Resend email" and Continue never both read as busy at once.
  const [resending, setResending] = useState(false);
  const resendConfirm = async () => {
    if (resending || !sent) return;
    setResending(true); setError(null); setNotice(null);
    try {
      await remoteAuth.resendConfirmation(sent.to);
      // A new code: the box empties for it.
      setCode(''); triedCode.current = null;
      setNotice('New code sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t send the email again.');
    } finally { setResending(false); }
  };
  // The line over the form's button. Trying again keeps the last words up until the answer is in, so the button does not
  // rise and drop again; its words stay in place while it eases shut.
  const said = useRef<{ words: string; bad: boolean } | null>(null);
  const saidOpen = useRef(false);
  if (error || notice) said.current = { words: error ?? notice ?? '', bad: !!error };
  const saying = !!(error || notice) || (busy && saidOpen.current);
  saidOpen.current = saying;
  // (Not in the middle of logging in: the new login joins the list at once, and the picker took the form's place while the account loaded.)
  const chooser = remembered.length > 0 && !sent && !known && !busy;
  const welcome = !add && !started && !sent && !chooser && !useAnother;
  // The website, opened straight onto the form (?mode= from a visitor's Sign up or Log in, a join pop-up): the page
  // itself fades in as it opens (RouteTransition), so the form does not fade in a second time over it (sweep Dec 15).
  // Once the welcome has been on screen, the form fades in over it as before.
  const formWithPage = useRef(WEB && !welcome);
  if (welcome) formWithPage.current = false;
  // Android's Back goes back a step on this page, the same as its own back
  // buttons: from "Check your inbox" to the form, from "another account" to
  // the saved ones, from the form to the welcome. From there it leaves the app.
  // Back from the inbox panel: the form fades back in (on the page's first draw it simply shows, with the page).
  const [leftInbox, setLeftInbox] = useState(false);
  // To the form they came from: "Wrong email?" after signing up is Create account again, with what they typed.
  const backToForm = () => { setShowPassword(false); if (sent?.from === 'sign-up') { setMode('sign-up'); setHalf('login'); } setLeftInbox(true); setSent(null); setError(null); setNotice(null); setCode(''); triedCode.current = null; };
  // The welcome fading out on the web (see WEB above): kept on screen, untouchable, until its fade ends.
  // Then it is drawn as nothing for one moment ('hidden') before it goes (sweep Dec 15): its headline and pictures each
  // leave with a fade of their own, and the browser's copy of each, put in the nearest box on the page, was lifted out
  // over the form as the welcome went, so the old headline came back as a ghost over the form. Hidden first, a leaving
  // piece has no box on the page to go to, and nothing shows.
  const [leaving, setLeaving] = useState<false | 'fading' | 'hidden'>(false);
  const welcomeFade = useSharedValue(1);
  const welcomeFadeStyle = useAnimatedStyle(() => ({ opacity: welcomeFade.value }));
  useEffect(() => {
    if (leaving === 'hidden') { setLeaving(false); return undefined; }
    if (!leaving) return undefined;
    const done = setTimeout(() => setLeaving('hidden'), WELCOME_OUT_MS + 40);
    return () => clearTimeout(done);
  }, [leaving]);
  // Back to the welcome: it fades in as it is, without replaying its first-visit entrance.
  const [cameBack, setCameBack] = useState(false);
  const backToWelcome = () => { welcomeFade.value = 1; setLeaving(false); setCameBack(true); setStarted(false); setError(null); setProviderError(null); };
  // "Use another account" or "New here?" from the saved accounts goes back to them.
  const backToAccounts = () => { setUseAnother(false); setMode('sign-in'); setError(null); setProviderError(null); };
  // The form's back arrow: to the saved accounts, from "another account" or
  // from Account center's Add account (which has already logged you out);
  // otherwise to the welcome. An iPhone has no other way back from these.
  const showBack = (started && !chooser) || useAnother || !!add || secondHalf;
  // The website, opened with ?mode= (a visitor's Sign up or Log in, a join pop-up, an invite): the arrow goes back the
  // way the browser's would, to the posts they were reading (or the Feed when this page is the first), never to the
  // app's first-launch welcome, which has no tabs and no way back to them (sweep Dec 15, round 2). The iPhone app
  // reaches this form from its welcome, so there the arrow still goes to the welcome.
  const goBackHere = () => {
    setKnown(null);
    if (secondHalf) { setHalf('login'); setError(null); }
    else if (useAnother) backToAccounts();
    else if (add) { setMode('sign-in'); setError(null); setProviderError(null); router.replace('/sign-in'); }
    else if (WEB && asked) { if (router.canGoBack()) router.back(); else router.replace('/'); }
    else backToWelcome();
  };
  useAndroidBack(() => {
    if (busy || resetting || via || switching) return true;
    if (sent) { backToForm(); return true; }
    if (showBack) { goBackHere(); return true; }
    return false;
  });
  // The website's Back does so from the inbox page and from About you, which hold what was typed. Anywhere else it leaves.
  useBrowserBack(() => {
    if (!sent && !secondHalf) return false;
    if (busy || resetting || via || switching) return true;
    if (sent) backToForm(); else goBackHere();
    return true;
  });
  // An iPhone's swipe: the arrow's step back, what was typed kept. Opened over a shared page, the form's first page is still
  // closed by the phone's own swipe, back to that page.
  const overShared = !!asked && !sent && !secondHalf;
  useStaysPut(!overShared);
  const swipeBack = busy || resetting || via || switching || overShared ? undefined : sent ? backToForm : showBack ? goBackHere : undefined;
  // Autofill hints for Android's password manager (an iPhone keeps its own way; see Field).
  const fill = (hint: NonNullable<React.ComponentProps<typeof Field>['autoComplete']>) => (Platform.OS === 'android' ? hint : undefined);
  const begin = (next: Mode) => {
    if (WEB) { welcomeFade.value = withTiming(0, { duration: WELCOME_OUT_MS }); setLeaving('fading'); }
    setMode(next); setStarted(true); setError(null); setProviderError(null);
  };
  const title = chooser ? 'Welcome back' : known ? 'You may already have an account' : secondHalf ? 'About you' : mode === 'sign-up' ? 'Create your account' : 'Welcome back';
  // Came from "I'm in" on the peek (Oct 17): the form says what it is for, "Make a free account to join Sam's hit at 6pm".
  const [joining] = useState(() => { const t = peekShareTarget(); return t?.joinHit && t.label ? t.label : null; });
  // Website: the shared thing waiting for this sign-up goes into the page's address too, so "open this page in
  // Safari" (to use Google) still lands on it, and joins the hit, after sign-up (referral.ts). Set on this page's own
  // route: router.setParams put them on the outermost one, which never reached the address.
  const navigation = useNavigation();
  // The friend who invited them (?ref) and the link's campaign label (?src) go along the same way (sweep Dec 15,
  // round 4): kept only in Instagram's browser, they were lost in Safari, and a Google sign-up there credited nobody.
  // AppShell reads both back off the address as the page loads (readLanding).
  useEffect(() => {
    if (!WEB) return undefined;
    let live = true;
    void peekReferrer().catch(() => null).then((ref) => {
      if (!live) return;
      const carry = shareTargetParams();
      const src = savedCampaign();
      const next: [string, string][] = [
        ...(carry.length && carried !== carry[0][1] ? carry : []),
        ...(ref && ref !== carriedRef ? [['ref', ref] as [string, string]] : []),
        ...(src && src !== carriedSrc ? [['src', src] as [string, string]] : []),
      ];
      if (next.length) navigation.setParams(Object.fromEntries(next) as never);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the page opens
  }, []);
  const line = chooser ? 'Pick an account to carry on.'
    : known ? `${known} looks like it’s already on CourtSide, so we didn’t make a new account. If you joined with ${Platform.OS === 'ios' ? 'Apple or Google' : 'Google'}, log in that way. If not, use your password, or tap Forgot password to set a new one.`
    : mode !== 'sign-up' ? null : secondHalf ? 'How other players will find you.' : joining;

  // The welcome's photo carries on here (Dec 28, owner: "the login screen could be better"): across the top on a phone,
  // down the left half on a computer. The tallest this window has been counts, so the keyboard opening (which shortens
  // a browser's window) never takes the photo away from under a thumb.
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tallest = useRef({ width: 0, height: 0 });
  if (tallest.current.width !== screen.width || screen.height > tallest.current.height) tallest.current = { width: screen.width, height: screen.height };
  const seen = tallest.current;
  // What the form needs under the photo: its fixed parts, then its words, which grow with the phone's text size.
  const formTall = chooser ? 200 + remembered.length * 77 + insets.bottom
    : (270 + 145 * Math.max(1, screen.fontScale)) + (appleReady ? 60 : 0) + (firstHalf && inviteRoom ? 29 : 0) + (Platform.OS === 'android' && mode === 'sign-in' ? 88 : 0) + insets.bottom;
  const place = logInPhotoPlace(seen.width, seen.height, insets.top, formTall);
  const beside = place?.kind === 'beside';
  // The pages that are mostly words (the inbox, About you, "already have an account") keep the whole phone screen.
  const above = place?.kind === 'above' && !sent && !secondHalf && !known ? place : null;
  const photoOnTop = !!above && !past;
  // What went wrong is said over the button and pushes it down: with the photo there, the page follows it, so both show.
  const saidBelowPhoto = !!above && !chooser && !!(error || notice);
  useEffect(() => {
    if (!saidBelowPhoto) return undefined;
    const page = WEB ? (keyboard.scroller.current?.getScrollableNode?.() as unknown as HTMLElement | undefined) : undefined;
    if (page) {
      // In step with the line easing open (Collapse, 260ms), so the button under the finger stays where it is and the
      // photo gives up the room.
      const began = performance.now();
      const left = page.scrollHeight - page.clientHeight - page.scrollTop;
      let frame = requestAnimationFrame(function follow() {
        const at = Math.min(1, (performance.now() - began) / 340);
        page.scrollTop = page.scrollHeight - page.clientHeight - left * (1 - at);
        if (at < 1) frame = requestAnimationFrame(follow);
      });
      return () => cancelAnimationFrame(frame);
    }
    // A phone: once the line is open; any sooner and the page has not grown yet, so it stopped short.
    const t = setTimeout(() => keyboard.scroller.current?.scrollToEnd({ animated: true }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only as the words come
  }, [saidBelowPhoto]);

  // Show or Hide, at the end of the password box once something is in it.
  const showOrHide = (
    <Press accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword((v) => !v)} style={styles.show}>
      <Text maxFontSizeMultiplier={1.2} style={styles.link}>{showPassword ? 'Hide' : 'Show'}</Text>
    </Press>
  );

  // The first visit: one big court with the name on it, one line, two ways in (src/features/welcome).
  // Each is a layer of its own, so one fades out while the other fades in.
  return (
    <StepSwipe onBack={swipeBack}>
    <View style={styles.root}>
      {welcome || (WEB && leaving) ? (
        <Animated.View
          key="welcome"
          entering={cameBack ? PAGE_IN : undefined}
          exiting={WEB ? undefined : PAGE_OUT}
          pointerEvents={welcome ? 'auto' : 'none'}
          style={[StyleSheet.absoluteFill, WEB ? welcomeFadeStyle : null, leaving === 'hidden' ? styles.welcomeGone : null]}
        >
          <Welcome onCreate={() => begin('sign-up')} onLogIn={() => begin('sign-in')} still={cameBack} />
        </Animated.View>
      ) : null}
      {welcome ? null : (
    <Animated.View key="form" entering={formWithPage.current ? undefined : PAGE_IN} exiting={PAGE_OUT} style={StyleSheet.absoluteFill}>
    <KeyboardScrollContext.Provider value={keyboard.reveal}>
      {above ? <StatusBar style={photoOnTop ? 'light' : pageIsDark() ? 'light' : 'dark'} animated /> : null}
      {above || beside ? null : <AskGlow />}
      {beside ? <PhotoBeside w={screen.width} h={screen.height} /> : null}
      <ScrollView
        ref={keyboard.scroller}
        style={beside ? styles.besidePhoto : undefined}
        onScroll={(e) => { keyboard.onScroll(e); if (above) setPast(e.nativeEvent.contentOffset.y > above.height - insets.top - radius.xl); }}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.scroll, PLAIN && sent && styles.plainScroll, { paddingTop: above ? 0 : space.top, paddingBottom: above ? insets.bottom + spacing.sm : space.bottom }, beside && !sent && styles.middle]}
        keyboardShouldPersistTaps="handled"
        // The keyboard adds room below the form instead of squashing the page,
        // so the box you tapped can be scrolled clear of it (the line above
        // does the scrolling); a drag down the page puts the keyboard away.
        // Android's room is the empty box at the end (keyboardRoom).
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        keyboardDismissMode={Platform.OS === 'android' ? 'on-drag' : 'interactive'}
      >
        {/* No boxes: the inbox page states one thing, placed at the optical middle (as PlainPage places it). */}
        {PLAIN && sent ? <View style={styles.plainAbove} /> : null}
        {above ? (
          <Animated.View key="photo" entering={leftInbox ? BOXES_IN : undefined} exiting={BOXES_OUT} style={styles.photo}>
            <PhotoAbove w={screen.width} place={above} />
            {showBack ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBackHere} hitSlop={12} style={({ pressed }) => [styles.backOnPhoto, { top: insets.top + spacing.md }, pressed && styles.pressed]}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </Pressable>
            ) : null}
          </Animated.View>
        ) : null}
        <Animated.View layout={GLIDE} style={styles.column}>
          {sent ? (
            // Where the link went, and what to do with it: a panel, not a line of green text.
            // It fades in and out over the form rather than cutting (item 29).
            <Animated.View key="inbox" entering={BOXES_IN} exiting={BOXES_OUT} style={[styles.inbox, PLAIN && styles.plainInbox]}>
              {PLAIN ? null : <View style={styles.inboxIcon}><Ionicons name="mail-open-outline" size={28} color={colors.brand} /></View>}
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, PLAIN && styles.plainTitle]}>Check your inbox</Text>
              {sent.kind === 'reset' ? (
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.inboxBody, PLAIN && styles.plainBody]}>
                  We sent a password reset link to <Text style={styles.inboxTo}>{emailLines(sent.to)}</Text>. Follow the link to create a new password. It expires in one hour.
                </Text>
              ) : (
                <>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.inboxBody, PLAIN && styles.plainBody]}>
                    {sent.from === 'log-in' ? 'Your email isn’t confirmed yet. ' : ''}We sent a 6-digit code to <Text style={styles.inboxTo}>{emailLines(sent.to)}</Text>. Type it here.
                  </Text>
                  {/* One box for the whole code: the phone offers it from the email above the keyboard, and a paste works. */}
                  <TextInput
                    ref={codeBox}
                    value={code}
                    onChangeText={typeCode}
                    placeholder="------"
                    placeholderTextColor={colors.textFaint}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                    autoCorrect={false}
                    autoFocus
                    editable={!busy}
                    accessibilityLabel="6-digit code"
                    maxFontSizeMultiplier={TextScale.TITLE}
                    onFocus={() => { setCodeFocused(true); revealCode(codeBox.current as unknown as Parameters<typeof revealCode>[0]); }}
                    onBlur={() => setCodeFocused(false)}
                    onSubmitEditing={() => { void confirmCode(code); }}
                    style={[styles.code, PLAIN && styles.plainCode, codeFocused && styles.codeFocused, !!error && code.length === CODE_LENGTH && styles.codeWrong]}
                  />
                </>
              )}
              {/* One place for the small line: where to look, what was just sent, or what went wrong. Resend is right
                  under it. A longer line eases the buttons down rather than knocking them. */}
              <GlideHeight style={styles.inboxSays}>
                <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.inboxHint, PLAIN && styles.plainHint, !!error && styles.saysBad]}>
                  {error ?? (notice ? <><Text style={styles.saysGood}>{notice}</Text> Check your spam folder too.</> : 'Didn’t get it? Check your spam folder.')}
                </Text>
              </GlideHeight>
              {PLAIN ? (
                <View style={[styles.inboxActions, styles.plainInboxActions]}>
                  {/* A page: the way on first at the left, under the words, then Resend as words. */}
                  <PlainActions align="start" style={styles.plainActions}>
                    {canContinue
                      ? <InkButton label={busy ? 'Logging in…' : 'Continue'} disabled={busy} onPress={() => { void (code.length === CODE_LENGTH ? confirmCode(code) : confirmed()); }} />
                      : <InkButton label="Back to log in" onPress={backToForm} />}
                    <TextAction label={(sent.kind === 'reset' ? resetting : resending) ? 'Sending…' : sent.kind === 'reset' ? 'Resend email' : 'Resend code'} disabled={sent.kind === 'reset' ? resetting : resending} onPress={() => { void (sent.kind === 'reset' ? forgot() : resendConfirm()); }} />
                  </PlainActions>
                  {canContinue ? (
                    <Press accessibilityRole="button" accessibilityLabel="Wrong email? Go back" disabled={busy} onPress={backToForm} hitSlop={8} style={[styles.linkButton, styles.plainLinkLeft]}>
                      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietLink}>Wrong email? Go back</Text>
                    </Press>
                  ) : null}
                </View>
              ) : (
              <View style={styles.inboxActions}>
                {canContinue ? (
                  // Confirmed in the email (on any phone or browser): straight in, with the password typed a moment ago.
                  <Button label={busy ? 'Logging in…' : 'Continue'} disabled={busy} onPress={() => { void (code.length === CODE_LENGTH ? confirmCode(code) : confirmed()); }} full />
                ) : (
                  <Pressable accessibilityRole="button" onPress={backToForm} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondaryText}>Back to log in</Text>
                  </Pressable>
                )}
                {sent.kind === 'reset' ? (
                  <Press accessibilityRole="button" disabled={resetting} onPress={() => { void forgot(); }} hitSlop={8} style={styles.linkButton}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.link}>{resetting ? 'Sending…' : 'Resend email'}</Text>
                  </Press>
                ) : (
                  <Press accessibilityRole="button" disabled={resending} onPress={() => { void resendConfirm(); }} hitSlop={8} style={styles.linkButton}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.link}>{resending ? 'Sending…' : 'Resend code'}</Text>
                  </Press>
                )}
                {/* With Continue in its place, still a way back to the form (a mistyped email, another
                    account): an iPhone and a browser have no other back on this page. */}
                {canContinue ? (
                  <Press accessibilityRole="button" accessibilityLabel="Wrong email? Go back" disabled={busy} onPress={backToForm} hitSlop={8} style={styles.linkButton}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietLink}>Wrong email? Go back</Text>
                  </Press>
                ) : null}
              </View>
              )}
            </Animated.View>
          ) : (
            <Animated.View key="form" entering={leftInbox ? BOXES_IN : undefined} exiting={BOXES_OUT} style={styles.column}>
              {showBack && !above ? (
                <Press accessibilityRole="button" accessibilityLabel="Back" onPress={goBackHere} hitSlop={12} style={styles.back}>
                  <Ionicons name="chevron-back" size={22} color={colors.text} />
                </Press>
              ) : null}
              <View style={styles.hero}>
                <View style={{ gap: 6 }}>
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
                  {line ? <Text style={styles.line}>{line}</Text> : null}
                  {!chooser && firstHalf && inviteRoom ? (
                    <View style={styles.invitedRoom}>
                      {invitedBy ? (
                        <Animated.Text entering={FadeIn.duration(280)} numberOfLines={1} style={styles.line}>
                          Invited by <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.invitedHandle}>@{invitedBy}</Text>
                        </Animated.Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>

              {chooser ? (
                <View style={styles.accounts}>
                  {remembered.map((account, index) => (
                    <Animated.View key={account.id} entering={FadeInDown.delay(80 + index * 60).duration(340)}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Log in as ${account.name || account.handle}`}
                        onPress={() => pick(account.id)}
                        disabled={!!switching}
                        style={({ pressed }) => [styles.account, pressed && styles.pressed]}
                      >
                        <Avatar name={account.name || account.handle || '?'} seed={account.id} uri={account.avatarUrl} size={48} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.accountName} numberOfLines={1}>{account.name || account.handle || account.email || 'Account'}</Text>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.accountMeta} numberOfLines={1}>{account.handle ? `@${account.handle}` : account.email ?? ''}</Text>
                        </View>
                        {switching === account.id
                          ? <ActivityIndicator size="small" color={colors.brand} />
                          : <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />}
                      </Pressable>
                    </Animated.View>
                  ))}
                  {error || providerError ? <Animated.Text accessibilityLiveRegion="polite" entering={BOXES_IN} style={[styles.error, styles.pickBad]}>{error ?? providerError}</Animated.Text> : null}
                  <Pressable accessibilityRole="button" onPress={() => setUseAnother(true)} style={({ pressed }) => [styles.secondary, styles.google, { marginTop: spacing.xl }, pressed && styles.pressed]}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondaryText}>Use another account</Text>
                  </Pressable>
                  <Press accessibilityRole="button" onPress={() => { setUseAnother(true); setMode('sign-up'); }} style={styles.switch}>
                    <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.switchText}>New here? <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.switchLink}>Create an account</Text></Text>
                  </Press>
                </View>
              ) : (
                // Each part below a change glides to its new place (item 29), nested so every
                // box that comes or goes moves only what is under it.
                <Animated.View layout={GLIDE} style={styles.form}>
                  {isSupabaseConfigured && !secondHalf ? (
                    <>
              {/* Apple and Google first, full width and the same size, Apple on
                  top (App Review wants it at least as easy to find as any other
                  company's sign-in), then a clear line before the email form. */}
              {appleReady ? (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={mode === 'sign-up' ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP : AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={appleLook}
                  cornerRadius={buttonShape.radius}
                  style={styles.provider}
                  onPress={apple}
                />
              ) : null}
                      {insideApp ? (
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.appleNote}>{mode === 'sign-up' ? 'Google sign-up' : 'Google log-in'} doesn’t work inside {insideApp}. To use it, tap the three dots at the top right and open this page in {ownBrowser}.</Text>
                      ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={mode === 'sign-up' ? 'Sign up with Google' : 'Continue with Google'}
                        onPress={google}
                        disabled={busy || !!via}
                        style={({ pressed }) => [styles.secondary, styles.provider, styles.google, pressed && styles.pressed, (busy || !!via) && { opacity: 0.6 }]}
                      >
                        <GoogleMark />
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondaryText}>{mode === 'sign-up' ? 'Sign up with Google' : 'Continue with Google'}</Text>
                      </Pressable>
                      )}
                      {providerError ? <Text style={styles.error}>{providerError}</Text> : null}
                      {/* Android has no Sign in with Apple. Someone who made their account with
                          Apple on an iPhone gets in here with the email and a password set there. */}
                      {Platform.OS === 'android' && mode === 'sign-in' ? (
                        <Animated.View entering={BOXES_IN} exiting={BOXES_OUT}>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.appleNote}>Made your account with Apple on an iPhone? On the iPhone, open Settings, then Account center, then Set a password. Then log in here with that email and password.</Text>
                        </Animated.View>
                      ) : null}
                    </>
                  ) : null}
                  <Animated.View layout={GLIDE} style={styles.form}>
                  {isSupabaseConfigured ? (
                    <>
                      {secondHalf ? null : (
                      <View style={styles.divider}>
                        <View style={styles.rule} />
                        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.dividerText}>or</Text>
                        <View style={styles.rule} />
                      </View>
                      )}
              {secondHalf ? (
                <Animated.View key="new" entering={BOXES_IN} exiting={BOXES_OUT} style={styles.form}>
                  <Field soft edged value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" autoComplete={fill('name')} hint={hasEmail(name) ? NAME_NOT_EMAIL : undefined} />
                  <Field
                    soft
                    edged
                    value={handle}
                    onChangeText={(t) => { setHandleTyped(true); setHandle(t); }}
                    placeholder="Username"
                    autoCapitalize="none"
                    autoComplete={fill('username-new')}
                    hint={handleProblem ? undefined
                      : cleanHandle && cleanHandle.length < 3 ? 'Use at least 3 letters, numbers or underscores.'
                      : handleStatus === 'ok' ? `@${cleanHandle} is free`
                      : cleanHandle && cleanHandle !== handle ? `Will be @${cleanHandle}` : 'Letters, numbers and underscores.'}
                  />
                  {/* A username that can't be used is said in red, in the hint's own place, not in the grey of "is free". */}
                  {handleProblem ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.handleBad}>{handleProblem}</Text> : null}
                  <BirthDateField month={birth.month} day={birth.day} year={birth.year} onChange={setBirth} label="Birthday (optional)" />
                  {/* Why we ask, said plainly; leaving it empty is fine (Oct 17). */}
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.birthNote}>Keeps younger players safe. Never shown to anyone.</Text>
                  {/* Honest before they sign up (Oct 17): without one, the hit they tapped can't be joined yet. */}
                  {joining && birthBlank ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.birthNote}>To join the hit you picked, add your birthday: hits with players you don’t follow yet are for players 18 and over.</Text> : null}
                  {/* Under 18 on the birthday they typed (review, Oct 17): said plainly before sign-up, never "ask them to follow you back". */}
                  {joining && birthDate && yearsOld(birthDate) >= 13 && yearsOld(birthDate) < 18 ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.birthNote}>The hit you picked is with a player you don’t know yet, so it’s for players 18 and over. Once you’re in, you can join hits with friends who follow you back.</Text> : null}
                  {birthBlank ? <OldEnoughCheck checked={over13} onChange={setOver13} /> : null}
                  {ageBlocked ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ageNote}>Sorry, you can’t create a CourtSide account.</Text> : null}
                </Animated.View>
              ) : null}
                    </>
                  ) : null}
                  <Animated.View layout={GLIDE} style={styles.form}>
                  {isSupabaseConfigured ? (
                    <>
                      {secondHalf ? null : (
                        <>
                      <Field soft edged value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" keyboardType="email-address" autoComplete={fill('email')} />
                      <Field soft edged value={password} onChangeText={setPassword} placeholder={mode === 'sign-up' ? 'Password, at least 6 characters' : 'Password'} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showPassword} insideRight={password ? showOrHide : undefined} insideRightWidth={68} onSubmitEditing={firstHalf ? toYou : submit} autoComplete={fill(mode === 'sign-up' ? 'new-password' : 'password')} />
                        </>
                      )}
                      {mode === 'sign-in' ? (
                        <Animated.View key="forgot" entering={BOXES_IN} exiting={BOXES_OUT} style={styles.forgot}>
                          <Press accessibilityRole="button" accessibilityLabel="Forgot password" onPress={forgot} hitSlop={8} style={styles.forgotTap}>
                            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.link}>{resetting ? 'Sending…' : 'Forgot password?'}</Text>
                          </Press>
                        </Animated.View>
                      ) : firstHalf ? null : (
                        <Animated.View key="terms" entering={BOXES_IN} exiting={BOXES_OUT}>
                          <TermsCheck checked={agreed} onChange={setAgreed} />
                        </Animated.View>
                      )}
                    </>
                  ) : (
            <Field
              label="Username"
              value={demoHandle}
              onChangeText={setDemoHandle}
              autoCapitalize="none"
              hint='Demo build — no accounts, no database. Try "you", "miraplays", "devbackhand" or "tomascoach".'
            />
                  )}
                  <Animated.View layout={GLIDE} style={styles.form}>
                  <View>
                  {/* What went wrong eases in over the button, which used to jump down a line in one frame. */}
                  <Collapse open={saying}>
                    <Text accessibilityLiveRegion="polite" style={[said.current?.bad ? styles.error : styles.notice, styles.saysOver]}>{said.current?.words}</Text>
                  </Collapse>
                  {firstHalf
                    ? <Submit label="Continue" onPress={toYou} disabled={!loginTyped} waiting={!email && !password ? undefined : !email.includes('@') ? 'Add your email' : password.length < 6 ? 'Password needs 6 characters' : undefined} />
                    : <Submit label={!isSupabaseConfigured ? 'Enter' : mode === 'sign-in' ? 'Log in' : 'Create account'} busyLabel={mode === 'sign-up' ? 'Creating your account…' : 'Logging in…'} onPress={() => { void submit(); }} disabled={!ready} waiting={missing} busy={busy} />}
                  </View>
                  {secondHalf ? null : isSupabaseConfigured ? (
                    <>
                      <Press
                        accessibilityRole="button"
                        onPress={() => { setHalf('login'); setShowPassword(false); setKnown(null); setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); setError(null); setProviderError(null); setNotice(null); }}
                        style={styles.switch}
                      >
                        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.switchText}>
                          {mode === 'sign-in' ? 'New here? ' : 'Already have an account? '}
                          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.switchLink}>{mode === 'sign-in' ? 'Create an account' : 'Log in'}</Text>
                        </Text>
                      </Press>
                    </>
                  ) : (
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.footnote}>Mock data only. Nothing you do here leaves the device.</Text>
                  )}
                  </Animated.View>
                  </Animated.View>
                  </Animated.View>
                </Animated.View>
              )}
            </Animated.View>
          )}
        </Animated.View>
        {PLAIN && sent ? <View style={styles.plainBelow} /> : null}
        {KEYBOARD_ROOM ? <Animated.View pointerEvents="none" style={keyboardRoom} /> : null}
      </ScrollView>
      {photoOnTop || beside ? null : <StatusShade />}
    </KeyboardScrollContext.Provider>
    </Animated.View>
      )}
      <Lingering value={via}>{(p) => <SigningInWith provider={p} />}</Lingering>
      <Lingering value={switchingAccount}>{(a) => <SigningInAs name={a.name} handle={a.handle} avatarUrl={a.avatarUrl} seed={a.id} />}</Lingering>
      {curtain}
    </View>
    </StepSwipe>
  );
}

const styleDefinitions = StyleSheet.create({
  ageNote: { ...typography.small, color: colors.danger },
  // Where Field's own hint sits: 8 under the box, in a form whose gap is 12.
  handleBad: { ...typography.small, color: colors.danger, marginTop: spacing.sm - spacing.md },
  birthNote: { ...typography.small, fontSize: 12, lineHeight: 17, color: colors.textFaint, marginTop: -spacing.xs },
  root: { flex: 1, backgroundColor: colors.bg },
  // The website's welcome, faded out, for the moment before it goes (see `leaving`).
  welcomeGone: { display: 'none' },
  // The top and bottom padding come from useGateSpace, so they clear the status bar and the home bar.
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xl, justifyContent: 'flex-start' },
  column: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: spacing.xl },
  // The photo runs to the screen's edges, past the page's own margins.
  photo: { marginHorizontal: -spacing.xl },
  // White in every theme's light pages, so the arrow reads on the dark fence.
  backOnPhoto: { position: 'absolute', left: spacing.lg, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  besidePhoto: { marginLeft: '50%' },
  middle: { justifyContent: 'center' },
  show: { height: 50, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  hero: { gap: spacing.lg },
  // The chevron alone, its point on the words' left edge.
  back: { width: 36, height: 36, marginLeft: -9, alignItems: 'center', justifyContent: 'center' },
  // Dec 22 polish: the display size every other gate page uses (30, DESIGN.md: never above 30 on a screen title); was 32.
  // The size of every setup page's title after it.
  title: { ...typography.display, fontSize: 30, lineHeight: 36, color: colors.text },
  line: { ...typography.body, fontSize: 16, color: colors.textMuted, lineHeight: 23 },
  // One line's room for "Invited by @handle", kept while the server checks the handle.
  invitedRoom: { height: 23 },
  invitedHandle: { ...typography.bodyStrong, fontSize: 16, lineHeight: 23, color: colors.text },
  // Each remembered account is a plain row on a hairline.
  accounts: { gap: 0 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  accountName: { ...typography.bodyStrong, fontSize: 16, color: colors.text },
  accountMeta: { ...typography.small, color: colors.textMuted },
  pressed: { transform: [{ scale: 0.99 }], opacity: 0.9 },
  secondary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.surface },
  secondaryText: { ...typography.bodyStrong, fontSize: 16, color: colors.text },
  form: { gap: spacing.md },
  forgot: { alignSelf: 'flex-end' },
  forgotTap: { paddingVertical: 2 },
  link: { ...typography.smallStrong, fontSize: 14, color: colors.text },
  quietLink: { ...typography.small, fontSize: 14, color: colors.textMuted },
  linkButton: { alignSelf: 'center', paddingVertical: spacing.sm },
  error: { ...typography.small, color: colors.danger },
  notice: { ...typography.small, color: colors.success },
  saysOver: { paddingBottom: spacing.md },
  pickBad: { paddingTop: spacing.md },
  // Apple's and Google's buttons: the same full width and height, so neither is the smaller way in.
  provider: { height: 48, width: '100%' },
  // Google's is outlined, so it reads as a button and not as one more white box to type in.
  google: { borderWidth: 1, borderColor: colors.borderStrong },
  // "or sign up with email", between two hairlines.
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: spacing.xs },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
  dividerText: { ...typography.small, color: colors.textMuted },
  appleNote: { ...typography.small, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  switch: { alignSelf: 'center', paddingVertical: spacing.sm },
  switchText: { ...typography.small, fontSize: 14, color: colors.textMuted },
  switchLink: { ...typography.smallStrong, fontSize: 14, color: colors.text },
  footnote: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  // The inbox panel: an envelope, where it went, what to do next.
  inbox: { gap: spacing.lg, alignItems: 'flex-start' },
  inboxIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  inboxBody: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textMuted },
  inboxTo: { ...font('600'), color: colors.text },
  inboxHint: { ...typography.small, color: colors.textFaint },
  inboxSays: { alignSelf: 'stretch' },
  saysBad: { color: colors.danger },
  saysGood: { ...font('600'), color: colors.text },
  inboxActions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
  // The inbox page: the page's headline size; tight inside the words (8, then 12 to the hint), 24 to the answers.
  plainScroll: { justifyContent: 'flex-start' },
  plainAbove: PLAIN_ABOVE,
  plainBelow: PLAIN_BELOW,
  plainInbox: { gap: 0 },
  plainTitle: { ...plainText.titleXl },
  // The page's own width, never its words' (a long email address ran off the right edge): it wraps inside it.
  plainBody: { ...plainText.bodyLg, alignSelf: 'stretch' },
  plainActions: { marginTop: 0 },
  plainHint: { ...plainText.fine, marginTop: spacing.md },
  plainInboxActions: { marginTop: spacing.xl },
  plainLinkLeft: { alignSelf: 'flex-start' },
  // The email's code: one box, the digits large and spaced, the same box as the form's.
  code: {
    alignSelf: 'stretch',
    height: 60,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    // The spacing after the last digit is made up on the left, so the code sits in the middle.
    paddingLeft: spacing.lg + 10,
    paddingRight: spacing.lg,
    paddingVertical: 0,
    color: colors.text,
    fontSize: 28,
    letterSpacing: 10,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    // Dec 22 polish: 500, not 600 (the Medium Top Rule: nothing above 17px heavier than 500).
    ...font('500'),
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  plainCode: { marginTop: spacing.xl },
  codeFocused: { borderColor: colors.borderStrong },
  codeWrong: { borderColor: colors.danger },
});
