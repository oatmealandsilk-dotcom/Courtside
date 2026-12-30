import { PRESS_DIM } from '@/theme/press';
import { Press } from '@/components/Press';
import { InkButton, PlainPage } from '@/components/plain/Plain';
import { PaneFade, PickBox, PickMark } from '@/components/PickEase';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type ScrollView } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useNavigation, usePreventRemove } from 'expo-router/react-navigation';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useStillLoading } from '@/lib/useStillLoading';

import { Button, Chip, EmptyState, Field, GlideHeight, Screen, Toggle, SegmentedControl } from '@/components/ui';
import { CourtSpinner } from '@/components/CourtSpinner';
import { BookingsPanel } from './coach-bookings';
import { LessonsPanel } from '@/features/lessons/LessonsPanel';
import { QuestionsPanel } from './coach-inbox';
import type { CoachService, CoachSpecialty, ID } from '@/data/types';
import { confirm, useScopedConfirm } from '@/lib/confirm';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { goBack } from '@/lib/goBack';
import { money } from '@/lib/format';
import * as haptics from '@/lib/haptics';
import { applyWords } from '@/features/coaching/coachesFirst/model';
import { KIND_LABEL, PAID_KINDS, SPECIALTY_LABEL, turnaround, usePaidBooking, usePayments } from '@/features/coaching/bookings';
import { openBookingCount, studioSetup, waitingQuestionCount } from '@/features/coaching/studioSummary';
import { useNewQuestions } from '@/features/coaching/useNewQuestions';
import { useStudioReach } from '@/features/coaching/useStudio';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography, buttonShape } from '@/theme';
import { keepsUnsent } from '@/features/navigation/writing';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { withWebReach } from '@/components/WebHitSlop';

// New services are live lessons only: the one kind Apple lets the app take card payments for (see PAID_KINDS).
// A service of another kind made before Oct 5 can still be opened and edited as it is.
const KINDS = PAID_KINDS;
const SPECIALTIES = Object.keys(SPECIALTY_LABEL) as CoachSpecialty[];
const TURNAROUNDS = [24, 48, 72, 168];
/** Each kind of service's small picture, on its card. */
const KIND_ICON: Record<CoachService['kind'], keyof typeof Ionicons.glyphMap> = {
  'video-review': 'videocam-outline',
  'written-qa': 'create-outline',
  'live-session': 'calendar-outline',
  plan: 'reader-outline',
};
type Draft = { id: string; kind: CoachService['kind']; title: string; description: string; price: string; turnaroundHours: number; active: boolean };
const blank = (): Draft => ({ id: `new-${Date.now()}`, kind: 'live-session', title: '', description: '', price: '', turnaroundHours: 48, active: true });
/** Where the checklist's steps jump to. */
type Section = 'page' | 'services' | 'payouts';
/** The page's Save button: nothing to save, edits waiting, saving, just saved. */
type SaveState = 'clean' | 'dirty' | 'saving' | 'done';

/**
 * Edits not saved yet, kept while the app is open when the studio goes without asking (a tab tapped on the bar, a
 * browser's own Back): they are there when it opens again. This coach's only.
 */
interface Unsaved { headline: string; credentials: string; specialties: CoachSpecialty[]; years: string; reply: number; draft: Draft | null; draftFrom: string }
let unsaved: (Unsaved & { who: ID }) | null = null;
keepsUnsent(() => !!unsaved, (me) => { if (unsaved?.who === me) unsaved = null; });
/** The ways back that can be asked about: the arrow and Android's Back, and the iPhone's swipe. */
const BACK_ACTIONS = ['GO_BACK', 'POP'];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Credentials as saved: one per line, blank lines dropped, eight at most. */
const credentialList = (text: string) => text.split('\n').map((c) => c.trim()).filter(Boolean).slice(0, 8);
/** Whole years, from what is in the box: "3.5" is 3, never 35. */
const yearsTyped = (text: string) => Number(text.split(/[.,]/)[0]) || 0;
const yearsNumber = (text: string) => Math.max(0, Math.min(70, yearsTyped(text)));

/**
 * A coach's own studio: their lessons, players' questions, and their page. The page starts with the few steps to being
 * booked (the page, the lesson hours, listed), each a tap away; then its words. The services with their prices, and
 * payouts through Stripe, stand under it only once paid booking is open to this coach (usePaidBooking): until then no
 * player sees either. The Save button says whether there is anything to save, shows the save happening, and lands on a tick.
 */
export default function CoachStudio() {
  const styles = useThemedStyles(styleDefinitions);
  const { stripe: cameBack } = useLocalSearchParams<{ stripe?: string }>();
  const { coaches, coachingRequests, coachQuestions, coachApplications, currentUserId, currentUser, actions, error: loadError } = useApp();
  // Opened cold (back from Stripe, a link): wait for the account before pitching the application.
  const loading = useStillLoading() && !loadError;
  const payments = usePayments();
  const paidBooking = usePaidBooking();
  const coach = coaches.find((c) => c.userId === currentUserId);
  const reach = useStudioReach(coach);
  useNewQuestions(!!coach);

  // The form starts from the saved page, so it opens with nothing to save (unless edits were kept, see Unsaved).
  const [back] = useState(() => (coach && unsaved?.who === currentUserId ? unsaved : null));
  useEffect(() => { if (back && unsaved === back) unsaved = null; }, [back]);
  const [headline, setHeadline] = useState(() => back?.headline ?? coach?.headline ?? '');
  const [credentials, setCredentials] = useState(() => back?.credentials ?? coach?.credentials.join('\n') ?? '');
  const [specialties, setSpecialties] = useState<CoachSpecialty[]>(() => back?.specialties ?? coach?.specialties ?? []);
  const [years, setYears] = useState(() => back?.years ?? (coach?.yearsCoaching ? String(coach.yearsCoaching) : ''));
  const [reply, setReply] = useState(() => back?.reply ?? coach?.responseTimeHours ?? 48);
  const filled = useRef(!!coach);
  useEffect(() => {
    if (!coach || filled.current) return;
    filled.current = true;
    setHeadline(coach.headline);
    setCredentials(coach.credentials.join('\n'));
    setSpecialties(coach.specialties);
    setYears(coach.yearsCoaching ? String(coach.yearsCoaching) : '');
    setReply(coach.responseTimeHours);
  }, [coach]);
  // The page as the boxes last had it. A newer one coming in (this phone opened on its saved copy, or it was changed on
  // another device) fills each box still holding the old words, so Save never puts those back; anything typed stays.
  // Not while a save of these boxes is out: should it fail, what was typed is still there.
  const boxesFrom = useRef(coach);
  const savingBoxes = useRef(false);
  useEffect(() => {
    if (!coach || savingBoxes.current) return;
    const was = boxesFrom.current;
    boxesFrom.current = coach;
    if (!was || was === coach) return;
    // Only what is new in it: a box is never written over with the words it has, less the space or line just typed.
    if (coach.headline !== was.headline && headline.trim() === was.headline.trim()) setHeadline(coach.headline);
    if (coach.credentials.join('\n') !== was.credentials.join('\n') && credentialList(credentials).join('\n') === credentialList(was.credentials.join('\n')).join('\n')) setCredentials(coach.credentials.join('\n'));
    if ([...specialties].sort().join() === [...was.specialties].sort().join()) setSpecialties(coach.specialties);
    if (coach.yearsCoaching !== was.yearsCoaching && yearsNumber(years) === yearsNumber(String(was.yearsCoaching))) setYears(coach.yearsCoaching ? String(coach.yearsCoaching) : '');
    if (reply === was.responseTimeHours) setReply(coach.responseTimeHours);
  }, [coach]); // eslint-disable-line react-hooks/exhaustive-deps

  // One place for a coach: what is waiting (paid bookings, free questions) and their page.
  const [tab, setTab] = useState<'lessons' | 'bookings' | 'questions' | 'page' | null>(back ? 'page' : null);
  // The tab it opens on is picked once, so handling the last waiting item does not switch tabs underneath.
  const firstTab = useRef<'lessons' | 'bookings' | 'questions' | 'page' | null>(null);
  const [draft, setDraft] = useState<Draft | null>(back?.draft ?? null);
  // The service as the editor opened on it: the same still, there is nothing in it to lose.
  const draftFrom = useRef(back?.draftFrom ?? '');
  const openDraft = (next: Draft) => { draftFrom.current = JSON.stringify(next); setDraft(next); };
  const [busy, setBusy] = useState<string | null>(null);
  // What went wrong, said under the part it went wrong in.
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  // The page's save: under way, or just done (the tick shows for a moment, then settles).
  const [pageSave, setPageSave] = useState<'idle' | 'saving' | 'done'>('idle');
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current); }, []);

  // The checklist's steps scroll to their section: where each one starts on the page.
  const scrollRef = useRef<ScrollView | null>(null);
  const rootY = useRef(0);
  const sectionY = useRef<Record<Section, number>>({ page: 0, services: 0, payouts: 0 });
  const mark = (section: Section) => (e: LayoutChangeEvent) => { sectionY.current[section] = e.nativeEvent.layout.y; };
  const jump = (section: Section) => scrollRef.current?.scrollTo({ y: Math.max(0, rootY.current + sectionY.current[section] - spacing.md), animated: true });

  // Back from Stripe's payout setup: ask Stripe how it went.
  const checked = useRef(false);
  useEffect(() => {
    if (!coach || checked.current || !cameBack) return;
    checked.current = true;
    setBusy('payouts');
    void actions.checkPayouts().catch(() => false).finally(() => setBusy(null));
  }, [coach, cameBack, actions]);

  // Stripe often finishes its checks a few minutes after the coach comes
  // back, and the iPhone never brings ?stripe= back here. So while payouts
  // are started but not on yet, ask Stripe again each time the studio comes
  // into view.
  const focusChecked = useRef(false);
  const waitingOnStripe = !!coach?.payoutsStarted && !coach.payoutsReady && payments.on === true;
  useFocusEffect(useCallback(() => {
    if (waitingOnStripe && !cameBack && !focusChecked.current) {
      focusChecked.current = true;
      void actions.checkPayouts().catch(() => false);
    }
    return () => { focusChecked.current = false; };
  }, [waitingOnStripe, cameBack, actions]));

  // What Save would send, and whether it differs from the page as saved.
  const pagePatch = {
    headline: headline.trim(),
    credentials: credentialList(credentials),
    specialties,
    yearsCoaching: yearsNumber(years),
    responseTimeHours: reply,
  };
  const dirty = !!coach && filled.current && (
    pagePatch.headline !== coach.headline.trim()
    // The saved list read the same way the form is, so stray blank lines in it never count as a change.
    || pagePatch.credentials.join('\n') !== credentialList(coach.credentials.join('\n')).join('\n')
    || [...specialties].sort().join() !== [...coach.specialties].sort().join()
    || pagePatch.yearsCoaching !== yearsNumber(String(coach.yearsCoaching))
    || reply !== coach.responseTimeHours
  );
  // Leaving with any of that unsaved asks first, as a group's page does. A tab tapped on the bar is let through (the
  // bar has moved on already), and a browser's own Back cannot be stopped: then the edits are kept (see Unsaved).
  const draftTouched = !!draft && JSON.stringify(draft) !== draftFrom.current;
  const leaving = useRef<Unsaved & { who: ID } | null>(null);
  leaving.current = currentUserId && (dirty || draftTouched) ? { who: currentUserId, headline, credentials, specialties, years, reply, draft: draftTouched ? draft : null, draftFrom: draftFrom.current } : null;
  const discarded = useRef(false);
  useEffect(() => () => { if (leaving.current && !discarded.current) unsaved = leaving.current; }, []);
  const ask = useScopedConfirm();
  const navigation = useNavigation();
  usePreventRemove(dirty || draftTouched, ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    if (!BACK_ACTIONS.includes(data.action.type)) { setTimeout(leave, 0); return; }
    ask({
      title: 'Discard your changes?',
      message: dirty ? 'Your changes to your page won’t be saved.' : 'Your service won’t be saved.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      destructive: true,
      onConfirm: () => { discarded.current = true; leave(); },
    });
  });

  // Pulling down brings new questions and bookings; what is being typed on the page is left alone.
  const refresh = isDesktopBrowser() ? undefined : actions.refresh;

  if (!coach) {
    // Already applied: never "Apply to coach" again while someone is reading the application.
    const applied = ['Received', 'In review'].includes(applyWords(coachApplications, currentUserId).link);
    return (
      // The same scroller as the studio below: this page can draw first, before the coach has loaded, and the scroller is kept.
      <Screen title="Coach studio" compactTitle onBack={() => goBack('/coaches')} scrollRef={scrollRef} onRefresh={refresh} fill={noBoxes(45) && !loading}>
        {loading ? <View style={styles.wait}><CourtSpinner size={28} /></View> : noBoxes(45) ? (
          // No boxes (owner, Nov 28: "optimize 45 again"): one statement, centred at the page's optical
          // middle (PlainPage), the way on under the words in ink, not a slab at the foot of a half-empty page.
          <PlainPage center>
            {applied
              ? <EmptyState spot={45} page icon="ribbon-outline" title="We have your application" body="Every coach on CourtSide is checked by hand. Once you are approved your studio opens here." action={{ label: 'See your application', onPress: () => router.push('/coach-apply?from=app') }} />
              : <EmptyState spot={45} page icon="ribbon-outline" title="For approved coaches" body="Coaches on CourtSide are checked by hand. Apply, and once you are approved your studio opens here." action={!currentUser?.isCoach ? { label: 'Apply to coach', onPress: () => router.push('/coach-apply?from=app') } : undefined} />}
          </PlainPage>
        ) : (
          <>
            <EmptyState spot={45} icon="ribbon-outline" title="For approved coaches" body="Coaches on CourtSide are checked by hand. Apply, and once you are approved your studio opens here." />
            {!currentUser?.isCoach ? <Button label="Apply to coach" onPress={() => router.push('/coach-apply?from=app')} full /> : null}
          </>
        )}
      </Screen>
    );
  }

  const setup = studioSetup(coach, reach);
  const { offered } = setup;
  const steps: { done: boolean; title: string; body: string; go: () => void }[] = [
    { done: setup.page, title: 'Your page', body: 'A headline and what you coach.', go: () => jump('page') },
    ...(reach.hours === 'off' ? [] : [{ done: setup.lessons, title: 'Lesson hours', body: reach.hours ? `${reach.hours.place.name}. Tap to change.` : 'Where, when and how much.', go: () => router.push('/lesson-hours') }]),
    ...(paidBooking ? [
      { done: setup.services, title: 'Services', body: offered.length ? `${offered.length} on offer.` : 'At least one thing players can book.', go: () => jump('services') },
      {
        done: setup.payouts,
        title: 'Payouts',
        body: coach.payoutsReady ? 'Stripe pays you out.' : payments.on === false ? 'Opens once payments are on.' : 'Connect a bank account through Stripe.',
        go: () => jump('payouts'),
      },
    ] : []),
  ];
  // Payouts are needed to take bookings, not to be listed: a coach can appear with “booking opens soon” first.
  // While lessons are free to ask for and nobody can book, no player sees a service: the page is enough.
  const canList = setup.page && (setup.services || !paidBooking);
  const { doneCount, total } = setup;
  const listedWords = !coach.listed ? (canList ? 'Turn on so players can find you.' : paidBooking ? 'Opens once your page and a service are done.' : 'Opens once your page is done.')
    : setup.lessons ? 'Players can find you and book a lesson.'
    : paidBooking ? (coach.payoutsReady ? 'Players can find and book you.' : 'Players can find you. Booking opens once payouts are set up.')
    : reach.hours === null ? 'Players can find you. Set your hours so they can book.' : 'Players can find you.';

  const run = async (key: string, work: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try { await work(); } catch (e) { setError({ key, message: e instanceof Error ? e.message : 'That did not save. Try again.' }); } finally { setBusy(null); }
  };

  const saveState: SaveState = pageSave === 'saving' ? 'saving' : pageSave === 'done' && !dirty ? 'done' : dirty ? 'dirty' : 'clean';
  const savePage = async () => {
    if (pageSave === 'saving' || !dirty) return;
    if (settle.current) clearTimeout(settle.current);
    // Never changed to 70 without a word.
    if (yearsTyped(years) > 70) { setError({ key: 'page', message: 'Years coaching can be 70 at most.' }); return; }
    setPageSave('saving');
    setError(null);
    savingBoxes.current = true;
    try {
      // Long enough to see it happen, even when the save itself is instant.
      await Promise.all([actions.saveCoachListing(pagePatch), wait(450)]);
      if (boxesFrom.current) boxesFrom.current = { ...boxesFrom.current, ...pagePatch };
      if (Platform.OS !== 'web') haptics.reward();
      setPageSave('done');
      settle.current = setTimeout(() => setPageSave('idle'), 1600);
    } catch (e) {
      setPageSave('idle');
      setError({ key: 'page', message: e instanceof Error ? e.message : 'That did not save. Try again.' });
    } finally {
      savingBoxes.current = false;
    }
  };

  // "9,50" is nine and a half, as number keys in much of Europe type it; "1,000" is still a thousand.
  const priceCents = draft ? Math.round(Number(draft.price.trim().replace(/,(\d{1,2})$/, '.$1').replace(/[^0-9.]/g, '')) * 100) : 0;
  const draftOk = !!draft && draft.title.trim().length >= 2 && priceCents >= 500 && priceCents <= 100000;
  // What the coach keeps: the price, less CourtSide's share, worked out the
  // same way as the server does. Stripe's card fee comes out of CourtSide's
  // share, not the coach's.
  const keeps = priceCents ? priceCents - Math.round(priceCents * payments.feePercent / 100) : 0;
  const saveDraft = () => {
    if (!draft || !draftOk) return;
    void run('service', async () => {
      await actions.saveCoachService({ id: draft.id, kind: draft.kind, title: draft.title.trim(), description: draft.description.trim(), priceCents, turnaroundHours: draft.turnaroundHours, active: draft.active });
      setDraft(null);
    });
  };
  const removeDraft = () => {
    if (!draft) return;
    confirm({ title: 'Remove this service?', message: 'Players can’t book it anymore. Paid bookings aren’t affected.', confirmLabel: 'Remove', destructive: true, onConfirm: () => {
      void run('service', async () => { await actions.removeCoachService(draft.id); setDraft(null); });
    } });
  };
  const errorFor = (key: string) => (error?.key === key ? <Text style={styles.error}>{error.message}</Text> : null);

  const openCount = openBookingCount(coach, coachingRequests, currentUserId);
  const waitingCount = waitingQuestionCount(coachQuestions, currentUserId);
  // Opens on the lessons, what a coach comes back for every day; on a paid booking waiting, or on the page until it is written.
  // Paid bookings aren't open yet (Oct 3): their tab shows only once there is one.
  const opensOn = !setup.page ? 'page' : openCount ? 'bookings' : 'lessons';
  // Picked only once everything has loaded, so bookings that arrive after the coach row still open their tab.
  if (firstTab.current === null && !loading) firstTab.current = opensOn;
  const shownTab = tab ?? firstTab.current ?? opensOn;

  // The service editor: in place of the card being edited, or under the list for a new one.
  const editing = !!draft && coach.services.some((s) => s.id === draft.id);
  // It fades in where it opens while the card around it eases to its new height (Oct 22 sweep).
  const editor = draft ? (
    <Animated.View entering={FadeIn.duration(220).easing(Easing.bezier(0.33, 1, 0.68, 1))} style={styles.editor}>
      <Text style={styles.editorTitle}>{editing ? 'Edit service' : 'New service'}</Text>
      <Text style={styles.label}>Kind</Text>
      <View style={styles.chips}>{(KINDS.includes(draft.kind) ? KINDS : [...KINDS, draft.kind]).map((k) => <Chip key={k} tint={colors.text} ink={colors.bg} label={KIND_LABEL[k]} selected={draft.kind === k} onPress={() => setDraft({ ...draft, kind: k })} />)}</View>
      <Field well label="Title" value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} maxLength={80} />
      <Field well label="What the player gets" value={draft.description} onChangeText={(v) => setDraft({ ...draft, description: v })} multiline minHeight={80} maxLength={600} />
      <View style={styles.priceRow}>
        <View style={styles.priceBox}><Field well label="Price ($)" value={draft.price} onChangeText={(v) => setDraft({ ...draft, price: v })} keyboardType="decimal-pad" /></View>
        {/* Nothing beside an empty Price box; once there is a number, the range check or the payout. */}
        <Text style={[styles.meta, styles.priceNote]}>
          {!priceCents ? 'Prices run from $5 to $1,000.'
            : priceCents < 500 || priceCents > 100000 ? 'Prices run from $5 to $1,000.'
            : `You receive ${money(keeps)}. CourtSide keeps ${payments.feePercent}%, which covers Stripe’s card fee.`}
        </Text>
      </View>
      <Text style={styles.label}>{draft.kind === 'live-session' ? 'Replies within' : 'Answered within'}</Text>
      <Options value={draft.turnaroundHours} options={TURNAROUNDS} onChange={(h) => setDraft({ ...draft, turnaroundHours: h })} label={draft.kind === 'live-session' ? 'Replies within' : 'Answered within'} />
      <View style={styles.toggleRow}>
        <View style={styles.rowWords}>
          <Text style={styles.rowTitle}>Offered</Text>
          <Text style={styles.meta}>{draft.active ? 'Players can book it.' : 'Paused: hidden from your page.'}</Text>
        </View>
        <Toggle value={draft.active} haptic onChange={(v) => setDraft({ ...draft, active: v })} accessibilityLabel="Offered" />
      </View>
      <Button label={busy === 'service' ? 'Saving…' : 'Save service'} onPress={saveDraft} disabled={!draftOk} loading={busy === 'service'} full />
      {errorFor('service')}
      <View style={styles.editorFoot}>
        <Press reach={false} accessibilityRole="button" onPress={() => setDraft(null)} hitSlop={8}>{withWebReach(<Text style={styles.quiet}>Cancel</Text>, 8)}</Press>
        {editing ? <Press reach={false} accessibilityRole="button" onPress={removeDraft} hitSlop={8}>{withWebReach(<Text style={[styles.quiet, { color: colors.danger }]}>Remove</Text>, 8)}</Press> : null}
      </View>
    </Animated.View>
  ) : null;

  return (
    <Screen title="Coach studio" compactTitle onBack={() => goBack('/coaches')} scrollRef={scrollRef} onRefresh={refresh}>
      {/* The pill slides to the tab tapped (Oct 22 sweep), as Profile's and Community's do, in the one calm look the switches share. */}
      <SegmentedControl
        slide
        calm
        value={shownTab}
        onChange={setTab}
        segments={[
          { value: 'lessons', label: 'Lessons' },
          ...(paidBooking || coachingRequests.some((r) => r.coachId === coach.id) ? [{ value: 'bookings' as const, label: openCount ? `Bookings · ${openCount}` : 'Bookings' }] : []),
          { value: 'questions', label: waitingCount ? `Questions · ${waitingCount}` : 'Questions' },
          { value: 'page', label: 'Your page' },
        ]}
      />
      <View style={{ height: spacing.lg }} />
      {/* Another tab fades in, as the app's other tabs do. */}
      <PaneFade of={shownTab} onLayout={(e) => { rootY.current = e.nativeEvent.layout.y; }}>
      {shownTab === 'lessons' ? <LessonsPanel coach={coach} canList={canList} onYourPage={() => setTab('page')} /> : shownTab === 'bookings' ? <BookingsPanel /> : shownTab === 'questions' ? <QuestionsPanel /> : (
      <View>
        {/* ------------------------------------------------- the checklist */}
        <View>
          <View style={styles.checkHead}>
            <View style={styles.rowWords}>
              <Text accessibilityRole="header" style={styles.cardTitle}>{doneCount === total ? 'You’re all set' : 'Get ready for players'}</Text>
              <Text style={styles.meta}>{doneCount} of {total} done</Text>
            </View>
            <InkButton small tone="quiet" label="See your page" accessibilityLabel="See your page as players see it" onPress={() => router.push(`/coach/${coach.id}`)} />
          </View>
          <View style={styles.progress}>
            {Array.from({ length: total }, (_, i) => <PickBox key={i} style={[styles.progressBit, i < doneCount && styles.progressOn]} />)}
          </View>
          {steps.map((s, index) => (
            <Pressable
              key={s.title}
              accessibilityRole="button"
              accessibilityLabel={`${s.title}: ${s.done ? 'done' : 'to do'}. ${s.body} Go to ${s.title}`}
              onPress={s.go}
              style={({ pressed }) => [styles.step, styles.line, pressed && styles.pressed]}
            >
              <StepMark n={index + 1} done={s.done} />
              <View style={styles.rowWords}>
                <Text style={styles.rowTitle}>{s.title}</Text>
                <Text style={styles.meta}>{s.body}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Pressable>
          ))}
          <View style={[styles.step, styles.line]}>
            <StepMark n={steps.length + 1} done={!!coach.listed} />
            <View style={styles.rowWords}>
              <Text style={styles.rowTitle}>Listed</Text>
              <Text style={styles.meta}>{listedWords}</Text>
            </View>
            <Toggle
              tint={colors.text}
              value={!!coach.listed}
              haptic
              disabled={!canList || busy === 'listed'}
              accessibilityLabel="Listed on the Coaching tab"
              onChange={(next) => void run('listed', () => actions.saveCoachListing({ listed: next }))}
            />
          </View>
        </View>
        {errorFor('listed')}

        {/* ------------------------------------------------------ your page */}
        <View onLayout={mark('page')} style={styles.section}>
          <SectionHead title="Your page" caption="What players read before they book you." />
          {/* Each part on its own row, hairlines between, as the lesson hours read. */}
          <View>
            <View style={[styles.block, styles.blockFirst]}>
              <Field well label="Headline" placeholder="e.g. Serve mechanics and clay court patterns" value={headline} onChangeText={setHeadline} maxLength={140} />
            </View>
            <View style={[styles.block, styles.line]}>
              <Field well label="Credentials" hint="One per line, up to eight." placeholder="e.g. PTR Professional" value={credentials} onChangeText={setCredentials} multiline minHeight={88} />
            </View>
            <View style={[styles.block, styles.line]}>
              <Text style={styles.label}>What you coach</Text>
              <View style={styles.chips}>
                {SPECIALTIES.map((s) => (
                  <Chip key={s} tint={colors.text} ink={colors.bg} label={SPECIALTY_LABEL[s]} selected={specialties.includes(s)} onPress={() => setSpecialties((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))} />
                ))}
              </View>
            </View>
            <View style={[styles.detailRow, styles.line]}>
              <Text style={[styles.label, styles.rowWords]}>Years coaching</Text>
              <View style={styles.yearsBox}>
                <Field well accessibilityLabel="Years coaching" placeholder="0" value={years} onChangeText={(v) => setYears(v.replace(/[^0-9.,]/g, '').slice(0, 4))} keyboardType="number-pad" selectTextOnFocus />
              </View>
            </View>
            <View style={[styles.block, styles.line]}>
              <Text style={styles.label}>You usually reply within</Text>
              <Options value={reply} options={TURNAROUNDS} onChange={setReply} label="You usually reply within" />
            </View>
          </View>
          <SaveButton state={saveState} blank={!coach.headline.trim() && !coach.specialties.length} onPress={() => { void savePage(); }} />
          {errorFor('page')}
        </View>

        {/* ------------------------------------------------------- services */}
        {paidBooking ? <>
        <View onLayout={mark('services')} style={styles.section}>
          <SectionHead title="Services" caption={coach.services.length ? 'What players can book. Tap one to change it.' : 'What players can book.'} />
          {/* The services, then "Add a service", as rows of one card; the editor opens in place of the row it changes. */}
          <View>
            <GlideHeight>
            {coach.services.map((s, index) => {
              if (draft?.id === s.id) return <View key={s.id} style={index > 0 && styles.line}>{editor}</View>;
              const active = (s as { active?: boolean }).active !== false;
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.title}, ${money(s.priceCents)}, ${KIND_LABEL[s.kind]}, within ${turnaround(s.turnaroundHours)}${active ? '' : ', paused'}. Edit`}
                  onPress={() => openDraft({ id: s.id, kind: s.kind, title: s.title, description: s.description, price: String(s.priceCents / 100), turnaroundHours: s.turnaroundHours, active })}
                  style={({ pressed }) => [styles.service, index > 0 && styles.line, pressed && styles.pressed]}
                >
                  <View style={styles.kindIcon}>
                    <Ionicons name={KIND_ICON[s.kind]} size={19} color={active ? colors.text : colors.textFaint} />
                  </View>
                  <View style={styles.rowWords}>
                    <Text style={[styles.serviceTitle, !active && { color: colors.textFaint }]}>{s.title}</Text>
                    <Text style={styles.meta}>{KIND_LABEL[s.kind]} · within {turnaround(s.turnaroundHours)}</Text>
                  </View>
                  <View style={styles.priceSide}>
                    <Text style={[styles.price, !active && { color: colors.textFaint }]}>{money(s.priceCents)}</Text>
                    {active ? null : <Text style={styles.paused}>Paused</Text>}
                  </View>
                </Pressable>
              );
            })}
            {coach.services.length ? null : <Text style={[styles.muted, styles.emptyRow]}>Nothing yet.</Text>}
            {draft && !editing ? <View style={styles.line}>{editor}</View> : null}
            {draft ? null : (
              <Pressable accessibilityRole="button" onPress={() => openDraft(blank())} style={({ pressed }) => [styles.add, styles.line, pressed && styles.pressed]}>
                <View style={styles.kindIcon}><Ionicons name="add" size={20} color={colors.text} /></View>
                <Text style={styles.addText}>Add a service</Text>
              </Pressable>
            )}
            </GlideHeight>
          </View>
          {draft ? null : errorFor('service')}
        </View>

        {/* -------------------------------------------------------- payouts */}
        <View onLayout={mark('payouts')} style={styles.section}>
          <SectionHead title="Payouts" caption="How the money from bookings reaches you." />
          <View style={styles.payout}>
            <View style={styles.payoutHead}>
              <View style={styles.kindIcon}>
                <Ionicons name={payments.on === false ? 'time-outline' : coach.payoutsReady ? 'checkmark-circle-outline' : 'card-outline'} size={19} color={colors.text} />
              </View>
              <Text style={[styles.serviceTitle, styles.rowWords]}>
                {payments.on === false ? 'Payouts open once payments are on'
                  : coach.payoutsReady ? 'Payouts are on'
                  : coach.payoutsStarted ? 'Finish setting up payouts'
                  : 'Set up payouts'}
              </Text>
            </View>
            <Text style={styles.body}>
              {payments.on === false
                ? 'CourtSide hasn’t switched payments on yet. Your page and services can be ready before then.'
                : coach.payoutsReady
                  ? `Each booking’s money lands in your bank a few days after it is paid, less CourtSide’s ${payments.feePercent}%.`
                  : coach.payoutsStarted
                    ? 'Stripe needs a few more details before it can pay you. It takes a couple of minutes.'
                    : 'CourtSide pays coaches through Stripe, which handles the money, your bank details and tax forms. Setup takes about five minutes: your name, date of birth, the last four of your SSN and a bank account.'}
            </Text>
            {payments.on === false ? null : coach.payoutsReady ? (
              <Button label="Open your Stripe dashboard" variant="secondary" onPress={() => void run('payouts', actions.openPayoutDashboard)} loading={busy === 'payouts'} full />
            ) : (
              <Button
                label={busy === 'payouts' ? 'Opening Stripe…' : coach.payoutsStarted ? 'Continue with Stripe' : 'Set up payouts'}
                onPress={() => void run('payouts', actions.setupPayouts)}
                loading={busy === 'payouts'}
                disabled={payments.on === undefined}
                full
              />
            )}
            {errorFor('payouts')}
          </View>
        </View>
        </> : null}
      </View>
      )}
      </PaneFade>
    </Screen>
  );
}

/** A section's name, and a line on what it is for. */
function SectionHead({ title, caption }: { title: string; caption: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.meta}>{caption}</Text>
    </View>
  );
}

/** A few hours to pick from, in the app's own switch. */
function Options({ value, options, onChange, label }: { value: number; options: number[]; onChange: (hours: number) => void; label: string }) {
  return <SegmentedControl slide calm small radio accessibilityLabel={label} value={String(value)} onChange={(h) => onChange(Number(h))} segments={options.map((h) => ({ value: String(h), label: turnaround(h) }))} />;
}

/** A step's number, or its tick once it is done: the ink eases in, the tick fades in over the number. */
function StepMark({ n, done }: { n: number; done: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <PickBox style={[styles.tick, done && styles.tickDone]}>
      {done ? null : <Text style={styles.tickNum}>{n}</Text>}
      <PickMark on={done}><Ionicons name="checkmark" size={14} color={colors.bg} /></PickMark>
    </PickBox>
  );
}

/**
 * Save, saying where things stand: a quiet "Saved" with nothing to save; the
 * black "Save changes" once something has changed; a spinner and "Saving…"
 * while it goes; then a tick springs in on "Saved", and it settles back to
 * quiet. A light tap on the phone when it lands.
 */
function SaveButton({ state, blank, onPress }: { state: SaveState; /** Nothing on the page yet, so nothing saved either. */ blank: boolean; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const reduced = useReducedMotion();
  const loud = state !== 'clean';
  // The black fades in over the quiet button and out again, rather than snapping.
  const fill = useSharedValue(loud ? 1 : 0);
  const pop = useSharedValue(1);
  const tick = useSharedValue(1);
  useEffect(() => {
    fill.value = reduced ? (loud ? 1 : 0) : withTiming(loud ? 1 : 0, { duration: loud ? 160 : 420 });
  }, [loud, reduced, fill]);
  useEffect(() => {
    if (state !== 'done' || reduced) return;
    tick.value = 0.8;
    tick.value = withTiming(1, { duration: 180 });
    pop.value = withSequence(withTiming(0.96, { duration: 90 }), withTiming(1, { duration: 160 }));
  }, [state, reduced, tick, pop]);
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const tickStyle = useAnimatedStyle(() => ({ transform: [{ scale: tick.value }] }));
  const label = state === 'dirty' ? 'Save changes' : state === 'saving' ? 'Saving…' : state === 'clean' && blank ? 'Save' : 'Saved';
  // The words drawn twice, quiet on the button and light on the black over it,
  // so they fade across with the black rather than changing colour on it.
  const content = (ink: string, loudLayer: boolean) => (
    <View style={styles.saveInner}>
      {state === 'saving' ? <CourtSpinner size={18} ink={ink} />
        : label === 'Save changes' || label === 'Save' ? null
        : <Animated.View style={loudLayer ? tickStyle : undefined}><Ionicons name={state === 'done' ? 'checkmark-circle' : 'checkmark'} size={18} color={ink} /></Animated.View>}
      <Text style={[styles.saveText, { color: ink }]}>{label}</Text>
    </View>
  );
  return (
    <Animated.View style={popStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label === 'Saved' && state === 'clean' ? 'Saved. Nothing to save' : label}
        accessibilityState={{ disabled: state !== 'dirty', busy: state === 'saving' }}
        disabled={state !== 'dirty'}
        onPress={onPress}
        style={({ pressed }) => [styles.save, pressed && styles.pressed]}
      >
        {content(colors.textMuted, false)}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.saveFill, fillStyle]}>
          {content(colors.bg, true)}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styleDefinitions = StyleSheet.create({
  wait: { paddingVertical: 60, alignItems: 'center' },
  cardTitle: { ...typography.heading, color: colors.text },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: PRESS_DIM },
  // The checklist
  checkHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm },
  progress: { flexDirection: 'row', gap: 4, paddingTop: spacing.md, paddingBottom: spacing.lg },
  progressBit: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.surfaceAlt },
  progressOn: { backgroundColor: colors.text },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, minHeight: 60 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  tickDone: { backgroundColor: colors.text, borderColor: colors.text },
  tickNum: { fontSize: 12, ...font('600'), color: colors.textMuted },
  rowWords: { flex: 1, gap: 2, minWidth: 0 },
  rowTitle: { ...typography.body, ...font('500'), color: colors.text },
  meta: { ...typography.small, color: colors.textMuted, lineHeight: 18 },
  // Sections
  // Each section: its name and one line on what it is for, then its card, all on the same spacing.
  section: { marginTop: spacing.xxl, gap: spacing.md },
  sectionHead: { gap: 2 },
  sectionTitle: { ...typography.heading, color: colors.text },
  label: { ...typography.smallStrong, color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // A row of the grouped card: a label over its control.
  block: { gap: spacing.sm, paddingVertical: spacing.lg },
  blockFirst: { paddingTop: spacing.xs },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  yearsBox: { width: 76 },
  // Save
  save: { height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  saveFill: { backgroundColor: colors.text, borderRadius: buttonShape.radius, ...buttonShape.curve, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  saveInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  saveText: { ...typography.bodyStrong },
  // Services
  service: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  kindIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  serviceTitle: { ...typography.bodyStrong, color: colors.text },
  priceSide: { alignItems: 'flex-end', gap: 2 },
  price: { ...typography.heading, color: colors.text, fontVariant: ['tabular-nums'] },
  paused: { ...typography.caption, color: colors.textFaint },
  add: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, minHeight: 64 },
  addText: { ...typography.bodyStrong, color: colors.text },
  emptyRow: { paddingVertical: spacing.lg },
  editor: { gap: spacing.md, paddingVertical: spacing.lg },
  editorTitle: { ...typography.bodyStrong, color: colors.text },
  editorFoot: { flexDirection: 'row', justifyContent: 'space-between' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  priceBox: { width: 112 },
  priceNote: { flex: 1, paddingBottom: 6 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // Payouts
  payout: { paddingVertical: spacing.sm, gap: spacing.md },
  payoutHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  body: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  muted: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  quiet: { ...typography.smallStrong, color: colors.textMuted },
  error: { ...typography.small, color: colors.danger, marginTop: spacing.sm },
});
