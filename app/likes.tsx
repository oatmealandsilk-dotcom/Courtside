import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/goBack';

import { LevelPill } from '@/components/LevelPill';
import { FollowPill } from '@/components/FollowPill';
import { StreakFlame } from '@/components/StreakFlame';
import { shownStreak, streakWords } from '@/features/practice/streakFlame';
import { isOfficial } from '@/features/players/official';
import { levelBadge } from '@/lib/badges';
import { Avatar, EmptyState, Field, Screen } from '@/components/ui';
import { CourtSpinner } from '@/components/CourtSpinner';
import { PeopleSkeleton } from '@/components/Skeleton';
import { useApp } from '@/store/AppContext';
import { confirmUnfollow } from '@/lib/confirm';
import { colors, spacing, typography } from '@/theme';
import { openPlayer } from '@/features/navigation/openPlayer';
import { LESS_AI_ROUND2 } from '@/theme/look';
import { OfficialCheck } from '@/components/OfficialCheck';

/**
 * Who liked a post or a hit, the way Instagram shows it: opened by holding
 * the heart. Newest likes first, with the people you follow at the top, a
 * search box, and a Follow button on each row. With `set=tagged`, the same
 * list shows everyone tagged in the post instead; with `set=played`, the
 * players who accepted their tag on the session the post carries.
 */
export default function Likes() {
  const styles = useThemedStyles(styleDefinitions);
  const params = useLocalSearchParams<{ id?: string; kind?: string; set?: string }>();
  // "played": the players who accepted their tag on the post's session (migration 62), the "+2" over a clip.
  const played = params.set === 'played';
  const tagged = params.set === 'tagged' || played;
  const { users, posts, stories, currentUserId, followingIds, followRequests, blockedIds, ready, actions } = useApp();
  // Opened from a link before the app has the post: fetch it, and only then decide it is gone.
  const [looked, setLooked] = useState<'gone' | 'failed' | null>(null);
  const [search, setSearch] = useState('');
  const isHit = params.kind === 'hit';
  const item = isHit ? stories.find((s) => s.id === params.id) : posts.find((p) => p.id === params.id);
  useEffect(() => {
    if (!ready || item || looked || !params.id) { if (ready && !params.id) setLooked('gone'); return; }
    if (isHit) { setLooked('gone'); return; }
    void actions.loadPost(params.id).then(() => setLooked('gone'), () => setLooked('failed'));
  }, [ready, item, looked, params.id, isHit, actions]);

  // Who leads is decided once, when the screen opens: a row tapped to Follow stays where it is,
  // instead of jumping to the top under the finger (and the next tap landing on someone else).
  const ledBy = useRef<string[] | null>(null);
  if (ready && ledBy.current === null) ledBy.current = followingIds;
  const lead = ledBy.current ?? followingIds;
  const people = useMemo(() => {
    if (!item) return [];
    // Likes are stored oldest first; the newest go on top, and within that the people you follow lead.
    // Tagged people keep the order they were tagged in.
    const source = played ? ('session' in item ? (item.session?.with ?? []).map((w) => w.id) : [])
      : tagged ? ('taggedUserIds' in item ? item.taggedUserIds ?? [] : []) : [...item.likedBy].reverse();
    const newestFirst = source.filter((id) => !blockedIds.includes(id));
    const ordered = [...newestFirst.filter((id) => lead.includes(id) || id === currentUserId), ...newestFirst.filter((id) => !lead.includes(id) && id !== currentUserId)];
    return ordered.map((id) => users.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => Boolean(u));
  }, [item, users, lead, blockedIds, currentUserId, tagged, played]);

  const wanted = search.trim().toLowerCase().replace(/^@/, '');
  const shown = wanted ? people.filter((u) => `${u.name} ${u.handle}`.toLowerCase().includes(wanted)) : people;
  const count = tagged ? people.length : item?.likedBy.length ?? 0;

  return (
    <Screen title={played ? 'Who played' : tagged ? 'Tagged' : 'Likes'} compactTitle onBack={() => goBack()}>
      {!item && !looked ? (
        <PeopleSkeleton />
      ) : !item && looked === 'failed' ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load this post" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => setLooked(null) }} />
      ) : !item ? (
        <EmptyState icon="lock-closed-outline" title="This post isn’t available" body="It was deleted, or it’s from a private account you don’t follow." />
      ) : (
        <>
          <Text style={styles.count}>{played ? (count === 1 ? '1 player' : `${count} players`) : tagged ? (count === 1 ? '1 person tagged' : `${count} people tagged`) : count === 1 ? '1 like' : `${count.toLocaleString()} likes`}</Text>
          {people.length > 6 ? (
            <View style={styles.searchWrap}>
              <Field value={search} onChangeText={setSearch} placeholder="Search" autoCapitalize="none" />
            </View>
          ) : null}
          {shown.length === 0 ? (
            <EmptyState
              icon={tagged ? 'person-outline' : 'heart-outline'}
              title={wanted ? 'No one by that name' : tagged ? 'No one tagged' : 'No likes yet'}
              body={wanted ? 'Try another name or @username.' : tagged ? 'People tagged in this post show up here.' : `When people like this ${isHit ? 'Instant' : 'post'}, they show up here.`}
            />
          ) : (
            shown.map((user) => {
              const isMe = user.id === currentUserId;
              const following = followingIds.includes(user.id);
              const asked = !following && !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === user.id);
              const toggle = following ? () => confirmUnfollow(user, () => actions.toggleFollow(user.id)) : () => actions.toggleFollow(user.id);
              return (
                // One link to VoiceOver, which never reaches Follow inside it: the row says who it is and offers Follow as
                // an action, as every person row does (PersonRow).
                <Pressable
                  key={user.id}
                  accessibilityRole="link"
                  accessibilityLabel={`${user.name}${streakWords(shownStreak(user, currentUserId))}, @${user.handle}, ${isOfficial(user.id) ? 'official account' : levelBadge(user.profile).label}${user.isCoach ? ', coach' : ''}`}
                  accessibilityActions={isMe ? undefined : [{ name: 'follow', label: `${following ? 'Following' : asked ? 'Requested' : 'Follow'} ${user.name}` }]}
                  onAccessibilityAction={isMe ? undefined : (e) => { if (e.nativeEvent.actionName === 'follow') toggle(); }}
                  onPress={() => openPlayer(user.id, currentUserId)}
                  style={styles.row}
                >
                  {({ pressed }) => (<>
                  {/* Held, the row tints edge to edge (PersonRow's way), its line under it still showing. */}
                  {pressed ? <View pointerEvents="none" style={styles.pressedTint} /> : null}
                  <Avatar name={user.name} seed={user.avatarSeed} uri={user.avatarUrl} size={48} ring={user.isCoach} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.nameLine}>
                      <Text style={styles.name} numberOfLines={1}>{user.name}</Text><OfficialCheck userId={user.id} size={13} />
                      <StreakFlame days={shownStreak(user, currentUserId)} />
                    </View>
                    <View style={styles.meta}>
                      <Text style={styles.handle} numberOfLines={1}>@{user.handle}</Text>
                      <LevelPill profile={user.profile} userId={user.id} small />
                    </View>
                  </View>
                  {isMe ? <Text style={styles.you}>You</Text> : (
                    // The pill knows about an ask sent to a private account: it reads Requested, not Follow
                    // (a plain Button stayed "Follow" after the tap, so following looked broken).
                    <FollowPill soft={LESS_AI_ROUND2} following={following} userId={user.id} name={user.name} onPress={toggle} />
                  )}
                  </>)}
                </Pressable>
              );
            })
          )}
        </>
      )}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  count: { ...typography.small, color: colors.textMuted, paddingBottom: spacing.sm },
  searchWrap: { paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  // Out to the page's edges, past its side margins.
  pressedTint: { position: 'absolute', top: 0, bottom: 0, left: -spacing.lg, right: -spacing.lg, backgroundColor: colors.surfaceAlt },
  // The name and their streak's flame (3 days or more), the name giving way first.
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  name: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  // A long handle (or big Text Size) puts the level under it rather than squeezing either.
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  handle: { ...typography.small, color: colors.textFaint },
  you: { ...typography.smallStrong, color: colors.textMuted, paddingHorizontal: spacing.sm },
});
