import { HoldFace } from '@/components/HoldFace';
import { PRESS_SHRINK } from '@/theme/press';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Press } from '@/components/Press';
import { SwipePressable } from '@/components/SwipePressable';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, BrandWash } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { brandShadow } from '@/theme/fillMode';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import type { HitRequest } from '@/data/types';
import { HIT_FRIENDS, audienceLine, hitPlayed, isHitOpen, joinedCount, openNowWords, savedSpots, spotsFor, spotsWords } from '@/features/hits/audience';
import { hitWhenHere } from '@/features/hits/courtClock';
import { FORMAT_LABEL, levelText } from '@/features/hits/format';
import { groupBars, groupLine, groupWayIn } from '@/features/hits/groupHit';
import { canEditHit } from '@/features/hits/editHit';
import { RepeatLine } from '@/features/hits/RepeatLine';
import { confirmCallOff } from '@/features/hits/repeat';
import { useJoinHere } from '@/features/hits/useJoinHere';
import { canLeaveHit, useLeaveHit } from '@/features/hits/useLeaveHit';
import { FLEXIBLE_COURT, isFlexibleHit, placeLabel } from '@/features/hits/flexible';
import { notKnownAdult } from '@/features/players/age';
import { openCourt } from '@/features/players/courtLink';
import { confirm, confirmReport } from '@/lib/confirm';
import { goBack, isChatOf, openOrReturn } from '@/lib/goBack';
import { afterReport } from '@/features/moderation/reportThanks';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, lift, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { LESS_AI_HITS, LESS_AI_COURTS, corner } from '@/theme/look';
import { surfaceKind, surfaceLabel } from '@/features/places/courtSurface';
import { useLoadedSurface } from '@/features/players/courts';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** No boxes (features/noBoxes): I'm in in ink, as every other main button in that look. */
const PLAIN = noBoxes(10);

/**
 * An open hit in full, on its own page (app/hit-request/[id]) for everyone without the seat look (features/inspo/HitSeats):
 * who, when, where, the level and game, the note, who's in, and everything there is to do: I'm in, the chat, Can't make it,
 * and for the poster Edit, Set court, Open to everyone now and Call off. The lists show the short HitCard instead, whose
 * tap opens this. Anything added to the hit's page belongs in both this and HitSeats.
 */
export function HitDetailCard({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, conversations, currentUserId, currentUser, actions, blockedIds, blockedMeIds, feedGroups, feedGroupsAsked, feedGroupsOn } = useApp();
  const author = byId(users).get(hit.authorId);
  const posterFirst = author?.name.split(' ')[0] ?? 'The poster';
  // Never someone blocked either way (Oct 27 audit #4; the server leaves them out too, migration 191).
  const joined = hit.joinedIds.filter((id) => !blockedIds.includes(id) && !blockedMeIds.includes(id))
    .map((id) => byId(users).get(id)).filter((u): u is NonNullable<typeof u> => !!u);
  // You first, as the words beside the faces say it.
  const lineUp = currentUserId ? [...joined].sort((a, b) => (a.id === currentUserId ? -1 : b.id === currentUserId ? 1 : 0)) : joined;
  const mine = hit.authorId === currentUserId;
  // Your own hit's chat, while you are in it: you can leave the chat and the hit stays up.
  const myChat = mine && !!hit.conversationId && conversations.some((c) => c.id === hit.conversationId);
  const played = hitPlayed(hit);
  const inIt = !!currentUserId && hit.joinedIds.includes(currentUserId);
  // "Can't make it" while the hit is still on the lists (until an hour after its start, openHits),
  // the same window in which the server tells the poster. A hit already played, opened on its
  // own page, keeps just its chat.
  const canLeave = canLeaveHit(hit, currentUserId);
  // Everyone in takes a spot, those this account is not shown included (joinedCount).
  const total = joinedCount(hit);
  const left = spotsFor(hit, currentUserId);
  // Kept for invited players a while ("Save a spot").
  const saved = savedSpots(hit);
  const full = left === 0;
  // Full, and neither yours nor one you are in: nothing to do here but look, so it reads that way.
  const quiet = full && !mine && !inIt;
  // Yours with people in it (Chat, Call off), or one you are in (Chat, Can't make it): two things to do, so the foot takes two lines (see the foot).
  const twoLine = myChat || canLeave;
  const open = isHitOpen(hit);
  // Not known to be an adult: your hits reach only friends (features/hits/visible), and their words say so.
  const forFriends = !!currentUser && notKnownAdult(currentUser);
  const line = audienceLine(hit, currentUserId, forFriends);
  // For one group alone (features/hits/groupHit): who can join, and for anyone else the way into the group where I'm in would be.
  const onlyGroup = groupLine(hit);
  const barred = groupBars(hit, currentUserId, feedGroups);
  const wayIn = barred ? groupWayIn(hit, feedGroupsOn ? feedGroupsAsked : null) : null;
  const invited = mine ? (hit.invitedIds ?? []).map((id) => byId(users).get(id)).filter((u): u is NonNullable<typeof u> => !!u) : [];
  const invitedText = invited.length === 0 ? (hit.includeGroups ? 'Your groups are invited' : null)
    : `${invited.length === 1 ? invited[0].name.split(' ')[0] : invited.length === 2 ? `${invited[0].name.split(' ')[0]} and ${invited[1].name.split(' ')[0]}` : `${invited[0].name.split(' ')[0]} and ${invited.length - 1} more`} invited${hit.includeGroups ? ', and your groups' : ''}`;
  // Opened from that chat (its Details' link to the hit): back to it, never a second copy on top.
  const openChat = () => { const chat = hit.conversationId; if (chat) openOrReturn(`/messages/${chat}`, isChatOf(chat)); };
  // Someone else's: their profile from their picture and name, and a flag to report the hit.
  const theirs = !mine && !!currentUserId;
  const openPoster = theirs && author ? () => router.push(`/user/${author.id}`) : undefined;
  // "Flexible" (no court yet, features/hits/flexible): plain words, not a link, with how far its rough area is said roughly.
  const flex = isFlexibleHit(hit);
  const canOpenCourt = !flex && hit.place.lat !== undefined && hit.place.lng !== undefined;
  // Yours, with no court yet, and still on: "Set court" makes it a hit at a court (the hit sheet's own picker, /set-court).
  const canSetCourt = mine && flex && !hit.cancelled && Date.parse(hit.startsAt) > Date.now() - 3_600_000;
  // Set court stands where "Court flexible" was, in the same look as Chat, with the town after it
  // (Oct 26, owner: "put it where court flexible is and remove court flexible. We can keep the near city").
  // Everyone else still reads "Court flexible · near Cary"; every other card's place is as it was.
  const wrapPlace = (place: React.ReactElement) => (!canSetCourt ? place : (
    <View style={styles.placeRow}>
      <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel="Set court. Pick the court for this hit" onPress={(e) => { e.stopPropagation?.(); router.push({ pathname: '/set-court', params: { id: hit.id } }); }} style={({ pressed }) => [styles.button, styles.secondary, styles.setCourt, pressed && styles.buttonPressed]}>
        <Ionicons name="location-outline" size={16} color={colors.text} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondaryText}>Set court</Text>
      </SwipePressable>
      {place}
    </View>
  ));
  // Beside Set court only the town is said ("near Cary").
  const placeWords = canSetCourt ? (hit.place.near ? `near ${hit.place.near}` : '') : placeLabel(hit.place);
  const placeA11y = flex
    ? `${FLEXIBLE_COURT}${hit.place.near ? `, near ${hit.place.near}` : ''}. You pick the court together in the chat.`
    : `${hit.place.name}. See the court`;
  // The surface comes from the courts on the phone (a hit's saved place does not record it), shown as soon as they load; none found, no tag.
  const loaded = useLoadedSurface(LESS_AI_COURTS ? hit.place.id : undefined);
  const surface = LESS_AI_COURTS ? surfaceKind(loaded) : null;
  // Reported, it leaves your screens at once (the hit's own page goes back, as a reported thread's does).
  const report = () => confirmReport('hit', () => {
    afterReport(actions.reportUser(hit.authorId, `hit-request:${hit.id}`), author, actions);
    goBack('/discuss');
  });
  const { busy, join } = useJoinHere(hit);
  // "Can't make it": your spot back, out of the chat, and a note to the poster (see useLeaveHit).
  const cantMakeIt = useLeaveHit(hit);
  return (
    <View style={styles.card}>
      {/* Who, with the paper plane and the flag beside the name; when, under it, across the
          card's full width, so "Tomorrow 9:00 AM" stays on one line on a small phone and the
          name is never cut to "Sam Ortiz is lookin…" (Oct 5). The section says it is a hit.
          The two icons are bare (Oct 7), in faint ink with no disc behind them, so the time is
          what the eye lands on; a press still shows the disc. */}
      <View style={styles.head}>
        <HoldFace accessibilityRole={openPoster ? 'link' : undefined} accessibilityLabel={openPoster ? `Open ${author!.name}'s profile` : undefined} disabled={!openPoster} onPress={(e) => { e.stopPropagation?.(); openPoster?.(); }}>
          <Avatar name={author?.name ?? '?'} seed={author?.avatarSeed ?? hit.id} uri={author?.avatarUrl} size={40} />
        </HoldFace>
        <View style={styles.headWords}>
          <View style={styles.whoRow}>
            <Press accessibilityRole={openPoster ? 'link' : undefined} accessibilityLabel={openPoster ? `${author!.name} is looking for a hit. Open profile` : undefined} disabled={!openPoster} onPress={(e) => { e.stopPropagation?.(); openPoster?.(); }} style={styles.whoPress}>
              <Text style={[styles.who, mine && styles.whoMine]} numberOfLines={1}>{mine ? 'Your hit' : author?.name ?? 'A player'}</Text>
            </Press>
            <View style={styles.spacer} />
            {open ? <SwipePressable accessibilityRole="button" accessibilityLabel="Send this hit to a chat" hitSlop={6} onPress={(e) => { e.stopPropagation?.(); router.push({ pathname: '/share', params: { kind: 'hit-request', id: hit.id } }); }} style={({ pressed }) => [styles.icon, pressed && styles.iconPressed]}>
              <Ionicons name="paper-plane-outline" size={18} color={colors.textFaint} />
            </SwipePressable> : null}
            {canEditHit(hit, currentUserId) ? <SwipePressable accessibilityRole="button" accessibilityLabel="Edit this hit" hitSlop={6} onPress={(e) => { e.stopPropagation?.(); router.push({ pathname: '/edit-hit', params: { id: hit.id } }); }} style={({ pressed }) => [styles.icon, pressed && styles.iconPressed]}>
              <Ionicons name="pencil-outline" size={18} color={colors.textFaint} />
            </SwipePressable> : null}
            {theirs ? <SwipePressable accessibilityRole="button" accessibilityLabel="Report this hit" hitSlop={6} onPress={(e) => { e.stopPropagation?.(); report(); }} style={({ pressed }) => [styles.icon, pressed && styles.iconPressed]}>
              <Ionicons name="flag-outline" size={17} color={colors.textFaint} />
            </SwipePressable> : null}
          </View>
          {/* Its name with the time beside it on one line (Dec 28); a long name puts the time under it, never cut. No name: the time. */}
          <View style={styles.nameRow}>
            {hit.title ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.when, quiet && styles.whenQuiet]} numberOfLines={2}>{hit.title}</Text> : null}
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.when, quiet && styles.whenQuiet, !!hit.title && styles.whenBeside]} numberOfLines={2}>{hitWhenHere(hit)}</Text>
          </View>
        </View>
      </View>
      <View style={styles.facts}>
        {/* Where: a line of its own that wraps, so "Country Club at Wakefield Plantation" is never cut short. */}
        {wrapPlace(<SwipePressable accessibilityRole={flex ? 'text' : 'link'} accessibilityLabel={placeA11y} disabled={!canOpenCourt} onPress={(e) => { e.stopPropagation?.(); if (canOpenCourt && hit.place.lat !== undefined && hit.place.lng !== undefined) openCourt({ id: hit.place.id, name: hit.place.name, lat: hit.place.lat, lng: hit.place.lng }); }} style={({ pressed }) => [styles.place, canSetCourt && styles.placeInRow, pressed && canOpenCourt && { opacity: 0.6 }]}>
          {LESS_AI_COURTS ? null : <View style={styles.placeTile}>{flex ? <Ionicons name="chatbubbles-outline" size={13} color={colors.brand} /> : <CourtGlyph size={12} color={colors.brand} />}</View>}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.placeText} numberOfLines={2}>{placeWords}</Text>
        </SwipePressable>)}
        {/* What, in one plain line. Whether there is room is said once, in the foot beside who's in. */}
        <View style={styles.metaRow}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.details} numberOfLines={2}>
            <Text style={styles.detailsFormat}>{FORMAT_LABEL[hit.format]}</Text>{[levelText(hit, author?.profile.skillSystem), surface ? surfaceLabel[surface] : null].filter(Boolean).map((w) => ` · ${w}`).join('')}
          </Text>
        </View>
        <RepeatLine hit={hit} />
      </View>
      {hit.note ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.note} numberOfLines={3}>{hit.note}</Text> : null}
      {onlyGroup ? (
        <View style={styles.audience}>
          <View style={styles.audienceRow}>
            <Ionicons name="people-outline" size={16} color={colors.brand} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.audienceText}>{onlyGroup}</Text>
          </View>
        </View>
      ) : null}
      {line ? (
        <View style={styles.audience}>
          <View style={styles.audienceRow}>
            <Ionicons name={hit.audience === 'invite_only' ? 'lock-closed-outline' : saved ? 'bookmark-outline' : 'time-outline'} size={15} color={colors.brand} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.audienceText}>{line}</Text>
          </View>
          {invitedText ? (
            <View style={styles.audienceRow}>
              {/* Each face opens that player's profile (FaceLink); the rest of the card still opens the hit (owner, Dec 19:
                  "Anytime your click on someone's pfp it should take u to their profiel"). The overlap sits on a View round each. */}
              {invited.slice(0, 4).map((u, i) => <View key={u.id} style={{ marginLeft: i ? -6 : 0 }}><FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={20} style={styles.faceSmall} /></FaceLink></View>)}
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.invitedText} numberOfLines={1}>{invitedText}</Text>
            </View>
          ) : null}
          {mine && ((hit.audience === 'invite_first' && left > 0) || saved > 0) ? (
            <Press accessibilityRole="button" accessibilityLabel={saved ? 'Let anyone take it now' : openNowWords(forFriends)} onPress={(e) => { e.stopPropagation?.(); confirm({ ...(saved ? { title: 'Let anyone take it now?', message: 'The spot is no longer saved. The people you invited can still join if there’s room.', confirmLabel: 'Let anyone take it' } : { title: `${openNowWords(forFriends)}?`, message: `It shows at its court, in Open hits and on the map, for ${forFriends ? HIT_FRIENDS : 'everyone'}, not just the people you invited.`, confirmLabel: 'Open it' }), onConfirm: () => { void actions.openHitNow(hit.id); } }); }} style={styles.openNow}>
              <Ionicons name="earth-outline" size={15} color={colors.text} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.openNowText}>{saved ? 'Let anyone take it now' : openNowWords(forFriends)}</Text>
            </Press>
          ) : null}
        </View>
      ) : null}
      {/* Who's in, as their faces overlapping and in words; then the one thing to do. Every
          button here is the same height, border and label weight, so none reads heavier by accident.
          Your own hit with people in it has two things to do (Chat, Call off): who's in takes the
          foot's first line in full, and the two buttons share the line under it, so neither the
          names nor a button is ever squeezed (review, Oct 7: "Sam and …" on a 375pt phone). */}
      <View style={[styles.foot, twoLine && styles.footTwoLine]}>
        <View style={styles.joined}>
          {joined.length ? (
            <View style={styles.faces}>
              {/* Each face its own way to that player's profile; the overlap and stacking sit on the View round each, so the first stays on top. */}
              {lineUp.slice(0, 3).map((u, i) => <View key={u.id} style={{ marginLeft: i ? -10 : 0, zIndex: 3 - i }}><FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={FACE} style={styles.face} /></FaceLink></View>)}
            </View>
          ) : null}
          <View style={styles.footWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.spots, full && !inIt && styles.spotsFull]} numberOfLines={1}>{spotsWords(hit, currentUserId)}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.joinedText} numberOfLines={2}>{!total && !mine && left > 0 && !barred && !played ? 'Be the first in' : whoIsIn(joined, total, currentUserId, twoLine)}</Text>
          </View>
        </View>
        {mine ? (
          <View style={[styles.actions, twoLine && styles.actionsTwoLine]}>
            {myChat ? (
              <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel="Chat with who’s in" onPress={(e) => { e.stopPropagation?.(); openChat(); }} style={({ pressed }) => [styles.button, styles.openChat, styles.buttonTall, styles.buttonWide, pressed && styles.buttonPressed]}>
                <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.bg} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.openChatText}>Chat</Text>
              </SwipePressable>
            ) : null}
            <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} onPress={(e) => { e.stopPropagation?.(); confirmCallOff(hit, total, actions); }} style={({ pressed }) => [styles.button, styles.quietButton, twoLine && styles.buttonTall, pressed && styles.buttonPressed]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>Call off</Text>
            </SwipePressable>
          </View>
        ) : canLeave ? (
          // In it: the chat, and the way out of it, sharing the line under who's in (the poster's own pair).
          <View style={[styles.actions, styles.actionsTwoLine]}>
            {hit.conversationId ? (
              <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel="You’re in. Open the hit’s chat" onPress={(e) => { e.stopPropagation?.(); openChat(); }} style={({ pressed }) => [styles.button, styles.openChat, styles.buttonTall, styles.buttonWide, pressed && styles.buttonPressed]}>
                <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.bg} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.openChatText}>Open chat</Text>
              </SwipePressable>
            ) : null}
            <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel={`Can’t make it. Free your spot in ${posterFirst}’s hit`} onPress={(e) => { e.stopPropagation?.(); cantMakeIt(); }} style={({ pressed }) => [styles.button, styles.quietButton, styles.buttonTall, pressed && styles.buttonPressed]}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>Can’t make it</Text>
            </SwipePressable>
          </View>
        ) : inIt ? (
          // In a hit already played: just its chat.
          <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel="You’re in. Open the hit’s chat" onPress={(e) => { e.stopPropagation?.(); openChat(); }} style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.buttonPressed]}>
            <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.text} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondaryText}>Chat</Text>
          </SwipePressable>
        ) : full || played ? null : barred ? (wayIn ? (
          <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel={`${wayIn.label}: ${hit.forGroup?.name ?? 'the group'}. Only its members can join this hit`} onPress={(e) => { e.stopPropagation?.(); router.push(wayIn.href); }} style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.buttonPressed]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.secondaryText}>{wayIn.label}</Text>
          </SwipePressable>
        ) : null) : (
          <SwipePressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} disabled={busy} onPress={(e) => { e.stopPropagation?.(); void join(); }} style={({ pressed }) => [styles.button, styles.primary, PLAIN && styles.plainPrimary, busy && { opacity: 0.6 }, pressed && styles.buttonPressed]}>
            {/* No boxes: the ink of every other main button, no green wash. */}
            {PLAIN ? null : <BrandWash radius={buttonShape.smallRadius} curve />}
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.primaryText, PLAIN && styles.plainPrimaryText]}>{busy ? 'Joining…' : 'I’m in'}</Text>
          </SwipePressable>
        )}
      </View>
    </View>
  );
}

/** A face in the foot's line-up of who's in (26 until Dec 25). */
const FACE = 40;

/**
 * Who's in, in words, you first: "You’re in", "Sam is in", "You and Sam are
 * in", "Sam and 2 others are in". With `roomy` (a line of its own) three are
 * named: "Sam, Marcus and Priya are in". People this account is not shown
 * (hiddenJoins) are counted, never named: "2 players in" when none can be.
 */
function whoIsIn(people: { id: string; name: string }[], total: number, me: string | null, roomy = false): string {
  if (!total) return 'No one in yet';
  if (!people.length) return `${total} ${total === 1 ? 'player' : 'players'} in`;
  const ordered = [...people].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : 0));
  const word = (u: { id: string; name: string }) => (u.id === me ? 'You' : u.name.split(' ')[0]);
  const others = total - 1;
  if (!others) return ordered[0].id === me ? 'You’re in' : `${word(ordered[0])} is in`;
  if (others === 1 && ordered.length === 2) return `${word(ordered[0])} and ${word(ordered[1])} are in`;
  if (roomy && others === 2 && ordered.length === 3) return `${word(ordered[0])}, ${word(ordered[1])} and ${word(ordered[2])} are in`;
  return `${word(ordered[0])} and ${others} ${others === 1 ? 'other' : 'others'} are in`;
}

const styleDefinitions = StyleSheet.create({
  card: { ...(LESS_AI_HITS ? { borderWidth: 1, borderColor: colors.border } : lift), gap: spacing.md, padding: spacing.lg, borderRadius: corner(20), backgroundColor: colors.surface },
  // From the top, so a name on two lines doesn't push the face down.
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  headWords: { flex: 1, minWidth: 0 },
  // The last icon's drawing, not its 32pt square, ends at the page's margin.
  whoRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginRight: -7 },
  // 32 drawn, 44 to the finger; bare until pressed.
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconPressed: { backgroundColor: colors.surfaceAlt },
  whoPress: { flexShrink: 1, minWidth: 0 },
  spacer: { flex: 1 },
  who: { ...typography.body, ...font('500'), fontSize: 14, color: colors.textMuted },
  whoMine: { color: colors.text },
  // As Schedule a hit says it: heavy and tight.
  when: { ...font('700'), fontSize: 21, lineHeight: 26, letterSpacing: -0.7, color: colors.text, marginTop: -3 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
  whenBeside: { ...font('500'), letterSpacing: -0.4, color: colors.textMuted },
  whenQuiet: { color: colors.textMuted },
  facts: { gap: spacing.sm },
  place: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', maxWidth: '100%' },
  // Your flexible hit's place: Set court first, the town after it.
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  placeInRow: { alignSelf: 'center', flexShrink: 1 },
  setCourt: { paddingHorizontal: 14 },
  placeTile: { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  placeText: { ...typography.body, ...font('500'), color: colors.text, lineHeight: 20, letterSpacing: -0.15, flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  details: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  detailsFormat: { ...font('600'), color: colors.text },
  note: { ...typography.body, color: colors.text, lineHeight: 21 },
  audience: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bgElevated },
  audienceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  audienceText: { ...typography.smallStrong, color: colors.brand, flex: 1 },
  invitedText: { ...typography.small, color: colors.textMuted, flex: 1 },
  faceSmall: { borderWidth: 1.5, borderColor: colors.bgElevated, borderRadius: 11 },
  openNow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surface, ...lift },
  openNowText: { ...typography.smallStrong, color: colors.text },
  // The foot: who's in and the one thing to do. No line over it: the only lines are between one hit and the next.
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.xs },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderWidth: 2, borderColor: colors.surface, borderRadius: FACE / 2 },
  joinedText: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  footWords: { flexShrink: 1, minWidth: 0, gap: 1 },
  spots: { ...typography.smallStrong, fontSize: 14, lineHeight: 18, color: colors.text },
  spotsFull: { color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.sm },
  // Your hit with people in it: who's in on the first line, the two buttons sharing the second.
  // On a phone they fill it; on a computer's wide card they stop at 180 and sit at the right, where
  // every other card's button is, rather than stretching into a bar.
  footTwoLine: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.md },
  actionsTwoLine: { alignSelf: 'stretch', justifyContent: 'flex-end' },
  // The chat takes the room left; the way out beside it, only its words'.
  buttonWide: { flex: 1, maxWidth: 260 },
  buttonTall: { minHeight: 42 },
  // One button, three looks: the same height, border and label weight.
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: buttonShape.smallHeight, paddingHorizontal: 16, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1 },
  buttonPressed: { transform: [{ scale: PRESS_SHRINK }] },
  primary: { paddingHorizontal: 22, backgroundColor: colors.brand, borderColor: colors.brand, ...brandShadow },
  primaryText: { ...typography.bodyStrong, color: colors.brandInk },
  plainPrimary: { backgroundColor: colors.text, borderColor: colors.text, boxShadow: 'none', shadowOpacity: 0, elevation: 0 },
  plainPrimaryText: { color: colors.bg },
  secondary: { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
  secondaryText: { ...typography.bodyStrong, color: colors.text },
  // You're in: its chat is the next thing to do, in ink.
  openChat: { backgroundColor: colors.text, borderColor: colors.text },
  openChatText: { ...typography.bodyStrong, color: colors.bg },
  // The way out, plain words beside the chat, with no box, in red (Dec 28, owner: "should still be a bit red").
  quietButton: { backgroundColor: 'transparent', borderColor: 'transparent', paddingRight: 0, paddingLeft: spacing.md },
  quietText: { ...typography.bodyStrong, color: colors.danger },
});
