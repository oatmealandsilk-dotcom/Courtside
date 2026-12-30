import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PickBox } from '@/components/PickEase';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Gesture, GestureDetector, ScrollView as GHScrollView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { router } from 'expo-router';

import { Press } from '@/components/Press';
import { BrandWash, DottedRule } from '@/components/ui';
import { TileCover } from '@/components/TileCover';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { sheetFling } from '@/components/map/sheetFling';
import { InkButton, TextAction } from '@/components/plain/Plain';
import { AccessTag, CourtFactsLine, FollowHeart, NowTags } from '@/components/place/CourtLife';
import { useUpToday } from '@/components/UpToday';
import { useMyCity } from '@/features/players/useMyCity';
import type { HitRequest } from '@/data/types';
import { savedSpots, spotsFor, spotsWords } from '@/features/hits/audience';
import { groupBars, groupWayIn } from '@/features/hits/groupHit';
import { hitWhenHere } from '@/features/hits/courtClock';
import { FORMAT_LABEL, hitShort, levelText } from '@/features/hits/format';
import { useJoinHit } from '@/features/hits/useJoinHit';
import { countLabel } from '@/features/places/court';
import { useCourtKeptFresh } from '@/features/places/useCourtKeptFresh';
import { isMapCourtId } from '@/features/places/courtName';
import { courtSurfaceWord } from '@/features/places/courtSurface';
import type { CourtSheetLook } from '@/features/places/courtSheetLook';
import { usePlayingHere } from '@/features/places/playingHere';
import { useCourtHits } from '@/features/places/useCourtHits';
import { useQuickHit, type QuickPosted } from '@/components/map/QuickHit';
import { useCourtPosts } from '@/features/places/useCourtPosts';
import { useHitsNear, type HitNear } from '@/features/places/useHitsNear';
import { notKnownAdult } from '@/features/players/age';
import { isClosedCourt, type Court } from '@/features/players/courts';
import { openCourt, openCourtReel, playHereParams, postFromCourt, sendCourtToChat } from '@/features/players/courtLink';
import { formatMiles } from '@/features/players/geo';
import { mapPeopleOn } from '@/features/players/mapPeople';
import { onTeenMap } from '@/features/players/mapPrivacy';
import { directionsTo } from '@/features/players/openInMaps';
import { useApp } from '@/store/AppContext';
import { TextScale, buttonShape, colors, font, oneLine, radius, spacing, typography } from '@/theme';
import { tileCropLayer } from '@/lib/crop';

/** How far "Near this court" reaches (C, and A's closest one when none are here). */
const NEAR_REACH_MILES = 5;
/** Rows of hits here before "See all N" (A, C). */
const HERE_ROWS = 3;

/** Pulled down past 60pt, or flicked, the card goes (MapChrome's useDragToClose, the same feel). */
function useDragToClose(onClose: () => void) {
  const y = useSharedValue(0);
  const gesture = Gesture.Pan().activeOffsetY(8).failOffsetX([-12, 12])
    .onUpdate((e) => { y.value = Math.max(0, e.translationY); })
    .onEnd((e) => {
      if (e.translationY > 60 || e.velocityY > 600) { sheetFling.value = 1; runOnJS(onClose)(); }
      else y.value = withSpring(0, { damping: 31, stiffness: 240, mass: 1 });
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return { gesture, style };
}

/**
 * The map's court card in a new look (COURT_SHEET_LOOK A, B or C; features/places/courtSheetLook). The name row is
 * today's; what is under it puts finding a hit here first. The court's facts, its clips, Directions, I'm playing
 * here and Post stay, quieter.
 */
export function CourtSheetNew({ look, court, miles, onClose }: { look: Exclude<CourtSheetLook, 'today'>; court: Court; miles?: number; onClose: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { height: windowH } = useWindowDimensions();
  const { currentUserId, currentUser, users, lastSeen, blockedIds, teenMap, actions, courtFacts, courtExtras } = useApp();
  const mapCourt = isMapCourtId(court.id);
  const extras = mapCourt && courtExtras === true;
  useEffect(() => { if (mapCourt && currentUserId) void actions.loadCourtInfo([court.id]).catch(() => undefined); }, [court.id, mapCourt, currentUserId, actions]);
  useCourtKeptFresh(mapCourt && currentUserId ? court.id : undefined);
  const facts = courtFacts[court.id];
  const access = facts && facts.access !== 'unknown' ? facts.access : court.access ?? 'unknown';
  const bookUrl = facts?.bookUrl ?? court.bookUrl;
  const closed = isClosedCourt({ access });
  const playersOnLights = !!facts && facts.lights.yes + facts.lights.no > 0;
  const meta = [miles === undefined ? null : formatMiles(miles), court.count > 1 ? `${court.count} courts` : '1 court', courtSurfaceWord(court), court.lit && !playersOnLights ? 'lit at night' : null].filter(Boolean).join(' · ');
  const place = useMemo(() => ({ id: mapCourt ? court.id : undefined, name: court.name, lat: court.lat, lng: court.lng }), [mapCourt, court.id, court.name, court.lat, court.lng]);
  const { posts: here, more } = useCourtPosts(place);
  const hits = useCourtHits(place);
  const near = useHitsNear(closed ? null : place, NEAR_REACH_MILES);
  // Players free to hit today around this court: a count only, never who or where (people on the map off, and a
  // stranger's spot never reaches the phone). A teen counts friends only, as their Open to hit row does.
  const friendsOnly = onTeenMap(currentUser, teenMap) || (!!currentUser && notKnownAdult(currentUser));
  const { city: myTownAt } = useMyCity(currentUser);
  const free = useUpToday({ users, lastSeen, me: currentUserId, from: closed ? null : place, blockedIds, myTown: (currentUser?.location ?? '').split(',')[0], myTownAt, friendsOnly }).length;
  const pull = useDragToClose(onClose);
  const [tab, setTab] = useState<'play' | 'court'>('play');
  // The middle scrolls past about 60% of the screen, as today's card does, so the pin and the chips stay in sight.
  const middleMax = Math.max(180, Math.round(windowH * 0.6) - 170);

  // Schedule a hit here: the quick step on the card itself (QuickHit); its More options, the full hit sheet with this court.
  const [scheduling, setScheduling] = useState(false);
  const [posted, setPosted] = useState<QuickPosted | null>(null);
  const post = () => { setPosted(null); setScheduling(true); };
  // The full hit sheet keeps the game picked here (its ?format=), and the day and time (?at=), which its look E starts on.
  const fullSheet = (format?: HitRequest['format'], at?: string) => { setScheduling(false); router.push({ pathname: '/hit-request/new', params: { ...playHereParams(place), ...(format ? { format } : {}), ...(at ? { at } : {}) } }); };
  const quickHit = useQuickHit({ place, here: hits, onCancel: () => setScheduling(false), onMore: fullSheet,
    onPosted: (p) => { setScheduling(false); setPosted(p); if (look === 'C') setTab('play'); } });
  const quick = scheduling && !closed;
  // Posted: one line saying so above the list, where the new hit's row now is (tinted while the card is open).
  const postedLine = posted && hits.some((h) => h.id === posted.id) ? (
    <View style={styles.postedLine} accessibilityLiveRegion="polite">
      <Ionicons name="checkmark-circle" size={18} color={colors.brand} />
      {/* One line: the tinted row under it shows where it went. A teen's says who sees it, on a line of its own. */}
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.postedText} numberOfLines={2}>Scheduled · {posted.when}{friendsOnly ? <Text style={styles.postedQuiet}>{'\nFriends who follow you back see it'}</Text> : null}</Text>
    </View>
  ) : null;
  const fresh = posted?.id;
  const head = (
    <View style={styles.headRow}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${court.name}'s page`} onPress={() => openCourt(place)} style={({ pressed }) => pressed && styles.dim}>
        <View style={[styles.disc, closed && styles.discClosed]}>{closed ? null : <BrandWash />}<CourtGlyph size={16} color={closed ? colors.textMuted : colors.brandInk} /></View>
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${court.name}'s page`} onPress={() => openCourt(place)} style={({ pressed }) => [styles.headWords, pressed && styles.dim]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={2}>{court.name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{meta}</Text>
      </Pressable>
      {extras ? <FollowHeart court={{ id: court.id, name: court.name, lat: court.lat, lng: court.lng, access }} style={styles.round} size={16} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`Send ${court.name} to a chat`} hitSlop={8} onPress={() => sendCourtToChat(place)} style={({ pressed }) => [styles.round, pressed && styles.dim]}>
        <Ionicons name="paper-plane-outline" size={16} color={colors.textMuted} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={({ pressed }) => [styles.round, pressed && styles.dim]}>
        <Ionicons name="close" size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  );

  // The court itself, quiet: who may play, how it is now, what players say (one line on A and B), its clips.
  const courtBits = (factLines?: number) => (
    <>
      {access !== 'unknown' || !!bookUrl || extras ? (
        <View style={styles.tags}>
          <AccessTag access={access} bookUrl={bookUrl} />
          {extras ? <NowTags courtId={court.id} name={court.name} access={access} hereTag={false} anonymous={!mapPeopleOn} /> : null}
        </View>
      ) : null}
      {extras ? <View style={styles.pad}><CourtFactsLine courtId={court.id} name={court.name} note={factLines === undefined} lines={factLines} /></View> : null}
      {here.length ? <Clips here={here} more={more} name={court.name} onOpen={(id) => openCourtReel(place, id)} onAll={() => openCourt(place)} /> : null}
    </>
  );

  const freeLine = free > 0 ? <FreeLine count={free} /> : null;
  const seeAll = hits.length > HERE_ROWS ? (
    <TextAction small tone="brand" label={`See all ${hits.length} at this court`} onPress={() => openCourt(place)} style={styles.seeAll} />
  ) : null;

  let middle: React.ReactNode;
  let foot: React.ReactNode;
  if (look === 'A') {
    middle = (
      <>
        {closed ? null : hits.length ? (
          <View>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.section, styles.sectionAlone]} accessibilityRole="header">Open hits here <Text style={styles.sectionCount}>· {hits.length}</Text></Text>
            {postedLine}
            {hits.slice(0, HERE_ROWS).map((h, i) => <HitRow key={h.id} hit={h} first={i === 0} fresh={h.id === fresh} />)}
            {seeAll}
            {/* Your own hit, always in sight under the list (owner, Dec 16: "there is nowhere to start your own hit"):
                outlined, so the ink I'm in on each row stays the first thing to tap. */}
            <Pressable accessibilityRole="button" accessibilityLabel={`Schedule a hit at ${court.name}`} onPress={post} style={({ pressed }) => [styles.startHit, pressed && styles.shrink]}>
              <Ionicons name="add" size={18} color={colors.text} />
              <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.startHitText}>Schedule a hit here</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.empty}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.section} accessibilityRole="header">No open hits here yet</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.emptyBody}>Schedule a time and players nearby can join.</Text>
            {freeLine}
            <View style={styles.emptyAction}><InkButton small label="Schedule a hit here" accessibilityLabel={`Schedule a hit at ${court.name}`} onPress={post} /></View>
            {near[0] ? (
              <View style={styles.nearOne}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.label, styles.pad]}>Closest open hit</Text>
                <HitRow hit={near[0].hit} away={near[0]} first />
              </View>
            ) : null}
          </View>
        )}
        <DottedRule gap={spacing.xs} />
        {courtBits(1)}
      </>
    );
    foot = <QuietPills court={court} access={access} closed={closed} mapCourt={mapCourt} extras={extras} />;
  } else if (look === 'B') {
    middle = (
      <>
        {closed ? null : hits.length ? <>{postedLine}<NextHit key={fresh ?? 'next'} hits={hits} first={fresh} onPost={post} courtName={court.name} /></> : (
          <View style={styles.empty}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.heroEmpty} accessibilityRole="header">No open hits here yet</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.emptyBody}>Schedule a time. Anyone nearby can see it and join.</Text>
            {freeLine}
            <InkButton label="Schedule a hit here" accessibilityLabel={`Schedule a hit at ${court.name}`} onPress={post} style={styles.heroButton} />
          </View>
        )}
        <DottedRule gap={spacing.xs} />
        {courtBits(1)}
      </>
    );
    foot = <QuietWords court={court} access={access} mapCourt={mapCourt} extras={extras} />;
  } else {
    middle = tab === 'play' ? (
      <>
        {closed ? (
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.emptyBody, styles.pad]}>Hits are never posted at a members-only or private court.</Text>
        ) : (
          <View>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.section, styles.sectionAlone]} accessibilityRole="header">{hits.length ? <>Here <Text style={styles.sectionCount}>· {hits.length}</Text></> : 'No open hits here yet'}</Text>
            {postedLine}
            {hits.slice(0, HERE_ROWS).map((h, i) => <HitRow key={h.id} hit={h} first={i === 0} fresh={h.id === fresh} />)}
            {seeAll}
          </View>
        )}
        {near.length ? (
          <View>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.section, styles.sectionAlone]} accessibilityRole="header">Near this court <Text style={styles.sectionCount}>· {near.length}</Text></Text>
            {near.slice(0, HERE_ROWS).map((n, i) => <HitRow key={n.hit.id} hit={n.hit} away={n} first={i === 0} />)}
          </View>
        ) : null}
        {freeLine ? <View style={styles.freeAlone}>{freeLine}</View> : null}
      </>
    ) : (
      <>{courtBits()}</>
    );
    foot = tab === 'play' && !closed ? (
      <View style={styles.footRow}>
        <InkButton label="Schedule a hit here" accessibilityLabel={`Schedule a hit at ${court.name}`} onPress={post} style={styles.footGrow} />
        <Pressable accessibilityRole="link" accessibilityLabel="Directions" onPress={() => directionsTo(court)} style={({ pressed }) => [styles.roundBig, pressed && styles.shrink]}>
          <Ionicons name="navigate-outline" size={18} color={colors.text} />
        </Pressable>
      </View>
    ) : <QuietPills court={court} access={access} closed={closed} mapCourt={mapCourt} extras={extras} />;
  }

  // Schedule a hit here, open: the quick step is the card's middle, and its own Schedule button is the foot.
  if (quick) { middle = quickHit.body; foot = quickHit.foot; }

  return (
    <GestureDetector gesture={pull.gesture}>
      <Animated.View style={[styles.sheet, pull.style]}>
        <View style={styles.grabber} />
        {head}
        {look === 'C' && !quick ? <Tabs tab={tab} onTab={setTab} hits={closed ? 0 : hits.length} /> : null}
        <GHScrollView style={{ maxHeight: middleMax, flexGrow: 0 }} contentContainerStyle={styles.middle} showsVerticalScrollIndicator={false} bounces={false}>
          {middle}
        </GHScrollView>
        {foot}
      </Animated.View>
    </GestureDetector>
  );
}

/** "4 players free to hit today nearby": a count, with the open-to-hit dot. */
function FreeLine({ count }: { count: number }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.freeRow}>
      <View style={styles.freeDot} />
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.freeText} numberOfLines={2}>{`${count} ${count === 1 ? 'player is' : 'players are'} free to hit today nearby`}</Text>
    </View>
  );
}

/** What a hit is, after its time: "Singles · 3.5–4.5 · 1 spot left" (and whose, only with people on the map on). */
function useHitWords(hit: HitRequest) {
  const { currentUserId, users, feedGroups } = useApp();
  const left = spotsFor(hit, currentUserId);
  const mine = hit.authorId === currentUserId;
  const inIt = !!currentUserId && hit.joinedIds.includes(currentUserId);
  const who = mine ? undefined : mapPeopleOn ? users.find((u) => u.id === hit.authorId)?.name.split(' ')[0] : undefined;
  const what = [FORMAT_LABEL[hit.format], levelText(hit), spotsWords(hit, currentUserId), hit.forGroup ? 'Group only' : null, who].filter(Boolean).join(' · ');
  return { left, mine, inIt, what, barred: groupBars(hit, currentUserId, feedGroups) };
}

/** What a row or the big hit offers at its end: I'm in, or that you're in (its chat), that it is yours, or full. */
function HitAction({ hit, wide = false }: { hit: HitRequest; wide?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { join, busy } = useJoinHit(hit);
  const { currentUserId, feedGroupsAsked, feedGroupsOn } = useApp();
  const { left, mine, inIt, barred } = useHitWords(hit);
  if (mine) return wide ? <InkButton label="See your hit" onPress={() => router.push(`/hit-request/${hit.id}`)} style={styles.heroButton} /> : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.stateQuiet}>Yours</Text>;
  if (inIt) {
    const chat = hit.conversationId;
    const open = () => (chat ? router.push(`/messages/${chat}`) : router.push(`/hit-request/${hit.id}`));
    return wide ? <InkButton label="You’re in · Open chat" onPress={open} style={styles.heroButton} /> : (
      <Pressable accessibilityRole="button" accessibilityLabel="You’re in. Open the hit’s chat" hitSlop={buttonShape.smallSlop} onPress={open} style={({ pressed }) => [styles.inPill, pressed && styles.shrink]}>
        <Ionicons name="checkmark" size={14} color={colors.brand} />
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.inText}>You’re in</Text>
      </Pressable>
    );
  }
  if (!left) return wide ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.stateQuiet, styles.heroFull]}>{savedSpots(hit) ? 'This spot is saved for now' : 'This one is full'}</Text> : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.stateQuiet}>{spotsWords(hit, currentUserId)}</Text>;
  if (barred) {
    const wayIn = groupWayIn(hit, feedGroupsOn ? feedGroupsAsked : null);
    return wayIn ? <InkButton small={!wide} label={wayIn.label} accessibilityLabel={`${wayIn.label}: only ${hit.forGroup?.name ?? 'the group'} can join this hit`} onPress={() => router.push(wayIn.href)} style={wide ? styles.heroButton : undefined} />
      : <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.stateQuiet, wide && styles.heroFull]}>{wide ? 'Only their group can join' : 'Group only'}</Text>;
  }
  return <InkButton small={!wide} label="I’m in" loading={busy} accessibilityLabel={`I’m in: ${hitWhenHere(hit)}`} onPress={() => { void join(); }} style={wide ? styles.heroButton : undefined} />;
}

/** One open hit as a row on a hairline: when, then what (and where, for one at another court), and I'm in at its end. */
function HitRow({ hit, away, first = false, fresh = false }: { hit: HitRequest; away?: HitNear; first?: boolean; fresh?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { what } = useHitWords(hit);
  const when = hitWhenHere(hit);
  return (
    <View style={[styles.row, !first && styles.rowRule, fresh && styles.rowFresh]}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open hit: ${[when, away ? `${away.spot.name}, ${formatMiles(away.miles, false)}` : null, what].filter(Boolean).join(', ')}`} onPress={() => router.push(`/hit-request/${hit.id}`)} style={({ pressed }) => [styles.rowWords, pressed && styles.dim]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowWhen} numberOfLines={1}>{when}{away ? <Text style={styles.rowWhere}>{`  ${away.spot.name}`}</Text> : null}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.rowWhat} numberOfLines={1}>{away ? `${formatMiles(away.miles, false)} · ${what}` : what}</Text>
      </Pressable>
      <HitAction hit={hit} />
    </View>
  );
}

/** B: the soonest hit here, big, with I'm in across the card; the other times as chips that bring theirs up. */
function NextHit({ hits, first, onPost, courtName }: { hits: HitRequest[]; first?: string; onPost: () => void; courtName: string }) {
  const styles = useThemedStyles(styleDefinitions);
  // Just posted: yours is the one shown, so the card shows what went up.
  const [pick, setPick] = useState(first && hits.some((h) => h.id === first) ? first : hits[0].id);
  const hit = hits.find((h) => h.id === pick) ?? hits[0];
  const { what } = useHitWords(hit);
  return (
    <View style={styles.hero}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.label}>{hits.length === 1 ? 'Open hit here' : `${hits.length} open hits here`}</Text>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open hit: ${hitWhenHere(hit)}, ${what}`} onPress={() => router.push(`/hit-request/${hit.id}`)} style={({ pressed }) => [styles.heroWords, pressed && styles.dim]}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.heroWhen} numberOfLines={2}>{hitWhenHere(hit)}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.heroWhat} numberOfLines={2}>{what}</Text>
      </Pressable>
      <HitAction hit={hit} wide />
      {hits.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsWrap} contentContainerStyle={styles.chips}>
          {hits.map((h) => {
            const on = h.id === hit.id;
            return (
              <Pressable key={h.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Show the hit ${hitWhenHere(h)}`} hitSlop={{ top: 5, bottom: 5 }} onPress={() => setPick(h.id)} style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.shrink]}>
                <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.chipText, on && styles.chipTextOn]}>{hitShort(h.startsAt)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <TextAction small tone="brand" label="Schedule a different time" accessibilityLabel={`Schedule a hit at ${courtName}`} onPress={onPost} style={styles.heroPost} />
    </View>
  );
}

/** C: Play | Court, as two words with a line under the one showing. */
function Tabs({ tab, onTab, hits }: { tab: 'play' | 'court'; onTab: (t: 'play' | 'court') => void; hits: number }) {
  const styles = useThemedStyles(styleDefinitions);
  const one = (key: 'play' | 'court', label: string) => {
    const on = tab === key;
    return (
      <Press key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={key === 'play' && hits ? `${label}, ${hits} open ${hits === 1 ? 'hit' : 'hits'}` : label} onPress={() => onTab(key)} style={styles.tab}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.tabText, on && styles.tabTextOn]}>{label}{key === 'play' && hits ? <Text style={styles.tabCount}>{` ${hits}`}</Text> : null}</Text>
        <PickBox style={[styles.tabLine, on && styles.tabLineOn]} />
      </Press>
    );
  };
  return <View accessibilityRole="tablist" style={styles.tabs}>{[one('play', 'Play'), one('court', 'Court')]}</View>;
}

/** The court's clips, small, in one row: the proof it gets played on. */
function Clips({ here, more, name, onOpen, onAll }: { here: ReturnType<typeof useCourtPosts>['posts']; more: boolean; name: string; onOpen: (id: string) => void; onAll: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const strip = here.filter((p) => p.thumbnailUrl || p.imageUrl).slice(0, 12);
  return (
    <View style={styles.clips}>
      <View style={styles.clipsHead}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.clipsTitle}>Played here <Text style={styles.sectionCount}>· {countLabel(here, more)}</Text></Text>
        <TextAction small tone="brand" label="See all" accessibilityLabel={`See all posts from ${name}`} onPress={onAll} />
      </View>
      {strip.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clipsRow}>
          {strip.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.kind === 'clip' ? 'A clip from this court' : 'A post from this court'} onPress={() => onOpen(p.id)} style={({ pressed }) => [styles.clip, pressed && styles.dim]}>
              <TileCover uri={p.thumbnailUrl ?? p.imageUrl} style={tileCropLayer(p)} contentFit="cover" cachePolicy="memory-disk" />
              {p.kind === 'clip' || p.videoUrl ? <View style={styles.clipPlay}><Ionicons name="play" size={10} color={colors.onMedia} /></View> : null}
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** I'm playing here, as one calm pill: on, "Here till 6:30pm" and a tap to leave. Not on offer: nothing (the why is said under the facts). */
function PlayingPill({ courtId, access, name }: { courtId: string; access: Court['access']; name: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const p = usePlayingHere(courtId, access ?? 'unknown', name);
  if (!p.can && !p.here) return null;
  if (p.here) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`You’re playing here${p.till ? `, ${p.till}` : ''}. Leave`} hitSlop={buttonShape.smallSlop} onPress={() => { void p.leave(); }} style={({ pressed }) => [styles.pill, styles.pillOn, pressed && styles.shrink]}>
        <View style={styles.liveDot} />
        <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.pillOnText}>{p.till ? `Here ${p.till}` : 'You’re here'} · Leave</Text>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="I’m playing here" accessibilityState={{ busy: p.busy }} disabled={p.busy} hitSlop={buttonShape.smallSlop} onPress={() => { void p.start(); }} style={({ pressed }) => [styles.pill, pressed && styles.shrink]}>
      {p.busy ? <ActivityIndicator size="small" color={colors.brand} /> : <View style={styles.liveDot} />}
      <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.pillText}>I’m playing here</Text>
    </Pressable>
  );
}

/** Why I'm playing here is not on offer at this court, in one quiet line (a teen, someone's home, No one on the map). */
function PlayingWhy({ courtId, access, name }: { courtId: string; access: Court['access']; name: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const p = usePlayingHere(courtId, access ?? 'unknown', name);
  const line = p.error || (p.why && !p.here ? p.why : '');
  return line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.why, p.error ? styles.whyError : null]} numberOfLines={2}>{line}</Text> : null;
}

/** A and C's foot: Directions, I'm playing here and Post, one row of outlined pills, none louder than the hits above. */
function QuietPills({ court, access, closed, mapCourt, extras }: { court: Court; access: Court['access']; closed: boolean; mapCourt: boolean; extras: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.footWrap}>
      {extras ? <PlayingWhy courtId={court.id} access={access} name={court.name} /> : null}
      <View style={styles.pills}>
        <Pressable accessibilityRole="link" accessibilityLabel="Directions" hitSlop={buttonShape.smallSlop} onPress={() => directionsTo(court)} style={({ pressed }) => [styles.pill, pressed && styles.shrink]}>
          <Ionicons name="navigate-outline" size={15} color={colors.text} />
          <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.pillText}>Directions</Text>
        </Pressable>
        {extras && !closed ? <PlayingPill courtId={court.id} access={access} name={court.name} /> : null}
        {mapCourt ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Post a photo or clip from ${court.name}`} hitSlop={buttonShape.smallSlop} onPress={() => postFromCourt({ id: court.id, name: court.name, lat: court.lat, lng: court.lng })} style={({ pressed }) => [styles.pill, pressed && styles.shrink]}>
            <Ionicons name="videocam-outline" size={15} color={colors.text} />
            <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.pillText}>Post</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** B's foot: the same three as words with their icons, no outlines at all, so the big I'm in is the only button. */
function QuietWords({ court, access, mapCourt, extras }: { court: Court; access: Court['access']; mapCourt: boolean; extras: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const p = usePlayingHere(extras ? court.id : null, access ?? 'unknown', court.name);
  const word = (key: string, icon: keyof typeof Ionicons.glyphMap, label: string, a11y: string, onPress: () => void, dot = false) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={({ pressed }) => [styles.word, pressed && styles.dim]}>
      {dot ? <View style={styles.liveDot} /> : <Ionicons name={icon} size={16} color={colors.textMuted} />}
      <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.wordText}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.footWrap}>
      {extras ? <PlayingWhy courtId={court.id} access={access} name={court.name} /> : null}
      <View style={styles.words}>
        {word('dir', 'navigate-outline', 'Directions', 'Directions', () => directionsTo(court))}
        {extras && (p.can || p.here) ? word('here', 'ellipse', p.here ? 'Leave court' : 'I’m playing here', p.here ? 'You’re playing here. Leave' : 'I’m playing here', () => { void (p.here ? p.leave() : p.start()); }, true) : null}
        {mapCourt ? word('post', 'videocam-outline', 'Post', `Post a photo or clip from ${court.name}`, () => postFromCourt({ id: court.id, name: court.name, lat: court.lat, lng: court.lng })) : null}
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.sm, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 22, shadowOffset: { width: 0, height: -8 } },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.xs },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  headWords: { flex: 1, gap: 3 },
  name: { ...typography.heading, color: colors.text, flexShrink: 1 },
  meta: { ...typography.small, color: colors.textMuted },
  disc: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  discClosed: { backgroundColor: colors.surfaceAlt },
  round: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: PRESS_DIM },
  shrink: { transform: [{ scale: PRESS_SHRINK }] },
  middle: { gap: spacing.md, paddingTop: spacing.xs },
  pad: { paddingHorizontal: spacing.lg },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: spacing.lg },

  // A section's title: medium, 17, the sheet's one size step above its rows.
  section: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
  sectionAlone: { paddingHorizontal: spacing.lg, paddingBottom: 2 },
  sectionCount: { ...font('400'), color: colors.textMuted },
  label: { ...typography.small, color: colors.textMuted },

  // A hit as a row: rows on hairlines, never boxes.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginLeft: spacing.lg, paddingRight: spacing.lg, minHeight: 58, paddingVertical: spacing.sm },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // A: start your own hit, under the list. The secondary pill (strong tan edge, ink words), full width, 44pt.
  startHit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: buttonShape.height, marginHorizontal: spacing.lg, marginTop: spacing.sm, borderRadius: radius.md, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong },
  startHitText: { ...typography.bodyStrong, fontSize: buttonShape.label, color: colors.text },
  // The hit just posted from this card: a faint wash of the brand, so the eye finds it.
  rowFresh: { backgroundColor: colors.brandDim, marginLeft: 0, paddingLeft: spacing.lg, borderTopColor: 'transparent' },
  postedLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, minHeight: 32 },
  postedText: { ...typography.bodyStrong, fontSize: 15, color: colors.text, flexShrink: 1 },
  postedQuiet: { ...typography.small, color: colors.textMuted },
  rowWords: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center', minHeight: 44 },
  rowWhen: { ...typography.bodyStrong, color: colors.text },
  rowWhere: { ...font('400'), color: colors.textMuted },
  rowWhat: { ...typography.small, color: colors.textMuted },
  stateQuiet: { ...typography.smallStrong, color: colors.textMuted, paddingHorizontal: spacing.xs },
  inPill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: buttonShape.smallHeight, paddingHorizontal: spacing.sm },
  inText: { ...typography.smallStrong, color: colors.brand },
  seeAll: { alignSelf: 'flex-start', marginLeft: spacing.lg, marginTop: spacing.xs },

  // No hits here: plain words left, one ink button sized to its words.
  empty: { paddingHorizontal: spacing.lg, gap: 4 },
  emptyBody: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  emptyAction: { flexDirection: 'row', marginTop: spacing.sm },
  nearOne: { marginTop: spacing.md, marginHorizontal: -spacing.lg, gap: 2 },
  freeRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 },
  freeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.open },
  freeText: { ...typography.smallStrong, color: colors.text, flexShrink: 1 },
  freeAlone: { paddingHorizontal: spacing.lg },

  // B: the next hit, big.
  hero: { paddingHorizontal: spacing.lg, gap: 2 },
  heroWords: { gap: 2, paddingTop: 2, paddingBottom: spacing.sm },
  heroWhen: { ...font('500'), fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: colors.text },
  heroWhat: { ...typography.body, color: colors.textMuted },
  heroEmpty: { ...font('500'), fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.text },
  heroButton: { alignSelf: 'stretch', marginTop: spacing.xs },
  heroFull: { paddingHorizontal: 0, paddingVertical: spacing.sm },
  heroPost: { alignSelf: 'flex-start', marginTop: spacing.xs, paddingHorizontal: 0 },
  chipsWrap: { flexGrow: 0, marginHorizontal: -spacing.lg, marginTop: spacing.sm },
  chips: { gap: 6, paddingHorizontal: spacing.lg, paddingVertical: 2 },
  chip: { minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipOn: { borderColor: colors.text, backgroundColor: colors.surfaceAlt },
  chipText: { ...typography.smallStrong, color: colors.textMuted },
  chipTextOn: { color: colors.text },

  // C: two tabs.
  tabs: { flexDirection: 'row', gap: spacing.xl, paddingHorizontal: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { minHeight: 44, justifyContent: 'flex-end' },
  tabText: { ...font('500'), fontSize: 15, color: colors.textMuted, paddingBottom: 9 },
  tabTextOn: { color: colors.text },
  tabCount: { ...font('400'), color: colors.textMuted },
  tabLine: { height: 2, borderRadius: 1, backgroundColor: 'transparent' },
  tabLineOn: { backgroundColor: colors.text },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  footGrow: { flex: 1 },
  roundBig: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },

  // The quiet foot.
  footWrap: { gap: 6, paddingTop: spacing.xs },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: buttonShape.smallHeight, paddingHorizontal: 12, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.border, flexShrink: 1 },
  pillText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.text },
  pillOn: { backgroundColor: colors.brandDim, borderColor: colors.brandDim },
  pillOnText: { ...typography.smallStrong, fontSize: buttonShape.smallLabel, color: colors.brand },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.open },
  words: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.lg, paddingHorizontal: spacing.lg },
  word: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, flexShrink: 1 },
  wordText: { ...typography.smallStrong, fontSize: 14, color: colors.text },
  why: { ...typography.small, color: colors.textMuted, paddingHorizontal: spacing.lg },
  whyError: { color: colors.danger },

  // Clips, small.
  clips: { gap: spacing.xs },
  clipsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.sm },
  clipsTitle: { ...typography.smallStrong, color: colors.text, flexShrink: 1 },
  clipsRow: { gap: 6, paddingHorizontal: spacing.lg },
  clip: { width: 54, height: 72, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  clipPlay: { position: 'absolute', right: 4, bottom: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
});
