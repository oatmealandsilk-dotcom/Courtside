import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { webHitArea } from '@/lib/webHitArea';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import Reanimated, { Easing as REasing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Press } from '@/components/Press';
import { useRestKey } from '@/components/ui/restMotion';

import { goBack, useBrowserBack } from '@/lib/goBack';
import { useAndroidBack } from '@/lib/androidBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { Button, Collapse, Field, Screen } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { CourtSpinner } from '@/components/CourtSpinner';
import { ApplicationStatus } from '@/components/ApplicationStatus';
import { useApp } from '@/store/AppContext';
import type { CoachSpecialty, ID, User } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { looksEmpty } from '@/lib/looksEmpty';
import { colors, radius, spacing, typography } from '@/theme';
import { withWebReach } from '@/components/WebHitSlop';
import { keepsUnsent } from '@/features/navigation/writing';
import { asLink, isUstaLink, isUtrLink } from '@/features/players/ratingProof';

const SPECIALTIES: { value: CoachSpecialty; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'serve', label: 'Serve', icon: 'arrow-up-circle-outline' },
  { value: 'forehand', label: 'Forehand', icon: 'arrow-forward-circle-outline' },
  { value: 'backhand', label: 'Backhand', icon: 'arrow-back-circle-outline' },
  { value: 'volleys', label: 'Volleys', icon: 'hand-left-outline' },
  { value: 'footwork', label: 'Footwork', icon: 'footsteps-outline' },
  { value: 'strategy', label: 'Strategy', icon: 'grid-outline' },
  { value: 'mental', label: 'Mental', icon: 'bulb-outline' },
  { value: 'fitness', label: 'Fitness', icon: 'barbell-outline' },
  { value: 'juniors', label: 'Juniors', icon: 'people-outline' },
];

// A step whose boxes speak for themselves has no lead; the others say why the
// details are asked for, which the boxes alone cannot.
const STEPS: { title: string; lead?: string }[] = [
  { title: 'About you', lead: 'How we reach you about your application.' },
  { title: 'Your rating', lead: 'A link to your rating page, so we can check it in one click.' },
  { title: 'Your coaching' },
  { title: 'Proof', lead: 'A résumé and two people who can vouch for you. Both help.' },
  { title: 'How you coach', lead: 'The first thing players read on your listing.' },
  { title: 'Review', lead: 'Check it over, then send it in.' },
];

const ABOUT_MIN = 40;

// The link checks a high rating's proof uses too (features/players/ratingProof): a UTR profile lives on utrsports.net;
// an NTRP rating on usta.com.

interface Resume { uri: string; name: string; mimeType?: string }
/** An application still being filled in, the page it is on included. */
interface Draft {
  step: number; fullName: string; email: string; phone: string; utr: string; utrLink: string; ntrp: string; ntrpLink: string; years: string;
  certifications: string; specialties: CoachSpecialty[]; clients: string; resume: Resume | null; references: string; about: string;
}
/**
 * Kept while the app is open, so leaving the form (the iPhone's swipe back closes all six pages at once) costs
 * nothing: it opens again as it was. One at a time, for the account that typed it, and never written to the phone:
 * it holds a phone number and an email.
 */
let kept: { who: ID; draft: Draft } | null = null;
keepsUnsent(() => !!kept, (me) => { if (kept?.who === me) kept = null; });

/** Where your application stands when there is one, else the form. */
export default function CoachApply() {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, currentUserId, coachApplications, error } = useApp();
  // The newest one: a second try after a "no" stands in front of the first.
  const existing = coachApplications.filter((a) => a.userId === currentUserId)
    .reduce<(typeof coachApplications)[number] | undefined>((best, a) => (best && Date.parse(best.createdAt) >= Date.parse(a.createdAt) ? best : a), undefined);
  // 'app': opened from one of the app's own pages, not from an alert about the answer.
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [submitted, setSubmitted] = useState(false);
  const [reapplying, setReapplying] = useState(false);
  // Opened cold (the alert, a reload): the account comes first, so someone who applied never sees the empty form.
  // A form already open stays open.
  const loading = useStillLoading() && !error;
  const formFor = useRef<ID | null | undefined>(undefined);

  // Already applied (or just did): where it stands, instead of the form. A
  // turned-down applicant can start a fresh one.
  if ((submitted || existing) && !reapplying) {
    return <ApplicationStatus application={existing} me={currentUser} justSent={submitted} fromApp={from === 'app'} onApplyAgain={() => { setReapplying(true); setSubmitted(false); }} />;
  }
  if (loading && formFor.current !== currentUserId) {
    return <Screen title="Coach application" compactTitle onBack={() => goBack('/coaches')}><View style={styles.wait}><CourtSpinner size={28} /></View></Screen>;
  }
  formFor.current = currentUserId;
  return <ApplyForm key={currentUserId ?? 'guest'} who={currentUserId} me={currentUser} onSent={() => { setSubmitted(true); setReapplying(false); }} />;
}

/**
 * Applying to coach, one step at a time, the way the setup quiz works: a
 * progress line along the top, one short page per topic, Continue checks
 * the page before moving on and says exactly what is missing, and a review
 * page shows everything before it is sent. The rating step asks for a link
 * to the applicant's UTR or USTA page, so a reviewer can check it in a click.
 */
function ApplyForm({ who, me, onSent }: { who: ID | null; me?: User | null; onSent: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { actions } = useApp();
  // What this account had typed before leaving, if anything.
  const [start] = useState(() => (kept && kept.who === who ? kept.draft : null));

  const [step, setStep] = useState(start?.step ?? 0);
  // One page opened from the Review's Edit: Done goes straight back to the review, not through every page after it.
  const [fixing, setFixing] = useState(false);
  const [fullName, setFullName] = useState(start?.fullName ?? me?.name ?? '');
  const [email, setEmail] = useState(start?.email ?? '');
  const [phone, setPhone] = useState(start?.phone ?? '');
  const [utr, setUtr] = useState(start?.utr ?? '');
  const [utrLink, setUtrLink] = useState(start?.utrLink ?? '');
  const [ntrp, setNtrp] = useState(start?.ntrp ?? '');
  const [ntrpLink, setNtrpLink] = useState(start?.ntrpLink ?? '');
  const [whereOpen, setWhereOpen] = useState(false);
  const [years, setYears] = useState(start?.years ?? '');
  const [certifications, setCertifications] = useState(start?.certifications ?? '');
  const [specialties, setSpecialties] = useState<CoachSpecialty[]>(start?.specialties ?? []);
  const [clients, setClients] = useState(start?.clients ?? '');
  const [resume, setResume] = useState<Resume | null>(start?.resume ?? null);
  const [references, setReferences] = useState(start?.references ?? '');
  const [about, setAbout] = useState(start?.about ?? '');
  // A page's problems show only after Continue was tapped on it, never while someone is still typing.
  const [tried, setTried] = useState<Set<number>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const sent = useRef(false);
  useEffect(() => {
    if (!who || sent.current) return;
    const draft: Draft = { step, fullName, email, phone, utr, utrLink, ntrp, ntrpLink, years, certifications, specialties, clients, resume, references, about };
    // Opened and left untouched, there is nothing to keep (and someone else's stays theirs).
    const typed = step > 0 || fullName !== (me?.name ?? '') || !!(email || phone || utr || utrLink || ntrp || ntrpLink || years || certifications || specialties.length || clients || resume || references || about);
    if (typed) kept = { who, draft };
    else if (kept?.who === who) kept = null;
  }, [who, me?.name, step, fullName, email, phone, utr, utrLink, ntrp, ntrpLink, years, certifications, specialties, clients, resume, references, about]);

  const scrollRef = useRef<ScrollView>(null);
  const progress = useRef(new Animated.Value((step + 1) / STEPS.length)).current;
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: (step + 1) / STEPS.length, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step, progress, fade]);

  // "8", "8 years" and "about 8" all mean 8.
  const yearsNumber = Number((years.match(/\d+/) ?? ['0'])[0]);

  /** What is wrong on each page, field by field; an empty object means the page is complete. */
  const problems = (page: number): Record<string, string> => {
    const p: Record<string, string> = {};
    if (page === 0) {
      if (looksEmpty(fullName) || fullName.trim().length < 3) p.fullName = 'Your full name, as on your ID.';
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) p.email = 'An email we can reach you at.';
      if (phone.replace(/\D/g, '').length < 7) p.phone = 'A phone number, in case we need to call.';
    }
    if (page === 1) {
      if (utrLink.trim() && !isUtrLink(utrLink)) p.utrLink = 'That does not look like a UTR profile link. It starts with app.utrsports.net/profiles/…';
      if (ntrpLink.trim() && !isUstaLink(ntrpLink)) p.ntrpLink = 'That does not look like a USTA link. It should be a page on usta.com.';
      if (!utrLink.trim() && !ntrpLink.trim()) p.rating = 'Add a link to your UTR profile or your USTA rating page, at least one.';
    }
    if (page === 2) {
      // Past 70 it is a year ("since 2010"), and more than a coach's page takes.
      if (yearsNumber <= 0 || yearsNumber > 70) p.years = 'How many years you have coached, as a number.';
      if (certifications.trim().length < 2) p.certifications = 'Your certifications, or “none yet”.';
      if (!specialties.length) p.specialties = 'Pick at least one thing you coach.';
    }
    if (page === 4) {
      if (about.trim().length < ABOUT_MIN) p.about = `A little more, please: ${ABOUT_MIN - about.trim().length} more characters.`;
    }
    return p;
  };
  const shown = (page: number) => (tried.has(page) ? problems(page) : {});
  const now = shown(step);

  const next = () => {
    const p = problems(step);
    if (Object.keys(p).length) {
      setTried((t) => new Set(t).add(step));
      haptics.untap();
      return;
    }
    haptics.tap();
    setFixing(false);
    setStep((s) => (fixing ? STEPS.length - 1 : Math.min(STEPS.length - 1, s + 1)));
  };
  const back = () => {
    if (fixing) { setFixing(false); setStep(STEPS.length - 1); return; }
    if (step === 0) goBack(); else setStep((s) => s - 1);
  };
  // Android's Back, and the browser's, steps back through the application rather than leaving it.
  const stepBack = () => { if (step === 0 && !fixing) return false; back(); return true; };
  useAndroidBack(stepBack);
  useBrowserBack(stepBack);

  const submit = async () => {
    if (busy) return;
    // Every page is checked again; the first one with a problem opens.
    const firstBad = [0, 1, 2, 4].find((page) => Object.keys(problems(page)).length > 0);
    if (firstBad !== undefined) {
      setTried((t) => new Set(t).add(firstBad));
      setFixing(true);
      setStep(firstBad);
      return;
    }
    setBusy(true);
    setSendError('');
    try {
      await actions.submitCoachApplication({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        utr: utr.trim() || undefined,
        ntrp: ntrp.trim() || undefined,
        utrLink: utrLink.trim() ? asLink(utrLink) : undefined,
        ntrpLink: ntrpLink.trim() ? asLink(ntrpLink) : undefined,
        yearsCoaching: yearsNumber,
        certifications: certifications.trim(),
        resumeLabel: resume?.name,
        currentClients: clients.trim(),
        specialties,
        references: references.trim(),
        about: about.trim(),
      }, resume ?? undefined);
      sent.current = true;
      if (kept?.who === who) kept = null;
      onSent();
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Couldn’t send your application. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const pickResume = async () => {
    if (resume) { setResume(null); return; }
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], copyToCacheDirectory: true });
    const file = !picked.canceled ? picked.assets[0] : undefined;
    if (file) setResume({ uri: file.uri, name: file.name, mimeType: file.mimeType ?? undefined });
  };

  const last = step === STEPS.length - 1;
  // Each red line opens under its box and folds away once it is put right, the boxes gliding (they jumped down in one frame).
  const error = (key: string, gap = 0) => <Fold open={!!now[key]} gap={gap}><Text accessibilityLiveRegion="polite" style={styles.fieldError}>{now[key]}</Text></Fold>;

  return (
    <KeyboardAvoidingView style={[styles.root, { paddingTop: insets.top + spacing.sm }]} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <View style={styles.head}>
        <View style={styles.topRow}>
          {/* hitSlop on a phone, the same room on the website (which ignores hitSlop), drawn where it was. */}
          <Press reach={false} accessibilityRole="button" accessibilityLabel={step === 0 && !fixing ? 'Close' : 'Back'} onPress={back} hitSlop={10} style={webHitArea(10)}>
            <Ionicons name={step === 0 && !fixing ? 'close' : 'chevron-back'} size={24} color={colors.text} />
          </Press>
          <Text style={styles.kicker}>Apply to coach</Text>
          <Text style={styles.count}>{step + 1} / {STEPS.length}</Text>
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { transform: [{ scaleX: progress }] }]} />
        </View>
        <Text style={styles.title}>{STEPS[step].title}</Text>
        {STEPS[step].lead ? <Text style={styles.lead}>{STEPS[step].lead}</Text> : null}
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View style={{ gap: spacing.lg, opacity: fade }}>
          {step === 0 ? (
            <>
              <View>
                <Field label="Full legal name" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
                {error('fullName')}
              </View>
              <View>
                <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
                {error('email')}
              </View>
              <View>
                <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                {error('phone')}
              </View>
              <View style={styles.note}>
                <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} />
                <Text style={styles.noteText}>Only the CourtSide team sees these. They never show on your listing.</Text>
              </View>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <View style={styles.ratingCard}>
                <View style={styles.ratingHead}>
                  <View style={styles.ratingBadge}><Text style={styles.ratingBadgeText}>UTR</Text></View>
                  <Text style={styles.ratingTitle}>Universal Tennis Rating</Text>
                </View>
                <Field label="Your UTR profile link" value={utrLink} onChangeText={setUtrLink} autoCapitalize="none" keyboardType="url" />
                {error('utrLink', spacing.md)}
                <Field label="Your UTR (optional)" value={utr} onChangeText={setUtr} keyboardType="decimal-pad" />
                {isUtrLink(utrLink) ? <LinkCheck url={asLink(utrLink)} styles={styles} /> : null}
              </View>
              <View style={styles.ratingCard}>
                <View style={styles.ratingHead}>
                  <View style={styles.ratingBadge}><Text style={styles.ratingBadgeText}>NTRP</Text></View>
                  <Text style={styles.ratingTitle}>USTA NTRP rating</Text>
                </View>
                <Field label="Your USTA rating page link" value={ntrpLink} onChangeText={setNtrpLink} autoCapitalize="none" keyboardType="url" />
                {error('ntrpLink', spacing.md)}
                <Field label="Your NTRP (optional)" value={ntrp} onChangeText={setNtrp} keyboardType="decimal-pad" />
                {isUstaLink(ntrpLink) ? <LinkCheck url={asLink(ntrpLink)} styles={styles} /> : null}
              </View>
              {error('rating', spacing.lg)}
              {/* The answer folds open with a smooth height change and the arrow turns (Oct 22 sweep). */}
              <View>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: whereOpen }} onPress={() => setWhereOpen((o) => !o)} style={({ pressed }) => [styles.where, pressed && { opacity: 0.6 }]}>
                  <TurningArrow open={whereOpen} />
                  <Text style={styles.whereText}>Where do I find my link?</Text>
                </Pressable>
                <Collapse open={whereOpen}>
                  <View style={{ paddingTop: spacing.lg }}>
                    <View style={styles.note}>
                      <Text style={styles.noteText}>
                        UTR: open app.utrsports.net, go to your own profile, and copy the address from the top of the page. It ends in a number, like /profiles/1234567.{'\n\n'}
                        NTRP: log in on usta.com, open the page that shows your NTRP rating, and copy its address.
                      </Text>
                    </View>
                  </View>
                </Collapse>
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <View>
                <Field label="Years coaching" value={years} onChangeText={setYears} keyboardType="number-pad" />
                {error('years')}
              </View>
              <View>
                <Field label="Certifications" value={certifications} onChangeText={setCertifications} multiline minHeight={80} />
                {error('certifications')}
              </View>
              <View style={styles.group}>
                <Text style={styles.label}>What you coach</Text>
                <View style={styles.tiles}>
                  {SPECIALTIES.map(({ value, label, icon }) => {
                    const on = specialties.includes(value);
                    return (
                      <Press
                        key={value}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={label}
                        onPress={() => { haptics.tap(); setSpecialties((prev) => (prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value])); }}
                        style={[styles.tile, on && styles.tileOn]}
                      >
                        <Ionicons name={icon} size={22} color={on ? colors.brandInk : colors.brand} />
                        <Text style={[styles.tileText, on && { color: colors.brandInk }]}>{label}</Text>
                      </Press>
                    );
                  })}
                </View>
                {error('specialties', spacing.sm)}
              </View>
              <Field label="Current clients (optional)" value={clients} onChangeText={setClients} multiline minHeight={70} />
            </>
          ) : null}

          {step === 3 ? (
            <>
              <View style={styles.group}>
                <Text style={styles.label}>Résumé or CV</Text>
                <Press accessibilityRole="button" accessibilityLabel={resume ? 'Remove résumé' : 'Attach résumé'} onPress={() => { void pickResume(); }} style={[styles.upload, resume && styles.uploadOn]}>
                  <Ionicons name={resume ? 'document-text' : 'cloud-upload-outline'} size={24} color={resume ? colors.brand : colors.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.uploadTitle} numberOfLines={1}>{resume?.name ?? 'Attach your résumé'}</Text>
                    <Text style={styles.uploadNote}>{resume ? 'Tap to remove' : 'PDF or Word, up to 10 MB. Kept private.'}</Text>
                  </View>
                  {resume ? <Ionicons name="close-circle" size={20} color={colors.textMuted} /> : null}
                </Press>
              </View>
              <Field label="References" value={references} onChangeText={setReferences} multiline minHeight={100} />
            </>
          ) : null}

          {step === 4 ? (
            <View>
              <Field label="How you coach" value={about} onChangeText={setAbout} multiline minHeight={180} />
              <Text style={[styles.counter, about.trim().length >= ABOUT_MIN && { color: colors.success }]}>
                {about.trim().length >= ABOUT_MIN ? '✓ ' : ''}{about.trim().length} characters{about.trim().length < ABOUT_MIN ? ` · ${ABOUT_MIN} minimum` : ''}
              </Text>
              {error('about')}
            </View>
          ) : null}

          {step === 5 ? (
            <>
              {[
                { page: 0, title: 'About you', rows: [['Name', fullName], ['Email', email], ['Phone', phone]] },
                { page: 1, title: 'Your rating', rows: [['UTR', [utr, utrLink && asLink(utrLink)].filter(Boolean).join(' · ') || '—'], ['NTRP', [ntrp, ntrpLink && asLink(ntrpLink)].filter(Boolean).join(' · ') || '—']] },
                { page: 2, title: 'Your coaching', rows: [['Years', String(yearsNumber)], ['Certifications', certifications], ['Coaches', specialties.map((s) => SPECIALTIES.find((x) => x.value === s)?.label ?? s).join(', ')], ['Clients', clients || '—']] },
                { page: 3, title: 'Proof', rows: [['Résumé', resume?.name ?? '—'], ['References', references || '—']] },
                { page: 4, title: 'How you coach', rows: [['', about]] },
              ].map((section) => (
                <View key={section.title} style={styles.reviewCard}>
                  <View style={styles.reviewHead}>
                    <Text style={styles.reviewTitle}>{section.title}</Text>
                    <Press reach={false} accessibilityRole="button" accessibilityLabel={`Edit ${section.title}`} onPress={() => { setFixing(true); setStep(section.page); }} hitSlop={8}>
                      {withWebReach(<Text style={styles.reviewEdit}>Edit</Text>, 8)}
                    </Press>
                  </View>
                  {section.rows.map(([k, v]) => (
                    <View key={k || 'text'} style={styles.reviewRow}>
                      {k ? <Text style={styles.reviewKey}>{k}</Text> : null}
                      <Text style={styles.reviewValue} numberOfLines={k ? 3 : 6}>{v}</Text>
                    </View>
                  ))}
                </View>
              ))}
              <Text style={styles.agree}>
                By applying you agree to identity verification and the Terms of Use. Coaching on CourtSide is free.
              </Text>
              <Fold open={!!sendError} gap={spacing.lg}><Text accessibilityLiveRegion="polite" style={styles.fieldError}>{sendError}</Text></Fold>
            </>
          ) : null}
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        {step > 0 && !fixing ? <Button label="Back" variant="ghost" onPress={back} /> : <View />}
        <Button label={last ? (busy ? 'Sending…' : 'Submit application') : fixing ? 'Done' : 'Continue'} loading={busy} onPress={() => { if (last) void submit(); else next(); }} />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Once a rating link looks right, a way to open it and make sure it is the right page. */
function LinkCheck({ url, styles }: { url: string; styles: ReturnType<typeof useThemedStyles<typeof styleDefinitions>> }) {
  return (
    <Press accessibilityRole="link" onPress={() => { void Linking.openURL(url); }} style={styles.linkCheck}>
      <Ionicons name="open-outline" size={15} color={colors.brand} />
      <Text style={styles.linkCheckText}>Open it to check it is your page</Text>
    </Press>
  );
}

/** The fold's arrow: turns a quarter from pointing on to pointing down, rather than swapping. */
function TurningArrow({ open }: { open: boolean }) {
  const turn = useSharedValue(open ? 1 : 0);
  // Built afresh each time it lands (on a phone), so its first frame is the way it points now and a
  // settled turn an iPhone drops unsynced can never point it back on a later re-render.
  const [restKey, landed] = useRestKey();
  useEffect(() => { turn.value = withTiming(open ? 1 : 0, { duration: 220, easing: REasing.bezier(0.22, 0.61, 0.36, 1) }, (done) => { 'worklet'; if (done) runOnJS(landed)(); }); }, [open, turn, landed]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 90}deg` }] }));
  return <Reanimated.View key={restKey} style={style}><Ionicons name="chevron-forward" size={16} color={colors.brand} /></Reanimated.View>;
}

const styleDefinitions = StyleSheet.create({
  wait: { paddingVertical: 60, alignItems: 'center' },
  root: { flex: 1, backgroundColor: colors.bg },
  head: { paddingHorizontal: spacing.xl, gap: spacing.xs, paddingBottom: spacing.md, maxWidth: 560, width: '100%', alignSelf: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  kicker: { ...typography.smallStrong, color: colors.textMuted },
  count: { ...typography.small, color: colors.textFaint, fontVariant: ['tabular-nums'], minWidth: 24, textAlign: 'right' },
  track: { height: 3, borderRadius: 2, backgroundColor: colors.surfaceAlt, marginBottom: spacing.md, overflow: 'hidden' },
  // Scaled on the native driver (not its width on the JS thread), so it never hitches with the page fade.
  fill: { height: '100%', width: '100%', transformOrigin: 'left', backgroundColor: colors.brand },
  title: { ...typography.display, color: colors.text },
  lead: { ...typography.small, color: colors.textMuted },
  body: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  group: { gap: spacing.sm },
  label: { ...typography.smallStrong, color: colors.textMuted },
  fieldError: { ...typography.small, color: colors.danger, marginTop: 6 },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  noteText: { ...typography.small, color: colors.textMuted, flex: 1, lineHeight: 19 },
  ratingCard: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  ratingHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ratingBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: colors.brand },
  ratingBadgeText: { ...typography.caption, color: colors.brandInk, letterSpacing: 0.6 },
  ratingTitle: { ...typography.bodyStrong, color: colors.text },
  where: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  whereText: { ...typography.smallStrong, color: colors.brand },
  linkCheck: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  linkCheckText: { ...typography.smallStrong, color: colors.brand },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: '31.5%', alignItems: 'center', gap: 6, paddingVertical: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tileOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  tileText: { ...typography.smallStrong, color: colors.text },
  upload: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.surface },
  uploadOn: { borderStyle: 'solid', borderColor: colors.brand, backgroundColor: colors.brandDim },
  uploadTitle: { ...typography.bodyStrong, color: colors.text },
  uploadNote: { ...typography.small, color: colors.textMuted },
  counter: { ...typography.small, color: colors.textFaint, marginTop: 6, textAlign: 'right' },
  reviewCard: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reviewTitle: { ...typography.bodyStrong, color: colors.text },
  reviewEdit: { ...typography.smallStrong, color: colors.brand },
  reviewRow: { flexDirection: 'row', gap: spacing.md },
  reviewKey: { ...typography.small, lineHeight: 19, color: colors.textFaint, width: 92, flexShrink: 0 },
  // minWidth 0: a long link breaks onto a second line in its own column, rather than pushing the column out of line.
  reviewValue: { ...typography.small, color: colors.text, flex: 1, minWidth: 0, lineHeight: 19 },
  agree: { ...typography.small, color: colors.textFaint, lineHeight: 18 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, maxWidth: 560, width: '100%', alignSelf: 'center' },
  done: { gap: spacing.lg, paddingTop: spacing.xl, alignItems: 'center' },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { ...typography.title, color: colors.text, textAlign: 'center' },
  doneBody: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  stepsCard: { alignSelf: 'stretch', gap: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  stepDotOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  stepNum: { ...typography.caption, color: colors.textMuted },
  stepLabel: { ...typography.body, color: colors.text, flex: 1 },
});
