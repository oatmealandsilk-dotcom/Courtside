import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import { notKnownAdult } from '@/features/players/age';
import { liveCheckIn } from '@/features/players/checkIn';
import * as haptics from '@/lib/haptics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { AskCard } from '@/features/profile/AskCard';

/**
 * "Your first week" (Oct 20 sweep, R7: "'Finish setting up' covers only
 * camera, goals and calendar. A short list (follow 3, Open to hit, first
 * session, first post) gives day 2 a reason, with no streak pressure").
 *
 * One step at a time under your name on Profile, for a player's first seven
 * days (Dec 31, owner: "This needs a rework too"; it was a green list over
 * your own face, with what was done crossed out). In order:
 *   - Follow 3 players: opens People you may know (setup's own page), which
 *     keeps every suggestion rule (a teen is only ever offered the people
 *     who follow them, an adult never a teen stranger). A teen, or anyone
 *     not known to be an adult, reads "Follow 3 friends". Three seats fill
 *     with the faces of the people you follow.
 *   - Turn on Open to hit: its own sheet. Adults only: a teen's ring is a
 *     place on the map, and teens are kept off strangers' maps, so the list
 *     never nudges them towards it.
 *   - Log your first session: the log sheet. Tennis a watch brought in
 *     counts, so someone with one is never asked.
 *   - Post a clip or ask a question: the composer.
 * What is done is never shown again: its mark fills, with a light buzz, and
 * the next step is there. No Skip (Dec 31, owner: "don’t let them skip so
 * easiey"): a step stays until it is done. Only someone who opened its page
 * and came back without doing it is offered Later, which asks it again after
 * the others, so nobody is stuck on one they can't do yet. No streaks, no
 * countdown; it goes by itself after the first week. Once every step is done
 * it says so, once. Kept per account on this device.
 */

type Step = 'follow' | 'open' | 'session' | 'post';

/** The list's first week. */
const WEEK_MS = 7 * 86_400_000;
/** Follow this many. */
const FOLLOWS = 3;

const key = (id: string) => `courtside-first-week:${id}`;
interface Kept { closed?: boolean; ticked?: Step[]; opened?: boolean; /** Steps whose own page was opened from the card. */ tried?: Step[]; /** Put off with Later: asked again after the rest, in this order. */ later?: Step[] }
/** What this device has already read or written, so Profile opened again knows at once (no wait, nothing swapped in). */
const known = new Map<string, Kept>();
async function read(id: string): Promise<Kept> {
  let k: Kept = {};
  try { const raw = await AsyncStorage.getItem(key(id)); k = raw ? (JSON.parse(raw) as Kept) : {}; } catch { /* nothing kept */ }
  if (!known.has(id)) known.set(id, k);
  return known.get(id)!;
}
async function write(id: string, next: Kept): Promise<void> {
  known.set(id, next);
  try { await AsyncStorage.setItem(key(id), JSON.stringify(next)); } catch { /* the device keeps nothing: it simply shows again */ }
}

/**
 * The step to show on Profile, if any. `inWeek`: it is their first week, so "Make your first move" is never asked beside
 * it or after it (the first step opens that same page). `deciding`: this device's note on the steps is still being read;
 * Profile asks nothing then, so no other card flashes up for a moment before this one (R7 review).
 */
export function useFirstWeek(): { showing: boolean; deciding: boolean; inWeek: boolean; card: React.ReactNode } {
  const { currentUser, currentUserId, followingIds, followRequests, sessions, yourPosts: posts, questions, onboardingComplete, users, lastSeen } = useApp();
  const [kept, setKept] = useState<Kept | null>(() => (currentUserId ? known.get(currentUserId) ?? null : null));
  useEffect(() => {
    setKept(currentUserId ? known.get(currentUserId) ?? null : null);
    if (!currentUserId) return undefined;
    let on = true;
    void read(currentUserId).then((k) => { if (on) setKept(k); });
    return () => { on = false; };
  }, [currentUserId]);

  const adult = !!currentUser && !notKnownAdult(currentUser);
  const joined = currentUser?.joinedAt ? Date.parse(currentUser.joinedAt) : NaN;
  const firstWeek = Number.isFinite(joined) && Date.now() - joined < WEEK_MS;
  const follows = !currentUserId ? 0 : followingIds.length + followRequests.filter((r) => r.fromId === currentUserId).length;
  // The first three you follow (or have asked to), for the seats.
  const people = useMemo(() => {
    const ids = [...followingIds, ...followRequests.filter((r) => r.fromId === currentUserId).map((r) => r.toId)].slice(0, FOLLOWS);
    return ids.map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u);
  }, [followingIds, followRequests, currentUserId, users]);
  // A check-in from the map is Open to hit too, though it is not kept on the profile.
  const openNow = !!currentUser?.openToHitUntil || !!liveCheckIn(lastSeen, currentUserId);
  const done = useMemo(() => {
    const d: Record<Step, boolean> = {
      follow: follows >= FOLLOWS,
      // Ever turned on, not only on right now (it runs out at the end of the day); remembered once seen.
      open: openNow || !!kept?.opened,
      session: !!currentUserId && sessions.some((s) => s.userId === currentUserId),
      post: !!currentUserId && (posts.some((p) => p.authorId === currentUserId && !p.autoLogged && !p.archived) || questions.some((q) => q.authorId === currentUserId)),
    };
    // Once ticked, a row stays ticked (an unfollow does not take it back).
    (kept?.ticked ?? []).forEach((s) => { d[s] = true; });
    return d;
  }, [follows, openNow, kept, currentUserId, sessions, posts, questions]);
  const steps: Step[] = adult ? ['follow', 'open', 'session', 'post'] : ['follow', 'session', 'post'];

  // What this card had not seen done before: drawn in now, then kept as ticked.
  const fresh = useRef<Set<Step>>(new Set());
  useEffect(() => {
    if (!kept || !currentUserId) return;
    const ticked = new Set(kept.ticked ?? []);
    const newly = steps.filter((s) => done[s] && !ticked.has(s));
    const opened = kept.opened || openNow;
    if (!newly.length && opened === !!kept.opened) return;
    newly.forEach((s) => fresh.current.add(s));
    const next = { ...kept, ticked: [...ticked, ...newly], opened };
    setKept(next);
    void write(currentUserId, next);
  }, [kept, done, currentUserId, openNow]); // eslint-disable-line react-hooks/exhaustive-deps

  const inWeek = !!currentUser && onboardingComplete && firstWeek;
  const deciding = inWeek && !kept;
  const none = { showing: false, deciding, inWeek, card: null };
  if (!inWeek || !kept || kept.closed || !currentUserId) return none;
  const count = steps.filter((s) => done[s]).length;
  const all = count === steps.length;
  // What is left: the steps in order, then the ones put off, the longest put off first.
  const later = kept.later ?? [];
  const left = steps.filter((s) => !done[s]).sort((a, b) => later.indexOf(a) - later.indexOf(b));
  const step: Step | undefined = left[0];
  const keep = (change: Partial<Kept>) => { const next = { ...kept, ...change }; setKept(next); void write(currentUserId, next); };
  return {
    showing: true,
    deciding: false,
    inWeek,
    card: <FirstWeekCard step={step} steps={steps} done={done} fresh={fresh.current} people={people} adult={adult}
      onOpen={(s) => { if (!kept.tried?.includes(s)) keep({ tried: [...(kept.tried ?? []), s] }); STEPS[s].go(); }}
      onLater={left.length > 1 && kept.tried?.includes(step) ? () => { haptics.untap(); keep({ later: [...later.filter((x) => x !== step), step], tried: kept.tried?.filter((x) => x !== step) }); } : undefined}
      onClose={() => { haptics.untap(); keep({ closed: true }); }} />,
  };
}

const STEPS: Record<Step, { title: (adult: boolean) => string; line: string; button: string; icon: React.ComponentProps<typeof Ionicons>['name']; go: () => void }> = {
  follow: { title: (adult) => (adult ? 'Follow 3 players' : 'Follow 3 friends'), line: 'See their hits in your feed.', button: 'Find people', icon: 'person-add-outline', go: () => router.push({ pathname: '/first-move', params: { from: 'profile' } }) },
  open: { title: () => 'Say you’re up to hit', line: 'Friends see you’re free to play today.', button: 'I’m up to hit', icon: 'tennisball-outline', go: () => router.push('/open-to-hit') },
  session: { title: () => 'Log your first session', line: 'How long you played, and who with.', button: 'Log a session', icon: 'time-outline', go: () => router.push('/log-session') },
  post: { title: () => 'Post a clip or ask a question', line: 'Show your game, or ask what you’re stuck on.', button: 'New post', icon: 'videocam-outline', go: () => router.push('/compose') },
};

function FirstWeekCard({ step, steps, done, fresh, people, adult, onOpen, onLater, onClose }: { step?: Step; steps: Step[]; done: Record<Step, boolean>; fresh: Set<Step>; people: User[]; adult: boolean; onOpen: (s: Step) => void; onLater?: () => void; onClose: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const count = steps.filter((s) => done[s]).length;
  // One light buzz for each step done, the first time the card shows it.
  const buzzed = useRef(0);
  const news = steps.filter((s) => fresh.has(s)).length;
  useEffect(() => {
    if (news > buzzed.current) haptics.reward();
    buzzed.current = news;
  }, [news]);
  const head = (
    <View accessible accessibilityLabel={`Your first week, ${count} of ${steps.length} done`} style={styles.head}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headText}>Your first week</Text>
      <View style={styles.marks}>{steps.map((s, i) => <Mark key={s} on={i < count} />)}</View>
    </View>
  );
  if (!step) return <AskCard id="all" head={head} title="You’re all set" line="Your feed and map are filling up." icon="checkmark" button="Done" onPress={onClose} />;
  const s = STEPS[step];
  return (
    <AskCard id={step} head={head} title={s.title(adult)} line={s.line} icon={s.icon} button={s.button} onPress={() => onOpen(step)} skip="Later" onSkip={onLater}
      side={step === 'follow' ? <Seats people={people} /> : undefined} />
  );
}

/** One step's mark: it fills from the left when the step has just been done. */
function Mark({ on }: { on: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const reduced = useReducedMotion();
  const fill = useSharedValue(on ? 1 : 0);
  useEffect(() => { fill.value = reduced ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 420, easing: Easing.out(Easing.cubic) }); }, [on, reduced, fill]);
  const look = useAnimatedStyle(() => ({ transform: [{ translateX: -MARK_W * (1 - fill.value) }] }));
  return <View style={styles.mark}><Reanimated.View style={[styles.markFill, look]} /></View>;
}

/** Three seats, filled with the faces of the people you follow. */
function Seats({ people }: { people: User[] }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessible accessibilityLabel={`${people.length} of ${FOLLOWS}`} style={styles.seats}>
      {Array.from({ length: FOLLOWS }, (_, i) => people[i]
        ? <Avatar key={people[i].id} name={people[i].name} seed={people[i].avatarSeed} uri={people[i].avatarUrl} size={SEAT} />
        : <View key={i} style={styles.seat} />)}
    </View>
  );
}

const MARK_W = 18;
const SEAT = 32;

const styleDefinitions = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  headText: { ...typography.small, color: colors.textMuted },
  marks: { flexDirection: 'row', gap: 4 },
  mark: { width: MARK_W, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.border },
  markFill: { width: MARK_W, height: 4, borderRadius: 2, backgroundColor: colors.brand },
  seats: { flexDirection: 'row', gap: 6 },
  // An open seat, as on a hit's card (HitCard openSpot).
  seat: { width: SEAT, height: SEAT, borderRadius: SEAT / 2, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brand, backgroundColor: colors.brandDim },
});
