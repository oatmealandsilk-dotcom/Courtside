import { PRESS_SHRINK } from '@/theme/press';
import { usePaneRested } from '@/features/navigation/usePaneRested';
import React, { useEffect, useRef, useState, type RefObject } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Press } from '@/components/Press';
import { SwipePressable } from '@/components/SwipePressable';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, BrandWash } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { brandShadow } from '@/theme/fillMode';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { TipBubble } from '@/components/TipBubble';
import type { HitRequest } from '@/data/types';
import { HIT_FRIENDS, audienceLine, hitPlayed, isHitOpen, joinedCount, openNowWords, savedSpots, spotsFor, spotsWords } from '@/features/hits/audience';
import { FORMAT_LABEL, hitTime, hitWhen, levelText } from '@/features/hits/format';
import { groupBars, groupLine, groupWayIn } from '@/features/hits/groupHit';
import { canEditHit } from '@/features/hits/editHit';
import { RepeatLine } from '@/features/hits/RepeatLine';
import { confirmCallOff } from '@/features/hits/repeat';
import { holdInPlace, letGoOfPlace } from '@/features/hits/order';
import { canLeaveHit, useLeaveHit } from '@/features/hits/useLeaveHit';
import { FLEXIBLE_COURT, isFlexibleHit, placeLabel } from '@/features/hits/flexible';
import type { HitTip } from '@/features/hits/hitTips';
import { learned, tipWaiting, useTip } from '@/features/tips/tips';
import { useShownAt } from '@/features/navigation/shownAt';
import { popUp } from '@/features/notifications/whereTo';
import { useIsFocused } from '@/lib/useIsFocused';
import { useOnScreen } from '@/lib/useOnScreen';
import { notKnownAdult } from '@/features/players/age';
import { openCourt } from '@/features/players/courtLink';
import { formatMiles, formatSpotMiles } from '@/features/players/geo';
import { confirm, confirmReport } from '@/lib/confirm';
import { goBack, isChatOf, openOrReturn } from '@/lib/goBack';
import { show as showToast } from '@/lib/toast';
import { showHitAgeRefusal } from '@/features/share/hitAgeRefusal';
import { afterReport } from '@/features/moderation/reportThanks';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { buttonShape, colors, font, lift, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { LESS_AI_HITS, LESS_AI_COURTS, corner } from '@/theme/look';
import { surfaceTint } from '@/components/place/SurfaceTag';
import { surfaceKind, surfaceLabel, surfaceAdjective } from '@/features/places/courtSurface';
import { useLoadedSurface } from '@/features/players/courts';
import { noBoxes } from '@/features/noBoxes/noBoxes';

/** No boxes (features/noBoxes): I'm in in ink, as every other main button in that look. */
const PLAIN = noBoxes(10);

/**
 * A "Looking for a hit" post: who, when, where, what level and format, and
 * how many spots are left. "I'm in" joins and you stay here: the card
 * says you're in, with Open chat for the hit's group chat, where the details get sorted. The poster sees who is in and can call it off.
 * The paper plane sends the hit into any of your chats or groups, for the
 * friends who might want the spot. The place opens its court's page; with
 * `miles` (Find Players near you, the map) it says how far that is.
 *
 * A hit that is not out for everyone yet (Invite first or Only people I
 * invite, migration 76) says so in a box under its details: to its poster,
 * when it opens ("Opens to everyone at 5:30 PM"), who was invited, and
 * "Open to everyone now"; to an invited player, that they were. It has no
 * paper plane until it opens: sending it on would reach people it is not
 * for (they could not open it).
 *
 * Someone else's hit has a flag to report it (its note is their own words),
 * and their picture and name open their profile, where Block is. `linked`
 * (the default) opens the hit's own page on a tap; that page passes false,
 * so a tap there no longer opens the same page again on top.
 *
 * Oct 7 refinement (the same card; owner: "I really like these cards"): the
 * court is a line of its own that wraps to two lines instead of a pill cut
 * short; the game and level share one line with whether there is room as a
 * tag at its end (a grey "Full" when there is none, and then no faded I'm in
 * at all); the paper plane and the flag are bare icons, so the time leads;
 * who's in is their faces overlapping and their names ("You and Sam are
 * in"); and every button at the foot is the same height and weight. On
 * review: "Full" is an empty, outlined tag (a grey fill read the same as the
 * green one on the cream and Melbourne courts), a long court name wraps
 * inside itself with its distance held to its last word, and your own hit
 * with people in it gives who's in a line of its own above Chat and Call off.
 *
 * A hit you are in has "Can't make it" beside Open chat, the same pair the poster
 * has (Oct 7, audit item 2): it gives your spot back, takes you out of the
 * hit's chat and tells the poster, after a short "Free your spot?". Only
 * while the hit is still on the lists; one already played keeps its Chat. Calling
 * off your own hit tells everyone in it (the server's, migration 151).
 *
 * `tip` (the list's pick, one card at most): a just-in-time tip inside the
 * card, just above the thing it is about, once the card is in view. On
 * someone else's hit, "Tap I'm in to join" pointing at I'm in; on the hit
 * you just posted, "We'll tell you when someone's in" pointing at who's in.
 * `tipReady` is the list's own moment (its page on show, no tutorial up).
 * `tipAt`: the page's address, for a list that leaves "its page on show" to
 * the tip (see useShownAt), so the page opening others is not redrawn.
 */
export function HitCard({ hit, miles, linked = true, tip, tipReady: listReady = false, tipAt, restKey, atCourt = false, fill = false, flat = false, underDay = false }: { hit: HitRequest; miles?: number; linked?: boolean; tip?: HitTip; tipReady?: boolean; tipAt?: string;
  /** In a list under its day's heading (features/hits/byDay): it says only its time. */
  underDay?: boolean;
  /** A row of a feed rather than a card (Open hits among the activity under the iPhone's Community map, HOME_LOOK 'map-feed'): no border, shadow, corners or fill, in the page's margins; the list draws the hairlines between. */
  flat?: boolean;
  /** In a row of cards side by side (the map's court card, COURT_CARD_HIT_BOXES): the card takes its slot's full height, its foot at the bottom, so every card in the row is the same height. Nothing else about it changes. */
  fill?: boolean;
  /** Given: the tip also waits for the page to rest after any swipe, and after this changes (usePaneRested). */
  restKey?: string;
  /** On the court's own page (the court page's options): no line with the court's name, which the page already is. */
  atCourt?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const rested = usePaneRested(!!tip && restKey !== undefined, restKey);
  const tipReady = listReady && (restKey === undefined || rested);
  const { users, conversations, currentUserId, currentUser, actions, blockedIds, blockedMeIds, feedGroups } = useApp();
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<View>(null);
  const author = users.find((u) => u.id === hit.authorId);
  const posterFirst = author?.name.split(' ')[0] ?? 'The poster';
  // Never someone blocked either way (Oct 27 audit #4; the server leaves them out too, migration 191).
  const joined = hit.joinedIds.filter((id) => !blockedIds.includes(id) && !blockedMeIds.includes(id))
    .map((id) => users.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => !!u);
  // You first, as the words beside the faces say it.
  const lineUp = currentUserId ? [...joined].sort((a, b) => (a.id === currentUserId ? -1 : b.id === currentUserId ? 1 : 0)) : joined;
  const mine = hit.authorId === currentUserId;
  // Your own hit's chat, while you are in it: you can leave the chat and the hit stays up.
  const myChat = mine && !!hit.conversationId && conversations.some((c) => c.id === hit.conversationId);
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
  // The foot's line-up: its spots not taken, the last of them the ones saved for someone else (an invited player's own is theirs to take).
  const empty = Math.max(0, Math.min(3, hit.spots - total));
  const keptSpots = currentUserId && hit.invitedIds?.includes(currentUserId) ? 0 : saved;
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
  const wayIn = barred ? groupWayIn(hit) : null;
  const played = hitPlayed(hit);
  const invited = mine ? (hit.invitedIds ?? []).map((id) => users.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => !!u) : [];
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
  // Beside Set court only the town is said ("near Cary"); with no town, just how far.
  const placeWords = canSetCourt ? (hit.place.near ? `near ${hit.place.near}` : '') : placeLabel(hit.place);
  const milesText = miles === undefined ? null : flex ? formatSpotMiles(miles, true) : formatMiles(miles);
  const roughMiles = miles === undefined ? 0 : Math.max(1, Math.round(miles));
  const placeA11y = flex
    ? `${FLEXIBLE_COURT}${hit.place.near ? `, near ${hit.place.near}` : ''}${miles !== undefined ? `, about ${roughMiles} ${roughMiles === 1 ? 'mile' : 'miles'}` : ''}. You pick the court together in the chat.`
    : `${hit.place.name}${milesText ? `, ${milesText}` : ''}. See the court`;
  // The surface comes from the courts on the phone (a hit's saved place does not record it), shown as soon as they load; none found, no tag.
  // On the court's own page the facts line under its name says the surface already: no second dot here.
  const loaded = useLoadedSurface(LESS_AI_COURTS && !atCourt ? hit.place.id : undefined);
  const surface = LESS_AI_COURTS && !atCourt ? surfaceKind(loaded) : null;
  // Reported, it leaves your screens at once (the hit's own page goes back, as a reported thread's does).
  const report = () => confirmReport('hit', () => {
    afterReport(actions.reportUser(hit.authorId, `hit-request:${hit.id}`), author, actions);
    if (!linked) goBack('/discuss');
  });
  // Joined here: the card keeps its place in the list until the page is left (features/hits/order).
  const joinedHere = useRef(false);
  const focused = useIsFocused();
  useEffect(() => { if (!focused && joinedHere.current) { joinedHere.current = false; letGoOfPlace(hit.id); } }, [focused, hit.id]);
  useEffect(() => () => { if (joinedHere.current) letGoOfPlace(hit.id); }, [hit.id]);
  const join = async () => {
    if (busy) return;
    joinedHere.current = true;
    holdInPlace(hit.id);
    // Tapping it is knowing it: the tip about it never shows now.
    learned('join-hit');
    setBusy(true);
    const result = await actions.joinHit(hit.id);
    setBusy(false);
    if (result.error) {
      joinedHere.current = false;
      letGoOfPlace(hit.id);
      // Refused for age: why, and the one way in (a birthday, or friends for a teen), never 'follow each other'.
      if (result.reason === 'age') showHitAgeRefusal(currentUser, author?.name.split(' ')[0]);
      else showToast({ title: result.error, icon: 'alert-circle-outline' });
      return;
    }
    // In: you stay on the hit, and the card itself says "You're in" with Open chat (Dec 28, owner: "is it best to open the chat").
  };
  // "Can't make it": your spot back, out of the chat, and a note to the poster (see useLeaveHit).
  const cantMakeIt = useLeaveHit(hit);
  return (
    <Press ref={cardRef} accessible={linked} accessibilityRole={linked ? 'link' : undefined} disabled={!linked} onPress={linked ? () => router.push(`/hit-request/${hit.id}`) : undefined} style={[styles.card, fill && styles.cardFill, flat && styles.cardFlat]}>
      {/* Who, with the paper plane and the flag beside the name; when, under it, across the
          card's full width, so "Tomorrow 9:00 AM" stays on one line on a small phone and the
          name is never cut to "Sam Ortiz is lookin…" (Oct 5). The section says it is a hit.
          The two icons are bare (Oct 7), in faint ink with no disc behind them, so the time is
          what the eye lands on; a press still shows the disc. */}
      <View style={styles.head}>
        <Press accessibilityRole={openPoster ? 'link' : undefined} accessibilityLabel={openPoster ? `Open ${author!.name}'s profile` : undefined} disabled={!openPoster} onPress={(e) => { e.stopPropagation?.(); openPoster?.(); }}>
          <Avatar name={author?.name ?? '?'} seed={author?.avatarSeed ?? hit.id} uri={author?.avatarUrl} size={40} />
        </Press>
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
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.when, quiet && styles.whenQuiet, !!hit.title && styles.whenBeside]} numberOfLines={1}>{underDay ? hitTime(hit.startsAt) : hitWhen(hit.startsAt)}</Text>
          </View>
        </View>
      </View>
      <View style={styles.facts}>
        {/* Where: a line of its own that wraps, so "Country Club at Wakefield Plantation" is never cut short. */}
        {atCourt ? null : wrapPlace(<SwipePressable accessibilityRole={flex ? 'text' : 'link'} accessibilityLabel={placeA11y} disabled={!canOpenCourt} onPress={(e) => { e.stopPropagation?.(); if (canOpenCourt && hit.place.lat !== undefined && hit.place.lng !== undefined) openCourt({ id: hit.place.id, name: hit.place.name, lat: hit.place.lat, lng: hit.place.lng }); }} style={({ pressed }) => [styles.place, canSetCourt && styles.placeInRow, pressed && canOpenCourt && { opacity: 0.6 }]}>
          {LESS_AI_COURTS ? null : <View style={styles.placeTile}>{flex ? <Ionicons name="chatbubbles-outline" size={13} color={colors.brand} /> : <CourtGlyph size={12} color={colors.brand} />}</View>}
          {/* The distance is held to the name's last word by no-break spaces, so a long name
              wraps inside itself ("Country Club at Wakefield / Plantation · 2.6 mi") and never
              leaves a dot dangling at a line's end or the distance alone on the second line. */}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.placeText} numberOfLines={2}>{placeWords}{milesText ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.placeMiles}>{`${placeWords ? ' · ' : ''}${milesText.replace(/ /g, ' ')}`}</Text> : null}</Text>
        </SwipePressable>)}
        {/* What, then whether there is room, as a tag at the line's end: a grey "Full" once there is none. */}
        <View style={styles.metaRow}>
          {surface ? <View style={styles.surfaceLead} accessible accessibilityLabel={`${surfaceAdjective[surface]} court`}><View style={[styles.surfaceDot, { backgroundColor: surfaceTint(surface) }]} /><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.details}>{surfaceLabel[surface]} ·</Text></View> : null}
          <Text style={[styles.details, surface ? styles.detailsAfterSurface : null]} numberOfLines={1}>
            <Text style={styles.detailsFormat}>{FORMAT_LABEL[hit.format]}</Text>{` · ${levelText(hit, author?.profile.skillSystem)}`}
          </Text>
          <View style={[styles.tag, full && styles.tagFull]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.tagText, full && styles.tagTextFull]}>{spotsWords(hit, currentUserId)}</Text>
          </View>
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
      {/* The list's tip, if this card carries it: in the card's flow just above the foot,
          pointing down at I'm in (someone else's hit) or at who's in (the hit you just posted). */}
      {tip && (tip === 'hit-posted' ? mine && total === 0 : !mine && !inIt && !full && !barred && !played) ? <CardTip tip={tip} ready={tipReady} at={tipAt} cardRef={cardRef} /> : null}
      {/* Who's in, as their faces overlapping and in words; then the one thing to do. Every
          button here is the same height, border and label weight, so none reads heavier by accident.
          Your own hit with people in it has two things to do (Chat, Call off): who's in takes the
          foot's first line in full, and the two buttons share the line under it, so neither the
          names nor a button is ever squeezed (review, Oct 7: "Sam and …" on a 375pt phone). */}
      <View style={[styles.foot, twoLine && styles.footTwoLine, fill && styles.footFill]}>
        <View style={styles.joined}>
          {joined.length || empty ? (
            <View style={styles.faces}>
              {/* Each face its own way to that player's profile; the overlap and stacking sit on the View round each, so the first stays on top. */}
              {lineUp.slice(0, 3).map((u, i) => <View key={u.id} style={{ marginLeft: i ? -10 : 0, zIndex: 3 - i }}><FaceLink userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={FACE} style={styles.face} /></FaceLink></View>)}
              {/* Then the spots not taken, so the hit reads as a line-up with room in it (Dec 25, owner: "find a way to show the people in more"). The tag above says the number. */}
              {Array.from({ length: empty }, (_, i) => (
                <View key={`open-${i}`} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={[styles.openSpot, { marginLeft: i || joined.length ? -6 : 0 }]}>
                  <Ionicons name={i >= empty - keptSpots ? 'bookmark' : 'add'} size={i >= empty - keptSpots ? 14 : 19} color={colors.brand} />
                </View>
              ))}
            </View>
          ) : null}
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.joinedText, inIt && styles.joinedTextMine]} numberOfLines={2}>{!total && !mine && left > 0 && !barred && !played ? 'Be the first in' : whoIsIn(joined, total, currentUserId, twoLine)}</Text>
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
  // Seen once the card and the tip it will grow by both fit above the tab bar: I'm in (or "No one in yet") stays in sight under it.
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
      // Someone else's hit: at I'm in, on the right. Yours: at "No one in yet", on the left.
      {...(tip === 'join-hit' ? { pointerRight: JOIN_POINTER, style: { alignItems: 'flex-end' as const } } : { pointerInset: 26, style: { alignItems: 'flex-start' as const } })}
    />
  );
}
/** From the card's right edge to the middle of I'm in, less half the pointer. */
const JOIN_POINTER = 38;
/** About what the tip adds to the card while it shows (TipBubble inline: its bubble, the pointer and the room round them). */
const TIP_ROOM = 72;
/** A face in the foot's line-up of who's in (26 until Dec 25). */
const FACE = 40;

/**
 * Who's in, in words, you first: "You’re in", "Sam is in", "You and Sam are
 * in", "Sam and 2 others are in". With `roomy` (a line of its own) three are
 * named: "Sam, Marcus and Priya are in". People this account is not shown
 * (hiddenJoins) are counted, never named: "2 players in" when none can be.
 */
export function whoIsIn(people: { id: string; name: string }[], total: number, me: string | null, roomy = false): string {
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
  // A feed row (`flat`): the card's insides as they are, on the page itself, its words in the page's margins.
  cardFlat: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0, paddingHorizontal: 0, paddingVertical: spacing.lg },
  // `fill`: the slot's full height, the foot held to the bottom.
  cardFill: { flex: 1 },
  footFill: { marginTop: 'auto' },
  // The court's surface, when the courts already on the phone know it: its dot and word lead the details line.
  surfaceLead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  surfaceDot: { width: 7, height: 7, borderRadius: 4 },
  detailsAfterSurface: { marginLeft: -4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headWords: { flex: 1, minWidth: 0 },
  whoRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  // 32 drawn, 44 to the finger; bare until pressed.
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconPressed: { backgroundColor: colors.surfaceAlt },
  whoPress: { flexShrink: 1, minWidth: 0 },
  spacer: { flex: 1 },
  who: { ...typography.bodyStrong, color: colors.text },
  whoMine: { color: colors.brand },
  when: { ...typography.title, fontSize: 20, color: colors.text, marginTop: -2 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
  whenBeside: { color: colors.textMuted },
  whenQuiet: { color: colors.textMuted },
  facts: { gap: spacing.sm },
  place: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', maxWidth: '100%' },
  // Your flexible hit's place: Set court first, the town after it.
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  placeInRow: { alignSelf: 'center', flexShrink: 1 },
  setCourt: { paddingHorizontal: 14 },
  placeTile: { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  placeText: { ...typography.body, ...font('500'), color: colors.text, lineHeight: 20, letterSpacing: -0.15, flexShrink: 1 },
  placeMiles: { ...typography.body, color: colors.textMuted, letterSpacing: 0 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  details: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  detailsFormat: { ...font('600'), color: colors.text },
  // Room left: a small tag, not a pill (only what can be pressed is fully round). Ink on Dim Green, so it reads on every court.
  // "Full" is the same tag emptied out: no fill, a hairline and muted words. A grey fill was all but the
  // same colour as Dim Green on the cream and Melbourne courts, so open and full looked alike (review, Oct 7).
  tag: { marginLeft: 'auto', paddingHorizontal: 8, height: 22, borderRadius: 6, borderWidth: 1, borderColor: colors.brandDim, justifyContent: 'center', backgroundColor: colors.brandDim },
  tagFull: { backgroundColor: 'transparent', borderColor: colors.borderStrong },
  tagText: { ...typography.caption, fontSize: 12, letterSpacing: 0, color: colors.text },
  tagTextFull: { color: colors.textMuted },
  note: { ...typography.body, color: colors.text, lineHeight: 21 },
  audience: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bgElevated },
  audienceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  audienceText: { ...typography.smallStrong, color: colors.brand, flex: 1 },
  invitedText: { ...typography.small, color: colors.textMuted, flex: 1 },
  faceSmall: { borderWidth: 1.5, borderColor: colors.bgElevated, borderRadius: 11 },
  openNow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surface, ...lift },
  openNowText: { ...typography.smallStrong, color: colors.text },
  // The foot: who's in and the one thing to do, under a hairline.
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderWidth: 2, borderColor: colors.surface, borderRadius: FACE / 2 },
  openSpot: { width: FACE - 4, height: FACE - 4, borderRadius: FACE / 2, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.brand, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  joinedText: { ...typography.small, color: colors.textMuted, flexShrink: 1 },
  joinedTextMine: { ...font('600'), color: colors.text },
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
  quietButton: { backgroundColor: 'transparent', borderColor: 'transparent' },
  quietText: { ...typography.bodyStrong, color: colors.danger },
});
