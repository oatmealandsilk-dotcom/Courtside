import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import { FollowPill, flushQuickFollows } from '@/components/FollowPill';
import { OfficialCheck } from '@/components/OfficialCheck';
import { StillComing } from '@/components/StillComing';
import { Avatar } from '@/components/ui';
import type { Post, User } from '@/data/types';
import { canReadContacts } from '@/features/contacts/phoneContacts';
import { forDiscover } from '@/features/discover/DiscoverPosts';
import { CONTACTS_LABEL } from '@/features/invite/friendsWords';
import { askDiscoverPosts } from '@/features/navigation/discussionsTab';
import { goToTab } from '@/features/navigation/startTab';
import { levelLine, usePeoplePicks } from '@/features/people/usePeoplePicks';
import { confirmUnfollow } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { colors, spacing, typography } from '@/theme';
import { corner } from '@/theme/look';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { DayOnePage, inWords, type PathProps } from './DayOnePage';

/** Photos under a name, and how old they may be: someone who plays now, not once. */
const PHOTOS = 2;
const RECENT_MS = 60 * 86_400_000;

/** "today", "yesterday", "Sunday", "Dec 3". */
function dayWord(at: string, now = new Date()): string {
  const d = new Date(at);
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/**
 * "Meet tennis people". The people the app would offer anyway (usePeoplePicks, which holds who may be put in front of whom),
 * those with recent photos first and their photos under their name, so there is a reason to follow them.
 *
 * Someone not known to be an adult gets "Find your friends" instead: their contacts and a search by @username first, then
 * the other teens the server offers, by name and level only: no photos, no town.
 */
export function PeoplePath({ onBack, onDone }: PathProps) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUserId, posts, users, followingIds, followRequests, mutedIds, currentUser, actions } = useApp();
  const { picks, adult } = usePeoplePicks();
  const town = (currentUser?.location ?? '').split(',')[0].trim();

  // Their photos, from what the feed itself may show this player: for everyone, up, not a group's, not a private account's.
  const photosOf = useMemo(() => {
    const by = new Map<string, Post[]>();
    if (!adult) return by;
    for (const p of posts) {
      if (p.kind === 'gear' || !(p.thumbnailUrl ?? p.imageUrl) || !forDiscover(p) || Date.now() - Date.parse(p.createdAt) > RECENT_MS) continue;
      by.set(p.authorId, [...(by.get(p.authorId) ?? []), p]);
    }
    for (const [id, list] of by) by.set(id, list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, PHOTOS));
    return by;
  }, [posts, adult]);
  const list = useMemo(() => {
    const open = (picks ?? []).filter((p) => !mutedIds.includes(p.user.id)).map((p) => ({ ...p, photos: p.user.isPrivate && !followingIds.includes(p.user.id) ? [] : photosOf.get(p.user.id) ?? [] }));
    // Whoever invited them stays first; then those with something to see.
    return [...open.filter((p) => p.meta === 'Invited you'), ...open.filter((p) => p.meta !== 'Invited you' && p.photos.length), ...open.filter((p) => p.meta !== 'Invited you' && !p.photos.length)];
  }, [picks, photosOf, mutedIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const [startFollows] = useState(() => new Set(followingIds));
  const followed = list.filter((p) => followingIds.includes(p.user.id) || followRequests.some((r) => r.fromId === currentUserId && r.toId === p.user.id));
  const any = followed.length > 0 || followingIds.some((id) => !startFollows.has(id));
  const follow = (who: User) => {
    if (followingIds.includes(who.id)) confirmUnfollow(who, () => actions.toggleFollow(who.id));
    else actions.toggleFollow(who.id);
  };
  const see = () => onDone(() => {
    flushQuickFollows();
    askDiscoverPosts();
    goToTab('/');
    const names = users.filter((u) => followingIds.includes(u.id) && !startFollows.has(u.id)).slice(0, 3).map((u) => u.name.split(' ')[0]);
    if (names.length) showToast({ title: `You follow ${inWords(names)}`, body: 'When they play, it shows up here.', icon: 'checkmark-circle-outline' });
  });
  const search = () => router.push({ pathname: '/search', params: { scope: 'players', find: 'friend' } });

  const local = list.some((p) => p.section === 'city' || /mi away|^Plays in/.test(p.meta));
  const line = (p: (typeof list)[number]) => {
    if (!adult || p.section === 'coaches' || /^(Invited|Followed by|Follows you|Official)/.test(p.meta)) return p.meta;
    return p.photos.length ? `${levelLine(p.user)}, posted ${dayWord(p.photos[0].createdAt)}` : p.meta;
  };
  return (
    <DayOnePage
      step={picks ? 'people' : 'people-wait'} onBack={onBack}
      title={!adult ? 'Find your friends' : local && town ? `Players around ${town}` : 'Players worth following'}
      lead={!adult ? 'Search a @username, or follow other players your age.' : local || !town ? 'Follow a few and your feed is their tennis.' : `You’re early in ${town}, so here’s who plays elsewhere.`}
      main={{ label: 'See their posts', onPress: see, disabled: !any }}
      quiet={{ label: 'Skip', onPress: () => onDone() }}
    >
      {!adult ? (
        <>
          <Pressable accessibilityRole="search" accessibilityLabel="Search by @username" onPress={search} style={({ pressed }) => [styles.search, pressed && { opacity: PRESS_DIM }]}>
            <Ionicons name="search" size={19} color={colors.textMuted} />
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.searchText}>Friend’s @username</Text>
          </Pressable>
          {canReadContacts() ? (
            <Pressable accessibilityRole="button" accessibilityLabel={CONTACTS_LABEL} onPress={() => router.push('/find-contacts')} style={({ pressed }) => [styles.contacts, pressed && { opacity: PRESS_DIM }]}>
              <Ionicons name="people-outline" size={20} color={colors.textMuted} />
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.contactsText}>{CONTACTS_LABEL}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
            </Pressable>
          ) : null}
        </>
      ) : null}
      {!picks ? <StillComing /> : list.map((p, i) => (
        <View key={p.user.id} style={[styles.person, i === 0 && styles.first]}>
          <View style={styles.head}>
            <Avatar name={p.user.name} seed={p.user.avatarSeed} uri={p.user.avatarUrl} size={44} quiet />
            <View style={styles.words}>
              <View style={styles.nameLine}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{p.user.name}</Text><OfficialCheck userId={p.user.id} size={15} /></View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta} numberOfLines={2}>{line(p)}</Text>
            </View>
            <FollowPill small soft ink following={followingIds.includes(p.user.id)} userId={p.user.id} onPress={() => follow(p.user)} name={p.user.name.split(' ')[0]} />
          </View>
          {p.photos.length ? (
            <View style={styles.photos}>
              {p.photos.map((x) => <Image key={x.id} source={{ uri: x.thumbnailUrl ?? x.imageUrl }} style={styles.photo} contentFit="cover" transition={160} accessible accessibilityLabel={`${p.user.name.split(' ')[0]}’s ${x.videoUrl ? 'clip' : 'photo'}`} />)}
            </View>
          ) : null}
        </View>
      ))}
      {picks && !list.length ? (
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>{adult ? 'Nobody to suggest yet. Players show up here as they join.' : 'Know their @username? Search finds them.'}</Text>
      ) : null}
    </DayOnePage>
  );
}

const styleDefinitions = StyleSheet.create({
  person: { paddingVertical: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, gap: spacing.md },
  first: { borderTopWidth: 0, paddingTop: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 1 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { ...typography.bodyStrong, color: colors.text, flexShrink: 1 },
  meta: { ...typography.small, color: colors.textMuted },
  photos: { flexDirection: 'row', gap: spacing.sm },
  // One photo keeps to its half, as a pair's does: never stretched across the page.
  photo: { width: '48.5%', aspectRatio: 1.35, borderRadius: corner(12), backgroundColor: colors.surfaceAlt },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48, borderRadius: corner(14), borderWidth: 1, borderColor: colors.borderStrong, paddingHorizontal: spacing.lg, marginBottom: spacing.xl },
  searchText: { ...typography.body, color: colors.textMuted, flex: 1 },
  contacts: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, marginTop: -spacing.md, marginBottom: spacing.lg },
  contactsText: { ...typography.bodyStrong, color: colors.text, flex: 1 },
});
