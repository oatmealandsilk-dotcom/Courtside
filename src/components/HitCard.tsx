import React, { useRef, type RefObject } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FaceLink } from '@/components/FaceLink';
import { Press } from '@/components/Press';
import { SwipePressable } from '@/components/SwipePressable';
import { TipBubble } from '@/components/TipBubble';
import { Avatar } from '@/components/ui';
import { surfaceTint } from '@/components/place/SurfaceTag';
import type { HitRequest } from '@/data/types';
import { isAnytime } from '@/features/hits/anytime';
import { audienceLine, hitPlayed, joinedCount, savedSpots, spotsFor, spotsWords } from '@/features/hits/audience';
import { clocksDiffer } from '@/features/hits/courtClock';
import { canEditHit } from '@/features/hits/editHit';
import { FLEXIBLE_COURT, isFlexibleHit, placeLabel } from '@/features/hits/flexible';
import { FORMAT_LABEL, hitWhen, levelText } from '@/features/hits/format';
import { groupBars, groupLine, groupWayIn } from '@/features/hits/groupHit';
import type { HitTip } from '@/features/hits/hitTips';
import { FINISH_FROM, finishWay, finishable, lateIn } from '@/features/hits/plays';
import { repeatWords } from '@/features/hits/repeat';
import { whoIsIn } from '@/features/hits/whoIsIn';
import { useJoinHere } from '@/features/hits/useJoinHere';
import { useShownAt } from '@/features/navigation/shownAt';
import { usePaneRested } from '@/features/navigation/usePaneRested';
import { notKnownAdult } from '@/features/players/age';
import { useOpenClock } from '@/features/players/useOpenClock';
import { surfaceKind, surfaceLabel } from '@/features/places/courtSurface';
import { useLoadedSurface } from '@/features/players/courts';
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
 * An open hit in a list (Jan 1, owner, of the card with the time down the left: "just seems kinda like generic or not our
 * app"; this is the card before it, tidied). Whoever asks leads: their picture, their name and when, with the room left as
 * a tag at the end of that line. Then the hit's own name if it has one, its court and how far, the surface, the game and
 * the level. At the foot, who is in and the places still open as one row of circles ("circles with no dots but like how
 * they were before": a soft fill, never a dashed edge), and the ONE thing to do: I'm in, or Chat once you are in it
 * (Finish hit from half an hour after its start), or Edit on your own with nobody in it yet.
 *
 * Everything else is on the hit's own page, which a tap opens (HitSeats, HitDetailCard): the note, sending it to a chat,
 * reporting it, who was invited, Can't make it and Call off. Your own hit with no court yet has Set court where its place is.
 *
 * `tip` (the list's pick, one card at most): a just-in-time tip inside the card, just above the thing it is about, once
 * the card is in view. `tipReady` is the list's own moment (its page on show, no tutorial up). `tipAt`: the page's address,
 * for a list that leaves "its page on show" to the tip (see useShownAt), so the page opening others is not redrawn.
 */
export function HitCard({ hit, miles, tip, tipReady: listReady = false, tipAt, restKey, atCourt = false, fill = false, flat = false }: { hit: HitRequest; miles?: number; tip?: HitTip; tipReady?: boolean; tipAt?: string;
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
  // The court's clock shows something else: the time says whose it is, as on the hit's own page (courtClock).
  const yours = !isAnytime(hit.startsAt) && clocksDiffer(hit);
  const total = joinedCount(hit);
  const withWords = !total && !mine && !full && !barred && !played ? 'Be the first in' : whoIsIn(joined, total, currentUserId);
  // The foot's row: who is in, then the places still open, the ones kept for invited players last (an invited player's own
  // is theirs to take). A few at most, so the words and the button keep their room; the tag says the number.
  const narrow = useWindowDimensions().width < 360;
  const most = narrow ? 2 : 4;
  const faces = joined.slice(0, Math.min(3, most));
  const unfilled = played ? 0 : Math.max(0, hit.spots - total);
  const kept = currentUserId && hit.invitedIds?.includes(currentUserId) ? 0 : Math.min(savedSpots(hit), unfilled);
  const places = Array.from({ length: Math.min(unfilled, most - faces.length) }, (_, i) => (i < unfilled - kept ? 'open' : 'kept'));
  // The surface, from the courts on the phone (a hit's saved place does not record it): none known, nothing said.
  const surface = surfaceKind(useLoadedSurface(atCourt ? undefined : hit.place.id));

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
  // NTRP goes without saying, as on the hit's page. Each fact stays whole when the line wraps.
  const scale = author?.profile.skillSystem;
  const facts = [levelText(hit, scale === 'NTRP' ? undefined : scale), hit.repeats ? repeatWords(hit.repeats) : null, atCourt ? milesText : null]
    .filter((w): w is string => !!w).map((w) => ` · ${w.replace(/ /g, '\u00a0')}`).join('');

  const place = (
    <SwipePressable accessibilityRole={court ? 'link' : 'text'} accessibilityLabel={placeA11y} disabled={!court} onPress={(e) => { e.stopPropagation?.(); if (court) openCourt(court); }} style={({ pressed }) => [styles.place, pressed && court && styles.dim]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.placeText, quiet && styles.quiet]} numberOfLines={2}>{placeWords}{milesText ? <Text style={styles.miles}>{`${placeWords ? ' · ' : ''}${milesText.replace(/ /g, '\u00a0')}`}</Text> : null}</Text>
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
      <View style={styles.head}>
        <FaceLink userId={author?.id} name={author?.name}><Avatar name={author?.name ?? '?'} seed={author?.avatarSeed ?? hit.id} uri={author?.avatarUrl} size={POSTER} /></FaceLink>
        <View style={styles.headWords}>
          <View style={styles.whoRow}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.who, mine && styles.whoMine]} numberOfLines={1}>{mine ? 'Your hit' : author?.name ?? 'A player'}</Text>
            <View style={[styles.tag, full && styles.tagFull]}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.tagText, full && styles.quiet]}>{spotsWords(hit, currentUserId)}</Text></View>
          </View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.when, quiet && styles.quiet]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{hitWhen(hit.startsAt)}</Text>
          {yours ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.yours} numberOfLines={1}>your time</Text> : null}
        </View>
      </View>
      <View style={styles.what}>
        {hit.title ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, quiet && styles.quiet]} numberOfLines={2}>{hit.title}</Text> : null}
        {canSetCourt ? (
          <View style={styles.setCourt}>
            {button('Set court', () => router.push({ pathname: '/set-court', params: { id: hit.id } }), { a11y: 'Set court. Pick the court for this hit' })}
            {placeWords || milesText ? place : null}
          </View>
        ) : atCourt ? null : place}
        <View style={styles.factsRow}>
          {surface ? <View style={[styles.dot, { backgroundColor: surfaceTint(surface) }]} /> : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.facts} numberOfLines={2}>{surface ? `${surfaceLabel[surface]} · ` : ''}<Text style={styles.game}>{FORMAT_LABEL[hit.format]}</Text>{facts}</Text>
        </View>
        {limits.map((w) => (
          <View key={w} style={styles.limit}>
            <Ionicons name={w === groupLine(hit) ? 'people-outline' : hit.audience === 'invite_only' ? 'lock-closed-outline' : savedSpots(hit) ? 'bookmark-outline' : 'time-outline'} size={15} color={colors.brand} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.limitText}>{w}</Text>
          </View>
        ))}
        {/* The list's tip, if this card carries it: just above the foot, pointing down at I'm in, or at the room left on the hit you just posted. */}
        {tip && (tip === 'hit-posted' ? mine && joinedCount(hit) === 0 : !mine && !inIt && !full && !barred && !played) ? <View style={styles.tip}><CardTip tip={tip} ready={tipReady} at={tipAt} cardRef={cardRef} /></View> : null}
      </View>
      {/* The way into a group is a longer button: too narrow for both, it takes a line of its own. */}
      <View style={[styles.foot, !!wayIn && styles.footWrap, fill && styles.footFill]}>
        <View style={styles.room}>
          {faces.length || places.length ? (
            <View style={styles.faces}>
              {faces.map((u, i) => <View key={u.id} style={{ marginLeft: i ? OVERLAP : 0, zIndex: 9 - i }}><FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={FACE} style={[styles.face, flat && styles.onPage]} /></FaceLink></View>)}
              {places.map((kind, i) => (
                <View key={`place-${i}`} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={[styles.openSpot, flat && styles.onPage, i || faces.length ? styles.openSpotNext : null]}>
                  <Ionicons name={kind === 'kept' ? 'bookmark' : 'add'} size={kind === 'kept' ? 14 : 20} color={colors.brand} />
                </View>
              ))}
            </View>
          ) : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.with, inIt && styles.withMe]} numberOfLines={2}>{withWords}</Text>
        </View>
        {action}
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
/** The poster's picture, beside their name and when. */
const POSTER = 56;
/** A face among who is in, and a place still open beside it. */
const FACE = 40;
/** How far each circle tucks under the one before it. */
const OVERLAP = -8;

const styleDefinitions = StyleSheet.create({
  card: { gap: spacing.md, ...(LESS_AI_HITS ? { borderWidth: 1, borderColor: colors.border } : lift), padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  // A feed row (`flat`): the card's insides as they are, on the page itself, its words in the page's margins.
  cardFlat: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0, paddingHorizontal: 0, paddingVertical: spacing.lg },
  // `fill`: the slot's full height, the foot held to the bottom.
  cardFill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headWords: { flex: 1, minWidth: 0 },
  whoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  who: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  whoMine: { color: colors.brand },
  when: { ...typography.title, fontSize: 20, color: colors.text },
  yours: { ...typography.small, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  tag: { flexShrink: 0, paddingHorizontal: 8, minHeight: 22, borderRadius: 6, borderWidth: 1, borderColor: colors.brandDim, justifyContent: 'center', backgroundColor: colors.brandDim },
  tagFull: { backgroundColor: 'transparent', borderColor: colors.borderStrong },
  tagText: { ...typography.caption, fontSize: 12, letterSpacing: 0, color: colors.text },
  what: { gap: 6 },
  name: { ...font('700'), fontSize: 18, lineHeight: 24, letterSpacing: -0.4, color: colors.text },
  quiet: { color: colors.textMuted },
  dim: { opacity: 0.6 },
  place: { alignSelf: 'flex-start', maxWidth: '100%', flexShrink: 1 },
  placeText: { ...typography.body, ...font('500'), lineHeight: 20, letterSpacing: -0.15, color: colors.text },
  miles: { ...font('400'), letterSpacing: 0, color: colors.textMuted },
  setCourt: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  factsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  facts: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  game: { ...font('600'), color: colors.text },
  limit: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  limitText: { ...typography.smallStrong, color: colors.brand, flex: 1 },
  tip: { marginTop: spacing.xs },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm, rowGap: spacing.sm, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  footWrap: { flexWrap: 'wrap' },
  footFill: { marginTop: 'auto' },
  room: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: FACE, flexShrink: 1, minWidth: 0 },
  // Out by the edge round each circle, so the first one's fill starts where the words above it do.
  faces: { flexDirection: 'row', alignItems: 'center', marginLeft: -2 },
  face: { borderWidth: 2, borderColor: colors.surface, borderRadius: FACE / 2 },
  // As large as a face with its edge, and the same edge of the card's own colour, so one tucked under another still reads as two.
  openSpot: { width: FACE, height: FACE, borderRadius: FACE / 2, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  // In a feed row the edge is the page's own colour.
  onPage: { borderColor: colors.bg },
  openSpotNext: { marginLeft: OVERLAP },
  with: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  withMe: { ...font('600'), color: colors.text },
  button: { minHeight: buttonShape.smallHeight, paddingHorizontal: 18, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  buttonPressed: { transform: [{ scale: PRESS_SHRINK }] },
  buttonText: { ...typography.bodyStrong, color: colors.text },
  ink: { backgroundColor: colors.text },
  inkText: { color: colors.bg },
  busy: { opacity: 0.6 },
});
