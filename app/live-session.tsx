import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { brandBoxShadow } from '@/theme/fillMode';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Reanimated, { FadeIn, LayoutAnimationConfig } from 'react-native-reanimated';
import { router, useIsFocused } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { DragSheet } from '@/components/DragSheet';
import { LiveDot } from '@/components/LiveDot';
import { PaneFade } from '@/components/PickEase';
import { CardWash, CourtLines, cardLook } from '@/components/session/SessionCard';
import { Submit, formBody } from '@/components/sheet/SheetForm';
import { BrandWash } from '@/components/ui';
import { KIND_LABEL } from '@/features/activity/format';
import { finishLive, openLiveLog } from '@/features/activity/finishLive';
import { checkInPlan, clockText, elapsedMs, livePlace, liveState, plannedEnd, seenShort, spokenClock, startClock, startWords, useLiveNow } from '@/features/activity/liveSession';
import { seenByOnMap, yesFirst } from '@/features/players/mapPrivacy';
import { goodHit, matesOf, namesInWords } from '@/features/hits/plays';
import { confirm } from '@/lib/confirm';
import { duration } from '@/lib/format';
import { appleLocationFirst, appleWouldAsk, appleWouldAskLast } from '@/lib/geo';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, lift, pageIsDark, radius, spacing, typography, withAlpha } from '@/theme';
import { corner } from '@/theme/look';

// Why it didn't go through is said when it is tried, in the app's own note, so the row stays one line.
const refusedNote = (why: string) => showToast({ title: 'Only you can see this session', body: why, icon: 'lock-closed-outline', long: true });

/**
 * The live session's own page (Oct 6), opened from the bar over the tabs or
 * straight after Start: the clock big, in the session box's own colours (the
 * court's shirt, as a logged session's card is), what and where, who can
 * see you playing (one row, Oct 7), then Pause or Resume, and Finish.
 * Finish stops the clock, checks you out and opens the "Log it" composer
 * filled in from it (compose?live=1, Oct 7), where a photo or a clip, the
 * score and who you played go on; under five minutes it asks instead
 * (finishLive). Discard throws it away, asked first. The chevron (or a pull
 * down) only tucks the page away: the clock keeps running in the bar.
 */
export default function LiveSessionPage() {
  const styles = useThemedStyles(styleDefinitions);
  const { theme } = useTheme();
  const { liveSession: live, liveSessionRead, hitRequests, myPastHits, users, blockedIds, blockedMeIds, actions, currentUser, currentUserId, courtNow, courtFacts, locationEnabled, mapLive, mapVisibility, teenMap } = useApp();
  const [closeSignal, setCloseSignal] = useState(0);
  const close = () => setCloseSignal((n) => n + 1);
  // Discarded: its clock stays while the page slides away, not "No session going" under the finger that threw it out.
  const last = useRef(live);
  if (live) last.current = live;
  const s = live ?? (closeSignal ? last.current : live);
  // Once the page is gone: the log sheet (Finish, Log it), Start (none going), or back where it was opened.
  const next = useRef<'log' | 'start' | { hit: string } | null>(null);
  const [contentH, setContentH] = useState(0);
  const [asking, setAsking] = useState(false);
  // While Apple's own location question is up (Show friends on an iPhone, never asked): a second tap starts nothing more.
  const askingApple = useRef(false);
  // With Location off on an iPhone or iPad that Apple has not asked yet, the row's button leads straight to Apple's
  // question, so it says "Continue", never "Turn on" (Apple 5.1.1(iv), Nov 20). Read again when the app comes back.
  // Starts on the last read, so a phone that already answered Apple never shows "Continue" for a moment.
  const [appleNext, setAppleNext] = useState(appleWouldAskLast);
  useEffect(() => {
    if (Platform.OS !== 'ios' || locationEnabled) return undefined;
    let on = true;
    const look = () => { void appleWouldAsk().then((would) => { if (on) setAppleNext(would); }); };
    look();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') look(); });
    return () => { on = false; sub.remove(); };
  }, [locationEnabled]);
  const state = s ? liveState(s) : 'finished';
  const now = useLiveNow(!!s && state === 'running');
  // Whether you are checked in at its court right now, as the court's own card knows it.
  useEffect(() => { if (s?.court) void actions.loadCourtInfo([s.court.id]); }, [s?.court?.id, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Turn on" with Location off: the check-in waits until Location is on here. Tried straight
  // after switching it on, it still read Location as off (the switch reaches the app's state on
  // the next draw) and quietly did nothing, so it took a second tap.
  const checkInWhenOn = useRef(false);
  useEffect(() => {
    if (!checkInWhenOn.current || !locationEnabled) return;
    checkInWhenOn.current = false;
    void actions.checkInLiveSession()
      .then((refused) => { if (refused) refusedNote(refused); })
      .catch(() => undefined)
      .finally(() => setAsking(false));
  }, [locationEnabled]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = cardLook(theme);
  // With "Let friends see where you are?" up over it (Show friends), Escape is that ask's alone, never this sheet's too.
  const focused = useIsFocused();

  const dismissed = () => {
    if (next.current && typeof next.current === 'object') router.replace(goodHit(next.current.hit));
    else if (next.current === 'log') openLiveLog('replace');
    else if (next.current === 'start') router.replace('/start-session');
    else goBack();
  };

  // Opened cold (a reload on this page) before the phone's copy is read: a moment's wait.
  if (!s) {
    return (
      <DragSheet fitContent active={focused} closeSignal={closeSignal} onDismissed={dismissed} peekFraction={0.5}
        header={<Header title="Your session" eyebrow="" onClose={close} />}>
        <ScrollView contentContainerStyle={formBody}>
          {!liveSessionRead ? <View style={styles.wait}><CourtSpinner size={34} /></View> : (
            <>
              <Text style={styles.none}>No session going. Start one when you get on court.</Text>
              <Submit label="Start a session" onPress={() => { next.current = 'start'; close(); }} />
            </>
          )}
        </ScrollView>
      </DragSheet>
    );
  }

  const ms = elapsedMs(s, now);
  const where = livePlace(s);
  // A hit's clock (Dec 31): one for everyone in it, with whose it is, and when it stops by itself.
  const hit = s.hitId ? [...hitRequests, ...myPastHits].find((h) => h.id === s.hitId) : undefined;
  const mates = hit ? matesOf(hit, currentUserId, [...blockedIds, ...blockedMeIds]).map((id) => users.find((u) => u.id === id)?.name.split(' ')[0]).filter((n): n is string => !!n) : [];
  const starter = s.startedBy ? users.find((u) => u.id === s.startedBy)?.name.split(' ')[0] ?? 'Someone in it' : null;
  const ends = plannedEnd(s);
  const share = s.plannedMinutes ? Math.min(1, ms / (s.plannedMinutes * 60_000)) : 0;
  // Who can see you: you are checked in at the court (Location off ends that), or only you, and why.
  const here = !!s.court && !!courtNow[s.court.id]?.youHere && state !== 'finished';
  const seenBy = seenByOnMap(mapLive, currentUser, teenMap, mapVisibility);
  const plan = checkInPlan({ me: currentUser, court: s.court, access: s.court ? courtFacts[s.court.id]?.access : undefined, locationOn: locationEnabled, seenBy });
  const seen = state === 'finished' ? { line: 'Finished · no longer shown', shared: false } : seenShort({ here, seenBy, why: plan.why });
  // Not seen, but could be by the court sheet's rules: Show friends, a tap of its own each time (Start never
  // checks in, Oct 27 audit #3). With no yes yet it asks "Who can see you on the map?" first ('ask-first').
  const canTry = state !== 'finished' && !here && (plan.checkIn || plan.why === 'location-off' || plan.why === 'ask-first');
  const tryCheckIn = async () => {
    if (asking || askingApple.current) return;
    // An iPhone or iPad whose Location was never asked (Apple 5.1.1(iv), Nov 12): Apple's location question straight
    // after this tap, before "Let friends see where you are?" (it has Not now), whether the app's Location switch is on
    // or not. Refused: the note a refusal always gets, nothing else. Allowed: on as before.
    if (Platform.OS === 'ios' && mapVisibility !== 'none') {
      askingApple.current = true;
      let apple: 'granted' | 'denied' | null = null;
      try { apple = await appleLocationFirst(); } finally { askingApple.current = false; }
      // Read again straight away: after Don't Allow the button never stays on "Continue".
      void appleWouldAsk().then(setAppleNext);
      if (apple === 'denied') { refusedNote('Blocked in your phone’s Settings'); return; }
    }
    // A yes first, or nothing at all (Apple 5.1.2(i), migration 191).
    if (!(await yesFirst(mapVisibility, 'live'))) return;
    setAsking(true);
    if (!locationEnabled) {
      // The check-in follows once Location is on (see checkInWhenOn above).
      checkInWhenOn.current = true;
      const off = await actions.setLocationEnabled(true);
      if (off) { checkInWhenOn.current = false; refusedNote(off); setAsking(false); }
      return;
    }
    const refused = await actions.checkInLiveSession();
    if (refused) refusedNote(refused);
    setAsking(false);
  };

  // Finish (Log it, once finished): the "Log it" composer once this page has slid away; under five minutes, a question instead.
  const finish = () => finishLive(s, actions, { open: () => { next.current = 'log'; close(); }, openHit: (hit) => { next.current = { hit }; close(); }, onDiscard: close });
  const discard = () => confirm({
    title: 'Discard this session?',
    // (Only while they do: with "Only you can see this" right under it, it said friends saw you: sweep Dec 30.)
    message: s.hitId && !s.startedBy ? 'The clock stops for everyone in the hit. The time won’t be logged.' : seen.shared ? 'The time won’t be logged, and friends stop seeing you here.' : 'The time won’t be logged.',
    confirmLabel: 'Discard',
    destructive: true,
    look: 'today',
    onConfirm: () => { actions.discardLiveSession(); close(); },
  });

  const status = state === 'finished' ? 'FINISHED' : state === 'paused' ? 'PAUSED' : 'LIVE';
  return (
    <DragSheet fitContent active={focused} closeSignal={closeSignal} onDismissed={dismissed} peekFraction={0.86} contentHeight={contentH || undefined}
      header={<Header title={mates.length ? `Hit with ${mates.length > 2 ? `${mates.length} others` : namesInWords(mates)}` : where || 'Your session'} eyebrow={status} running={state === 'running'} onClose={close} />}>
      <ScrollView contentContainerStyle={[formBody, styles.body]} onContentSizeChange={(_, h) => { const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {/* The clock, in the session box's colours: the card a logged session gets, still running. */}
        <View
          style={[styles.box, { backgroundColor: look.fill, borderColor: look.border, borderWidth: look.dark ? 1 : 0 }]}
          accessible
          accessibilityRole="timer"
          accessibilityLabel={`${KIND_LABEL[s.kind]}, started ${startWords(s, now)}. ${spokenClock(ms)}${state === 'paused' ? ', paused' : state === 'finished' ? ', finished' : ''}`}
        >
          <CardWash look={look} radius={corner(28)} />
          <CourtLines color={look.lines} />
          <View style={styles.boxTop}>
            <Text style={[styles.boxEyebrow, { color: look.eyebrow }]} numberOfLines={2}>{starter ? `${starter} started it at ${startWords(s, now)}` : `${s.hitId ? 'Hit' : KIND_LABEL[s.kind]} · started ${startWords(s, now)}`}</Text>
            <LayoutAnimationConfig skipEntering>{state === 'running' ? null : <Reanimated.View entering={FadeIn.duration(180)} style={[styles.boxPill, { backgroundColor: look.pillFill }]}><Text style={[styles.boxPillText, { color: look.pillInk }]}>{state === 'paused' ? 'Paused' : 'Finished'}</Text></Reanimated.View>}</LayoutAnimationConfig>
          </View>
          <View>
            <Reanimated.Text style={[styles.clock, ms >= 10 * 3600_000 && styles.clockLong, { color: look.figure }, { opacity: state === 'paused' ? 0.55 : 1 }, CLOCK_EASE]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{clockText(ms)}</Reanimated.Text>
            {s.plannedMinutes ? <View style={[styles.track, { backgroundColor: withAlpha(look.figure, 0.16) }]}><View style={[styles.trackOn, { backgroundColor: look.figure, width: `${Math.round(share * 1000) / 10}%` }]} /></View> : null}
            <Text style={[styles.boxUnder, { color: look.muted }]}>{state === 'finished' ? 'on court' : state === 'paused' ? 'on court so far' : 'on court, and counting'}</Text>
          </View>
        </View>

        {/* A hit's length: when the clock stops by itself, and more of it. */}
        {s.hitId && s.plannedMinutes && state !== 'finished' ? (
          <View style={styles.seen}>
            <View style={styles.seenIcon}><Ionicons name="time-outline" size={15} color={colors.textMuted} /></View>
            <Text style={[styles.seenLine, styles.seenShared]} numberOfLines={2}>{ends ? `Stops at ${startClock({ startedAt: new Date(ends).toISOString() })}` : `Stops at ${duration(s.plannedMinutes)}`}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Add 15 minutes" hitSlop={6} onPress={() => { void actions.setHitClock(Math.min(600, s.plannedMinutes! + 15)).then((ok) => { if (!ok) showToast({ title: 'That didn’t save. Try again.', icon: 'alert-circle-outline' }); }); }} style={({ pressed }) => [styles.tryPill, pressed && styles.pressed]}>
              <Text style={styles.tryText} numberOfLines={1}>Add 15m</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Who can see you playing, in one row: a few words, and one button only when a tap can change it. */}
        <View style={styles.seen}>
          <View style={[styles.seenIcon, seen.shared && styles.seenIconOn]}>
            {seen.shared ? <LiveDot size={8} color={colors.open} /> : <Ionicons name={state === 'finished' ? 'checkmark' : 'lock-closed'} size={13} color={colors.textMuted} />}
          </View>
          <Text style={[styles.seenLine, seen.shared && styles.seenShared]} numberOfLines={2}>{seen.line}</Text>
          {canTry ? (
            <Pressable accessibilityRole="button" accessibilityLabel={plan.why === 'location-off' ? (appleNext ? 'Continue' : 'Turn on Location and let friends see you’re here') : 'Let friends see you’re here'} disabled={asking} hitSlop={6} onPress={() => { void tryCheckIn(); }} style={({ pressed }) => [styles.tryPill, pressed && styles.pressed]}>
              {asking ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={styles.tryText} numberOfLines={1}>{plan.why === 'location-off' ? (appleNext ? 'Continue' : 'Turn on') : 'Show friends'}</Text>}
            </Pressable>
          ) : null}
        </View>

        {/* Pause or Resume, and Finish (Log it once finished): the two big buttons, Finish the green one. */}
        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={state === 'running' ? 'Pause session' : 'Resume session'}
            onPress={() => (state === 'running' ? actions.pauseLiveSession() : actions.resumeLiveSession())}
            style={({ pressed }) => [styles.second, pressed && styles.pressedScale]}
          >
            <PaneFade of={state === 'running' ? 'pause' : 'resume'} style={styles.secondRow}>
              <Ionicons name={state === 'running' ? 'pause' : 'play'} size={20} color={colors.text} />
              <Text style={styles.secondText}>{state === 'running' ? 'Pause' : 'Resume'}</Text>
            </PaneFade>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={state === 'finished' ? 'Log this session' : 'Finish session'}
            onPress={finish}
            style={({ pressed }) => [styles.primary, pageIsDark() ? styles.primaryDark : null, pressed && styles.pressedScale]}
          >
            <BrandWash radius={buttonShape.radius} curve />
            <Ionicons name={state === 'finished' ? 'create-outline' : 'stop'} size={18} color={colors.brandInk} />
            <Text style={styles.primaryText}>{state === 'finished' ? 'Log it' : 'Finish'}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Discard session" hitSlop={8} onPress={discard} style={({ pressed }) => [styles.discard, pressed && styles.pressed]}>
          <Text style={styles.discardText}>Discard session</Text>
        </Pressable>
      </ScrollView>
    </DragSheet>
  );
}

/** Paused, the clock dims over a moment, and comes back the same way. */
const CLOCK_EASE = { transitionProperty: 'opacity' as const, transitionDuration: 180, transitionTimingFunction: 'ease-out' as const };

/** The page's top: LIVE (or PAUSED, FINISHED) with its pulse, where, and a chevron that tucks the page away. */
function Header({ title, eyebrow, running = false, onClose }: { title: string; eyebrow: string; running?: boolean; onClose: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.head}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        {eyebrow ? (
          <View style={styles.eyebrowRow}>
            {running ? <LiveDot size={7} color={colors.open} /> : null}
            <Text style={[styles.eyebrow, running && styles.eyebrowLive]}>{eyebrow}</Text>
          </View>
        ) : null}
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Hide. The session keeps going" hitSlop={8} onPress={onClose} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
        <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { ...font('700'), fontSize: 11, letterSpacing: 1.1, color: colors.textMuted },
  eyebrowLive: { color: colors.open },
  title: { ...typography.title, fontSize: 24, letterSpacing: -0.5, color: colors.text },
  close: { ...lift, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  body: { gap: spacing.lg },
  wait: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl },
  none: { ...typography.body, color: colors.textMuted },
  // The session box: the logged session card's colours and court, 28 round, the clock its headline.
  box: { borderRadius: corner(28), overflow: 'hidden', paddingHorizontal: 22, paddingTop: 20, paddingBottom: 22, gap: 6, minHeight: 210, justifyContent: 'space-between' },
  boxTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 22 },
  boxEyebrow: { ...typography.smallStrong, flex: 1 },
  // A fixed size that fits the box up to '10:00:00' (sessions stop at 10 hours). Shrink-to-fit drew it as a dot on iPhone (Oct 7, owner).
  clock: { ...font('600'), fontSize: 60, lineHeight: 68, letterSpacing: -1.5, fontVariant: ['tabular-nums'], marginTop: spacing.sm, alignSelf: 'stretch' },
  // How much of a hit's length is gone.
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 6, marginBottom: 10 },
  trackOn: { height: 6, borderRadius: 3 },
  // Ten hours and more (one left running): a figure longer, so a little smaller, or the seconds were cut on a narrow phone.
  clockLong: { fontSize: 48 },
  // Clear of the faint court along the foot of the box.
  boxUnder: { ...font('500'), fontSize: 14, marginTop: -2, marginBottom: 34 },
  boxPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill },
  boxPillText: { ...font('700'), fontSize: 11, letterSpacing: 0.3 },
  seen: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, minHeight: 36 },
  seenIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  seenIconOn: { backgroundColor: colors.brandDim },
  seenLine: { ...typography.smallStrong, fontSize: 14, lineHeight: 19, color: colors.textMuted, flex: 1, minWidth: 0 },
  seenShared: { color: colors.text },
  tryPill: { flexShrink: 0, minWidth: 64, height: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  tryText: { ...typography.smallStrong, color: colors.text },
  controls: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  second: { ...lift, flex: 1, height: 58, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secondText: { ...typography.bodyStrong, fontSize: 16, color: colors.text },
  // 58pt rather than 48 on purpose: tapped mid-match, on court, often with a sweaty hand.
  primary: { flex: 1, height: 58, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden', boxShadow: brandBoxShadow },
  primaryDark: { boxShadow: brandBoxShadow },
  primaryText: { ...typography.bodyStrong, fontSize: 16, color: colors.brandInk },
  pressed: { opacity: PRESS_DIM },
  pressedScale: { transform: [{ scale: PRESS_SHRINK }] },
  // A full 44-point target for the finger (it was about 34 with its slop).
  discard: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  discardText: { ...typography.smallStrong, color: colors.textMuted },
});
