import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeIn, LayoutAnimationConfig } from 'react-native-reanimated';

import { HoldFace } from '@/components/HoldFace';
import { Avatar } from '@/components/ui';
import { catchSecondTap } from '@/components/ConfirmHost';
import { FaceLink } from '@/components/FaceLink';
import { PaneFade } from '@/components/PickEase';
import { CourtMapThumb } from '@/components/map/CourtMapThumb';
import { MapCreditDot } from '@/components/map/MapCreditDot';
import { surfaceTint } from '@/components/place/SurfaceTag';
import type { HitRequest, ID, User } from '@/data/types';
import { HIT_FRIENDS, audienceLine, hitPlayed, invitesOver, isHitOpen, joinedCount, openNowWords, savedSpots, spotsFor, spotsWords } from '@/features/hits/audience';
import { groupBars, groupLine, groupWayIn } from '@/features/hits/groupHit';
import { canEditHit } from '@/features/hits/editHit';
import { canLeaveHit, useLeaveHit } from '@/features/hits/useLeaveHit';
import { FLEXIBLE_COURT, FLEXIBLE_LINE, isFlexibleHit } from '@/features/hits/flexible';
import { dayMoment } from '@/features/hits/anytime';
import { hitWhenHere } from '@/features/hits/courtClock';
import { FORMAT_LABEL, daysAhead, levelText } from '@/features/hits/format';
import { InvitePlayersPage } from '@/features/hits/InvitePlayers';
import { RepeatLine } from '@/features/hits/RepeatLine';
import { confirmCallOff } from '@/features/hits/repeat';
import { afterReport } from '@/features/moderation/reportThanks';
import { sameCourt } from '@/features/places/court';
import { courtSurfaceOf, surfaceAdjective, surfaceKind, surfaceLabel, type SurfaceKind } from '@/features/places/courtSurface';
import { areaOf } from '@/features/places/search';
import { shownName } from '@/features/people/shownName';
import { notKnownAdult } from '@/features/players/age';
import { openCourt } from '@/features/players/courtLink';
import { fetchCourts, useLoadedSurface, type Court } from '@/features/players/courts';
import { isOfficial } from '@/features/players/official';
import { learned } from '@/features/tips/tips';
import { levelLabel } from '@/lib/badges';
import { confirm, confirmReport } from '@/lib/confirm';
import { agoInWords } from '@/lib/format';
import { goBack, isChatOf, openOrReturn } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { showHitAgeRefusal } from '@/features/share/hitAgeRefusal';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_SHRINK } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { buttonShape, colors, font, pageIsDark, radius, spacing, typography } from '@/theme';

/** The court's small map, square. */
const THUMB = 64;
/** One seat: a face (or the empty dashed ring) over a name and a line. */
const SEAT_W = 84;
const RING = 64;
/** A seat taken or freed while you look: its face or ring fades in, instead of being there from one frame to the next. */
const SEAT_IN = FadeIn.duration(180).easing(EASE_OUT);
/** Nobody was asked for by name before the list opened. */
const NOBODY: ID[] = [];

/**
 * An open hit's own page with its seats (features/inspo/seat, Round 1 #6): the same hit, the same rules and the
 * same things to do as HitCard + Who's in, laid out as the findplay board's "Improved" picture. Who posted it and
 * when, the time big, the court (its map's facts and town, a small map), a Game | Level | Surface strip, the note,
 * then Players as seats: the poster, everyone in it this account is shown, and each spot still open as an empty
 * dashed ring, the first one "You?" while you can take it. Then the one thing to do: I'm in (full width, green),
 * or Chat with Call off / Can't make it.
 *
 * People in it this account is not shown (a teen who joined, to someone they do not follow: hiddenJoins) and anyone
 * blocked either way take a spot but get no seat and no name: counted under the seats, as Who's in counts them.
 */
export function HitSeats({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, conversations, currentUserId, currentUser, actions, blockedIds, blockedMeIds, feedGroups, feedGroupsAsked, feedGroupsOn } = useApp();
  const [busy, setBusy] = useState(false);
  const author = users.find((u) => u.id === hit.authorId);
  const posterFirst = author?.name.split(' ')[0] ?? 'The poster';
  // Never someone blocked either way (Oct 27 audit #4; the server leaves them out too, migration 191).
  const joined = hit.joinedIds.filter((id) => !blockedIds.includes(id) && !blockedMeIds.includes(id))
    .map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u);
  const mine = hit.authorId === currentUserId;
  // Your own hit's chat, while you are in it: you can leave the chat and the hit stays up.
  const myChat = mine && !!hit.conversationId && conversations.some((c) => c.id === hit.conversationId);
  const inIt = !!currentUserId && hit.joinedIds.includes(currentUserId);
  const canLeave = canLeaveHit(hit, currentUserId);
  const total = joinedCount(hit);
  const left = spotsFor(hit, currentUserId);
  // Kept for invited players a while ("Save a spot").
  const saved = savedSpots(hit);
  const full = left === 0;
  const quiet = full && !mine && !inIt;
  // For one group alone (features/hits/groupHit): anyone else gets the way into the group instead of I'm in.
  const onlyGroup = groupLine(hit);
  const barred = groupBars(hit, currentUserId, feedGroups);
  const played = hitPlayed(hit);
  const wayIn = barred && !full && !played ? groupWayIn(hit, feedGroupsOn ? feedGroupsAsked : null) : null;
  const canJoin = !mine && !inIt && !full && !barred && !played;
  const unnamed = Math.max(0, total - joined.length);
  const open = isHitOpen(hit);
  const theirs = !mine && !!currentUserId;
  const openPoster = theirs && author ? () => router.push(`/user/${author.id}`) : undefined;
  const flex = isFlexibleHit(hit);
  const spot = !flex && hit.place.lat !== undefined && hit.place.lng !== undefined ? { lat: hit.place.lat, lng: hit.place.lng } : null;
  const canSetCourt = mine && flex && !hit.cancelled && Date.parse(hit.startsAt) > Date.now() - 3_600_000;

  // What the map knows about the court (how many, lights, surface) and its town, as the court's own page asks.
  const [mapCourt, setMapCourt] = useState<Court | null>(null);
  const [town, setTown] = useState<string | null>(null);
  // The real map is up in the small picture, so it carries the map's credit.
  const [realMap, setRealMap] = useState(false);
  const placeId = hit.place.id;
  const lat = spot?.lat;
  const lng = spot?.lng;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return undefined;
    let on = true;
    fetchCourts({ lat, lng }, 2000)
      .then((list) => { if (on) setMapCourt(list.find((c) => !!placeId && c.id === placeId) ?? list.find((c) => sameCourt(c, { lat, lng })) ?? null); })
      .catch(() => undefined);
    areaOf({ lat, lng }).then((t) => { if (on && t) setTown(t.split(',')[0].trim()); }).catch(() => undefined);
    return () => { on = false; };
  }, [placeId, lat, lng]);
  const loaded = useLoadedSurface(placeId);
  const surface: SurfaceKind | null = (mapCourt ? courtSurfaceOf(mapCourt) : null) ?? surfaceKind(loaded);
  const courtFacts = flex
    ? (hit.place.near ? `near ${hit.place.near}` : FLEXIBLE_LINE)
    : [mapCourt ? (mapCourt.count > 1 ? `${mapCourt.count} courts` : '1 court') : null, mapCourt?.lit ? 'Lights' : null, town].filter(Boolean).join(' · ');

  const scale = author?.profile.skillSystem;
  const level = levelText(hit, scale === 'NTRP' ? undefined : scale);
  // Not known to be an adult: your hits reach only friends (features/hits/visible), and their words say so.
  const forFriends = !!currentUser && notKnownAdult(currentUser);
  const line = audienceLine(hit, currentUserId, forFriends);
  const invited = mine ? (hit.invitedIds ?? []).map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u) : [];
  const invitedText = invited.length === 0 ? (hit.includeGroups ? 'Your groups are invited' : null)
    : `${invited.length === 1 ? invited[0].name.split(' ')[0] : invited.length === 2 ? `${invited[0].name.split(' ')[0]} and ${invited[1].name.split(' ')[0]}` : `${invited[0].name.split(' ')[0]} and ${invited.length - 1} more`} invited${hit.includeGroups ? ', and your groups' : ''}`;

  // Opened from that chat (its Details' link to the hit): back to it, never a second copy on top.
  const openChat = () => { const chat = hit.conversationId; if (chat) openOrReturn(`/messages/${chat}`, isChatOf(chat)); };
  const join = async () => {
    if (busy) return;
    learned('join-hit');
    haptics.tap();
    setBusy(true);
    // Open chat takes this button's place at once: a double tap's second is let go.
    catchSecondTap();
    const result = await actions.joinHit(hit.id);
    setBusy(false);
    if (result.error) {
      // Refused for age: why, and the one way in (a birthday, or friends for a teen), never 'follow each other'.
      if (result.reason === 'age') showHitAgeRefusal(currentUser, author?.name.split(' ')[0]);
      else showToast({ title: result.error, icon: 'alert-circle-outline' });
      return;
    }
    // In: you stay on the hit's page, which now has your seat filled and Open chat (HitCard does the same).
  };
  const cantMakeIt = useLeaveHit(hit);
  const callOff = () => confirmCallOff(hit, total, actions);

  // Your own hit, not started: an open spot's + opens the invite list (Dec 29, owner: "Clicking the + should function").
  // Its spots were saved once already: the server asks nobody more, so the + sends the hit to a chat instead.
  const canAsk = canEditHit(hit, currentUserId);
  const [asking, setAsking] = useState(false);
  const [picked, setPicked] = useState<ID[]>([]);
  // Which opening of the list is up (0: none). Closed while its invites were still going, an answer of no is said in a note
  // instead, and a list opened again since stays open.
  const opening = useRef(0);
  const openings = useRef(0);
  const closeList = () => { opening.current = 0; setAsking(false); };
  const askSomeone = () => {
    haptics.tap();
    if (invitesOver(hit)) { router.push({ pathname: '/share', params: { kind: 'hit-request', id: hit.id } }); return; }
    setPicked([]);
    openings.current += 1;
    opening.current = openings.current;
    setAsking(true);
  };
  // A hit for one group asks only the people in it.
  const onlyIds = useMemo(() => (hit.forGroup ? feedGroups.find((g) => g.id === hit.forGroup?.id)?.members.map((m) => m.id) ?? NOBODY : undefined), [hit.forGroup, feedGroups]);
  const taken = new Map<ID, string>([...(hit.invitedIds ?? []).map((id): [ID, string] => [id, 'Already invited']), ...hit.joinedIds.map((id): [ID, string] => [id, 'Already in'])]);
  const sendInvites = async () => {
    const from = opening.current;
    const failed = await tryInvites();
    const same = opening.current === from;
    if (failed && !same) showToast({ title: failed, icon: 'alert-circle-outline' });
    if (!failed && same) closeList();
    return failed;
  };
  const tryInvites = async (): Promise<string> => {
    const to = picked;
    const names = (ids: ID[]) => { const first = ids.map((id) => users.find((u) => u.id === id)?.name.split(' ')[0] ?? 'A player'); return first.length === 1 ? first[0] : first.length === 2 ? `${first[0]} and ${first[1]}` : `${first.length} players`; };
    try {
      const took = await actions.inviteToHit(hit.id, to);
      if (!took.length) return `${to.length === 1 ? names(to) : 'The people you picked'} can’t be invited to this hit.`;
      // It lands in your chat with each of them too, as when you schedule one.
      actions.shareToChats({ userIds: took }, { kind: 'hit-request', id: hit.id });
      showToast({ title: `${names(took)} invited`, body: took.length < to.length ? `${took.length} of ${to.length} were invited.` : undefined, icon: 'paper-plane-outline' });
      return '';
    } catch (e) {
      // They may have gone and only the answer been lost: the hit is asked for again, so the list says who is invited.
      void actions.refreshHits().catch(() => false);
      return e instanceof Error ? e.message : 'The invites didn’t go. Try again.';
    }
  };

  const seats: User[] = [...(author ? [author] : []), ...joined];
  // Every seat not taken: the free ones, then the ones saved for someone else (an invited player's own is theirs to take).
  const savedSeats = canJoin && !!currentUserId && !!hit.invitedIds?.includes(currentUserId) ? 0 : saved;
  const empty = Math.max(0, hit.spots - total);
  const seatCount = seats.length + empty;

  return (
    <View style={styles.page}>
      {/* Who posted it, and when; the paper plane sends it to a chat. */}
      <View style={styles.head}>
        <Pressable accessibilityRole={openPoster ? 'link' : undefined} accessibilityLabel={openPoster ? `${author!.name}. Open profile` : undefined} disabled={!openPoster} onPress={openPoster} style={({ pressed }) => [styles.headWho, pressed && openPoster && styles.pressed]}>
          <HoldFace nested onPress={openPoster}><Avatar name={author?.name ?? '?'} seed={author?.avatarSeed ?? hit.id} uri={author?.avatarUrl} size={40} /></HoldFace>
          <View style={styles.headWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, mine && styles.nameMine]} numberOfLines={1}>{mine ? 'Your hit' : author?.name ?? 'A player'}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small} numberOfLines={1}>Posted {agoInWords(hit.createdAt).replace(/^Just now$/, 'just now')}</Text>
          </View>
        </Pressable>
        {open ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Send this hit to a chat" hitSlop={8} onPress={() => router.push({ pathname: '/share', params: { kind: 'hit-request', id: hit.id } })} style={({ pressed }) => [styles.headerButton, pressed && styles.headerButtonPressed]}>
            <Ionicons name="paper-plane-outline" size={21} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      {hit.title ? <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.when, quiet && styles.whenQuiet]}>{hit.title}</Text> : null}
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.when, !!hit.title && styles.whenUnder, quiet && styles.whenQuiet]}>{hitWhenHere(hit)}</Text>
      <RepeatLine hit={hit} />

      {/* The court, with its small map; a tap opens its page. Your flexible hit: Set court where the map would be.
          With no court the row is not one item, so VoiceOver on iPhone reaches its words and Set court on their own. */}
      <Pressable accessible={!!spot} accessibilityRole={spot ? 'link' : 'text'} accessibilityLabel={spot ? `${hit.place.name}${courtFacts ? `, ${courtFacts}` : ''}. See the court` : undefined} disabled={!spot} onPress={() => { if (spot) openCourt({ id: hit.place.id, name: hit.place.name, lat: spot.lat, lng: spot.lng }); }} style={({ pressed }) => [styles.place, pressed && spot && styles.pressed]}>
        <View style={styles.placeWords}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={2}>{flex ? FLEXIBLE_COURT : hit.place.name}</Text>
          {/* A court on the map keeps this line while its facts and town are asked, so nothing under it jumps when they land. */}
          {courtFacts || spot ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small} numberOfLines={2}>{courtFacts || ' '}</Text> : null}
        </View>
        {spot ? (
          <View style={styles.thumb}>
            <CourtMapThumb lat={spot.lat} lng={spot.lng} width={THUMB} height={THUMB} onShown={setRealMap} />
            <View pointerEvents="none" style={styles.thumbDot} />
            <View pointerEvents="none" style={styles.thumbEdge} />
            {realMap ? <MapCreditDot style={styles.thumbCredit} size={10} fontSize={6.5} /> : null}
          </View>
        ) : canSetCourt ? (
          <Pressable accessibilityRole="button" hitSlop={buttonShape.smallSlop} accessibilityLabel="Set court. Pick the court for this hit" onPress={() => router.push({ pathname: '/set-court', params: { id: hit.id } })} style={({ pressed }) => [styles.smallButton, pressed && styles.shrink]}>
            <Ionicons name="location-outline" size={16} color={colors.text} />
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.smallButtonText}>Set court</Text>
          </Pressable>
        ) : null}
      </Pressable>

      {/* Game | Level | Surface, each a label over its value, hairlines between. No surface known, two columns. */}
      <View style={styles.facts}>
        <Fact label="Game" value={FORMAT_LABEL[hit.format]} first />
        {/* NTRP is said in the label: beside the numbers it is too long for a third of the row. */}
        <Fact label={scale === 'NTRP' && (hit.levelMin !== undefined || hit.levelMax !== undefined) ? 'NTRP level' : 'Level'} value={level} />
        {surface ? <Fact label="Surface" value={surfaceLabel[surface]} tint={surfaceWord(surfaceTint(surface))} a11y={`Surface: ${surfaceAdjective[surface]} court`} /> : null}
      </View>

      {hit.note ? <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.note}>{hit.note}</Text> : null}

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
              {/* Each invited face opens that person (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
              {invited.slice(0, 4).map((u, i) => <FaceLink key={u.id} userId={u.id} name={u.name}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={20} style={[styles.faceSmall, { marginLeft: i ? -6 : 0 }]} /></FaceLink>)}
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.invitedText} numberOfLines={1}>{invitedText}</Text>
            </View>
          ) : null}
          {mine && ((hit.audience === 'invite_first' && left > 0) || saved > 0) ? (
            <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Let anyone take it now' : openNowWords(forFriends)} onPress={() => confirm({ ...(saved ? { title: 'Let anyone take it now?', message: 'The spot is no longer saved. The people you invited can still join if there’s room.', confirmLabel: 'Let anyone take it' } : { title: `${openNowWords(forFriends)}?`, message: `It shows at its court, in Open hits and on the map, for ${forFriends ? HIT_FRIENDS : 'everyone'}, not just the people you invited.`, confirmLabel: 'Open it' }), onConfirm: () => { void actions.openHitNow(hit.id); } })} style={({ pressed }) => [styles.openNow, pressed && styles.shrink]}>
              <Ionicons name="earth-outline" size={15} color={colors.text} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.openNowText}>{saved ? 'Let anyone take it now' : openNowWords(forFriends)}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.rule} />

      {/* Players, as seats: who's in, then each spot still open. */}
      <View style={styles.playersHead}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.section}>Players</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{mine && saved ? spotsWords({ ...hit, authorId: '' }, null) : spotsWords(hit, currentUserId)}</Text>
      </View>
      <LayoutAnimationConfig skipEntering>
      <View style={[styles.seats, seatCount >= 4 && styles.seatsTight]}>
        {seats.map((user) => {
          const you = user.id === currentUserId;
          // The level, and whether it is verified on a line of its own: a seat is too narrow for both ("UTR 10.4 · …").
          const level = (between: string) => (isOfficial(user.id) ? '' : levelLabel(user.profile, between));
          return (
            <Pressable key={user.id} accessibilityRole={you ? undefined : 'link'} accessibilityLabel={you ? undefined : `${shownName(user)}${level('') ? `, ${level(', ')}` : ''}. Open profile`} disabled={you} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.seat, pressed && styles.pressed]}>
              <Reanimated.View entering={SEAT_IN} style={styles.seat}>
                <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={RING} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.seatName} numberOfLines={1}>{you ? 'You' : shownName(user).split(' ')[0]}</Text>
                {level('') ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.seatSub} numberOfLines={2}>{level('\n')}</Text> : null}
              </Reanimated.View>
            </Pressable>
          );
        })}
        {Array.from({ length: empty }, (_, i) => {
          const yours = canJoin && i === 0;
          const kept = i >= empty - savedSeats;
          // By its place in the row: as someone takes one, the spots after it stay as they are.
          const spot = `open-${seats.length + i}`;
          // What a tap on it does, whoever you are: take it, join its group first, or (your own hit) invite someone. With nothing
          // to do, it has no + (Dec 29, owner: "Clicking the + should function").
          const tap = kept && !yours ? null
            : canJoin ? { label: yours ? 'You? Open spot. Join this hit' : 'Open spot. Join this hit', go: () => { void join(); } }
            : canAsk ? { label: 'Open spot. Invite a player', go: askSomeone }
            : wayIn ? { label: `Open spot. ${wayIn.label}`, go: () => router.push(wayIn.href) } : null;
          const seat = (
            <Reanimated.View entering={SEAT_IN} style={styles.seat}>
              <View style={styles.openRing}>
                <Ionicons name={kept ? 'bookmark-outline' : tap ? 'add' : 'person-outline'} size={kept || !tap ? 22 : 28} color={kept || tap ? colors.brand : colors.textFaint} />
              </View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.seatName, styles.seatYou, !yours && styles.seatOpen]} numberOfLines={1}>{yours ? 'You?' : kept ? 'Saved' : 'Open spot'}</Text>
              {yours ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.seatSub} numberOfLines={1}>Open spot</Text> : null}
            </Reanimated.View>
          );
          return tap ? (
            <Pressable key={spot} accessibilityRole="button" accessibilityLabel={tap.label} disabled={busy} onPress={tap.go} style={({ pressed }) => [styles.seat, pressed && styles.pressed]}>
              {seat}
            </Pressable>
          ) : (
            <View key={spot} accessible accessibilityLabel={kept ? 'Spot saved for an invited player' : 'Open spot'} style={styles.seat}>{seat}</View>
          );
        })}
      </View>
      </LayoutAnimationConfig>
      {unnamed ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.unnamed}>{`and ${unnamed} more ${unnamed === 1 ? 'player' : 'players'}`}</Text> : null}

      {/* The one thing to do (as you join or drop out, the next one fades in). */}
      <PaneFade of={canJoin ? 'join' : wayIn ? 'group' : mine ? 'mine' : canLeave ? 'leave' : 'chat'}>
      {canJoin ? (
        <View style={styles.cta}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void join(); }} style={({ pressed }) => [styles.join, busy && styles.joinBusy, pressed && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.joinText}>{busy ? 'Joining…' : 'I’m in'}</Text>
          </Pressable>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ctaNote}>{`You get a chat with ${posterFirst} to sort the details.`}</Text>
        </View>
      ) : wayIn ? (
        <View style={styles.cta}>
          <Pressable accessibilityRole="button" onPress={() => router.push(wayIn.href)} style={({ pressed }) => [styles.join, pressed && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.joinText}>{wayIn.label}</Text>
          </Pressable>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ctaNote}>{`Join ${hit.forGroup?.name ?? 'the group'} first, then say you’re in.`}</Text>
        </View>
      ) : mine ? (
        <View style={styles.pair}>
          {myChat ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Chat with who’s in" onPress={openChat} style={({ pressed }) => [styles.wide, styles.openChat, pressed && styles.shrink]}>
              <Ionicons name="chatbubble-ellipses-outline" size={17} color={colors.bg} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.openChatText}>Chat</Text>
            </Pressable>
          ) : null}
          {canEditHit(hit, currentUserId) ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Edit this hit" onPress={() => router.push({ pathname: '/edit-hit', params: { id: hit.id } })} style={({ pressed }) => [styles.wide, styles.secondary, pressed && styles.shrink]}>
              <Ionicons name="pencil-outline" size={17} color={colors.text} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.secondaryText}>Edit</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={callOff} style={({ pressed }) => [styles.wide, styles.quietButton, pressed && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.quietText}>Call off</Text>
          </Pressable>
        </View>
      ) : canLeave ? (
        <View style={styles.pair}>
          {hit.conversationId ? (
            <Pressable accessibilityRole="button" accessibilityLabel="You’re in. Open the hit’s chat" onPress={openChat} style={({ pressed }) => [styles.wide, styles.openChat, pressed && styles.shrink]}>
              <Ionicons name="chatbubble-ellipses-outline" size={17} color={colors.bg} />
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.openChatText}>Open chat</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={`Can’t make it. Free your spot in ${posterFirst}’s hit`} onPress={cantMakeIt} style={({ pressed }) => [styles.wide, styles.quietButton, pressed && styles.shrink]}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.quietText}>Can’t make it</Text>
          </Pressable>
        </View>
      ) : inIt && hit.conversationId ? (
        <View style={styles.pair}>
          <Pressable accessibilityRole="button" accessibilityLabel="You’re in. Open the hit’s chat" onPress={openChat} style={({ pressed }) => [styles.wide, styles.secondary, pressed && styles.shrink]}>
            <Ionicons name="chatbubble-ellipses-outline" size={17} color={colors.text} />
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.secondaryText}>Chat</Text>
          </Pressable>
        </View>
      ) : played && !inIt ? (
        <View style={styles.cta}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.ctaNote}>This hit has already happened.</Text>
        </View>
      ) : null}
      </PaneFade>
      {canAsk ? (
        <InvitePlayersPage visible={asking} focus={false} onClose={closeList} picked={picked} onPicked={setPicked} first={NOBODY} today={daysAhead(dayMoment(hit.startsAt), new Date()) === 0} only={onlyIds}
          asks={{ send: sendInvites, taken, line: !hit.forGroup && (!hit.audience || hit.audience === 'everyone' || hit.audience === 'save_spot') ? 'Open spots are saved for the players you invite, for up to 3 hours.' : undefined }} />
      ) : null}
    </View>
  );
}

/**
 * The page header's "...", on someone else's hit: Report (today's flag on the card, moved up where the picture has it).
 * Reported, the hit leaves your screens at once: the page goes back.
 */
export function HitSeatsMenu({ hit }: { hit: HitRequest }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId, actions } = useApp();
  if (!currentUserId || hit.authorId === currentUserId) return null;
  const author = users.find((u) => u.id === hit.authorId);
  const report = () => confirmReport('hit', () => {
    afterReport(actions.reportUser(hit.authorId, `hit-request:${hit.id}`), author, actions);
    goBack('/discuss');
  });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Report this hit" hitSlop={8} onPress={report} style={({ pressed }) => [styles.headerButton, pressed && styles.headerButtonPressed]}>
      <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
    </Pressable>
  );
}

/**
 * The surface's colour as words: as it is on a light court; on a dark one (Night, New York), moved 30% toward white,
 * since the court-drawing colour itself is too dark to read as small words on a dark page.
 */
function surfaceWord(tint: string): string {
  if (!pageIsDark()) return tint;
  const hex = tint.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return tint;
  return `#${[0, 2, 4].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16); return Math.round(c + (255 - c) * 0.3).toString(16).padStart(2, '0'); }).join('')}`;
}

/** A browser does not shrink a fact to fit (adjustsFontSizeToFit): one too long for its column there goes onto a second line. */
const FACT_LINES = Platform.OS === 'web' ? 2 : 1;

/** One column of the facts strip: a small label over its value. */
function Fact({ label, value, tint, first = false, a11y }: { label: string; value: string; tint?: string; first?: boolean; a11y?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View accessible accessibilityLabel={a11y ?? `${label}: ${value}`} style={[styles.fact, first ? styles.factFirst : styles.factLine]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.factLabel} numberOfLines={1}>{label}</Text>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.factValue, tint ? { color: tint } : null]} numberOfLines={FACT_LINES} adjustsFontSizeToFit minimumFontScale={0.8}>{value}</Text>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { paddingTop: 6, paddingBottom: spacing.xl },
  pressed: { opacity: 0.6 },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  // Dec 22 polish: a browser ignores hitSlop, so there the circle itself is the 44-point target, its margin giving the
  // extra back so the glyph stays where it was. The phone keeps 36 and its slop.
  headerButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', ...(Platform.OS === 'web' ? { width: 44, height: 44, borderRadius: 22, margin: -4 } : null) },
  headerButtonPressed: { backgroundColor: colors.surfaceAlt },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headWho: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  headWords: { flex: 1, minWidth: 0 },
  name: { ...typography.body, ...font('500'), fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  nameMine: { color: colors.brand },
  small: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  when: { ...typography.display, lineHeight: 36, color: colors.text, marginTop: 18, ...font('700'), letterSpacing: -1 },
  // Under a name: the time, a size down.
  whenUnder: { ...typography.title, fontSize: 20, lineHeight: 26, marginTop: 2 },
  whenQuiet: { color: colors.textMuted },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  placeWords: { flex: 1, minWidth: 0 },
  thumb: { width: THUMB, height: THUMB, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceAlt, ...buttonShape.curve },
  thumbDot: { position: 'absolute', left: (THUMB - 18) / 2, top: (THUMB - 18) / 2, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.surface },
  thumbCredit: { position: 'absolute', right: 3, bottom: 3 },
  thumbEdge: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  smallButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: buttonShape.smallHeight, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  smallButtonText: { ...typography.bodyStrong, color: colors.text },
  facts: { flexDirection: 'row', marginTop: 18 },
  fact: { flex: 1, minWidth: 0, paddingHorizontal: 12, gap: 1 },
  factFirst: { paddingLeft: 0 },
  factLine: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  factLabel: { fontSize: 12, lineHeight: 16, ...font('400'), color: colors.textMuted },
  factValue: { fontSize: 17, lineHeight: 22, ...font('500'), letterSpacing: -0.2, color: colors.text },
  note: { ...typography.body, lineHeight: 21, color: colors.text, marginTop: 18 },
  audience: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bgElevated, marginTop: 18 },
  audienceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  audienceText: { ...typography.smallStrong, color: colors.brand, flex: 1 },
  invitedText: { ...typography.small, color: colors.textMuted, flex: 1 },
  faceSmall: { borderWidth: 1.5, borderColor: colors.bgElevated, borderRadius: 11 },
  openNow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  openNowText: { ...typography.smallStrong, color: colors.text },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginTop: 20, marginBottom: 16 },
  playersHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  section: { ...typography.heading, lineHeight: 21, color: colors.text },
  seats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 16, marginTop: 16 },
  seatsTight: { columnGap: 6 },
  seat: { width: SEAT_W, alignItems: 'center' },
  openRing: { width: RING, height: RING, borderRadius: RING / 2, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  seatName: { ...typography.bodyStrong, lineHeight: 20, color: colors.text, marginTop: 8, textAlign: 'center' },
  seatYou: { color: colors.brand },
  // The size of the line under "You?", which says the same two words.
  seatOpen: { ...typography.small, lineHeight: 20, color: colors.textMuted },
  seatSub: { ...typography.small, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  unnamed: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  cta: { marginTop: 26 },
  join: { height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  joinBusy: { opacity: 0.6 },
  joinText: { ...typography.bodyStrong, fontSize: buttonShape.label, color: colors.bg },
  ctaNote: { ...typography.small, lineHeight: 18, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
  pair: { flexDirection: 'row', gap: spacing.sm, marginTop: 26 },
  wide: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: buttonShape.radius, ...buttonShape.curve, borderWidth: 1 },
  openChat: { backgroundColor: colors.text, borderColor: colors.text },
  openChatText: { fontSize: buttonShape.label, lineHeight: 20, ...font('600'), color: colors.bg },
  secondary: { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
  secondaryText: { fontSize: buttonShape.label, lineHeight: 20, ...font('600'), color: colors.text },
  // Its words' own width; the chat takes the rest (as the card's foot, HitCard).
  quietButton: { flex: 0, flexGrow: 0, flexBasis: 'auto', paddingHorizontal: 20, backgroundColor: 'transparent', borderColor: 'transparent' },
  quietText: { fontSize: buttonShape.label, lineHeight: 20, ...font('600'), color: colors.danger },
});
