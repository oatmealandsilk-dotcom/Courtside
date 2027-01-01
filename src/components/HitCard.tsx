import React, { useRef, type RefObject } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';

import { FaceLink } from '@/components/FaceLink';
import { Press } from '@/components/Press';
import { SwipePressable } from '@/components/SwipePressable';
import { TipBubble } from '@/components/TipBubble';
import { Avatar } from '@/components/ui';
import type { HitRequest } from '@/data/types';
import { isAnytime } from '@/features/hits/anytime';
import { audienceLine, hitPlayed, joinedCount, spotsFor, spotsWords } from '@/features/hits/audience';
import { clocksDiffer } from '@/features/hits/courtClock';
import { canEditHit } from '@/features/hits/editHit';
import { FLEXIBLE_COURT, isFlexibleHit, placeLabel } from '@/features/hits/flexible';
import { FORMAT_LABEL, hitCalled, hitDay, hitTimeParts, levelText } from '@/features/hits/format';
import { groupBars, groupLine, groupWayIn } from '@/features/hits/groupHit';
import type { HitTip } from '@/features/hits/hitTips';
import { FINISH_FROM, finishWay, finishable, lateIn } from '@/features/hits/plays';
import { repeatWords } from '@/features/hits/repeat';
import { useJoinHere } from '@/features/hits/useJoinHere';
import { useShownAt } from '@/features/navigation/shownAt';
import { usePaneRested } from '@/features/navigation/usePaneRested';
import { notKnownAdult } from '@/features/players/age';
import { useOpenClock } from '@/features/players/useOpenClock';
import { openCourt } from '@/features/players/courtLink';
import { formatMiles, formatSpotMiles } from '@/features/players/geo';
import { tipWaiting, useTip } from '@/features/tips/tips';
import { isChatOf, openOrReturn } from '@/lib/goBack';
import { useOnScreen } from '@/lib/useOnScreen';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, lift, spacing, typography } from '@/theme';
import { LESS_AI_HITS, corner } from '@/theme/look';
import { PRESS_SHRINK } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

/**
 * An open hit in a list (Dec 29, owner's pick of the layouts drawn: the time on the left, "but put the pfp of person under
 * the time"). Down the left: the time, large, and the poster's picture under it, big enough to know them by. On the right: what the hit
 * is called, its court, the game, level and distance in one line, then who is in, how much room is left and the ONE
 * thing to do: I'm in, or Chat once you are in it (Finish hit from half an hour after its start), or Edit on your own with nobody in it yet.
 *
 * Everything else is on the hit's own page, which a tap opens (HitSeats, HitDetailCard): the note, sending it to a chat,
 * reporting it, who was invited, Can't make it and Call off. Your own hit with no court yet has Set court where its place is.
 *
 * `tip` (the list's pick, one card at most): a just-in-time tip inside the card, just above the thing it is about, once
 * the card is in view. `tipReady` is the list's own moment (its page on show, no tutorial up). `tipAt`: the page's address,
 * for a list that leaves "its page on show" to the tip (see useShownAt), so the page opening others is not redrawn.
 */
export function HitCard({ hit, miles, tip, tipReady: listReady = false, tipAt, restKey, atCourt = false, fill = false, flat = false, underDay = false }: { hit: HitRequest; miles?: number; tip?: HitTip; tipReady?: boolean; tipAt?: string;
  /** In a list under its day's heading (features/hits/byDay): no day over its time. */
  underDay?: boolean;
  /** A row of a feed rather than a card (Open hits among the activity under Community's map): no border, shadow, corners or fill, in the page's margins; the list draws the hairlines between. */
  flat?: boolean;
  /** In a row of cards side by side (the map's court card): the card takes its slot's full height, its foot at the bottom, so every card in the row is the same height. */
  fill?: boolean;
  /** Given: the tip also waits for the page to rest after any swipe, and after this changes (usePaneRested). */
  restKey?: string;
  /** On the court's own page: no line with the court's name, which the page already is. */
  atCourt?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const rested = usePaneRested(!!tip && restKey !== undefined, restKey);
  const tipReady = listReady && (restKey === undefined || rested);
  const app = useApp();
  const { users, currentUserId, currentUser, blockedIds, blockedMeIds, feedGroups, feedGroupsAsked, feedGroupsOn } = app;
  const cardRef = useRef<View>(null);
  const { busy, join } = useJoinHere(hit);
  const author = byId(users).get(hit.authorId);
  const first = author?.name.split(' ')[0];
  const mine = hit.authorId === currentUserId;
  // Your own hit's chat, while you are in it: you can leave the chat and the hit stays up. (Your chats are looked at for
  // a hit of yours alone, so nobody else's card is drawn again with every message.)
  const myChat = mine && !!hit.conversationId && app.conversations.some((c) => c.id === hit.conversationId);
  const played = hitPlayed(hit);
  const inIt = !!currentUserId && hit.joinedIds.includes(currentUserId);
  // Never someone blocked either way (Oct 27 audit #4; the server leaves them out too, migration 191). You first.
  const joined = hit.joinedIds.filter((id) => !blockedIds.includes(id) && !blockedMeIds.includes(id))
    .map((id) => byId(users).get(id)).filter((u): u is NonNullable<typeof u> => !!u)
    .sort((a, b) => (a.id === currentUserId ? -1 : b.id === currentUserId ? 1 : 0));
  const full = spotsFor(hit, currentUserId) === 0;
  // Full, and neither yours nor one you are in: nothing to do here but look, so it reads that way.
  const quiet = full && !mine && !inIt;
  // For one group alone (features/hits/groupHit): who can join, and for anyone else the way into the group where I'm in would be.
  const barred = groupBars(hit, currentUserId, feedGroups);
  const wayIn = barred ? groupWayIn(hit, feedGroupsOn ? feedGroupsAsked : null) : null;
  // Not known to be an adult: your hits reach only friends (features/hits/visible), and their words say so.
  const limits = [groupLine(hit), audienceLine(hit, currentUserId, !!currentUser && notKnownAdult(currentUser))].filter((w): w is string => !!w);
  const [time, half] = hitTimeParts(hit.startsAt);
  // The court's clock shows something else: the time says whose it is, as on the hit's own page (courtClock).
  const yours = !isAnytime(hit.startsAt) && clocksDiffer(hit);
  // The names behind the faces: "with Marcus and Sam". A hit with no name says whose it is already ("Doubles with Marcus"), so only who else: "Sam is in".
  // People this account is not shown are counted, never named.
  const others = joinedCount(hit) - (inIt ? 1 : 0);
  const other = joined.find((u) => u.id !== currentUserId)?.name.split(' ')[0];
  const crowd = !others ? null : others === 1 && other ? other : `${others} ${mine || !hit.title ? (others === 1 ? 'player' : 'players') : others === 1 ? 'other' : 'others'}`;
  const withWhom = mine ? (crowd ? `with ${crowd}` : 'No one in yet')
    : hit.title ? `with ${first ?? 'a player'}${crowd ? ` and ${crowd}` : ''}`
      : crowd ? `${crowd} ${others === 1 ? 'is' : 'are'} in${inIt ? ' too' : ''}` : null;
  // A small phone has no room for the small faces beside the button: the names say who.
  const narrow = useWindowDimensions().width < 360;

  // "Flexible" (no court yet, features/hits/flexible): plain words, not a link, with how far its rough area is said roughly.
  const flex = isFlexibleHit(hit);
  const { lat, lng } = hit.place;
  const court = !flex && lat !== undefined && lng !== undefined ? { id: hit.place.id, name: hit.place.name, lat, lng } : null;
  // Yours, with no court yet, and still on: "Set court" stands where "Court flexible" was, the town after it (Oct 26, owner).
  const canSetCourt = mine && flex && !hit.cancelled && Date.parse(hit.startsAt) > Date.now() - 3_600_000;
  const placeWords = canSetCourt ? (hit.place.near ? `near ${hit.place.near}` : '') : placeLabel(hit.place);
  const milesText = miles === undefined ? null : flex ? formatSpotMiles(miles, true) : formatMiles(miles);
  const roughMiles = miles === undefined ? 0 : Math.max(1, Math.round(miles));
  const placeA11y = flex
    ? `${FLEXIBLE_COURT}${hit.place.near ? `, near ${hit.place.near}` : ''}${miles !== undefined ? `, about ${roughMiles} ${roughMiles === 1 ? 'mile' : 'miles'}` : ''}. You pick the court together in the chat.`
    : `${hit.place.name}${milesText ? `, ${milesText}` : ''}. See the court`;
  // "3.5 to 4.5": a range with a dash breaks across lines at it. NTRP goes without saying, as on the hit's page.
  const scale = author?.profile.skillSystem;
  const level = levelText(hit, scale === 'NTRP' ? undefined : scale).replace('–', ' to ');
  const facts = [FORMAT_LABEL[hit.format], level.replace(/^Any|^Up/, (w) => w.toLowerCase()), hit.repeats ? repeatWords(hit.repeats).toLowerCase() : null, milesText]
    // Each fact stays whole when the line wraps.
    .filter((w): w is string => !!w).map((w) => w.replace(/ /g, '\u00a0')).join(', ');

  const place = (
    <SwipePressable accessibilityRole={court ? 'link' : 'text'} accessibilityLabel={placeA11y} disabled={!court} onPress={(e) => { e.stopPropagation?.(); if (court) openCourt(court); }} style={({ pressed }) => [styles.place, pressed && court && styles.dim]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.placeText, quiet && styles.quiet]} numberOfLines={2}>{placeWords}</Text>
    </SwipePressable>
  );
  const button = (label: string, onPress: () => void, opts: { ink?: boolean; a11y?: string; off?: boolean } = {}) => (
    <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel={opts.a11y} disabled={opts.off} onPress={(e) => { e.stopPropagation?.(); onPress(); }} style={({ pressed }) => [styles.button, opts.ink && styles.ink, opts.off && styles.busy, pressed && styles.buttonPressed]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.buttonText, opts.ink && styles.inkText]}>{label}</Text>
    </SwipePressable>
  );
  // Opened from that chat (its Details' link to the hit): back to it, never a second copy on top.
  const chat = hit.conversationId;
  const openChat = () => { if (chat) openOrReturn(`/messages/${chat}`, isChatOf(chat)); };
  // Half an hour into one of yours, Finish hit takes the button (its page has the chat).
  useOpenClock(mine || inIt ? [lateIn(hit, FINISH_FROM)] : []);
  const finish = !!app.hitPlaysOn && finishable(hit, app.hitPlays, currentUserId);
  const action = finish ? button('Finish hit', () => router.push(finishWay(hit.id, app.liveSession)), { ink: true })
    : mine
    ? myChat ? button('Chat', openChat, { a11y: 'Chat with who’s in' })
      : canEditHit(hit, currentUserId) ? button('Edit', () => router.push({ pathname: '/edit-hit', params: { id: hit.id } }), { a11y: 'Edit this hit' }) : null
    : inIt ? (chat ? button('Chat', openChat, { a11y: 'You’re in. Open the hit’s chat' }) : null)
      : full || played ? null
        : barred ? (wayIn ? button(wayIn.label, () => router.push(wayIn.href), { a11y: `${wayIn.label}: ${hit.forGroup?.name ?? 'the group'}. Only its members can join this hit` }) : null)
          : button(busy ? 'Joining…' : 'I’m in', () => { void join(); }, { ink: true, off: busy });

  return (
    <Press ref={cardRef} accessible accessibilityRole="link" onPress={() => router.push(`/hit-request/${hit.id}`)} style={[styles.card, fill && styles.cardFill, flat && styles.cardFlat]}>
      <View style={styles.when}>
        {underDay ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.day} numberOfLines={1}>{hitDay(hit.startsAt)}</Text>}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, quiet && styles.quiet]} numberOfLines={1}>{time}{half ? <Text style={styles.half}>{` ${half}`}</Text> : null}</Text>
        {yours ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.day} numberOfLines={1}>your time</Text> : null}
        <View style={styles.poster}>
          <FaceLink userId={author?.id} name={author?.name}><Avatar grey name={author?.name ?? '?'} seed={author?.avatarSeed ?? hit.id} uri={author?.avatarUrl} size={POSTER} /></FaceLink>
        </View>
      </View>
      <View style={styles.what}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, quiet && styles.quiet]} numberOfLines={2}>{hitCalled(hit, mine, first)}</Text>
        {canSetCourt ? (
          <View style={styles.setCourt}>
            {button('Set court', () => router.push({ pathname: '/set-court', params: { id: hit.id } }), { a11y: 'Set court. Pick the court for this hit' })}
            {placeWords ? place : null}
          </View>
        ) : atCourt ? null : place}
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.facts} numberOfLines={2}>{facts}</Text>
        {limits.map((w) => <Text key={w} maxFontSizeMultiplier={TextScale.CARD} style={styles.limit}>{w}</Text>)}
        {/* The list's tip, if this card carries it: just above the foot, pointing down at I'm in, or at the room left on the hit you just posted. */}
        {tip && (tip === 'hit-posted' ? mine && joinedCount(hit) === 0 : !mine && !inIt && !full && !barred && !played) ? <View style={styles.tip}><CardTip tip={tip} ready={tipReady} at={tipAt} cardRef={cardRef} /></View> : null}
        {/* The way into a group is a longer button: too narrow for both, it takes a line of its own. */}
        <View style={[styles.foot, !!wayIn && styles.footWrap, fill && styles.footFill]}>
          <View style={styles.room}>
            {joined.length && !narrow ? (
              <View style={styles.faces}>
                {joined.slice(0, 3).map((u, i) => <View key={u.id} style={{ marginLeft: i ? -9 : 0, zIndex: 3 - i }}><FaceLink userId={u.id} name={u.name}><Avatar grey name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={FACE} style={styles.face} /></FaceLink></View>)}
              </View>
            ) : null}
            <View style={styles.roomWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.spots, quiet && styles.quiet]} numberOfLines={1}>{inIt ? 'You’re in' : spotsWords(hit, currentUserId)}</Text>
              {withWhom ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.with} numberOfLines={1}>{withWhom}</Text> : null}
            </View>
          </View>
          {action}
        </View>
      </View>
    </Press>
  );
}

/**
 * A hit tip inside its card (see HitCard's `tip`). It waits for the card to
 * come into view, so a card far down the page never uses up the visit's one
 * tip unseen. Drawn only on the card that carries it: a tip's hook lets go of
 * the tip when it unmounts, so every card asking would let it go too.
 */
function CardTip({ tip, ready: asked, at, cardRef }: { tip: HitTip; ready: boolean; at?: string; cardRef: RefObject<View | null> }) {
  const ready = useShownAt(at) && asked;
  // Seen once the card and the tip it will grow by both fit above the tab bar: I'm in stays in sight under it.
  const seen = useOnScreen(cardRef, ready && tipWaiting(tip), TIP_ROOM);
  // "We'll tell you when someone's in" answers the post just made, so it may follow another tip this visit.
  const shown = useTip(tip, ready && seen, tip === 'hit-posted');
  return (
    <TipBubble
      tip={tip}
      shown={shown.shown}
      onClose={shown.close}
      pointer="down"
      inline
      on="page"
      // Someone else's hit: at I'm in, on the right. Yours: at the room left, on the left.
      {...(tip === 'join-hit' ? { pointerRight: JOIN_POINTER, style: { alignItems: 'flex-end' as const } } : { pointerInset: 26, style: { alignItems: 'flex-start' as const } })}
    />
  );
}
/** From the card's right edge to the middle of I'm in, less half the pointer. */
const JOIN_POINTER = 30;
/** About what the tip adds to the card while it shows (TipBubble inline: its bubble, the pointer and the room round them). */
const TIP_ROOM = 72;
/** The poster's picture, under the time. */
const POSTER = 64;
/** A face among who else is in. */
const FACE = 32;

const styleDefinitions = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, ...(LESS_AI_HITS ? { borderWidth: 1, borderColor: colors.border } : lift), padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  // A feed row (`flat`): the card's insides as they are, on the page itself, its words in the page's margins.
  cardFlat: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0, paddingHorizontal: 0, paddingVertical: 18 },
  // `fill`: the slot's full height, the foot held to the bottom.
  cardFill: { flex: 1 },
  // Wide enough for "12:30pm" and "Anytime", so every card's words start on the same line down the list.
  when: { minWidth: 84, alignItems: 'flex-start' },
  day: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  time: { ...font('700'), fontSize: 22, lineHeight: 26, letterSpacing: -1, color: colors.text },
  half: { ...font('500'), fontSize: 13, letterSpacing: -0.1, color: colors.textMuted },
  poster: { marginTop: 9 },
  what: { flex: 1, minWidth: 0 },
  name: { ...font('700'), fontSize: 18, lineHeight: 24, letterSpacing: -0.5, color: colors.text, marginTop: 1 },
  quiet: { color: colors.textMuted },
  dim: { opacity: 0.6 },
  place: { alignSelf: 'flex-start', maxWidth: '100%', flexShrink: 1, marginTop: 2 },
  placeText: { ...typography.body, lineHeight: 20, letterSpacing: -0.15, color: colors.text },
  setCourt: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 6, marginBottom: 4 },
  facts: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted, marginTop: 2 },
  limit: { ...typography.small, ...font('500'), fontSize: 14, lineHeight: 19, color: colors.text, marginTop: 6 },
  tip: { marginTop: spacing.sm },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm, rowGap: spacing.sm, paddingTop: 12 },
  footWrap: { flexWrap: 'wrap' },
  footFill: { marginTop: 'auto' },
  room: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38, flexShrink: 1, minWidth: 0 },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderWidth: 2, borderColor: colors.surface, borderRadius: FACE / 2 },
  roomWords: { flexShrink: 1, minWidth: 0 },
  spots: { ...typography.smallStrong, fontSize: 14, lineHeight: 18, color: colors.text },
  with: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  button: { minHeight: 38, paddingHorizontal: 17, borderRadius: 19, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  buttonPressed: { transform: [{ scale: PRESS_SHRINK }] },
  buttonText: { ...typography.bodyStrong, color: colors.text },
  ink: { backgroundColor: colors.text },
  inkText: { color: colors.bg },
  busy: { opacity: 0.6 },
});
