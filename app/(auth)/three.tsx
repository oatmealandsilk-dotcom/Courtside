import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { plainFoot } from '@/components/plain/Plain';
import { InvitedBy } from '@/components/setup/InvitedBy';
import { Avatar } from '@/components/ui';
import type { ID } from '@/data/types';
import { useStaysPut } from '@/components/setup/StepSwipe';
import { inviteLink } from '@/features/invite/referral';
import { replaceWithStart } from '@/features/navigation/startTab';
import { ASK_MEASURE } from '@/features/onboarding/ask/AskPage';
import { COURT_FOCUS, COURT_PHOTOS } from '@/features/onboarding/ask/courtPhotos';
import { CREAM, DEEP } from '@/features/onboarding/ask/CourtPick';
import { HappeningStack } from '@/features/three/HappeningStack';
import { useHappening } from '@/features/three/happening';
import { FRIENDS_NEEDED, THREE_LOCKS, madeHere, noteMade, noteSent, useThree } from '@/features/three/three';
import * as haptics from '@/lib/haptics';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { NAME_MAX, tidyGroupName } from '@/store/feedGroups';
import { useApp } from '@/store/AppContext';
import { buttonShape, font, radius, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/** How long the button waits for the group before it sends their own invite link instead. */
const GROUP_WAIT_MS = 6000;
/**
 * How long a tap waits for the share sheet to answer. An iPhone never answers when something picked in the sheet was
 * given up, and the button must not stay shut for that: a tap that reaches the page means no sheet is over it.
 */
const SHEET_MS = 5000;
/** A place in the group. */
const SEAT = 64;

/**
 * Two links to get in (features/three): the court they picked, out of focus, with what players are doing landing over it
 * (features/three/happening), and a place for each of two friends. A place is taken as its link is sent. With both, the
 * court comes into focus and the app is open. Someone who was invited sees the same page with Skip under the button.
 */
export default function ThreePage() {
  const space = useGateSpace();
  const still = useReducedMotion();
  const { currentUser, currentUserId, users, feedGroupsOn, actions } = useApp();
  const { group, friends, filled, needed, full, invited, canSay, waiting, skip } = useThree();
  const [late, setLate] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [coding, setCoding] = useState(false);
  const [written, setWritten] = useState<string | null>(null);
  const making = useRef(false);
  const news = useHappening();
  const [room, setRoom] = useState(0);

  // The group is made as the page opens, not on the tap: a browser only opens its share sheet straight from a tap.
  const made = useRef<ID | null>(null);
  const unwanted = useRef(false);
  const make = async () => {
    if (making.current || !currentUser) return;
    making.current = true;
    // A name is on the link's page for anyone who has it: only a known adult's is used.
    const first = currentUser.ageGroup === 'adult' ? currentUser.name.trim().split(/\s+/)[0] : '';
    const named = tidyGroupName(first ? `${first}’s hitting group` : '');
    const name = named && named.length <= NAME_MAX ? named : 'Our hitting group';
    // It didn't go through: their own invite link is sent instead, so nobody is held up by it.
    try { made.current = await actions.createFeedGroup({ name, description: '', ask: false, discoverable: false }); } catch { setLate(true); return; }
    if (unwanted.current) void actions.leaveFeedGroup(made.current).catch(() => undefined);
    else if (currentUserId) noteMade(currentUserId, made.current);
  };
  // Read again first: a friend's group whose code they gave in setup was joined on the server a moment ago (migration 311).
  const [read, setRead] = useState(false);
  useEffect(() => { void actions.loadFeedGroups({ fresh: true }).catch(() => undefined).finally(() => setRead(true)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (read && waiting && feedGroupsOn === true && !group) void make(); }, [read, waiting, feedGroupsOn, !group]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => setLate(true), GROUP_WAIT_MS); return () => clearTimeout(t); }, []);

  const before = useRef(filled);
  useEffect(() => {
    if (filled > before.current) { if (full) haptics.reward(); else haptics.commit(); }
    before.current = filled;
  }, [filled, full]);

  // Friends who joined a moment ago are not in the app's people yet.
  const unknown = [...friends, ...(group?.members ?? []).map((m) => m.id)].filter((id) => !users.some((u) => u.id === id)).join();
  useEffect(() => { if (unknown) void actions.loadPeople(unknown.split(',')); }, [unknown]); // eslint-disable-line react-hooks/exhaustive-deps

  // The group's code goes on its link, for a friend who gets the iPhone app. Undefined while it is asked; without one the link still works.
  const groupId = group?.id ?? null;
  const [code, setCode] = useState<{ of: ID; code: string | null } | null>(null);
  useEffect(() => {
    if (!groupId) return undefined;
    let live = true;
    void actions.groupInviteCode(groupId).then((c) => { if (live) setCode({ of: groupId, code: c }); });
    return () => { live = false; };
  }, [groupId]); // eslint-disable-line react-hooks/exhaustive-deps
  const coded = code && code.of === groupId ? code : null;

  const link = !currentUser ? null : group ? (coded || late ? shareLink('group', group.id, currentUser.handle, coded?.code) : null) : late || feedGroupsOn === false ? inviteLink(currentUser.handle) : null;
  const busy = useRef(false);
  const sends = useRef(0);
  const send = async () => {
    if (!link || busy.current) return;
    busy.current = true;
    haptics.tap();
    setSharing(true);
    const turn = ++sends.current;
    const free = () => { if (turn === sends.current) { busy.current = false; setSharing(false); } };
    const wait = setTimeout(free, SHEET_MS);
    try {
      const said = await shareOutside('Join my hitting group on CourtSide', link);
      // Nothing could be shared or copied: the link is written on the page, to send by hand.
      if (said?.includes(link)) { setWritten(link); noteSent(currentUserId); }
      // Null: the share sheet was closed without sending.
      else if (said !== null) { if (said) showToast({ title: said, icon: 'link-outline' }); noteSent(currentUserId); }
    } catch {
      // No share sheet and nothing may be copied: the link is written on the page, to send by hand.
      setWritten(link);
      noteSent(currentUserId);
    } finally { clearTimeout(wait); free(); }
  };

  const left = useRef(false);
  useStaysPut();
  const go = () => { if (left.current) return; left.current = true; replaceWithStart(); };
  const leave = () => {
    // The group made for a link that was never sent goes with it: one still being made as soon as it is there, and one
    // made before the page was loaded again, while nobody else is in it.
    if (made.current && !filled) void actions.leaveFeedGroup(made.current).catch(() => undefined);
    else if (!filled) {
      unwanted.current = true;
      const alone = group?.members.length === 1 ? group.id : null;
      if (alone && currentUserId) void madeHere(currentUserId).then((id) => (id === alone ? actions.leaveFeedGroup(alone) : undefined)).catch(() => undefined);
    }
    skip();
    go();
  };
  // Nothing to ask (an account this never asked, or one already let in): into the app. Once this page is in front: under
  // Settings as you logged out there, it opened over the log in page.
  const inFront = useIsFocused();
  useEffect(() => { if (inFront && waiting === false && !full) go(); }, [inFront, waiting, full]);

  if (!currentUser) return <View style={styles.root} />;
  // Someone's code gets them in (owner, Dec 26: "If they use someone’s code as well they can get in"), for whoever passed
  // "Who invited you?" by in setup.
  if (coding && !full) return <InvitedBy lead="Add their whole code or @username and you’re in." search={actions.searchInviteCodes} preview={actions.previewInviteCode} claim={(code) => actions.claimInviteCode(code, true)} skipLabel="Back" onDone={(claimed, late) => { if (claimed || late) leave(); else setCoding(false); }} />;

  const byId = new Map(users.map((u) => [u.id, u]));
  const nameOf = (id: ID) => byId.get(id)?.name.split(' ')[0] ?? 'A friend';
  // A friend's group, joined from their link.
  const joined = !!group && !group.members.some((m) => m.id === currentUserId && m.admin);
  const maySkip = invited || !THREE_LOCKS;
  const surface = currentUser.profile?.preferredSurface ?? 'hard';
  const photo = COURT_PHOTOS[surface] ?? COURT_PHOTOS.hard;
  // The part of the picture kept on any screen, as on "Pick your court".
  const place = { top: COURT_FOCUS[surface] ?? COURT_FOCUS.hard, left: '50%' } as const;
  const rise = (i: number) => (still ? undefined : FadeInDown.delay(120 + i * 70).duration(480).easing(EASE_OUT));
  // Whoever runs it (else anyone in it), beside them.
  const host = joined ? (group.members.find((m) => m.admin && m.id !== currentUserId) ?? group.members.find((m) => m.id !== currentUserId))?.id : undefined;
  const title = joined ? `You’re in ${group.name}` : full ? 'You’re in' : filled ? 'One more to go' : maySkip ? 'Invite two friends to your group' : 'Invite two friends';
  const lead = joined ? (full ? 'Your friend lands in the group with you.' : group.members.length > 2 ? 'Know someone else who’d hit with you all?' : 'Know someone else who’d hit with you two?')
    : full ? 'Friends who join from your link land in your hitting group.'
    : filled ? (maySkip ? 'Send your link to one more friend.' : 'Send your link to one more friend and you’re in.')
    : maySkip ? 'Send your link to two people you’d hit with. They land in a hitting group with you.' : 'CourtSide opens once you’ve sent your link to two people you’d hit with.';

  return (
    <View style={styles.root}>
      <StatusBar style="light" animated />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <Image source={photo} style={styles.photo} contentFit="cover" contentPosition={place} priority="high" />
        {full || joined ? null : (
          <Animated.View exiting={still ? undefined : FadeOut.duration(900).easing(EASE_OUT)} style={StyleSheet.absoluteFill}>
            <Image source={photo} blurRadius={18} style={[styles.photo, styles.glass]} contentFit="cover" contentPosition={place} priority="high" />
            <View style={[StyleSheet.absoluteFill, styles.veil]} />
          </Animated.View>
        )}
        <LinearGradient colors={['rgba(16,34,25,0)', 'rgba(16,34,25,0.5)', 'rgba(16,34,25,0.9)']} locations={[0, 0.42, 1]} style={styles.shadeFoot} />
      </View>

      <View style={[styles.fill, { paddingTop: space.top }]} onLayout={(e) => setRoom(e.nativeEvent.layout.height - space.top)} pointerEvents="none">
        {!full && !joined && THREE_LOCKS && news.items.length ? <HappeningStack items={news.items} span={news.span} room={room} open={false} /> : null}
      </View>

      <ScrollView style={styles.foot} contentContainerStyle={[styles.column, { paddingBottom: plainFoot(space.footer - spacing.md) }]} bounces={false} showsVerticalScrollIndicator={false}>
        <Animated.View key={title} entering={rise(0)} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{title}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text>
        </Animated.View>
        {/* The three places in the group: theirs, and one for each link. */}
        <Animated.View entering={rise(1)} style={styles.seats}>
          <View style={styles.seat}>
            <Avatar uri={currentUser.avatarUrl} name={currentUser.name} seed={currentUser.avatarSeed ?? currentUser.id} size={SEAT} />
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={styles.name}>You</Text>
          </View>
          {[...(host ? [host] : []), ...Array.from({ length: needed }, () => null)].map((member, at) => {
            const i = host ? at - 1 : at;
            const id = member ?? friends[i];
            const u = id ? byId.get(id) : undefined;
            const taken = !!member || i < filled;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={id ? `${nameOf(id)} joined` : taken ? `Friend ${i + 1}, link sent` : `Invite friend ${i + 1}`} disabled={taken || !link} onPress={() => { void send(); }} style={({ pressed }) => [styles.seat, pressed && { opacity: PRESS_DIM }]}>
                {id ? <Avatar uri={u?.avatarUrl} name={u?.name ?? 'A friend'} seed={u?.avatarSeed ?? id} size={SEAT} /> : (
                  <View style={styles.empty}>
                    {taken
                      ? <Animated.View entering={still ? undefined : FadeIn.duration(320).easing(EASE_OUT)} style={styles.sent}><Ionicons name="checkmark" size={28} color={DEEP} /></Animated.View>
                      : <Ionicons name="add" size={26} color={CREAM} />}
                  </View>
                )}
                <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CHROME} style={[styles.name, !taken && styles.soft]}>{id ? nameOf(id) : taken ? 'Sent' : 'Invite'}</Text>
              </Pressable>
            );
          })}
        </Animated.View>
        {written ? <Text selectable maxFontSizeMultiplier={TextScale.CARD} style={styles.written}>{`Share this link:\n${written}`}</Text> : null}
        <Animated.View entering={rise(2)}>
          <Pressable accessibilityRole="button" accessibilityLabel={full ? 'Enter CourtSide' : 'Send my link'} disabled={!full && (!link || sharing)} onPress={() => { if (full) go(); else void send(); }} style={({ pressed }) => [styles.go, pressed && { opacity: PRESS_DIM }]}>
            {!full && !link ? <ActivityIndicator color={DEEP} /> : <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.goText}>{full ? 'Enter CourtSide' : 'Send my link'}</Text>}
          </Pressable>
          {/* The same room with nothing in it once they are in, so the button stays where it was. */}
          <View style={[styles.under, !maySkip && canSay && styles.underTwo]}>
            {full ? null : maySkip ? <Quiet label="Skip for now" onPress={leave} /> : (
              <>
                {/* Said where they would stop (owner, Dec 27: "a text … that says if you’re invited you don’t have to refer two people"). */}
                {canSay ? <Quiet before="Invited by someone?" label="Add them and skip this" onPress={() => setCoding(true)} /> : null}
                <Quiet label="Settings" onPress={() => router.push('/settings')} />
              </>
            )}
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/** A quieter way on, as words under the button. */
function Quiet({ before, label, onPress }: { /** Said first, the label then standing out from it; where they don't fit on one line, the label goes under it whole. */ before?: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={before ? `${before} ${label}` : label} onPress={onPress} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESS_DIM }]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>{before ? <>{before} <Text style={styles.quietStrong}>{label.replace(/ /g, '\u00A0')}</Text></> : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: DEEP, overflow: 'hidden' },
  fill: { flex: 1 },
  photo: { width: '100%', height: '100%' },
  // A little larger than the screen, so the blur has no pale edge.
  glass: { transform: [{ scale: 1.1 }] },
  veil: { backgroundColor: 'rgba(16,34,25,0.58)' },
  shadeFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '58%' },
  foot: { flexGrow: 0, flexShrink: 1 },
  column: { width: '100%', maxWidth: ASK_MEASURE, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.lg },
  title: { ...typography.display, fontSize: 34, lineHeight: 40, color: CREAM },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: 'rgba(255,253,246,0.86)', marginTop: spacing.xs },
  seats: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.xl, marginBottom: spacing.xl },
  seat: { width: SEAT, alignItems: 'center', gap: spacing.sm },
  empty: { width: SEAT, height: SEAT, borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(255,253,246,0.5)', backgroundColor: 'rgba(16,34,25,0.22)', alignItems: 'center', justifyContent: 'center' },
  sent: { position: 'absolute', top: -1, left: -1, width: SEAT, height: SEAT, borderRadius: radius.pill, backgroundColor: CREAM, alignItems: 'center', justifyContent: 'center' },
  name: { ...typography.small, color: CREAM },
  soft: { color: 'rgba(255,253,246,0.74)' },
  written: { ...typography.small, color: CREAM, marginBottom: spacing.md },
  go: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: buttonShape.radius, backgroundColor: CREAM },
  goText: { ...font('600'), fontSize: 16, lineHeight: 21, color: DEEP },
  under: { minHeight: 44, marginTop: spacing.xs, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  quiet: { minHeight: 44, maxWidth: '100%', paddingHorizontal: spacing.sm, justifyContent: 'center' },
  // Room for the line about being invited and Settings under it.
  underTwo: { minHeight: 88, flexDirection: 'column', flexWrap: 'nowrap' },
  quietStrong: { ...font('600'), color: CREAM },
  quietText: { textAlign: 'center', ...typography.small, fontSize: 15, lineHeight: 20, color: 'rgba(255,253,246,0.8)' },
});
