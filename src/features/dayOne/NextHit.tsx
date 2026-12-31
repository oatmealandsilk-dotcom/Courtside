import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeInDown, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HitCard } from '@/components/HitCard';
import { InkButton, TextAction, plainFoot } from '@/components/plain/Plain';
import { Press } from '@/components/Press';
import { StillComing } from '@/components/StillComing';
import { Avatar } from '@/components/ui';
import type { HitRequest, ID, User } from '@/data/types';
import { DISCOVER } from '@/features/community/communityMapLook';
import { isAnytime } from '@/features/hits/anytime';
import { EVERYONE_FRIENDS_LINE, HIT_FRIENDS, invitesOver, isHitOpen, spotsFor } from '@/features/hits/audience';
import { isFlexibleHit } from '@/features/hits/flexible';
import { hitTime } from '@/features/hits/format';
import { InvitePlayersPage } from '@/features/hits/InvitePlayers';
import { sendHitInvites } from '@/features/hits/sendInvites';
import { chatLockNote, named } from '@/features/messages/groups';
import { NEW_BAR, newBarFoot } from '@/features/navigation/tabBarLook';
import { forced } from '@/features/noBoxes/demoForce';
import { AskGlow } from '@/features/onboarding/ask/AskGlow';
import { usePeoplePicks } from '@/features/people/usePeoplePicks';
import { notKnownAdult } from '@/features/players/age';
import { surfaceOf } from '@/features/players/tennisProfile';
import { hitShareText } from '@/features/share/shareText';
import { levelLabel, levelsClose } from '@/lib/badges';
import * as haptics from '@/lib/haptics';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useResponsive } from '@/lib/useResponsive';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { CourtScene, type Across } from './court/CourtScene';
import { DayOnePage, type PathProps } from './DayOnePage';
import { JoinedHit, soonDay, useNearHits } from './HitsPath';

const NOBODY: ID[] = [];

/** "Tomorrow", "Saturday": a day at the start of a line. */
const dayName = (hit: HitRequest) => { const d = soonDay(hit.startsAt); return d.charAt(0).toUpperCase() + d.slice(1); };
const whenOf = (hit: HitRequest) => (isAnytime(hit.startsAt) ? 'Any time' : hitTime(hit.startsAt));

type Stage = 'plus' | 'who' | 'planned';
/** Players who take a turn across the net, and rows under "Who's it with?". */
const TURNS = 3;
/** The panel's own round top, and how much of the page it may take. */
const PANEL_CORNER = 24;
const PANEL_MOST = 0.68;
/** The list closes first: on an iPhone a page opened over one still closing can go down with it (as notifications/goTo waits). */
const LIST_GONE_MS = 340;
const NO_ONE: Map<ID, string> = new Map();

/** Players near them, for the court and the rows under it: the ones the app would offer anyway (usePeoplePicks), never a coach, a stranger to someone not known to be an adult, or anyone far off. */
function useAcross(teen: boolean) {
  const { currentUser, users, followingIds, followEdges, mutedIds, currentUserId } = useApp();
  const { picks } = usePeoplePicks();
  return useMemo(() => {
    if (teen) {
      // Only friends: they follow each other.
      const friends = users.filter((u) => u.id !== currentUserId && followingIds.includes(u.id) && !mutedIds.includes(u.id) && followEdges.some((e) => e.followerId === u.id && e.followingId === currentUserId));
      return { near: friends.slice(0, TURNS).map((user) => ({ user, name: user.name.split(' ')[0], line: '' })), close: 0 };
    }
    if (!picks) return { near: null, close: 0 };
    if (forced('day-one-quiet')) return { near: [], close: 0 };
    const own = currentUser?.profile;
    const local = picks.filter((p) => p.section !== 'coaches' && !mutedIds.includes(p.user.id) && /mi away|^Plays in/.test(p.meta));
    const fit = local.filter((p) => !!own && !!p.user.profile && levelsClose(own, p.user.profile));
    const list = [...fit, ...local.filter((p) => !fit.includes(p))].slice(0, TURNS);
    return { near: list.map((p) => ({ user: p.user, name: p.user.name.split(' ')[0], line: [p.user.profile ? levelLabel(p.user.profile, ', ') : '', /mi away/.test(p.meta) ? p.meta.replace(' away', '') : ''].filter(Boolean).join(', '), where: p.meta })), close: fit.length };
  }, [teen, picks, users, followingIds, followEdges, mutedIds, currentUserId, currentUser?.profile]);
}

/**
 * The next hit, on their own court (features/dayOne/court). One scene for all of it: players near them take turns across the
 * net and the other end is left empty; the + (standing where the tab bar's does, looking the same, opening the same Create
 * box) schedules the hit; whoever is asked lands across the net; then it is set. Only the panel's words change. On a
 * computer, where there is no tab bar, the + is a button that opens Schedule a hit itself.
 */
export function NextHitScene({ stage, hit, covered, away, linked, onPlus, onAdding, onNear, onNotYet, onSent, onNobody, onLater, onMore, onDone }: {
  stage: Stage;
  /** Their hit, once it is up. */
  hit?: HitRequest;
  /** The Create box, or what it opened, is over this page: the app's own bar shows then, so this one steps aside. */
  covered: boolean;
  /** Another page of the first day has slid over this one. */
  away: boolean;
  /** A link went out. */
  linked: boolean;
  /** `ask`: who it is for, picked first in the empty end of the court. */
  onPlus: (straight: boolean, ask?: ID[]) => void;
  /** The list of who to add has opened: nothing takes this page's place under it. */
  onAdding: () => void;
  /** Open hits to join, when there are some. */
  onNear: () => void;
  onNotYet: () => void;
  onSent: (by: 'invite' | 'link') => void;
  onNobody: () => void;
  onLater: () => void;
  onMore: () => void;
  onDone: PathProps['onDone'];
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, users } = useApp();
  const { isPhone, height, width } = useResponsive();
  const insets = useSafeAreaInsets();
  const teen = !currentUser || notKnownAdult(currentUser);
  const { near, close } = useAcross(teen);
  const [open, setOpen] = useState(false);
  // The empty end, tapped: who to add. Then the time and the court, with them on it.
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<ID[]>([]);
  const add = () => { haptics.tap(); onAdding(); setAdded([]); setAdding(true); };
  const nearIds = useMemo(() => (near ?? []).flatMap((n) => (n.user ? [n.user.id] : [])), [near]);
  // How tall each stage's words are: the panel stands that far up, and moves from one to the next.
  const [tall, setTall] = useState<Partial<Record<Stage, number>>>({});
  const most = Math.round(height * PANEL_MOST);
  const up = Math.min(tall[stage] ?? tall.plus ?? 0, most);
  const base = Math.min(tall.plus ?? tall[stage] ?? 0, most);
  const y = useSharedValue(most);
  useEffect(() => { if (up) y.value = withTiming(most - up, { duration: 620, easing: Easing.bezier(0.22, 1, 0.36, 1) }); }, [up, most, y]);
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  // The last words can stand taller than the first: the court rises with them, or they'd cover your own face.
  const over = stage === 'planned' && base ? Math.min(64, Math.max(0, up - base)) : 0;
  const rise = useSharedValue(0);
  useEffect(() => { rise.value = withTiming(-over, { duration: 620, easing: Easing.bezier(0.22, 1, 0.36, 1) }); }, [over, rise]);
  const court = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }] }));
  const focused = useIsFocused();

  const joined = hit?.joinedIds.flatMap((id) => users.find((u) => u.id === id) ?? []) ?? [];
  const asked = (hit?.invitedIds ?? []).filter((id) => !hit?.joinedIds.includes(id)).flatMap((id) => users.find((u) => u.id === id) ?? []);
  const friend = joined[0] ?? asked[0];
  const across: Across | null = stage !== 'planned' ? null
    : friend ? { user: friend, name: friend.name.split(' ')[0], line: joined.length ? 'is in' : 'asked' }
      : linked ? { name: 'Your friend', line: 'link sent' } : null;
  const wide = Math.min(width, STAGE_WIDEST);
  const foot = height - base;
  const words = (at: Stage) => ({ onLayout: (e: LayoutChangeEvent) => { const h = Math.round(e.nativeEvent.layout.height); setTall((was) => (was[at] === h ? was : { ...was, [at]: h })); } });
  if (!currentUser) return <View style={styles.root} />;
  return (
    <View style={styles.root}>
      {focused && !away ? <StatusBar style="light" animated /> : null}
      <View style={[styles.stage, { width: wide }]}>
        {base ? (
          <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, court]}><CourtScene
            surface={surfaceOf(currentUser.profile) ?? 'hard'} width={wide} top={insets.top + 72} foot={foot}
            me={currentUser} near={near} across={across} isIn={joined.length > 0} paused={covered || away} onOpen={() => setOpen(true)} onAdd={stage === 'plus' ? add : undefined}
          /></Animated.View>
        ) : null}
        <Animated.View style={[styles.panel, { height: most }, panel]}>
          <View style={styles.glow}><AskGlow strength={1.5} /></View>
          <ScrollView key={stage} style={{ maxHeight: most }} scrollEnabled={(tall[stage] ?? 0) > most} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Animated.View entering={FadeInDown.delay(stage === 'plus' ? 200 : 160).duration(380).easing(EASE_OUT)} {...words(stage)}>
              {stage === 'plus' ? <PlusWords teen={teen} near={near} close={close} lit={open} covered={covered} onPlus={onPlus} onNear={onNear} onNotYet={onNotYet} /> : null}
              {stage === 'who' && hit ? <WhoWords hit={hit} teen={teen} near={near ?? []} onSent={onSent} onNobody={onNobody} onLater={onLater} /> : null}
              {stage === 'planned' && hit ? <SetWords hit={hit} teen={teen} linked={linked} joined={joined} asked={asked} onMore={onMore} onDone={onDone} isPhone={isPhone} /> : null}
            </Animated.View>
          </ScrollView>
        </Animated.View>
      </View>
      <InvitePlayersPage
        visible={adding} focus={false} onClose={() => setAdding(false)} picked={added} onPicked={setAdded} first={nearIds} today={false}
        asks={{ taken: NO_ONE, groups: !teen, act: 'Pick a time', firstTitle: teen ? 'Your friends' : 'Near you', send: async () => { setAdding(false); await new Promise((r) => { setTimeout(r, LIST_GONE_MS); }); onPlus(true, added); return ''; } }}
      />
    </View>
  );
}

function PlusWords({ teen, near, close, lit, covered, onPlus, onNear, onNotYet }: { teen: boolean; near: Across[] | null; close: number; /** The other end stands empty: the + asks to be tapped. */ lit: boolean } & Pick<React.ComponentProps<typeof NextHitScene>, 'covered' | 'onPlus' | 'onNear' | 'onNotYet'>) {
  const styles = useThemedStyles(styleDefinitions);
  const { isPhone, width } = useResponsive();
  const space = useGateSpace();
  const insets = useSafeAreaInsets();
  const { hits } = useNearHits();
  // One thing to do, said plainly (owner, Dec 31: "There should always be a clear objective and a clear button to click").
  // The empty end of the court says its own ("Add someone").
  const how = isPhone ? 'Tap + to set it up.' : 'Pick a time to set it up.';
  const lead = teen || close < 2 ? how : `${close} players near you are around your level.\n${how}`;
  return (
    <View style={{ paddingBottom: isPhone ? newBarFoot(insets.bottom || 12) : plainFoot(space.footer - spacing.md) }}>
      <View style={styles.words}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Who’s your next hit with?</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text>
        <View style={styles.ways}>
          {hits.length ? <Press dip accessibilityRole="button" onPress={() => { haptics.tap(); onNear(); }} style={styles.see}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.askWord}>{teen ? 'See your friends’ hits' : width < 360 ? 'Open hits' : 'See open hits near you'}</Text></Press> : null}
          <TextAction label="Skip for now" tone="muted" style={styles.flush} onPress={onNotYet} />
        </View>
      </View>
      <View style={styles.foot}>
        {isPhone ? <PlusBar hidden={covered} lit={lit} onPlus={() => onPlus(false)} /> : <InkButton label="Schedule a hit" onPress={() => onPlus(true)} style={styles.wide} />}
      </View>
    </View>
  );
}

const TABS: { label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { label: 'Community', icon: 'people-outline' },
  DISCOVER ? { label: 'Discover', icon: 'compass-outline' } : { label: 'Feed', icon: 'play-circle-outline' },
  { label: 'Coaching', icon: 'clipboard-outline' },
  { label: 'Profile', icon: 'person-outline' },
];

/** The tab bar as a picture, its + the one thing lit and the one thing to tap. */
function PlusBar({ hidden, lit, onPlus }: { hidden: boolean; lit: boolean; onPlus: () => void }) {
  const { width } = useResponsive();
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    if (still || !lit) return undefined;
    ring.value = withRepeat(withTiming(1, { duration: 1500 }), -1, false);
    return () => cancelAnimation(ring);
  }, [still, lit, ring]);
  const spread = useAnimatedStyle(() => ({ opacity: !lit ? 0 : still ? 0.22 : 0.4 * (1 - ring.value), transform: [{ scale: still ? 1.3 : 1 + ring.value * 0.62 }] }), [lit, still]);
  const tab = (t: (typeof TABS)[number]) => (
    <View key={t.label} style={styles.tab} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Ionicons name={t.icon} size={22} color={colors.textMuted} />
      <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.tabWord, width < 360 && styles.tabWordTight]}>{t.label}</Text>
    </View>
  );
  return (
    <View style={[styles.bar, hidden && styles.gone]}>
      {TABS.slice(0, 2).map(tab)}
      <View style={styles.plusSlot}>
        <Animated.View pointerEvents="none" style={[styles.ring, spread]} />
        <Press dip accessibilityRole="button" accessibilityLabel="Create" accessibilityHint="Opens Schedule a hit" hitSlop={10} onPress={() => { haptics.tap(); onPlus(); }} style={styles.plus}>
          <Ionicons name="add" size={26} color={colors.brandInk} />
        </Press>
      </View>
      {TABS.slice(2).map(tab)}
    </View>
  );
}

/** Sends the hit's link outside the app: whoever opens it and makes an account is in. Someone not known to be an adult never sends where they play. */
async function sendLink(hit: HitRequest, me: User | null | undefined, teen: boolean): Promise<boolean> {
  try {
    const words = teen ? `Want to hit ${soonDay(hit.startsAt)}? Find me on CourtSide` : hitShareText(hit, me ?? undefined, me?.id ?? null);
    const said = await shareOutside(words, shareLink('hit-request', hit.id, me?.handle));
    if (said) showToast({ title: said, icon: 'link-outline' });
    return said !== null;
  } catch { return false; }
}

/** The hit is up: who is it with? Someone near, anyone here by name, or a link for someone who isn't. One tap asks. */
function WhoWords({ hit, teen, near, onSent, onNobody, onLater }: { hit: HitRequest; teen: boolean; near: Across[] } & Pick<React.ComponentProps<typeof NextHitScene>, 'onSent' | 'onNobody' | 'onLater'>) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  const { currentUser, users, actions } = useApp();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ID[]>([]);
  const [asking, setAsking] = useState<ID | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const taken = useMemo(() => new Map<ID, string>([...(hit.invitedIds ?? []).map((id): [ID, string] => [id, 'Already invited']), ...hit.joinedIds.map((id): [ID, string] => [id, 'Already in'])]), [hit.invitedIds, hit.joinedIds]);
  const canAsk = !invitesOver(hit);
  // A link opens only what anyone may join: a hit for invites only stays between the people asked.
  const canLink = isHitOpen(hit) && !hit.groupOnly;
  const link = async () => { haptics.tap(); if (await sendLink(hit, currentUser, teen)) { setOpen(false); onSent('link'); } };
  const send = async () => {
    const failed = await sendHitInvites(hit.id, picked, users, actions, true);
    if (!failed) { setOpen(false); onSent('invite'); }
    return failed;
  };
  // Straight from their row: the same checks as the list behind the search box, then the invite itself.
  const ask = async (u: User) => {
    if (asking) return;
    haptics.tap();
    setNote(null);
    setAsking(u.id);
    const can = actions.canMessage(u.id) || (await actions.reachNow(u.id).catch(() => false));
    const failed = can ? await sendHitInvites(hit.id, [u.id], users, actions, true) : chatLockNote(named(u, users));
    setAsking(null);
    if (failed) setNote(failed); else onSent('invite');
  };
  const rows = canAsk ? near.flatMap((n) => (n.user && !taken.has(n.user.id) ? [n.user] : [])) : [];
  const lineOf = (u: User) => [u.profile ? levelLabel(u.profile, ', ') : '', near.find((n) => n.user?.id === u.id)?.where].filter(Boolean).join(', ');
  return (
    <View style={[styles.words, { paddingBottom: space.footer }]}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Who’s it with?</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{`${dayName(hit)}, ${whenOf(hit).toLowerCase()}.${teen ? ` ${EVERYONE_FRIENDS_LINE}` : ''}`}</Text>
      <View style={styles.rows}>
        {canAsk ? (
          <Press dip accessibilityRole="button" accessibilityLabel="Search players to invite" onPress={() => { haptics.tap(); setPicked([]); setOpen(true); }} style={styles.search}>
            <Ionicons name="search" size={19} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.searchWord}>Name or @username</Text>
          </Press>
        ) : null}
        {rows.map((u) => (
          <View key={u.id} style={styles.person}>
            <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={44} />
            <View style={styles.linkWords}>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>{u.name}</Text>
              {lineOf(u) ? <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{lineOf(u)}</Text> : null}
            </View>
            <Press dip accessibilityRole="button" accessibilityLabel={`Ask ${u.name}`} accessibilityState={{ busy: asking === u.id }} disabled={!!asking} hitSlop={6} onPress={() => { void ask(u); }} style={[styles.ask, asking === u.id && styles.asking]}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.askWord}>Ask</Text>
            </Press>
          </View>
        ))}
        {canLink ? (
          <Press dip accessibilityRole="button" accessibilityLabel="Not on CourtSide yet? Send them a link to this hit" onPress={() => { void link(); }} style={styles.person}>
            <View style={styles.disc}><Ionicons name="paper-plane-outline" size={20} color={colors.text} /></View>
            <View style={styles.linkWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>Someone not on CourtSide</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{teen ? 'They can join once you follow each other' : 'Text them a link to this hit'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </Press>
        ) : null}
      </View>
      {note ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.note}>{note}</Text> : null}
      <View style={styles.quietWay}>{teen ? <TextAction label="Not sure yet" tone="muted" onPress={onLater} /> : <TextAction label="Nobody in mind? See who’s near" tone="muted" onPress={onNobody} />}</View>
      <InvitePlayersPage
        visible={open} focus onClose={() => setOpen(false)} picked={picked} onPicked={setPicked} first={NOBODY} today={soonDay(hit.startsAt) === 'today'}
        asks={{ send, taken, groups: false, link: canLink ? () => { void link(); } : undefined }}
      />
    </View>
  );
}

/** Nobody in mind: the open hits near them, and what their own is doing meanwhile. With no hit of their own, only the ones to join. */
export function NearPage({ mine, onBack, onDone, onNext }: { mine?: HitRequest; onBack: () => void; onDone: PathProps['onDone']; /** On, having joined none. */ onNext: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const teen = !currentUser || notKnownAdult(currentUser);
  const { offered, hits, inHit } = useNearHits();
  if (inHit) return <JoinedHit hit={inHit} onDone={onDone} />;
  const open = !!mine && isHitOpen(mine) && !mine.groupOnly;
  const yours = mine ? (open ? `Your hit ${soonDay(mine.startsAt)} is up too, and players nearby can join it.` : `Your hit ${soonDay(mine.startsAt)} is only for the people you ask.`) : '';
  return (
    <DayOnePage
      step="near" title={!offered || hits.length ? (teen ? 'Your friends’ hits' : 'Hits near you') : 'You’re first'} onBack={onBack}
      lead={!offered ? undefined : hits.length ? `Join one.${yours ? ` ${yours}` : ''}` : `No other open hits near you right now. ${yours}`.trim()}
      main={mine ? { label: 'Done', onPress: onNext } : undefined} quiet={mine ? undefined : { label: 'Skip for now', onPress: onNext }}
    >
      {!offered ? <StillComing /> : <View>{hits.map(({ hit, miles }) => <View key={hit.id} style={styles.row}><HitCard hit={hit} miles={miles} flat /></View>)}</View>}
    </DayOnePage>
  );
}

/** Set: when, where, and who it is waiting on. */
function SetWords({ hit, teen, linked, joined, asked, onMore, onDone, isPhone }: { hit: HitRequest; teen: boolean; linked: boolean; joined: User[]; asked: User[]; isPhone: boolean } & Pick<React.ComponentProps<typeof NextHitScene>, 'onMore' | 'onDone'>) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const space = useGateSpace();
  const firsts = asked.map((u) => u.name.split(' ')[0]);
  const place = isFlexibleHit(hit) ? '' : `${hit.place.name}. `;
  const lead = joined.length ? `You and ${joined[0].name.split(' ')[0]}${isFlexibleHit(hit) ? '. Pick a court together in your chat.' : `, ${hit.place.name}.`}`
    : asked.length ? `${place}We’ll tell you when ${firsts.length > 2 ? 'they answer' : `${firsts.join(' and ')} ${firsts.length === 1 ? 'answers' : 'answer'}`}.`
      : linked ? `${place}We’ll tell you the moment they’re in.`
        : isHitOpen(hit) ? `${place}${teen ? `${HIT_FRIENDS.charAt(0).toUpperCase()}${HIT_FRIENDS.slice(1)}` : 'Players nearby'} can see it. We’ll tell you when someone’s in.` : `${place}Invite someone whenever you’re ready.`;
  const left = spotsFor(hit, currentUser?.id ?? null) > 0;
  return (
    <View style={[styles.words, { paddingBottom: isPhone ? space.footer : plainFoot(space.footer - spacing.md) }]}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{`${dayName(hit)}, ${whenOf(hit).toLowerCase()}`}</Text>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>{lead}</Text>
      <InkButton label="See my hit" onPress={() => onDone(() => router.push(`/hit-request/${hit.id}`))} style={styles.main} />
      <View style={styles.quietWay}>{left ? <TextAction label={asked.length || linked ? 'Ask someone else too' : 'Ask someone'} tone="muted" onPress={onMore} /> : <TextAction label="See the map" tone="muted" onPress={() => onDone()} />}</View>
    </View>
  );
}

const STAGE_WIDEST = 520;
const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  stage: { flex: 1, alignSelf: 'center', overflow: 'hidden' },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: PANEL_CORNER, borderTopRightRadius: PANEL_CORNER, backgroundColor: colors.bg, overflow: 'hidden' },
  glow: { position: 'absolute', top: 0, left: 0, right: 0 },
  words: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  title: { ...typography.display, fontSize: 26, lineHeight: 32, color: colors.text },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: 4 },
  ways: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.md },
  // Its words on the title's own edge.
  flush: { marginHorizontal: -spacing.md },
  foot: { alignItems: 'center', paddingHorizontal: NEW_BAR.side },
  main: { alignSelf: 'stretch', marginTop: spacing.xl },
  quietWay: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.xs },
  rows: { marginTop: spacing.lg, gap: 2 },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 62, paddingVertical: 8 },
  ask: { height: 36, minWidth: 64, paddingHorizontal: 14, borderRadius: 10, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  asking: { opacity: PRESS_DIM },
  askWord: { ...typography.smallStrong, color: colors.text },
  see: { height: 40, paddingHorizontal: 14, borderRadius: 10, ...buttonShape.curve, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  note: { ...typography.small, lineHeight: 19, color: colors.text, marginTop: spacing.sm },
  wide: { alignSelf: 'stretch' },
  bar: { alignSelf: 'stretch', height: NEW_BAR.height, borderRadius: NEW_BAR.height / 2, marginTop: spacing.xs, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceAlt, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  tab: { flexGrow: 1, flexShrink: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  tabWord: { ...font('500'), fontSize: 11, lineHeight: 14, color: colors.textMuted },
  tabWordTight: { fontSize: 10, letterSpacing: -0.2 },
  gone: { opacity: 0 },
  plusSlot: { width: 64, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brand },
  plus: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: 50, paddingHorizontal: spacing.md, borderRadius: corner(14), borderWidth: 1, borderColor: colors.borderStrong },
  searchWord: { ...typography.body, fontSize: 16, lineHeight: 22, color: colors.textMuted },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  linkWords: { flex: 1, minWidth: 0, gap: 1 },
  strong: { ...typography.bodyStrong, color: colors.text },
  small: { ...typography.small, color: colors.textMuted },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});
