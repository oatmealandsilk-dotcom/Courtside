import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CourtSpinner } from '@/components/CourtSpinner';
import { FollowPill } from '@/components/FollowPill';
import { HitCard } from '@/components/HitCard';
import { HoldFace } from '@/components/HoldFace';
import { LevelPill } from '@/components/LevelPill';
import { OfficialCheck } from '@/components/OfficialCheck';
import { PaneFade } from '@/components/PickEase';
import { Avatar, EmptyState, Screen, SegmentedControl } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { DayHeading } from '@/features/hits/DayHeading';
import { byDay } from '@/features/hits/byDay';
import { freeWords, timesAhead } from '@/features/hits/freeTimes';
import { FIRST_FILTER, WHEN_WORDS, useHitFilter, withinWords } from '@/features/hits/hitFilter';
import type { ListedHit } from '@/features/hits/listed';
import { useFoundHits, useFoundPlayers, type FoundPlayer } from '@/features/hits/useFindHit';
import { confirmUnfollow } from '@/lib/confirm';
import { goBack } from '@/lib/goBack';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, font, spacing, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

type Show = 'hits' | 'players';

/** How many players show before "Show all". */
const PLAYERS_SHOWN = 20;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/**
 * Find a hit, from the + menu (Dec 30, owner: "it needs to be in the + where u go to schedule a hit"; a player: "make it more
 * obvious how to search for hits near you or people near you"): the open hits and the players near you, with one small
 * filter (features/hits/hitFilter) for how far, which day and what level. The same hits and players Community shows, by the
 * same rules (useFindHit).
 */
export default function FindHit() {
  const styles = useThemedStyles(styleDefinitions);
  const { show: opened } = useLocalSearchParams<{ show?: string }>();
  const [show, setShow] = useState<Show>(opened === 'players' ? 'players' : 'hits');
  const { currentUserId, currentUser, users, followingIds, freeTimes: savedTimes, freeTimesReady, actions } = useApp();
  const { filter, read } = useHitFilter(currentUserId);
  const { hits, further, from, pending } = useFoundHits(filter);
  const players = useFoundPlayers(filter, true);
  const arriving = useStillLoading();
  const loading = !read || pending || (arriving && (!currentUserId || !users.length));

  const { loadFreeTimes } = actions;
  useEffect(() => { if (currentUserId) void loadFreeTimes(); }, [currentUserId, loadFreeTimes]);

  // "Just this week" with nothing left of it reads as none.
  const freeTimes = savedTimes && timesAhead(savedTimes).length ? savedTimes : null;

  const [furtherOpen, setFurtherOpen] = useState(false);
  const [allPlayers, setAllPlayers] = useState(false);
  const near = useMemo(() => byDay(hits, (x) => x.hit), [hits]);
  const far = useMemo(() => byDay(further, (x) => x.hit), [further]);

  const narrowed = [
    show === 'hits' && filter.when !== 'any' ? WHEN_WORDS[filter.when].toLowerCase() : null,
    filter.level === 'mine' ? 'around your level' : null,
  ].filter(Boolean);
  const filtered = filter.miles !== FIRST_FILTER.miles || narrowed.length > 0;
  const town = (currentUser?.location ?? '').split(',')[0].trim();
  const upCount = players.filter((p) => p.up).length;
  const count = show === 'hits'
    ? [hits.length ? `${plural(hits.length, 'hit')} ${withinWords(filter.miles)}` : null, ...(hits.length ? narrowed : [])]
    : [players.length ? plural(players.length, 'player') : null, players.length && upCount ? `${upCount} up to hit now` : null, ...(players.length ? narrowed : [])];
  const countLine = count.filter(Boolean).join(' · ');

  const hitRows = ({ items, starts }: { items: ListedHit[]; starts: ReturnType<typeof byDay>['starts'] }) => items.map(({ hit, miles }, i) => (
    <View key={hit.id} style={[styles.hit, i > 0 && !starts.has(hit.id) && styles.line]}>
      <DayHeading day={starts.get(hit.id)} style={styles.dayHead} />
      <HitCard flat underDay hit={hit} miles={miles} />
    </View>
  ));

  const follow = (id: string) => {
    const who = users.find((u) => u.id === id);
    if (who && followingIds.includes(id)) confirmUnfollow(who, () => actions.toggleFollow(id));
    else actions.toggleFollow(id);
  };
  const playerRow = ({ user, town: at, up }: FoundPlayer, i: number) => (
    <Pressable key={user.id} accessibilityRole="link" accessibilityLabel={`${user.name}, ${[up ? 'up to hit' : null, at].filter(Boolean).join(', ')}, open profile`} onPress={() => router.push(`/user/${user.id}`)} style={({ pressed }) => [styles.player, pressed && styles.pressed]}>
      <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={48} ring={user.isCoach} /></HoldFace>
      <View style={[styles.playerBody, i > 0 && styles.line]}>
        <View style={styles.playerWords}>
          <View style={styles.playerTop}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.playerName} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={14} style={styles.check} /><LevelPill profile={user.profile} userId={user.id} small /></View>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={1}>{up ? <Text style={styles.up}>Up to hit</Text> : null}{up && at ? ' · ' : ''}{at}</Text>
        </View>
        <FollowPill small soft following={followingIds.includes(user.id)} userId={user.id} onPress={() => follow(user.id)} name={user.name.split(' ')[0]} />
      </View>
    </Pressable>
  );

  const openFilter = () => router.push(show === 'players' ? '/hit-filter?for=players' : '/hit-filter');
  // Nowhere to measure from: the town on your profile is the simplest way to say it (with it, the miles mean something).
  const placeless = !from && !loading;
  const noTown = <EmptyState icon="location-outline" title="Where do you play?" body="Add your town to see hits and players near you." action={{ label: 'Add your town', onPress: () => router.push('/edit-profile') }} />;

  const hitsPane = (
    <>
      {hits.length ? hitRows(near) : placeless ? noTown : (
        <EmptyState icon="tennisball-outline" title={`No hits ${withinWords(filter.miles)} yet`}
          body={filtered ? 'Try more miles or another day, or schedule one yourself.' : 'Schedule one and players near you can join.'}
          action={{ label: 'Schedule a hit', onPress: () => router.push('/hit-request/new') }} />
      )}
      {freeTimesReady ? (
        <Pressable accessibilityRole="button" accessibilityLabel={freeTimes ? `Your free times, ${freeWords(freeTimes)}. Change` : 'Set the times you are free'} onPress={() => router.push('/free-times')} style={({ pressed }) => [styles.free, pressed && { opacity: PRESS_DIM }]}>
          <View style={styles.playerWords}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.freeTitle}>{freeTimes ? 'Your free times' : hits.length ? 'None of these work?' : 'Hear when one comes up'}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>{freeTimes ? freeWords(freeTimes) : 'Say when you’re free and hear when one fits.'}</Text>
          </View>
          <View style={styles.small}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.smallText}>{freeTimes ? 'Change' : 'Set times'}</Text></View>
        </Pressable>
      ) : null}
      {further.length ? (
        <View>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: furtherOpen }} accessibilityLabel={`${plural(further.length, 'more hit')} farther than ${filter.miles} miles, ${furtherOpen ? 'hide' : 'show'}`} onPress={() => setFurtherOpen((o) => !o)} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>{`${plural(further.length, 'more hit')} farther than ${filter.miles} miles · `}<Text style={styles.furtherShow}>{furtherOpen ? 'Hide' : 'Show'}</Text></Text>
          </Pressable>
          <Fold open={furtherOpen}><View>{hitRows(far)}</View></Fold>
        </View>
      ) : null}
    </>
  );
  const shownPlayers = allPlayers ? players : players.slice(0, PLAYERS_SHOWN);
  const playersPane = players.length ? (
    <>
      {shownPlayers.map(playerRow)}
      {players.length > PLAYERS_SHOWN && !allPlayers ? (
        <Pressable accessibilityRole="button" onPress={() => setAllPlayers(true)} style={({ pressed }) => [styles.further, pressed && { opacity: PRESS_DIM }]}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.furtherShow}>{`Show all ${players.length}`}</Text></Pressable>
      ) : null}
    </>
  ) : placeless ? noTown : (
    <EmptyState icon="people-outline" title={town ? `No players found in ${town} yet` : 'No players near you yet'}
      body={narrowed.length || filter.miles !== FIRST_FILTER.miles ? 'Try more miles or any level.' : 'Invite someone you play with.'}
      action={narrowed.length ? { label: 'Change the filter', onPress: openFilter } : { label: 'Invite a friend', onPress: () => router.push('/invite') }} />
  );

  return (
    <Screen title="Near you" compactTitle onBack={() => goBack('/discuss')}>
      <View style={styles.bar}>
        <View style={styles.tabs}><SegmentedControl<Show> slide calm small accessibilityLabel="Hits or players" segments={[{ value: 'hits', label: 'Hits' }, { value: 'players', label: 'Players' }]} value={show} onChange={setShow} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel={filtered ? 'Filter, on' : 'Filter'} hitSlop={5} onPress={openFilter} style={({ pressed }) => [styles.small, pressed && { opacity: PRESS_DIM }]}>
          <Ionicons name="options-outline" size={16} color={colors.text} />
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.smallText}>Filter</Text>
          {filtered ? <View style={styles.dot} /> : null}
        </Pressable>
      </View>
      {loading ? <View style={styles.loading}><CourtSpinner size={28} /></View> : (
        <PaneFade of={show}>
          {countLine ? <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TextScale.CARD} style={[styles.meta, styles.count]}>{countLine}</Text> : null}
          {show === 'hits' ? hitsPane : playersPane}
        </PaneFade>
      )}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tabs: { flex: 1, minWidth: 0 },
  small: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: spacing.md, borderRadius: corner(10), backgroundColor: colors.surfaceAlt },
  smallText: { ...typography.smallStrong, ...font('600'), color: colors.text },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brand },
  count: { paddingTop: spacing.md },
  loading: { paddingVertical: 64, alignItems: 'center' },
  hit: { marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  dayHead: { paddingTop: spacing.lg },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  free: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg, padding: spacing.lg, borderRadius: corner(16), backgroundColor: colors.surface },
  freeTitle: { ...typography.bodyStrong, color: colors.text },
  further: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: spacing.sm },
  furtherShow: { ...typography.smallStrong, color: colors.text },
  player: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginHorizontal: -spacing.lg, paddingLeft: spacing.lg },
  pressed: { backgroundColor: colors.surfaceAlt },
  playerBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingRight: spacing.lg },
  playerWords: { flex: 1, minWidth: 0, gap: 4 },
  playerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  playerName: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text, flexShrink: 1 },
  check: { marginLeft: -4 },
  meta: { ...typography.small, color: colors.textMuted },
  up: { ...typography.smallStrong, color: colors.open },
});
