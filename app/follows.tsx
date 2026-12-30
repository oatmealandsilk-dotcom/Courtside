import { HoldFace } from '@/components/HoldFace';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { requestSection } from '@/features/navigation/swipeOrder';
import { goToTab } from '@/features/navigation/startTab';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';

import { FollowPill } from '@/components/FollowPill';
import { SectionPager } from '@/components/SectionPager';
import { SwipePressable } from '@/components/SwipePressable';
import { LevelPill } from '@/components/LevelPill';
import { StreakFlame } from '@/components/StreakFlame';
import { shownStreak, streakWords } from '@/features/practice/streakFlame';
import { isOfficial } from '@/features/players/official';
import { PAGE_TOP, useSectionFloor } from '@/features/profile/sectionFloor';
import { levelLabel } from '@/lib/badges';
import { StillComing } from '@/components/StillComing';
import { Avatar, EmptyState, Screen, SegmentedControl } from '@/components/ui';
import { SearchField } from '@/components/SearchField';
import { useApp } from '@/store/AppContext';
import { useFollowsOf } from '@/features/posts/useLoads';
import { usePerson } from '@/features/players/usePerson';
import { confirmUnfollow } from '@/lib/confirm';
import { compactNumber } from '@/lib/format';
import { colors, font, spacing, typography } from '@/theme';
import { LESS_AI_ROUND2 } from '@/theme/look';
import { OfficialCheck } from '@/components/OfficialCheck';
import { shownName } from '@/features/people/shownName';
import { useDiscoverPeople } from '@/features/people/discoverPeople';
import { holds, sought } from '@/features/search/words';

type Tab = 'followers' | 'following';
const TABS: Tab[] = ['followers', 'following'];
/**
 * The list not on show is built only as far as one screenful (enough for the
 * part that slides into view mid-swipe); the rest comes once it has been
 * opened, so a player with thousands of followers never builds both whole
 * lists at once (D10 review).
 */
const PEEK = 14;
/** The Followers | Following switch and the search box under it, near enough (points): what is over the lists under the page's title. */
const OVER_LISTS = 110;

/** Who follows a player and who they follow, the way Instagram lays it out. */
export default function Follows() {
  const styles = useThemedStyles(styleDefinitions);
  const params = useLocalSearchParams<{ userId?: string; tab?: string }>();
  // Find players on your own empty Following list opens the page of players to follow (discoverPeople's FIND_PLAYERS_PAGE).
  const { findPage } = useDiscoverPeople();
  const { users, currentUserId, followingIds, followRequests, followEdges, blockedIds, restComing, actions } = useApp();
  const userId = params.userId ?? currentUserId ?? '';
  const [tab, setTab] = useState<Tab>(params.tab === 'following' ? 'following' : 'followers');
  const [search, setSearch] = useState('');
  // Which lists have been on show: those are built in full, the other only to a screenful.
  const [opened, setOpened] = useState<ReadonlySet<Tab>>(() => new Set([tab]));
  useEffect(() => {
    setOpened((was) => (was.has(tab) ? was : new Set([...was, tab])));
  }, [tab]);
  const subject = users.find((u) => u.id === userId);
  // Who follows you: their button says Follow back, as Find players and Search do.
  const followsMe = useMemo(() => new Set(followEdges.filter((e) => e.followingId === currentUserId).map((e) => e.followerId)), [followEdges, currentUserId]);
  // Their followers and following come in when the list opens. Until they have, a spinner, and a list that could not
  // be read says so with Try again: never "No followers yet" over someone with 9.1k.
  const loads = useFollowsOf(userId);
  // Someone this phone has not met is asked for first; "No such player" only once the server has said so (as on user/[id]).
  const person = usePerson(userId);

  // Your own Following keeps someone you unfollow here in their place, now offering "Follow", until
  // you leave the page (Oct 22, as Instagram does): the row no longer vanishes and the list no longer jumps.
  const keptFollowing = useRef<string[] | null>(null);
  const myFollowing = useMemo(() => {
    const was = keptFollowing.current;
    const next = was ? [...was, ...followingIds.filter((id) => !was.includes(id))] : [...followingIds];
    keptFollowing.current = next;
    return next;
  }, [followingIds]);

  // Both lists at once: the two sit side by side and slide between (Oct 20 sweep, as Profile's sections do).
  const idsOf = useMemo(() => {
    const edges = followEdges.filter((e) => !blockedIds.includes(e.followerId) && !blockedIds.includes(e.followingId));
    return {
      followers: edges.filter((e) => e.followingId === userId).map((e) => e.followerId),
      following: userId === currentUserId ? myFollowing.filter((id) => !blockedIds.includes(id)) : edges.filter((e) => e.followerId === userId).map((e) => e.followingId),
    };
  }, [followEdges, userId, currentUserId, myFollowing, blockedIds]);

  const wanted = sought(search);
  const listOf = (which: Tab) => idsOf[which]
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u))
    .filter((u) => holds(`${u.name} ${u.handle}`, wanted));

  const counts = {
    followers: subject?.followers ?? 0,
    following: subject?.following ?? 0,
  };
  // Each list at least the screen under the switch, so landing on the shorter one never jumps the page up (sectionFloor).
  const floor = useSectionFloor(PAGE_TOP.pushed + OVER_LISTS);

  const pane = (tab: Tab) => {
    const whole = listOf(tab);
    const list = opened.has(tab) ? whole : whole.slice(0, PEEK);
    return (
      <View style={{ minHeight: floor }}>
        {list.length === 0 && loads.state === 'loading' ? (
          <View style={styles.loading}><ActivityIndicator color={colors.textMuted} /></View>
        ) : list.length === 0 && restComing && idsOf[tab].length > 0 ? (
          // Who they are is known, and their names are still on their way: not nobody.
          <StillComing />
        ) : list.length === 0 && search.trim() !== '' && idsOf[tab].length > 0 ? (
          // A search that matches nobody says so, not that the list itself is empty.
          <EmptyState icon="search-outline" title={`No one matches “${search.trim()}”`} />
        ) : list.length === 0 && loads.state === 'failed' ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load this list" body="Check your connection and try again." action={{ label: 'Try again', onPress: loads.retry }} />
        ) : list.length === 0 ? (
          // Your own empty list says how to change that; someone else's simply says it is empty.
          userId === currentUserId ? (
            <EmptyState
              icon="people-outline"
              title={tab === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
              body={tab === 'followers' ? 'Post a clip or answer a thread. That is how players find you.' : 'Follow players from Community or their profile.'}
              action={tab === 'followers' ? { label: 'Post a clip', onPress: () => router.push('/compose') } : { label: 'Find players', onPress: () => { if (findPage) { router.push('/people'); return; } requestSection('/discuss', 'players'); goToTab('/discuss'); } }}
            />
          ) : (
            // A count with nobody you may see behind it never says there is nobody.
            <EmptyState icon="people-outline" title={counts[tab] > 0 ? 'No one to show here' : tab === 'followers' ? 'No followers yet' : 'Not following anyone yet'} />
          )
        ) : (
          list.map((user) => {
            const isMe = user.id === currentUserId;
            const following = followingIds.includes(user.id);
            const asked = !following && !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === user.id);
            const toggle = following ? () => confirmUnfollow(user, () => actions.toggleFollow(user.id)) : () => actions.toggleFollow(user.id);
            return (
              // One link to VoiceOver, which never reaches Follow inside it: the row says who it is and offers Follow as an
              // action, as every person row does (PersonRow).
              <SwipePressable
                key={user.id}
                accessibilityRole="link"
                accessibilityLabel={[`${shownName(user)}${streakWords(shownStreak(user, currentUserId))}`, isOfficial(user.id) ? 'official account' : levelLabel(user.profile, ', '), user.isCoach ? 'coach' : ''].filter(Boolean).join(', ')}
                accessibilityActions={isMe ? undefined : [{ name: 'follow', label: `${following ? 'Following' : asked ? 'Requested' : followsMe.has(user.id) ? 'Follow back' : 'Follow'} ${shownName(user)}` }]}
                onAccessibilityAction={isMe ? undefined : (e) => { if (e.nativeEvent.actionName === 'follow') toggle(); }}
                onPress={() => router.push(`/user/${user.id}`)}
                style={styles.row}
              >
                {({ pressed }) => (<>
                {/* Held, the row tints edge to edge (PersonRow's way), its line under it still showing. */}
                {pressed ? <View pointerEvents="none" style={styles.pressedTint} /> : null}
                <HoldFace nested onPress={() => router.push(`/user/${user.id}`)}><Avatar name={user.name} seed={user.avatarSeed} size={48} ring={user.isCoach} /></HoldFace>
                {/* Dec 22 polish: the words and Follow own the hairline, so it starts at the name, not the picture (PersonRow's way). */}
                <View style={styles.rowBody}>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.nameLine}>
                    <Text style={styles.name} numberOfLines={1}>{shownName(user)}</Text><OfficialCheck userId={user.id} size={13} />
                    <StreakFlame days={shownStreak(user, currentUserId)} />
                  </View>
                  {/* Their real name above is the only name: the @handle is on their profile (Dec 15). */}
                  <View style={styles.meta}>
                    <LevelPill profile={user.profile} userId={user.id} small />
                  </View>
                </View>
                {isMe ? null : (
                  // The pill knows about a request sent to a private account: it says Requested, not Follow.
                  <FollowPill soft={LESS_AI_ROUND2} following={following} userId={user.id} name={user.name} small back={followsMe.has(user.id)} onPress={toggle} />
                )}
                </View>
                </>)}
              </SwipePressable>
            );
          })
        )}
      </View>
    );
  };

  if (person.state !== 'here') {
    return (
      <Screen title="Players" compactTitle onBack={() => goBack()}>
        {person.state === 'none' ? <EmptyState icon="person-outline" title="No such player" body="They may have deleted their account." action={wayOn.findPlayers} />
          : person.state === 'failed' ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this player" body="Check your connection and try again." action={{ label: 'Try again', onPress: person.retry }} />
          : <View style={styles.loading}><ActivityIndicator color={colors.textMuted} /></View>}
      </Screen>
    );
  }
  return (
    <Screen title={subject ? shownName(subject) : 'Players'} compactTitle onBack={() => goBack()}>
      <View style={styles.tabs}>
        <SegmentedControl<Tab>
          slide
          calm
          value={tab}
          onChange={setTab}
          segments={[
            // Written the way the profile writes them: "9.1k followers".
            { value: 'followers', label: `${compactNumber(counts.followers)} ${counts.followers === 1 ? 'follower' : 'followers'}` },
            { value: 'following', label: `${compactNumber(counts.following)} following` },
          ]}
        />
      </View>
      {/* Dec 22 polish: the app's search pill (glass, clear button, a hairline that darkens while typing), as Messages and
          Search have it, in place of a plain rounded field. */}
      <View style={styles.searchWrap}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Search" accessibilityLabel="Search" />
      </View>
      <SectionPager index={TABS.indexOf(tab)} panes={TABS.map(pane)} depth={1} edgeBack slideOnTap bleed={spacing.lg} onIndex={(i) => setTab(TABS[i])} />
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  tabs: { paddingBottom: spacing.md },
  searchWrap: { paddingBottom: spacing.sm },
  loading: { paddingVertical: spacing.xl, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // The row's padding and its hairline are the words' (with Follow), so the line runs from the name to the page's edge.
  // At least the picture's 48 and its 12 above and below, so the list keeps the pitch it had when the row held the padding.
  rowBody: { flex: 1, minWidth: 0, minHeight: 48 + spacing.md * 2, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  // Out to the page's edges, past its side margins.
  pressedTint: { position: 'absolute', top: 0, bottom: 0, left: -spacing.lg, right: -spacing.lg, backgroundColor: colors.surfaceAlt },
  // The name and their streak's flame (3 days or more), the name giving way first.
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  // A name in a row: body at 500 and 16 (DESIGN; PersonRow's), not body-strong.
  name: { ...typography.body, ...font('500'), fontSize: 16, color: colors.text, flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
