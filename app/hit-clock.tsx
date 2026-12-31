import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { CourtSpinner } from '@/components/CourtSpinner';
import { LiveDot } from '@/components/LiveDot';
import { Avatar } from '@/components/ui';
import { SOFT, SOFT_DARK, SoftGround } from '@/components/ui/SoftGround';
import { Submit } from '@/components/sheet/SheetForm';
import type { User } from '@/data/types';
import { finishLive, openLiveLog } from '@/features/activity/finishLive';
import { clockText, elapsedMs, livePlace, liveState, plannedEnd, seenShort, spokenClock, startClock, tooShort, useLiveNow } from '@/features/activity/liveSession';
import { goodHit, matesOf, namesInWords } from '@/features/hits/plays';
import { useMyHit } from '@/features/hits/useMyHit';
import { seenByOnMap } from '@/features/players/mapPrivacy';
import { confirm } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { buttonShape, font, pageIsDark, spacing, typography, withAlpha } from '@/theme';

const rise = (at: number) => FadeInDown.delay(at).duration(320).easing(EASE_OUT);
const STROKE = 6;

/**
 * While a hit is on (Dec 31, Robert: "it should be a big screen like the good hits last page ... with the timer in the
 * middle and a small way to go back into the app"): the hit's one clock, the whole screen, on the same soft ground as
 * "Good hit". End is for you alone, and the clock runs on for the others; End for all asks first, then logs it for
 * everyone. Back to app leaves it running: the bar over the tabs (LiveBar) or the small tab at the side of any other
 * page (TimerTab) leads back. Any other session keeps its own page (app/live-session).
 */
export default function HitClockPage() {
  const { liveSession: live, liveSessionRead, users, blockedIds, blockedMeIds, currentUser, currentUserId: me, courtNow, mapLive, mapVisibility, teenMap, actions } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const dark = pageIsDark();
  const ink = dark ? SOFT_DARK : SOFT;
  const focused = useIsFocused();
  const focusedRef = useRef(focused);
  focusedRef.current = focused;
  useEffect(() => { focusedRef.current = true; return () => { focusedRef.current = false; }; }, []);
  // Ended: the clock stays in place while "Good hit" comes up over it.
  const last = useRef(live);
  if (live) last.current = live;
  const s = live ?? last.current;
  const leaving = useRef(false);
  const [ending, setEnding] = useState<'me' | 'all' | null>(null);
  const hit = useMyHit(s?.hitId);
  const state = s ? liveState(s) : 'finished';
  const now = useLiveNow(!!live && state === 'running');

  // Gone without a tap here (whoever started it threw it away), or opened with none going: back to where you were.
  // (Finished by someone for all of you, components/HitClock opens "Good hit" in its place.)
  const gone = liveSessionRead && !live;
  useEffect(() => {
    if (!gone || !focused || leaving.current) return undefined;
    const t = setTimeout(() => { if (!leaving.current) goBack(); }, 700);
    return () => clearTimeout(t);
  }, [gone, focused]);
  // Not a hit's clock (or not one any more): the session's own page.
  const other = !!live && !live.hitId;
  useEffect(() => { if (other && focused && !leaving.current) router.replace('/live-session'); }, [other, focused]);

  if (!s || !s.hitId) return <View style={styles.page}><SoftGround dark={dark} strength={0.5} /><View style={styles.middle}><CourtSpinner size={34} /></View></View>;

  const ms = elapsedMs(s, now);
  const mates = hit ? matesOf(hit, me, [...blockedIds, ...blockedMeIds]).map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u) : [];
  const names = mates.map((u) => u.name.split(' ')[0]);
  const who = names.length > 2 ? `${names.length} others` : namesInWords(names);
  const ends = plannedEnd(s);
  const share = s.plannedMinutes ? Math.min(1, ms / (s.plannedMinutes * 60_000)) : 0;
  // A small phone: everything still fits without scrolling.
  const short = height < 640;
  const ring = Math.round(Math.min(width - 72, height * (short ? 0.36 : 0.4), 320));
  const r = (ring - STROKE) / 2;
  const round = 2 * Math.PI * r;
  const long = ms >= 3600_000;
  const here = !!s.court && !!courtNow[s.court.id]?.youHere && state !== 'finished';
  const seen = here ? seenShort({ here, seenBy: seenByOnMap(mapLive, currentUser, teenMap, mapVisibility), why: undefined }) : null;

  const end = (alone: boolean) => {
    if (ending) return;
    const go = () => {
      // (Under five minutes only a question comes up, which can be put away without a word.)
      if (!tooShort(s)) { setEnding(alone ? 'me' : 'all'); leaving.current = true; }
      finishLive(s, actions, {
        alone,
        // (Android's own back can still leave while it saves: never in place of the page they went to.)
        openHit: (id) => (focusedRef.current ? router.replace(goodHit(id)) : router.push(goodHit(id))),
        open: () => openLiveLog('replace'),
        onDiscard: () => { leaving.current = true; goBack(); },
        onStay: () => { leaving.current = false; setEnding(null); },
      });
    };
    // (Under five minutes it asks its own question instead.)
    if (alone || tooShort(s)) { go(); return; }
    confirm({
      look: 'today', title: 'End for everyone?',
      message: `Are you sure? The clock stops for ${names.length === 1 ? `you and ${names[0]}` : 'all of you'}, and the hit is logged.`,
      confirmLabel: 'End for all', cancelLabel: 'Keep playing', onConfirm: go,
    });
  };
  const discard = () => confirm({
    look: 'today', title: 'Discard this session?',
    message: s.startedBy ? 'Your time won’t be logged.' : 'The clock stops for everyone in the hit. The time won’t be logged.',
    confirmLabel: 'Discard', destructive: true,
    onConfirm: () => { leaving.current = true; actions.discardLiveSession(); goBack(); },
  });
  const more = () => { void actions.setHitClock(Math.min(600, s.plannedMinutes! + 15)).then((ok) => { if (!ok) showToast({ title: 'That didn’t save. Try again.', icon: 'alert-circle-outline' }); }); };
  const pill = { backgroundColor: withAlpha(ink.ink, dark ? 0.1 : 0.06) };

  return (
    <View style={styles.page}>
      <SoftGround dark={dark} strength={0.5} />
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to app. The clock keeps going" hitSlop={8} disabled={!!ending} onPress={() => goBack()} style={({ pressed }) => [styles.topButton, pressed && styles.pressed]}>
          <Ionicons name="chevron-down" size={20} color={ink.words} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.topText, { color: ink.words }]}>Back to app</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Discard session" hitSlop={8} disabled={!!ending} onPress={discard} style={({ pressed }) => [styles.topButton, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.topText, { color: ink.words }]}>Discard</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.body, short && { gap: spacing.md, paddingVertical: 0 }]} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        <Reanimated.View entering={rise(0)} style={styles.who}>
          <View style={styles.faces}>
            {[...(currentUser ? [currentUser] : []), ...mates].slice(0, 5).map((u, i) => <Avatar key={u.id} name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={short ? 40 : 52} style={[{ borderWidth: 3, borderColor: ink.base }, i > 0 && styles.over]} />)}
          </View>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.title, { color: ink.ink }]} numberOfLines={2}>{who ? `Hit with ${who}` : 'Your hit'}</Text>
          {livePlace(s) ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, { color: ink.words }]} numberOfLines={1}>{livePlace(s)}</Text> : null}
        </Reanimated.View>
        <Reanimated.View entering={rise(80)} style={{ width: ring, height: ring }}>
          <Svg width={ring} height={ring} style={styles.ring}>
            <Circle cx={ring / 2} cy={ring / 2} r={r} stroke={withAlpha(ink.ink, dark ? 0.14 : 0.08)} strokeWidth={STROKE} fill="none" />
            {share > 0 ? <Circle cx={ring / 2} cy={ring / 2} r={r} stroke={ink.green} strokeWidth={STROKE} strokeLinecap="round" fill="none" strokeDasharray={[round, round]} strokeDashoffset={round * (1 - share)} /> : null}
          </Svg>
          <View style={styles.inRing} accessible accessibilityRole="timer" accessibilityLabel={`${spokenClock(ms)}${state === 'paused' ? ', paused' : state === 'finished' ? ', stopped' : ''}`}>
            <View style={styles.status}>
              {state === 'running' ? <LiveDot size={8} color={ink.green} /> : null}
              <Text maxFontSizeMultiplier={1.1} style={[styles.statusText, { color: ink.words }]}>{state === 'running' ? 'Playing' : state === 'paused' ? 'Paused' : 'Stopped'}</Text>
            </View>
            <Text maxFontSizeMultiplier={1} numberOfLines={1} style={[styles.clock, { color: ink.ink, fontSize: Math.round(ring * (long ? 0.2 : 0.27)), lineHeight: Math.round(ring * 0.32), opacity: state === 'paused' ? 0.55 : 1 }]}>{long ? clockText(ms) : clockText(ms).replace(/^0:/, '')}</Text>
            <Text maxFontSizeMultiplier={1.1} style={[styles.small, { color: ink.words }]} numberOfLines={1}>{ends && state === 'running' ? `Stops at ${startClock({ startedAt: new Date(ends).toISOString() })}` : 'on court'}</Text>
          </View>
        </Reanimated.View>
        {state === 'finished' ? null : (
          <Reanimated.View entering={rise(160)} style={styles.pills}>
            <Pressable accessibilityRole="button" accessibilityLabel={state === 'paused' ? 'Resume session' : 'Pause session'} onPress={() => (state === 'paused' ? actions.resumeLiveSession() : actions.pauseLiveSession())} style={({ pressed }) => [styles.pill, pill, pressed && styles.pressed]}>
              <Ionicons name={state === 'paused' ? 'play' : 'pause'} size={16} color={ink.ink} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.pillText, { color: ink.ink }]}>{state === 'paused' ? 'Resume' : 'Pause'}</Text>
            </Pressable>
            {s.plannedMinutes ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Add 15 minutes" onPress={more} style={({ pressed }) => [styles.pill, pill, pressed && styles.pressed]}>
                <Ionicons name="add" size={18} color={ink.ink} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.pillText, { color: ink.ink }]}>15 min</Text>
              </Pressable>
            ) : null}
          </Reanimated.View>
        )}
        {seen?.shared ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, { color: ink.words }]}>{seen.line}</Text> : null}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <Pressable
          accessibilityRole="button" accessibilityLabel="End for you only" disabled={!!ending} onPress={() => end(true)}
          style={({ pressed }) => [styles.end, { borderColor: withAlpha(ink.ink, 0.22) }, (pressed || !!ending) && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.endText, { color: ink.ink }]} numberOfLines={1}>{ending === 'me' ? 'Ending…' : 'End'}</Text>
        </Pressable>
        <View style={styles.all}><Submit label="End for all" busy={ending === 'all'} busyLabel="Ending…" onPress={() => end(false)} /></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  topButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  topText: { ...typography.bodyStrong },
  body: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  who: { alignItems: 'center', gap: 4 },
  faces: { flexDirection: 'row', marginBottom: 6 },
  over: { marginLeft: -12 },
  title: { ...font('600'), fontSize: 26, lineHeight: 32, letterSpacing: -0.6, textAlign: 'center' },
  small: { ...typography.body, textAlign: 'center' },
  // From the top, clockwise.
  ring: { transform: [{ rotate: '-90deg' }] },
  inRing: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusText: { ...font('600'), fontSize: 14 },
  clock: { ...font('600'), letterSpacing: -1.5, fontVariant: ['tabular-nums'], textAlign: 'center' },
  pills: { flexDirection: 'row', gap: spacing.sm },
  pill: { minHeight: 44, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22 },
  pillText: { ...typography.bodyStrong },
  foot: { width: '100%', maxWidth: 480, alignSelf: 'center', flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  end: { flex: 1, minHeight: 48, borderWidth: 1.5, borderRadius: buttonShape.radius, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center' },
  endText: { ...font('600'), fontSize: 16 },
  all: { flex: 1.7 },
  pressed: { opacity: PRESS_DIM },
});
