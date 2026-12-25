import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { BlurView } from 'expo-blur';
import Animated, { FadeIn, FadeInDown, FadeOut, ZoomIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, Button } from '@/components/ui';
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

/**
 * Three to get in (features/three): the open hits sit blurred behind the sheet, which has a seat for each of the two
 * friends and the one link that fills them. Over the glass, what players are doing lands as it happens (features/three/
 * happening). When the second joins, the glass clears and "You’re all in" takes its place.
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

  if (!currentUser) return <View style={styles.root} />;

  return (
    <View style={styles.root}>
      <View style={[styles.behind, { paddingTop: space.top }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden pointerEvents="none">
        <Text style={[styles.behindTitle, !full && styles.unseen]}>Open hits</Text>
        {(hits.length ? hits : [null, null, null]).map((h, i) => <HitBehind key={h?.id ?? i} hit={h} index={i} people={byId} />)}
      </View>
      {/* With no real hits to show, the glass stays: what is behind it is only shapes. */}
      {full && hits.length ? null : (
        <Animated.View exiting={still ? undefined : FadeOut.duration(700)} style={StyleSheet.absoluteFill} pointerEvents="none">
          <BlurView intensity={Platform.OS === 'web' ? 38 : 45} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        </Animated.View>
      )}

      <View style={[styles.fill, { paddingTop: space.top }]} onLayout={(e) => setRoom(e.nativeEvent.layout.height - space.top)} pointerEvents="none">
        {full ? null : <HappeningStack items={news.items} span={news.span} room={room} />}
      </View>
      <View style={[styles.sheet, { maxHeight: height - space.top }]}>
        <ScrollView bounces={false} contentContainerStyle={[styles.inside, { paddingBottom: space.footer + spacing.sm }]}>
          {full ? (
            <Animated.View key="in" entering={still ? undefined : FadeInDown.duration(420).easing(EASE_OUT)} style={styles.block}>
              <View style={styles.faces} accessible accessibilityLabel="You and your two friends">
                {[currentUser.id, ...friends].slice(0, FRIENDS_NEEDED + 1).map((id, i) => <View key={id} style={[styles.face, i > 0 && styles.faceOver]}><Face id={id} people={byId} size={56} /></View>)}
              </View>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>You’re all in</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>Your hitting group is ready, and so is the rest of CourtSide.</Text>
              <Button label="Enter CourtSide" onPress={go} full />
            </Animated.View>
          ) : (
            <View style={styles.block}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.title}>{THREE_LOCKS ? 'CourtSide is invite only' : 'Bring two friends'}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.lead}>
                {THREE_LOCKS ? 'Open a friend’s invite link to get straight in. Or bring two friends, and you’re all in as one hitting group.' : 'Whoever joins from your link is in your hitting group.'}
              </Text>
              <View style={styles.seats}>
                {Array.from({ length: FRIENDS_NEEDED }, (_, i) => {
                  const id = friends[i];
                  const name = id ? byId.get(id)?.name.split(' ')[0] ?? 'A friend' : `Friend ${i + 1}`;
                  return (
                    <View key={id ?? `seat-${i}`} style={[styles.seat, i < FRIENDS_NEEDED - 1 && styles.seatLine]}>
                      {id ? <Animated.View entering={still ? undefined : ZoomIn.duration(300)}><Face id={id} people={byId} size={42} /></Animated.View>
                        : <View style={styles.empty}><Ionicons name="add" size={20} color={colors.textMuted} /></View>}
                      <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, !id && styles.nameEmpty]}>{name}</Text>
                      {id ? <Animated.Text entering={still ? undefined : FadeIn} maxFontSizeMultiplier={TextScale.CARD} style={styles.joined}>Joined</Animated.Text> : (
                        <Pressable accessibilityRole="button" accessibilityLabel={`Invite friend ${i + 1}`} disabled={!group} hitSlop={6} onPress={() => { void share(); }} style={({ pressed }) => [styles.invite, (pressed || !group) && styles.dim]}>
                          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.inviteText}>Invite</Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
              {failed || feedGroupsOn === false
                ? <Button label="Try again" onPress={() => { if (feedGroupsOn === true) void make(); else void actions.loadFeedGroups(); }} full />
                : <Button label="Share my invite link" onPress={() => { void share(); }} disabled={!group} full />}
              <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={styles.count}>
                {failed || feedGroupsOn === false ? 'That didn’t load. Check your connection.' : `${joined} of ${FRIENDS_NEEDED} joined`}
              </Text>
              <View style={styles.links}>
                {THREE_LOCKS ? null : <Quiet label="Skip for now" onPress={() => { skip(); go(); }} />}
                <Quiet label="Settings" onPress={() => router.push('/settings')} />
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.quiet, pressed && styles.dim]}>
      <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>{label}</Text>
    </Pressable>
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
  block: { gap: spacing.md },
  title: { ...typography.display, fontSize: 26, lineHeight: 31, color: colors.text },
  lead: { ...typography.body, lineHeight: 21, color: colors.textMuted, marginBottom: spacing.xs },
  seats: { marginBottom: spacing.sm },
  seat: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64 },
  seatLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  empty: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  name: { ...typography.bodyStrong, flex: 1, color: colors.text },
  nameEmpty: { color: colors.textMuted, ...font('500') },
  joined: { ...typography.smallStrong, color: colors.brand },
  invite: { minHeight: 36, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  inviteText: { ...typography.smallStrong, color: colors.bg },
  dim: { opacity: 0.55 },
  count: { ...typography.small, color: colors.textMuted, textAlign: 'center', fontVariant: ['tabular-nums'] },
  links: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
  quiet: { minHeight: 36, justifyContent: 'center' },
  quietText: { ...typography.smallStrong, color: colors.textMuted },
  faces: { flexDirection: 'row' },
  face: { borderRadius: radius.pill, borderWidth: 2, borderColor: colors.bg },
  faceOver: { marginLeft: -10 },
});
