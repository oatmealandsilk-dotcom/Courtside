import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { BlurView } from 'expo-blur';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { InkButton, PlainActions, TextAction, plainText } from '@/components/plain/Plain';
import { setupLook } from '@/components/setup/SetupBits';
import { Avatar } from '@/components/ui';
import type { HitRequest, ID, User } from '@/data/types';
import { hitWhen } from '@/features/hits/format';
import { canSeeHitAt, openHits } from '@/features/hits/visible';
import { replaceWithStart } from '@/features/navigation/startTab';
import { FRIENDS_NEEDED, THREE_LOCKS, demoShared, useThree } from '@/features/three/three';
import { HappeningStack } from '@/features/three/HappeningStack';
import { useHappening } from '@/features/three/happening';
import * as haptics from '@/lib/haptics';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useGateSpace } from '@/lib/useGateSpace';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { NAME_MAX, tidyGroupName } from '@/store/feedGroups';
import { useApp } from '@/store/AppContext';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';
import { EASE_OUT } from '@/theme/motion';
import { TextScale } from '@/theme/textScale';

/** How often the page looks for friends who have joined, while it is on screen. */
const LOOK_EVERY_MS = 8000;
/** How often it asks what is new in CourtSide, for the activity landing over the glass. */
const NEWS_EVERY_MS = 60_000;
/** A place in the group. */
const SEAT = 56;

/**
 * Three to get in (features/three): what players are doing lands above the sheet as it happens (features/three/
 * happening) and goes behind glass line by line. The sheet has a place for each of the two friends and the one link that
 * fills them. When the second joins, the glass clears and "You’re all in" takes its place.
 */
export default function ThreePage() {
  const styles = useThemedStyles(styleDefinitions);
  const { dark } = useTheme();
  const space = useGateSpace();
  const still = useReducedMotion();
  const { height } = useWindowDimensions();
  const { currentUser, currentUserId, users, feedGroupsOn, feedGroups, hitRequests, blockedIds, mutedIds, followingIds, seeing, actions } = useApp();
  const { group, friends, full, waiting, skip } = useThree();
  const [failed, setFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const making = useRef(false);
  const news = useHappening();
  const [room, setRoom] = useState(0);

  // The group is made as the page opens, not on the tap: a browser only opens its share sheet straight from a tap.
  const make = async () => {
    if (making.current || !currentUser) return;
    making.current = true;
    setFailed(false);
    // A name is on the link's page for anyone who has it: only a known adult's is used.
    const first = currentUser.ageGroup === 'adult' ? currentUser.name.trim().split(/\s+/)[0] : '';
    const named = tidyGroupName(first ? `${first}’s hitting group` : '');
    const name = named && named.length <= NAME_MAX ? named : 'Our hitting group';
    try { await actions.createFeedGroup({ name, description: '', ask: false, discoverable: false }); } catch { setFailed(true); }
    making.current = false;
  };
  useEffect(() => { if (feedGroupsOn === null) void actions.loadFeedGroups(); }, [feedGroupsOn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (waiting && !group) void make(); }, [waiting, !group]); // eslint-disable-line react-hooks/exhaustive-deps

  // Friends join on their own phones: looked for every few seconds here, and as the page comes back from the share sheet.
  useEffect(() => {
    if (!waiting) return undefined;
    const look = () => { if (AppState.currentState !== 'background') void actions.loadFeedGroups(); };
    const t = setInterval(look, LOOK_EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') look(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  // What players do meanwhile: asked for while the page is looked at.
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(() => { if (AppState.currentState === 'active') void actions.refresh({ quiet: true }); }, NEWS_EVERY_MS);
    return () => clearInterval(t);
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const joined = Math.min(friends.length, FRIENDS_NEEDED);
  const before = useRef(joined);
  useEffect(() => {
    if (joined > before.current) { if (joined === FRIENDS_NEEDED) haptics.reward(); else haptics.commit(); }
    before.current = joined;
  }, [joined]);

  // Friends who joined a moment ago are not in the app's people yet.
  const unknown = friends.filter((id) => !users.some((u) => u.id === id)).join();
  useEffect(() => { if (unknown) void actions.loadPeople(unknown.split(',')); }, [unknown]); // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    if (!group || sharing) return;
    haptics.tap();
    setSharing(true);
    try {
      const said = await shareOutside('Join my hitting group on CourtSide', shareLink('group', group.id, currentUser?.handle));
      if (said !== null) { if (said) showToast({ title: said, icon: 'link-outline' }); demoShared(group.id); }
    } catch { showToast({ title: 'The link didn’t share', body: 'Try again.', icon: 'alert-circle-outline' }); } finally { setSharing(false); }
  };

  const left = useRef(false);
  const go = () => { if (left.current) return; left.current = true; replaceWithStart(); };
  // Nothing to wait for (an account this never asked, or one already let in, or invited): into the app.
  useEffect(() => { if (waiting === false && !full) go(); }, [waiting, full]);

  const byId = new Map(users.map((u) => [u.id, u]));
  if (currentUser) byId.set(currentUser.id, currentUser);
  const hits = openHits(hitRequests, { blockedIds, mutedIds }).filter((h) => canSeeHitAt(h, { usersById: byId, followingIds, currentUserId, seeing })).slice(0, 3);

  const broken = failed || feedGroupsOn === false;
  const firstOf = (id: ID) => byId.get(id)?.name.split(' ')[0] ?? 'A friend';

  if (!currentUser) return <View style={styles.root} />;

  return (
    <View style={styles.root}>
      {/* Nothing to tell of this week: the open hits behind the glass, as at first. */}
      {news.items.length ? null : <>
      <View style={[styles.behind, { paddingTop: space.top }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden pointerEvents="none">
        <Text style={[styles.behindTitle, !full && styles.unseen]}>Open hits</Text>
        {(hits.length ? hits : [null, null, null]).map((h, i) => <HitBehind key={h?.id ?? i} hit={h} index={i} people={byId} />)}
      </View>
      {/* With no real hits to show, the glass stays: what is behind it is only shapes. */}
      {full && hits.length ? null : (
        <Animated.View exiting={still ? undefined : FadeOut.duration(700)} style={StyleSheet.absoluteFill} pointerEvents="none">
          <BlurView intensity={Platform.OS === 'web' ? 38 : 45} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          {/* The page's own colour over it, so what is behind is a tint the lines can be read on. */}
          <View style={[StyleSheet.absoluteFill, styles.veil]} />
        </Animated.View>
      )}
      </>}

      <View style={[styles.fill, { paddingTop: space.top }]} onLayout={(e) => setRoom(e.nativeEvent.layout.height - space.top)} pointerEvents="none">
        {news.items.length ? <HappeningStack items={news.items} span={news.span} room={room} open={full} /> : null}
      </View>
      <View style={[styles.sheet, { maxHeight: height - space.top }]}>
        <ScrollView bounces={false} contentContainerStyle={[styles.inside, { paddingBottom: space.footer + spacing.sm }]}>
          {full ? (
            <Animated.View key="in" entering={still ? undefined : FadeInDown.duration(420).easing(EASE_OUT)}>
              <View style={[styles.faces, styles.together]} accessible accessibilityLabel="You and your two friends">
                {[currentUser.id, ...friends].slice(0, FRIENDS_NEEDED + 1).map((id, i) => <View key={id} style={[styles.face, i > 0 && styles.faceOver]}><Face id={id} people={byId} size={56} /></View>)}
              </View>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>You’re all in</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Your hitting group is ready, and so is the rest of CourtSide.</Text>
              <PlainActions style={styles.actions}><InkButton label="Enter CourtSide" onPress={go} /></PlainActions>
            </Animated.View>
          ) : (
            <View>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{THREE_LOCKS ? 'CourtSide is invite only' : 'Bring two friends'}</Text>
              <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
                {broken ? 'That didn’t load. Check your connection.'
                  : joined ? `${firstOf(friends[0])} is in. One more friend and it opens for all of you.`
                  : THREE_LOCKS ? 'Bring two friends and you’re all in, as one hitting group. Already invited? Open your friend’s link.' : 'Whoever joins from your link is in your hitting group.'}
              </Text>
              {/* The three places in the group: theirs taken, two to fill. */}
              <View style={styles.seats}>
                <View style={styles.seat}>
                  <Face id={currentUser.id} people={byId} size={SEAT} />
                  <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>You</Text>
                </View>
                {Array.from({ length: FRIENDS_NEEDED }, (_, i) => {
                  const id = friends[i];
                  return id ? (
                    <View key={id} style={styles.seat} accessible accessibilityLabel={`${firstOf(id)} joined`}>
                      <Animated.View entering={still ? undefined : FadeIn.duration(300).easing(EASE_OUT)}><Face id={id} people={byId} size={SEAT} /></Animated.View>
                      <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{firstOf(id)}</Text>
                    </View>
                  ) : (
                    <Pressable key={`seat-${i}`} accessibilityRole="button" accessibilityLabel={`Invite friend ${i + 1}`} disabled={!group} onPress={() => { void share(); }} style={({ pressed }) => [styles.seat, pressed && styles.dim]}>
                      <View style={styles.empty}><Ionicons name="add" size={22} color={colors.textMuted} /></View>
                      <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.nameEmpty]}>Invite</Text>
                    </Pressable>
                  );
                })}
              </View>
              <PlainActions style={styles.actions}>
                <TextAction label="Settings" tone="muted" onPress={() => router.push('/settings')} />
                {THREE_LOCKS ? null : <TextAction label="Skip for now" tone="muted" onPress={() => { skip(); go(); }} />}
                {broken
                  ? <InkButton label="Try again" onPress={() => { if (feedGroupsOn === true) void make(); else void actions.loadFeedGroups(); }} />
                  : <InkButton label="Share my invite link" onPress={() => { void share(); }} disabled={!group} />}
              </PlainActions>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function Face({ id, people, size }: { id: ID; people: Map<ID, User>; size: number }) {
  const u = people.get(id);
  return <Avatar uri={u?.avatarUrl} name={u?.name ?? 'A friend'} seed={u?.avatarSeed ?? id} size={size} />;
}

/** An open hit as it looks through the glass: a court, when, where and who. Null: only its shape. */
function HitBehind({ hit, index, people }: { hit: HitRequest | null; index: number; people: Map<ID, User> }) {
  const styles = useThemedStyles(styleDefinitions);
  const court = [colors.surfaceHard, colors.surfaceClay, colors.surfaceGrass][index % 3];
  return (
    <View style={styles.card}>
      <View style={[styles.court, { backgroundColor: court }]}>
        <View style={styles.lines}><View style={[styles.service, styles.serviceLeft]} /><View style={styles.middle} /><View style={styles.net} /><View style={styles.middle} /><View style={[styles.service, styles.serviceRight]} /></View>
      </View>
      <View style={styles.cardFoot}>
        <View style={styles.cardWords}>
          {hit ? <Text numberOfLines={1} style={styles.when}>{hitWhen(hit.startsAt)}</Text> : <View style={styles.barWide} />}
          {hit ? <Text numberOfLines={1} style={styles.where}>{hit.place.name}</Text> : <View style={styles.bar} />}
        </View>
        {hit ? <View style={styles.faces}>{[hit.authorId, ...hit.joinedIds].filter((id) => people.has(id)).slice(0, 3).map((id, i) => <View key={id} style={[styles.face, i > 0 && styles.faceOver]}><Face id={id} people={people} size={34} /></View>)}</View> : null}
      </View>
    </View>
  );
}

const line = 'rgba(255, 255, 255, 0.85)';
const styleDefinitions = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  fill: { flex: 1 },
  behind: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.xl, gap: spacing.lg, maxWidth: 508, width: '100%', marginHorizontal: 'auto' },
  veil: { backgroundColor: colors.bg, opacity: 0.72 },
  behindTitle: { ...typography.display, color: colors.text },
  // The activity's own heading sits here while the glass is up.
  unseen: { opacity: 0 },
  card: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  court: { height: 116, padding: spacing.lg },
  lines: { flex: 1, flexDirection: 'row', borderWidth: 2, borderColor: line, justifyContent: 'space-between' },
  service: { width: '22%', borderColor: line },
  serviceLeft: { borderRightWidth: 2 },
  serviceRight: { borderLeftWidth: 2 },
  middle: { flex: 1, height: 2, alignSelf: 'center', backgroundColor: line },
  net: { width: 3, marginVertical: -8, backgroundColor: line },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  cardWords: { flex: 1, gap: 3 },
  when: { ...typography.heading, color: colors.text },
  where: { ...typography.small, color: colors.textMuted },
  barWide: { width: '62%', height: 16, borderRadius: 4, backgroundColor: colors.text },
  bar: { width: '44%', height: 11, marginTop: 4, borderRadius: 4, backgroundColor: colors.textFaint },
  sheet: { width: '100%', maxWidth: 508, alignSelf: 'center', backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0, borderColor: colors.border },
  inside: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  title: { ...setupLook.title, fontSize: 26, lineHeight: 31 },
  lead: plainText.bodyLg,
  seats: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.xl },
  seat: { width: SEAT, alignItems: 'center', gap: spacing.sm },
  empty: { width: SEAT, height: SEAT, borderRadius: SEAT / 2, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  actions: { marginTop: spacing.xl },
  name: { ...typography.small, color: colors.text },
  nameEmpty: { color: colors.textMuted },
  dim: { opacity: 0.55 },
  together: { marginBottom: spacing.lg },
  faces: { flexDirection: 'row' },
  face: { borderRadius: radius.pill, borderWidth: 2, borderColor: colors.bg },
  faceOver: { marginLeft: -10 },
});
