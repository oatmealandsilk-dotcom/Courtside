import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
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
import { NEW_BAR, newBarFoot } from '@/features/navigation/tabBarLook';
import { notKnownAdult } from '@/features/players/age';
import { hitShareText } from '@/features/share/shareText';
import * as haptics from '@/lib/haptics';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useResponsive } from '@/lib/useResponsive';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayOnePage, DoneMark, type PathProps } from './DayOnePage';
import { JoinedHit, soonDay, useNearHits } from './HitsPath';

const PHOTO = require('../../../assets/day-one/next-hit.webp') as number;
const NOBODY: ID[] = [];

/** "Tomorrow", "Saturday": a day at the start of a line. */
const dayName = (hit: HitRequest) => { const d = soonDay(hit.startsAt); return d.charAt(0).toUpperCase() + d.slice(1); };
const whenOf = (hit: HitRequest) => (isAnytime(hit.startsAt) ? 'Any time' : hitTime(hit.startsAt));

/**
 * The first page a new player sees: their next hit is behind the +. The + here stands where the tab bar's does, looks the
 * same and opens the same Create box, so the place is learned by using it. On a computer, where there is no tab bar, it is a
 * button that opens Schedule a hit itself.
 */
export function PlusPage({ covered, onPlus, onNear, onNotYet }: { /** The Create box, or what it opened, is over this page: the app's own bar shows then, so this one steps aside. */ covered: boolean; onPlus: (straight: boolean) => void; /** Open hits to join, when there are some. */ onNear: () => void; onNotYet: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const { isPhone, height } = useResponsive();
  const space = useGateSpace();
  const insets = useSafeAreaInsets();
  const { hits } = useNearHits();
  const teen = !currentUser || notKnownAdult(currentUser);
  const near = hits.length ? <TextAction label={teen ? 'See your friends’ hits' : 'See open hits near you'} onPress={() => { haptics.tap(); onNear(); }} /> : null;
  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <Image source={PHOTO} contentFit="cover" contentPosition={{ left: '60%', top: '45%' }} style={[{ width: '100%', height: Math.round(Math.min(380, height * 0.42)) }, !isPhone && styles.photoWide]} />
          <View style={styles.words}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>Set up your next hit</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
              {`${isPhone ? 'Tap the plus. ' : ''}Pick a time, then ${teen ? 'invite a friend.' : 'bring a friend or find someone near you.'}`}
            </Text>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: isPhone ? newBarFoot(insets.bottom || 12) : plainFoot(space.footer - spacing.md) }]}>
        {near}
        <TextAction label="Not yet" tone="muted" onPress={onNotYet} />
        {isPhone ? <PlusBar hidden={covered} onPlus={() => onPlus(false)} /> : <InkButton label="Schedule a hit" onPress={() => onPlus(true)} style={styles.wide} />}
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
function PlusBar({ hidden, onPlus }: { hidden: boolean; onPlus: () => void }) {
  const { width } = useResponsive();
  const styles = useThemedStyles(styleDefinitions);
  const still = useReducedMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    if (still) return undefined;
    ring.value = withDelay(700, withRepeat(withTiming(1, { duration: 1700 }), -1, false));
    return () => cancelAnimation(ring);
  }, [still, ring]);
  const spread = useAnimatedStyle(() => ({ opacity: still ? 0.22 : 0.34 * (1 - ring.value), transform: [{ scale: still ? 1.3 : 1 + ring.value * 0.62 }] }));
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

/** The hit is up: who is it with? Someone here, a link for someone who isn't, or whoever is near. */
export function WithWho({ hit, onSent, onNobody, onLater }: { hit: HitRequest; onSent: (by: 'invite' | 'link') => void; /** Open hits near them. */ onNobody: () => void; onLater: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, users, actions } = useApp();
  const teen = !currentUser || notKnownAdult(currentUser);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ID[]>([]);
  const taken = useMemo(() => new Map<ID, string>([...(hit.invitedIds ?? []).map((id): [ID, string] => [id, 'Already invited']), ...hit.joinedIds.map((id): [ID, string] => [id, 'Already in'])]), [hit.invitedIds, hit.joinedIds]);
  const canAsk = !invitesOver(hit);
  // A link opens only what anyone may join: a hit for invites only stays between the people asked.
  const canLink = isHitOpen(hit) && !hit.forGroup;
  const link = async () => { haptics.tap(); if (await sendLink(hit, currentUser, teen)) { setOpen(false); onSent('link'); } };
  const send = async () => {
    const failed = await sendHitInvites(hit.id, picked, users, actions);
    if (!failed) { setOpen(false); onSent('invite'); }
    return failed;
  };
  return (
    <>
      <DayOnePage
        step="who" title="Who’s it with?" lead={`${dayName(hit)}, ${whenOf(hit).toLowerCase()}.${teen ? ` ${EVERYONE_FRIENDS_LINE}` : ''}`}
        quiet={teen ? { label: 'Not sure yet', onPress: onLater } : { label: 'Nobody in mind? See who’s near', onPress: onNobody }}
      >
        {canAsk ? (
          <Press dip accessibilityRole="button" accessibilityLabel="Search players to invite" onPress={() => { haptics.tap(); setPicked([]); setOpen(true); }} style={styles.search}>
            <Ionicons name="search" size={19} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.searchWord}>Name or @username</Text>
          </Press>
        ) : null}
        {canLink ? (
          <Press dip accessibilityRole="button" accessibilityLabel="Not on CourtSide yet? Send them a link to this hit" onPress={() => { void link(); }} style={styles.linkRow}>
            <View style={styles.disc}><Ionicons name="paper-plane-outline" size={20} color={colors.text} /></View>
            <View style={styles.linkWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>Not on CourtSide yet?</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{teen ? 'They can join once you follow each other' : 'Text them a link. They tap I’m in and it’s set'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </Press>
        ) : null}
      </DayOnePage>
      <InvitePlayersPage
        visible={open} focus onClose={() => setOpen(false)} picked={picked} onPicked={setPicked} first={NOBODY} today={soonDay(hit.startsAt) === 'today'}
        asks={{ send, taken, link: canLink ? () => { void link(); } : undefined }}
      />
    </>
  );
}

/** Nobody in mind: the open hits near them, and what their own is doing meanwhile. With no hit of their own, only the ones to join. */
export function NearPage({ mine, onBack, onDone, onNext }: { mine?: HitRequest; onBack: () => void; onDone: PathProps['onDone']; /** On, having joined none. */ onNext: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const teen = !currentUser || notKnownAdult(currentUser);
  const { offered, hits, inHit } = useNearHits();
  if (inHit) return <JoinedHit hit={inHit} onDone={onDone} />;
  const open = !!mine && isHitOpen(mine) && !mine.forGroup;
  const yours = mine ? (open ? `Your hit ${soonDay(mine.startsAt)} is up too, and players nearby can join it.` : `Your hit ${soonDay(mine.startsAt)} is only for the people you ask.`) : '';
  return (
    <DayOnePage
      step="near" title={!offered || hits.length ? (teen ? 'Your friends’ hits' : 'Hits near you') : 'You’re first'} onBack={onBack}
      lead={!offered ? undefined : hits.length ? `Join one.${yours ? ` ${yours}` : ''}` : `No other open hits near you right now. ${yours}`.trim()}
      main={mine ? { label: 'Done', onPress: onNext } : undefined} quiet={mine ? undefined : { label: 'Not yet', onPress: onNext }}
    >
      {!offered ? <StillComing /> : <View>{hits.map(({ hit, miles }) => <View key={hit.id} style={styles.row}><HitCard hit={hit} miles={miles} flat /></View>)}</View>}
    </DayOnePage>
  );
}

/** Set: you, and a seat for everyone asked, or the open one. */
export function Planned({ hit, linked, onMore, onDone }: { hit: HitRequest; /** A link went out. */ linked: boolean; onMore: () => void; onDone: PathProps['onDone'] }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser, users } = useApp();
  const teen = !currentUser || notKnownAdult(currentUser);
  const person = (id: ID) => users.find((u) => u.id === id);
  const joined = hit.joinedIds.flatMap((id) => person(id) ?? []);
  const asked = (hit.invitedIds ?? []).filter((id) => !hit.joinedIds.includes(id)).flatMap((id) => person(id) ?? []);
  const firsts = asked.map((u) => u.name.split(' ')[0]);
  const lead = joined.length ? `${joined[0].name.split(' ')[0]} is in.`
    : asked.length ? `We’ll tell you when ${firsts.length > 2 ? 'they answer' : `${firsts.join(' and ')} ${firsts.length === 1 ? 'answers' : 'answer'}`}.`
      : linked ? 'Your link is out. We’ll tell you the moment they’re in.'
        : isHitOpen(hit) ? `${teen ? `${HIT_FRIENDS.charAt(0).toUpperCase()}${HIT_FRIENDS.slice(1)}` : 'Players nearby'} can see it. We’ll tell you when someone’s in.` : 'Invite someone whenever you’re ready.';
  const seats = [
    ...joined.map((u) => ({ u, word: 'In' })),
    ...asked.map((u) => ({ u, word: 'Invited' })),
  ].slice(0, 2);
  const left = spotsFor(hit, currentUser?.id ?? null) > 0;
  return (
    <DayOnePage
      step="planned" title={`${dayName(hit)}’s planned`} lead={lead}
      main={{ label: 'See my hit', onPress: () => onDone(() => router.push(`/hit-request/${hit.id}`)) }}
      quiet={left ? { label: asked.length || linked ? 'Ask someone else too' : 'Ask someone', onPress: onMore } : { label: 'See the map', onPress: () => onDone() }}
    >
      <DoneMark />
      <View style={styles.seats}>
        <Seat user={currentUser} name="You" word={dayName(hit)} />
        {seats.length ? seats.map(({ u, word }) => <Seat key={u.id} user={u} name={u.name.split(' ')[0]} word={word} />) : <Seat name={linked ? 'Your friend' : 'Open spot'} word={linked ? 'Link sent' : 'Anyone'} icon={linked ? 'paper-plane-outline' : 'add'} hideWord={!linked} />}
      </View>
      <View style={styles.fact}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>Time</Text><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.value}>{whenOf(hit)}</Text></View>
      <View style={styles.fact}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.strong}>Court</Text><Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={styles.value}>{isFlexibleHit(hit) ? 'Decide together' : hit.place.name}</Text></View>
    </DayOnePage>
  );
}

function Seat({ user, name, word, icon, hideWord = false }: { user?: User | null; name: string; word: string; icon?: 'paper-plane-outline' | 'add'; hideWord?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.seat} accessible accessibilityLabel={hideWord ? name : `${name}, ${word}`}>
      {icon ? <View style={styles.openSeat}><Ionicons name={icon} size={24} color={colors.textMuted} /></View> : <Avatar name={user?.name ?? name} seed={user?.avatarSeed ?? name} uri={user?.avatarUrl} size={72} />}
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.strong}>{name}</Text>
      {hideWord ? null : <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.small}>{word}</Text>}
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  photoWide: { borderRadius: corner(20), marginTop: spacing.xxl },
  words: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg },
  title: { ...typography.display, fontSize: 30, lineHeight: 36, color: colors.text },
  lead: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: spacing.sm },
  foot: { width: '100%', maxWidth: 560, alignSelf: 'center', alignItems: 'center', gap: spacing.md, paddingHorizontal: NEW_BAR.side, paddingTop: spacing.sm },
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
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  linkWords: { flex: 1, minWidth: 0, gap: 1 },
  strong: { ...typography.bodyStrong, color: colors.text },
  small: { ...typography.small, color: colors.textMuted },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  seats: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  seat: { width: 96, alignItems: 'center', gap: 3 },
  openSeat: { width: 72, height: 72, borderRadius: 36, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.lg, minHeight: 54, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  value: { ...typography.body, color: colors.textMuted, flexShrink: 1, textAlign: 'right' },
});
