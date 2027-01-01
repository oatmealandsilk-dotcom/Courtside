import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Press } from '@/components/Press';
import { router, useLocalSearchParams, type Href } from 'expo-router';

import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui';
import { QuietButton, SetupFooter, SetupProgress, setupLook } from '@/components/setup/SetupBits';
import { useSetupCount } from '@/features/onboarding/setupCount';
import { ONBOARDING_V2 } from '@/features/onboarding/onboardingV2';
import { AdultBlock, AgeLine, AgeReadout, AnswerCard, AnswerList, AnswerRow, FooterFade, NoBirthdayBlock, PrivacyLine, ProtectionsCard, Rise, UnlockCard } from '@/components/age/AgeBits';
import { BirthdaySegments } from '@/components/age/BirthdaySegments';
import { DateWheel, EMPTY_WHEEL, type WheelDate } from '@/components/age/DateWheel';
import { isDeviceBlocked, toBirthDate, yearsOld } from '@/features/age/ageCheck';
import { birthdayLook } from '@/features/age/birthdayLook';
import { useLeave } from '@/components/LeaveCurtain';
import { useApp } from '@/store/AppContext';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { useGateSpace } from '@/lib/useGateSpace';
import { StepSwipe, useStaysPut } from '@/components/setup/StepSwipe';
import { useAndroidBack } from '@/lib/androidBack';
import { goBack, pageAfterGate, useBrowserBack } from '@/lib/goBack';
import { TERMS_VERSION } from '@/lib/legal';
import { isSupabaseConfigured } from '@/lib/supabase';
import { StatusShade } from '@/components/StatusShade';
import { Wash } from '@/components/Wash';
import { KeyboardScrollContext, useKeyboardReveal } from '@/lib/keyboardScroll';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { webHitArea } from '@/lib/webHitArea';
import { TermsCheck } from '@/components/TermsCheck';
import { PLAIN_MEASURE, PlainNote, PlainPage } from '@/components/plain/Plain';
import { AskPick } from '@/features/onboarding/ask/AskBits';
import { AskPage } from '@/features/onboarding/ask/AskPage';
import { ASK_PAGES } from '@/features/onboarding/ask/switch';

/**
 * Dec 22 polish: "Add my birthday instead" is a 13pt word on 4pt of padding; a browser ignores its hitSlop, so on the
 * website it was about 26px tall. Padding grows it to 44 there and an equal negative margin takes the room back.
 */
const LINK_HIT = webHitArea(10, 8,{ own: { top: spacing.xs, bottom: spacing.xs } });

/**
 * The age check. The birthday is optional (Oct 17: Apple turned down build
 * 17 under 5.1.1(v), "Update the app to not require users to provide ...
 * Date of birth"): "Skip for now" asks only "Are you 13 or older?", a yes or
 * no, and the app goes on with the teen rules until a birthday is added in
 * Settings, Account center (which opens this same page, ?from=settings).
 * The date stays private. Under 13, by date or by answer, the account is
 * removed and this phone will not ask again.
 *
 * Redrawn Oct 17 (owner: "Make the UI of the what's your birthday and are
 * you 13 years or older ... a lot better"), in two designs to choose from on
 * the website with ?bdaylook=a (a date wheel) or ?bdaylook=b (three big
 * boxes, the one phones get); see birthdayLook.ts. Both keep Skip for now as plain to see as
 * Continue, and the two answers to the 13 question exactly alike.
 */
export default function Birthday() {
  const { leave, curtain } = useLeave();
  const styles = useThemedStyles(styleDefinitions);
  const look = birthdayLook();
  // Clear of the status bar and the home bar, the same as every page before the app.
  const space = useGateSpace();
  // A short phone (an iPhone SE): the mark goes, the wheel is a little lower and the 18+ card is
  // tighter, so the buttons never leave the screen and "works without it" is never hidden under them.
  const tall = useWindowDimensions().height;
  const short = tall < 720;
  // Shorter still (an iPhone SE's browser with its bars, a very small phone): the terms and the buttons together covered
  // half the wheel, so there the terms are on the page, under the answer, and only the buttons stay at the foot.
  const tiny = tall < 620;
  // The date boxes are scrolled clear of the keyboard as they are tapped (a short phone, a big keyboard).
  const keyboard = useKeyboardReveal();
  const { currentUserId, currentUser, remoteLoaded, onboardingComplete, termsVersion, actions, isGuest } = useApp();
  // A visitor with no account (the website, signed out, here from an old link): nothing on this page can be saved, so
  // its Continue opens the usual "Join CourtSide" pop-up instead, and the page stays as it is (sweep Dec 15). Skip for
  // now still shows "Are you 13 or older?" (nothing is saved there); its Continue asks the same way.
  const askToJoin = () => { if (!isGuest) return false; openJoinSheet('set up your profile'); return true; };
  // Where this page leads, read as it leaves (pageAfterGate): the terms, or the first setup question.
  const next = useRef<Href>('/');
  next.current = pageAfterGate({ known: isSupabaseConfigured && remoteLoaded && termsVersion !== undefined, agreed: termsVersion === TERMS_VERSION, setUp: onboardingComplete });
  // Opened from Settings to add a birthday later: a page on top of the app, with a way back.
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromSettings = from === 'settings';
  // Setup's one step count (Oct 20 sweep); none when opened from Settings.
  const setupCount = useSetupCount('birthday', !fromSettings);
  // Only the sign-up run is redrawn: Settings → Add your birthday stays as it is.
  const v2 = ONBOARDING_V2 && !fromSettings;
  const [date, setDate] = useState({ month: '', day: '', year: '' });
  // The wheel starts on "Month / Day / Year", no date at all; Continue waits until all three are picked.
  const [wheel, setWheel] = useState<WheelDate>(EMPTY_WHEEL);
  // 'date': the birthday. 'skip': "Are you 13 or older?" instead.
  const [step, setStep] = useState<'date' | 'skip'>('date');
  const [answer, setAnswer] = useState<'over' | 'under' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  // One question a page (ASK_PAGES; Dec 25, owner: "put community guidelines just somewhere where people just check a small box"):
  // an account that has not agreed yet (a Google or Apple sign-up) ticks the terms here, and skips the rules' own page.
  const onCourt = ASK_PAGES && v2;
  const asksTerms = onCourt && !isGuest && isSupabaseConfigured && remoteLoaded && termsVersion !== TERMS_VERSION;
  const [agreed, setAgreed] = useState(false);
  const termsHold = asksTerms && !agreed;
  /** Saves the tick, before the age: the app moves on by itself as soon as the age is on file. */
  const saveTerms = async () => { if (asksTerms && agreed) await actions.acceptTerms(); };
  // Android's Back leaves the app, as on any first page (see agree.tsx): this
  // is the age check every new account is shown. From Settings it goes back
  // there; on the 13-or-older question it goes back to the birthday.
  useAndroidBack(() => {
    if (step === 'skip') { setStep('date'); setError(''); return true; }
    if (fromSettings) { goBack(); return true; }
    BackHandler.exitApp();
    return true;
  });
  // The browser's Back too: from the 13-or-older question to the birthday.
  useBrowserBack(() => { setStep('date'); setError(''); return true; }, step === 'skip');
  // An iPhone's swipe the same; from Settings the phone's own swipe closes the page.
  useStaysPut(!fromSettings);
  useEffect(() => { void isDeviceBlocked().then((b) => { if (b) setBlocked(true); }); }, []);
  // An account that opened on a phone after its under-13 answer, with no age
  // on file (a new Apple or Google sign-in takes no birthday first): one made
  // just now is removed, the same as an under-13 answer removes one, so
  // nothing of it is kept. Any other can sign out with the button below.
  const noAge = !!currentUser && !currentUser.ageGroup;
  useEffect(() => { if (blocked && currentUserId && noAge) void actions.removeNewAccountOnBlockedPhone(); }, [blocked, currentUserId, noAge, actions]);
  // The age is on file after all (the sign-up form's birthday was saved a
  // moment after this page opened): carry on into the app rather than ask again.
  useEffect(() => { if (currentUser?.ageGroup && !blocked && !fromSettings) leave(() => router.replace(next.current)); }, [currentUser?.ageGroup, blocked, fromSettings, leave]);
  const done = () => (fromSettings ? goBack() : leave(() => router.replace(next.current)));

  // The date as typed or as rolled, in one shape.
  const parts = look === 'a'
    ? (wheel.month !== null && wheel.day !== null && wheel.year !== null
      ? { month: String(wheel.month + 1), day: String(wheel.day), year: String(wheel.year) }
      : { month: '', day: '', year: '' })
    : date;
  const ready = !!parts.month && !!parts.day && parts.year.length === 4 && !!toBirthDate(parts.month, parts.day, parts.year);

  const submit = async () => {
    if (busy) return;
    const birthDate = toBirthDate(parts.month, parts.day, parts.year);
    if (!birthDate) { setError('Enter a real date, like 04 17 2008.'); return; }
    // A visitor with no account: under 13 is told what anyone under 13 is told, never asked to join; anyone else is.
    if (isGuest) { if (yearsOld(birthDate) < 13) setBlocked(true); else askToJoin(); return; }
    if (termsHold) return;
    setBusy(true);
    setError('');
    try {
      // Someone under 13 is turned away: nothing is agreed to on their behalf.
      if (yearsOld(birthDate) >= 13) await saveTerms();
      const result = await actions.confirmBirthDate(birthDate);
      if (result === 'under13') { setBlocked(true); return; }
      done();
    } catch {
      setError('Couldn’t save that. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const over13 = async () => {
    if (busy || termsHold || askToJoin()) return;
    setBusy(true);
    setError('');
    try {
      await saveTerms();
      await actions.skipBirthday();
      leave(() => router.replace(next.current));
    } catch {
      setError('Couldn’t save that. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const under13 = async () => {
    if (busy) return;
    // No account to remove: the visitor is told the same as anyone under 13, and is not asked to join.
    if (isGuest) { setBlocked(true); return; }
    setBusy(true);
    try { await actions.declareUnder13(); } finally { setBusy(false); setBlocked(true); }
  };

  if (blocked) {
    return (
      // A page that states one thing, placed and drawn as "Couldn’t load your account" is (PlainPage).
      <View style={[styles.root, { paddingTop: space.top, paddingBottom: space.bottom, paddingHorizontal: spacing.xl }]}>
        <PlainPage groupStyle={styles.blocked}>
          {/* Signed in, there was no way off this page: the account signs out here. */}
          <PlainNote size="xl" title="CourtSide isn’t available to you yet" body="You need to be a bit older to have an account. Nothing you entered has been kept."
            action={currentUserId
              ? { label: 'Log out', onPress: () => leave(() => { actions.signOut(); router.replace('/sign-in'); }) }
              : { label: 'Back to log in', onPress: () => router.replace('/sign-in') }} />
        </PlainPage>
        {curtain}
      </View>
    );
  }

  if (onCourt) {
    const skipping = step === 'skip';
    const terms = asksTerms ? <TermsCheck checked={agreed} onChange={setAgreed} onGuidelines={() => router.push('/guidelines')} /> : null;
    // Answered, with only the tick to go: the grey button says so, as it does on the email form.
    const wayOn = termsHold && (skipping ? answer === 'over' : ready) ? 'Agree to the terms to continue' : 'Continue';
    return (
      <StepSwipe onBack={skipping && !busy ? () => { setStep('date'); setError(''); setAnswer(null); } : undefined}>
        <AskPage
          count={setupCount}
          step={step}
          title={skipping ? 'Are you 13 or older?' : 'When’s your birthday?'}
          lead={skipping ? undefined : 'Optional. It keeps younger players safe.'}
          foot={(under) => (
            // Skip for now stays as plain to see as Continue, beside it (Apple, 5.1.1(v)).
            <SetupFooter
              edge={under}
              // Under 13 needs no tick: they are turned away, not signed up.
              primary={skipping
                ? { label: wayOn, loading: busy, disabled: !answer || (answer === 'over' && termsHold), onPress: () => { if (answer === 'over') void over13(); else if (answer === 'under') void under13(); } }
                : { label: wayOn, loading: busy, disabled: !ready || termsHold, onPress: () => { void submit(); } }}
              link={skipping
                ? { label: 'Add my birthday', disabled: busy, onPress: () => { setStep('date'); setError(''); setAnswer(null); } }
                : { label: 'Skip for now', disabled: busy, onPress: () => { setStep('skip'); setError(''); } }}
            >
              {tiny ? null : terms}
            </SetupFooter>
          )}
        >
          {skipping ? (
            <View style={styles.answers}>
              <AskPick<'over' | 'under' | ''> label="Are you 13 or older?" value={answer ?? ''} onChange={(next) => { if (next && !busy) { setAnswer(next); setError(''); } }}
                options={[{ value: 'over', label: 'I’m 13 or older' }, { value: 'under', label: 'I’m under 13' }]} />
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </View>
          ) : (
            <>
              {look === 'a'
                ? <DateWheel plain value={wheel} onChange={(next) => { setWheel(next); setError(''); }} rowHeight={tiny ? 28 : short ? 32 : 36} label="Birthday (optional)" />
                : <BirthdaySegments value={date} onChange={(next) => { setDate(next); setError(''); }} onSubmit={() => { if (ready) void submit(); }} />}
              <AgeLine {...parts} error={error} />
            </>
          )}
          {tiny && terms ? <View style={styles.termsOnPage}>{terms}</View> : null}
        </AskPage>
        {curtain}
      </StepSwipe>
    );
  }

  if (step === 'skip' && v2) {
    // The redraw (ONBOARDING_V2): the two answers as one inset list, exactly alike, a checkmark on the one picked.
    return (
      <View style={styles.root}>
        <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} />
        <ScrollView style={styles.fill} contentContainerStyle={[styles.scroll, styles.scrollV2, { paddingTop: setupCount ? space.header : space.top }]}>
          <Rise>
            <SetupProgress count={setupCount} />
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.titleV2, !!setupCount && styles.titleUnderBar]}>Are you 13 or older?</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.leadV2}>No birthday needed. Just pick one.</Text>
          </Rise>
          <Rise delay={70}>
            <AnswerList>
              <AnswerRow first title="I’m 13 or older" detail="13 or older today" selected={answer === 'over'} disabled={busy} onPress={() => { setAnswer('over'); setError(''); }} />
              <AnswerRow title="I’m under 13" detail="12 or younger today" selected={answer === 'under'} disabled={busy} onPress={() => { setAnswer('under'); setError(''); }} />
            </AnswerList>
            {error ? <Text style={[styles.error, styles.errorV2]}>{error}</Text> : null}
          </Rise>
          <Rise delay={140}>
            <NoBirthdayBlock rule={false} />
          </Rise>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: space.footer }]}>
          <FooterFade />
          <Button
            label="Continue"
            loading={busy}
            disabled={!answer}
            onPress={() => { if (answer === 'over') void over13(); else if (answer === 'under') void under13(); }}
            full
          />
          <Press reach={false} accessibilityRole="button" disabled={busy} onPress={() => { setStep('date'); setError(''); setAnswer(null); }} hitSlop={10} style={[styles.linkWrap, LINK_HIT]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkV2}>Add my birthday instead</Text>
          </Press>
        </View>
        <StatusShade wash={setupLook.wash} />
        {curtain}
      </View>
    );
  }

  if (step === 'skip') {
    // Two answers drawn exactly alike: the question does not lean towards either.
    return (
      <View style={styles.root}>
        <ScrollView style={styles.fill} contentContainerStyle={[styles.scroll, short && styles.scrollShort, { paddingTop: space.top }]}>
          <Rise style={styles.head}>
            <SetupProgress count={setupCount} />
            {short ? null : <BrandMark size={40} />}
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Are you 13 or older?</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>No birthday needed. Just pick one.</Text>
          </Rise>
          <Rise delay={70} style={styles.answers}>
            <View accessibilityRole="radiogroup" aria-label="Are you 13 or older?" style={styles.answers}>
              <AnswerCard badge="13+" title="I’m 13 or older" detail="13 or older today" selected={answer === 'over'} disabled={busy} onPress={() => { setAnswer('over'); setError(''); }} />
              <AnswerCard badge="<13" title="I’m under 13" detail="12 or younger today" selected={answer === 'under'} disabled={busy} onPress={() => { setAnswer('under'); setError(''); }} />
            </View>
          </Rise>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Rise delay={140}>
            <ProtectionsCard />
          </Rise>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: space.footer }]}>
          <FooterFade />
          <Button
            label="Continue"
            loading={busy}
            disabled={!answer}
            onPress={() => { if (answer === 'over') void over13(); else if (answer === 'under') void under13(); }}
            full
          />
          {/* The way back to the birthday stays in sight on the shortest phone, under Continue. */}
          <Press reach={false} accessibilityRole="button" disabled={busy} onPress={() => { setStep('date'); setError(''); setAnswer(null); }} hitSlop={10} style={[styles.linkWrap, LINK_HIT]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.link}>Add my birthday instead</Text>
          </Press>
        </View>
        <StatusShade />
        {curtain}
      </View>
    );
  }

  if (v2) {
    // The redraw (ONBOARDING_V2, Oct 29, owner: "When's your birthday screen is not aesthetic enough"):
    // the wheel on the page like the iPhone's own, one quiet line under it, and what 18 opens as
    // plain words under a hairline. No mark, no boxes, no icons.
    return (
      <KeyboardScrollContext.Provider value={Platform.OS === 'web' ? null : keyboard.reveal}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <Wash height={setupLook.wash.height} strength={setupLook.wash.strength} />
        <ScrollView ref={keyboard.scroller} onScroll={keyboard.onScroll} scrollEventThrottle={16} style={styles.fill} contentContainerStyle={[styles.scroll, styles.scrollV2, { paddingTop: setupCount ? space.header : space.top }]} keyboardShouldPersistTaps="handled">
          <Rise>
            <SetupProgress count={setupCount} />
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.titleV2, !!setupCount && styles.titleUnderBar]}>{fromSettings ? 'Add your birthday' : "When’s your birthday?"}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.leadV2}>Optional. It keeps younger players safe, and it’s never shown on your profile.</Text>
          </Rise>
          <Rise delay={70} style={styles.wheelV2}>
            {look === 'a'
              ? <DateWheel plain value={wheel} onChange={(next) => { setWheel(next); setError(''); }} rowHeight={short ? 36 : 44} label="Birthday (optional)" />
              : <BirthdaySegments value={date} onChange={(next) => { setDate(next); setError(''); }} onSubmit={() => { if (ready) void submit(); }} />}
            <AgeLine {...parts} error={error} />
          </Rise>
          <Rise delay={140}>
            <AdultBlock compact={short} />
          </Rise>
        </ScrollView>
        {/* Skip for now stays a full button, as plain to see as Continue (Apple, 5.1.1(v)): quiet grey, not a second green. */}
        <View style={[styles.footer, { paddingBottom: space.footer }]}>
          <FooterFade />
          <Button label={fromSettings ? 'Save' : 'Continue'} loading={busy} disabled={!ready} onPress={() => { void submit(); }} full />
          {fromSettings
            ? <QuietButton label="Not now" disabled={busy} onPress={() => goBack()} />
            : <QuietButton label="Skip for now" disabled={busy} onPress={() => { setStep('skip'); setError(''); }} />}
        </View>
        <StatusShade wash={setupLook.wash} />
        {curtain}
      </KeyboardAvoidingView>
      </KeyboardScrollContext.Provider>
    );
  }

  return (
    <KeyboardScrollContext.Provider value={Platform.OS === 'web' ? null : keyboard.reveal}>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <ScrollView ref={keyboard.scroller} onScroll={keyboard.onScroll} scrollEventThrottle={16} style={styles.fill} contentContainerStyle={[styles.scroll, short && styles.scrollShort, { paddingTop: space.top }]} keyboardShouldPersistTaps="handled">
        <Rise style={styles.head}>
          <SetupProgress count={setupCount} />
          {short ? null : <BrandMark size={40} />}
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{fromSettings ? 'Add your birthday' : "When’s your birthday?"}</Text>
          {/* Why we ask, honestly, and that it is up to them (Oct 17). */}
          {/* On a short phone the 18+ card drops its last line, so it is said here instead. */}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{short ? 'Optional. It helps us keep younger players safe. Everything works without it.' : 'Optional. It helps us keep younger players safe.'}</Text>
        </Rise>
        <Rise delay={70} style={styles.picker}>
          {look === 'a'
            ? <DateWheel value={wheel} onChange={(next) => { setWheel(next); setError(''); }} rowHeight={short ? 34 : 42} label="Birthday (optional)" />
            : <BirthdaySegments value={date} onChange={(next) => { setDate(next); setError(''); }} onSubmit={() => { if (ready) void submit(); }} />}
          <AgeReadout {...parts} error={error} hint={look === 'a' ? 'Roll each wheel to your birthday' : 'Month, day and year'} />
          <PrivacyLine />
        </Rise>
        <Rise delay={140}>
          <UnlockCard compact={short} />
        </Rise>
      </ScrollView>
      {/* Continue and Skip for now stay on screen, side by side in weight, whatever the page's length.
          The one setup page whose second way on is a full button, not a word: Apple asked that the
          birthday never look required (Oct 17), so Skip for now stays as plain to see as Continue. */}
      <View style={[styles.footer, { paddingBottom: space.footer }]}>
        <FooterFade />
        <Button label={fromSettings ? 'Save' : 'Continue'} loading={busy} disabled={!ready} onPress={() => { void submit(); }} full />
        {fromSettings
          ? <Button label="Not now" variant="secondary" disabled={busy} onPress={() => goBack()} full />
          : <Button label="Skip for now" variant="secondary" disabled={busy} onPress={() => { setStep('skip'); setError(''); }} full />}
      </View>
      {/* With the keyboard up the page can scroll; it stops at the status bar, not under the clock. */}
      <StatusShade />
      {curtain}
    </KeyboardAvoidingView>
    </KeyboardScrollContext.Provider>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  blocked: { width: '100%', maxWidth: PLAIN_MEASURE, alignSelf: 'center' },
  scroll: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.xl, maxWidth: 460, width: '100%', alignSelf: 'center' },
  scrollShort: { gap: spacing.lg },
  head: { gap: spacing.sm },
  title: { ...typography.display, color: colors.text, marginTop: spacing.xs },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 21 },
  picker: { gap: spacing.md },
  answers: { gap: spacing.md },
  // Near enough that its first line shows over the foot's edge: there is more to read on under it.
  termsOnPage: { marginTop: spacing.lg },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.sm, maxWidth: 460, width: '100%', alignSelf: 'center' },
  linkWrap: { alignSelf: 'center', paddingVertical: spacing.xs },
  link: { ...typography.smallStrong, color: colors.textMuted, textDecorationLine: 'underline' },
  error: { ...typography.small, color: colors.danger },
  // The redraw (ONBOARDING_V2).
  scrollV2: { gap: spacing.xl },
  titleV2: { ...setupLook.title },
  titleUnderBar: { marginTop: setupLook.titleGap },
  leadV2: { ...setupLook.lead, marginTop: spacing.sm },
  wheelV2: { marginTop: 4 },
  errorV2: { marginTop: spacing.md },
  linkV2: { ...typography.smallStrong, color: colors.textMuted },
});
