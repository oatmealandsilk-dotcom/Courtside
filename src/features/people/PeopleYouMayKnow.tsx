import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Reanimated, { Easing, LayoutAnimationConfig, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HoldFace } from '@/components/HoldFace';
import { Press } from '@/components/Press';
import { Avatar, Button } from '@/components/ui';
import type { ID, User } from '@/data/types';
import { useSuggestedPlayers } from '@/features/people/suggestions';
import { notePymkRow, pymkOn, usePymkMemory } from '@/features/people/pymk';
import { useDiscoverPeople } from '@/features/people/discoverPeople';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, lift, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { webHitArea } from '@/lib/webHitArea';
import { mapWords } from '@/features/players/mapPeople';
import { shownName } from '@/features/people/shownName';

/*
 * People you may know (owner, Oct 28, picking B1 of the mutuals mocks: "I
 * like b1 but it should say you may know. Instead of follow back"). A row of
 * person cards you swipe across, under Up to hit on Find Players: first the
 * people who follow you that you don't follow back ("Follows you", Follow
 * back), then the app's own suggestions (src/features/people/suggestions.ts)
 * with their real reason ("Followed by Sam", "Liked your clip", "Plays in
 * Raleigh"), Follow.
 *
 * Who may be on it is the suggestions' rule, unchanged: never you, anyone
 * blocked either way, a suspended account or anyone you already follow; a
 * teen is never put in front of an adult stranger (only a follow back, or an
 * adult the server says may be reached), and a teen sees only the people who
 * follow them. Left out here too: anyone you muted and anyone you have
 * already asked to follow (a private account). Never a court, a spot or a
 * distance: a follow back's second line is only something you did together,
 * never their town.
 *
 * Follow (or Follow back) follows with the app's own action; the card says
 * Following (or Requested, for a private account) and then slides out. The x
 * hides that person here for 30 days, Not now rests the whole row (pymk.ts).
 *
 * Going away (Nov 30, owner: "There should not be a space under the activity
 * thing. I clicked not now for follow people tab and the space appeared. Also
 * the animation for the not now for follow ppl tab should be good too"): Not
 * now (or the x on the last person) folds the whole row shut where it is, as
 * Instagram's "Suggested for you" does, its height easing closed with its
 * cards fading, everything under it gliding up as one; the page takes it away
 * only once it has shut (`leaving`, then `gone`), so nothing is left behind and
 * nothing jumps. The x on one person narrows their card away and the cards
 * after it close up. Reduce Motion (as the app's own motion takes it): at once.
 */

/** How long a card says Following before it slides out. */
const LINGER_MS = 1100;
/** At most this many cards in the row. */
const MOST = 12;
/** The row's length, for the Feed's strip of players (DiscoverPeopleStrip) to leave the row's people out. */
export const PYMK_MOST = MOST;
/** The x, and a card leaving after a Follow: the card narrows away (fading) and the cards after it close up, this long,
 *  on the app's settle curve. A card's own place does it (CardSlot), never a fade laid over the next card, and no layout
 *  transition: on an iPhone that left cards overlapping as the row loaded (Oct 28, owner: "this is like loading weird"),
 *  and on the web it read a section swipe as the cards moving. */
const HIDE_MS = 260;
const SETTLE = Easing.bezier(0.22, 0.61, 0.36, 1);
// On the website, where hitSlop does nothing, the small buttons take a bigger tap area with nothing moving.
/** Not now: 12 above and below (the cards start 12 under it), 10 either side. */
const NOT_NOW_HIT = webHitArea(12, 10);
/** A card's x: its box grown round the same middle (38 square, in the card's corner), the x itself where it was. */
const HIDE_HIT = Platform.OS === 'web' ? { top: 0, right: 0, width: 38, height: 38 } : null;

/** A reason that says something you did together, or who you know in common (a follow back's second line). Not a town. */
const together = (reason: string) => !/^Plays in /.test(reason) && reason !== 'Suggested for you' && reason !== 'Knows you' && reason !== 'Your level' && reason !== 'New on CourtSide';

export interface PymkCard { user: User; followsYou: boolean; line: string; second: string | null; /** Followed, and done saying Following: on its way out of the row. */ going?: boolean }

/** The row's people and what it can do, or null when it is not shown (flag off, resting, nobody to show). */
export function usePeopleYouMayKnow() {
  const { currentUser, currentUserId, followingIds, followEdges, followRequests, mutedIds, actions } = useApp();
  const on = pymkOn(currentUser);
  const { memory, hide, notNow } = usePymkMemory(on ? currentUserId : null);
  // Followed from this row: kept on it (saying Following) until it slides out.
  const [kept, setKept] = useState<ID[]>([]);
  // Gone from the row in this open (followed here; hidden ones are in `memory`).
  const [gone, setGone] = useState<ID[]>([]);
  // Followed here and done saying Following: narrowing out of the row as the x sends a card, then gone (`left`).
  const [sliding, setSliding] = useState<ReadonlySet<ID>>(() => new Set());
  const slidingRef = useRef(sliding);
  slidingRef.current = sliding;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const resting = !!memory && memory.restUntil > Date.now();
  const [closed, setClosed] = useState(false);
  // Folding shut (Not now, or the x on the last person, or the last person followed): the row stays exactly as it is
  // while its page folds it away, and goes only once that has shut (`gone`); Not now is remembered at once. `hide`: the
  // last person, hidden then; `left`: the last person, followed, gone from the row then.
  const [closing, setClosing] = useState<{ hide: ID | null; left?: ID } | null>(null);
  const closingRef = useRef(closing);
  closingRef.current = closing;
  const still = useReducedMotion();
  // Off (flag, not read yet, resting or closed): no suggestions worked out and nobody asked about on the server
  // (open_to_you counts toward the day's limit), so Find Players is exactly as before.
  const suggested = useSuggestedPlayers({ keep: kept, exclude: mutedIds, friendsOf: followingIds, off: !on || !memory || (resting && !closing) || closed });

  const cards = useMemo<PymkCard[]>(() => {
    if (!on || !memory || !currentUserId) return [];
    const followsMe = new Set(followEdges.filter((e) => e.followingId === currentUserId).map((e) => e.followerId));
    const asked = new Set(followRequests.filter((r) => r.fromId === currentUserId).map((r) => r.toId));
    const keptSet = new Set(kept);
    const out: PymkCard[] = [];
    for (const { user, reason } of suggested) {
      if (gone.includes(user.id) || memory.hidden[user.id]) continue;
      if (!keptSet.has(user.id) && (followingIds.includes(user.id) || asked.has(user.id))) continue;
      const followsYou = followsMe.has(user.id);
      out.push({ user, followsYou, line: followsYou ? 'Follows you' : reason, second: followsYou && together(reason) ? reason : null, ...(sliding.has(user.id) ? { going: true } : {}) });
    }
    // Follow backs first, each list in the suggestions' own order.
    return [...out.filter((c) => c.followsYou), ...out.filter((c) => !c.followsYou)].slice(0, MOST);
  }, [on, memory, currentUserId, followEdges, followRequests, followingIds, suggested, kept, gone, sliding]);

  // Who is on the row, for the Feed's strip of players to leave out (discoverPeople's DISCOVER_STRIP): never the same people twice.
  useEffect(() => { notePymkRow(cards.map((c) => c.user.id)); }, [cards]);
  // The people on the row now, and those followed and still saying Following (for the timer below, which outlives a draw).
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const lingering = useRef(new Set<ID>());
  const follow = useCallback((id: ID) => {
    if (kept.includes(id)) return;
    setKept((k) => [...k, id]);
    actions.toggleFollow(id);
    lingering.current.add(id);
    timers.current.push(setTimeout(() => {
      lingering.current.delete(id);
      // The last one on the row (every other one gone or about to go): the whole row folds shut as Not now's does,
      // rather than leaving the list in one frame with everything under it jumping up (Nov 30, owner: "There should
      // not be a space under the activity thing").
      const others = cardsRef.current.filter((c) => c.user.id !== id && !lingering.current.has(c.user.id) && !slidingRef.current.has(c.user.id)).length;
      if (!others && !still && !closingRef.current) setClosing({ hide: null, left: id });
      // Others stay: it leaves the way the x sends a card (its place narrowing away, the cards after it closing up),
      // so it never fades over the card taking its place.
      else if (!still && !closingRef.current) setSliding((was) => new Set(was).add(id));
      else setGone((g) => [...g, id]);
    }, LINGER_MS));
  }, [kept, actions, still]);
  // A followed card has narrowed away (CardSlot): now it goes.
  const left = useCallback((id: ID) => {
    setGone((g) => (g.includes(id) ? g : [...g, id]));
    setSliding((was) => { if (!was.has(id)) return was; const next = new Set(was); next.delete(id); return next; });
  }, []);

  const close = useCallback(() => {
    notNow();
    if (still) setClosed(true); else setClosing({ hide: null });
  }, [notNow, still]);
  // The x on one person (their card narrows away in the row: PeopleYouMayKnow); on the last one (`last`: the rest are
  // already going) the whole row folds shut.
  const hideOne = useCallback((id: ID, last = cards.length <= 1) => {
    if (last && !still) setClosing({ hide: id });
    else hide(id);
  }, [cards.length, hide, still]);
  // The row has folded shut on the page: now it goes.
  const shut = useCallback(() => {
    const was = closingRef.current;
    if (!was) return;
    if (was.left) { const left = was.left; setGone((g) => [...g, left]); } else if (was.hide) hide(was.hide); else setClosed(true);
    setClosing(null);
  }, [hide]);

  const shown = on && !!memory && !closed && cards.length > 0 && !(resting && !closing), leaving = !!closing;
  // The very same while nothing on the row changed, so the page that shows it is not drawn again for nothing.
  return useMemo(() => (shown ? { cards, follow, hide: hideOne, close, left, leaving, gone: shut } : null), [shown, cards, follow, hideOne, close, left, leaving, shut]);
}

export type PymkModel = NonNullable<ReturnType<typeof usePeopleYouMayKnow>>;

export function PeopleYouMayKnow({ model, inFeed = false }: { model: Pick<PymkModel, 'cards' | 'follow' | 'hide' | 'close' | 'left'>;
  /** The follow block of the activity under the iPhone's Community map (HOME_LOOK 'map-feed'): Not now on the title's line, one line under it, and the
   *  cards sized so the third shows only its edge (never a word cut in half). */
  inFeed?: boolean }) {
  useTheme();
  const styles = useThemedStyles(styleDefinitions);
  const { followingIds, followRequests, currentUserId } = useApp();
  const { width: screenW } = useWindowDimensions();
  const { cards, follow, hide, close, left } = model;
  const still = useReducedMotion();
  // In the feed: two cards in full, then THIRD_EDGE of the third (its edge, no words), whatever the phone's width.
  const cardW = inFeed ? Math.max(CARD, Math.floor((screenW - spacing.lg - 2 * spacing.sm - THIRD_EDGE) / 2)) : CARD;
  // The x tapped: that card narrowing away (then hidden for good); on the last card the row itself folds shut (the hook).
  const [narrowing, setNarrowing] = useState<ReadonlySet<ID>>(() => new Set());
  const tapHide = (id: ID) => {
    if (narrowing.has(id) || cards.some((c) => c.going && c.user.id === id)) return;
    // The last one staying (every other one narrowing away, or followed and on its way out).
    const last = cards.filter((c) => !c.going && !narrowing.has(c.user.id)).length <= 1;
    if (still || last) { hide(id, last); return; }
    setNarrowing((was) => new Set(was).add(id));
  };
  const narrowed = useCallback((id: ID) => {
    hide(id);
    setNarrowing((was) => { const next = new Set(was); next.delete(id); return next; });
  }, [hide]);
  // See all (discoverPeople's FIND_PLAYERS_PAGE): the whole page of players to follow, just before Not now.
  const { findPage } = useDiscoverPeople();
  const notNowButton = (
    <Press reach={false} accessibilityRole="button" accessibilityLabel="Not now" accessibilityHint="Hides People you may know for a few days" hitSlop={10} onPress={close} style={NOT_NOW_HIT}>
      <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.notNow, inFeed && styles.notNowTop]}>Not now</Text>
    </Press>
  );
  const notNow = findPage ? (
    <View style={styles.headActions}>
      <Press reach={false} accessibilityRole="link" accessibilityLabel="See all players to follow" hitSlop={10} onPress={() => router.push('/people')} style={NOT_NOW_HIT}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.notNow, styles.seeAll, inFeed && styles.notNowTop]}>See all</Text>
      </Press>
      {notNowButton}
    </View>
  ) : notNowButton;
  return (
    // The row going as a whole (Not now) takes its cards with it at once, never an exit fade of their own: one left to
    // run kept the removed row alive over the list for a moment, the old cards fading on top of whatever had already
    // taken their place (simulator, Nov 30).
    <LayoutAnimationConfig skipExiting>
    <View style={styles.wrap}>
      {inFeed ? (
        <View style={styles.headFeed}>
          <View style={styles.titleRow}>
            <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" numberOfLines={1} style={[styles.title, styles.flex]}>People you may know</Text>
            {notNow}
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.sub}>{mapWords('Follow each other to see each other on the map', 'Follow each other to see when you’re both up to hit')}</Text>
        </View>
      ) : (
        <View style={styles.head}>
          <View style={styles.headWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.title}>People you may know</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sub}>{mapWords('Follow each other to see each other on the map and the leaderboard', 'Follow each other to see each other up to hit and on the leaderboard')}</Text>
          </View>
          {notNow}
        </View>
      )}
      {/* The row runs to the screen's edges, so a card half in view says "there is more this way". */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.strip}>
        {cards.map(({ user, followsYou, line, second, going }) => {
          const following = followingIds.includes(user.id);
          const requested = !following && !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === user.id);
          const label = following ? 'Following' : requested ? 'Requested' : followsYou ? 'Follow back' : 'Follow';
          return (
            <CardSlot key={user.id} width={inFeed ? cardW : CARD} going={!!going || narrowing.has(user.id)} onGone={() => (going ? left(user.id) : narrowed(user.id))}>
            <View style={[styles.card, styles.cardInSlot, inFeed && { width: cardW }]}>
              <Press accessibilityRole="link" accessibilityLabel={[shownName(user), line, second].filter(Boolean).join(', ')} onPress={() => router.push(`/user/${user.id}`)} style={styles.who}>
                <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar uri={user.avatarUrl} name={user.name} seed={user.avatarSeed} size={68} ring={user.isCoach} /></HoldFace>
                {/* The name, then one short line of why (Oct 30, owner: "add a short line under their name between that and follow
                    which says smth"; Oct 28 took out the longer explanation). One line only, so the card stays as short. */}
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, inFeed && { maxWidth: cardW - spacing.md * 2 }]} numberOfLines={1}>{shownName(user)}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.why, inFeed && { maxWidth: cardW - spacing.md * 2 }]} numberOfLines={1}>{line}</Text>
              </Press>
              <Button
                label={label}
                accessibilityLabel={`${label} ${user.name}`}
                variant={following || requested ? 'secondary' : 'primary'}
                size="sm"
                full
                onPress={() => { if (!following && !requested) follow(user.id); }}
              />
              {/* After the face, so a screen reader meets the person first. */}
              <Press reach={false} accessibilityRole="button" accessibilityLabel={`Hide ${user.name}`} hitSlop={8} onPress={() => tapHide(user.id)} style={[styles.hide, HIDE_HIT]}>
                <Ionicons name="close" size={16} color={colors.textFaint} />
              </Press>
            </View>
            </CardSlot>
          );
        })}
      </ScrollView>
    </View>
    </LayoutAnimationConfig>
  );
}

/**
 * One card's place in the row. As it is, the card itself. `going` (the x, or a Follow done saying Following): it narrows
 * to nothing over HIDE_MS as the card fades, taking the gap after it too, so the cards after it slide left into its place
 * as one (none jumps, none drawn over another), then `onGone`.
 */
function CardSlot({ width, going, onGone, children }: { width: number; going: boolean; onGone: () => void; children: React.ReactNode }) {
  const p = useSharedValue(1);
  const goneRef = useRef(onGone);
  goneRef.current = onGone;
  const done = useCallback(() => goneRef.current(), []);
  useEffect(() => {
    if (!going) return;
    p.value = withTiming(0, { duration: HIDE_MS, easing: SETTLE }, (finished) => { 'worklet'; if (finished) runOnJS(done)(); });
  }, [going, p, done]);
  const narrow = useAnimatedStyle(() => (p.value >= 1 ? { opacity: 1 } : { width: width * p.value, marginRight: -GAP * (1 - p.value), opacity: p.value }), [width]);
  return (
    <Reanimated.View style={[going && { overflow: 'hidden' }, narrow]}>
      {children}
    </Reanimated.View>
  );
}

const CARD = 158;
/** The room between two cards (the strip's gap). */
const GAP = spacing.sm;
/** In the feed (inFeed): how much of the third card shows at the screen's edge. */
const THIRD_EDGE = 32;

const styleDefinitions = StyleSheet.create({
  wrap: { marginTop: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md, marginBottom: spacing.md },
  headWords: { flex: 1, minWidth: 0, gap: 2 },
  // In the feed: the title and Not now on one line, their tops level; the one line under them.
  headFeed: { gap: 2, marginBottom: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  notNowTop: { paddingBottom: 0, paddingTop: 3 },
  title: { ...typography.heading, color: colors.text },
  sub: { ...typography.small, color: colors.textMuted },
  notNow: { ...typography.smallStrong, color: colors.textMuted, paddingBottom: 1 },
  // See all and Not now side by side; See all in the brand colour, as Search's See all.
  headActions: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.lg },
  seeAll: { color: colors.brand },
  scroller: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  strip: { paddingHorizontal: spacing.lg, gap: GAP, paddingBottom: 6 },
  card: { ...lift, width: CARD, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.md, justifyContent: 'space-between', gap: spacing.md },
  // As tall as the row's tallest card, as when the cards were the row's own children.
  cardInSlot: { flexGrow: 1 },
  hide: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  who: { alignItems: 'center', gap: 2 },
  name: { ...typography.smallStrong, fontSize: 15, color: colors.text, marginTop: spacing.sm, maxWidth: CARD - spacing.md * 2 },
  why: { ...typography.small, color: colors.textMuted, maxWidth: CARD - spacing.md * 2 },
});
