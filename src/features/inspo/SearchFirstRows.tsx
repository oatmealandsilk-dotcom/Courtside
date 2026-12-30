import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { HoldFace } from '@/components/HoldFace';
import { FollowPill } from '@/components/FollowPill';
import { OfficialCheck } from '@/components/OfficialCheck';
import { StreakFlame } from '@/components/StreakFlame';
import { SwipePressable } from '@/components/SwipePressable';
import { Avatar } from '@/components/ui';
import type { User } from '@/data/types';
import { CONTACTS_LABEL } from '@/features/invite/friendsWords';
import { inviteLink } from '@/features/invite/referral';
import { notKnownAdult } from '@/features/players/age';
import { isOfficial } from '@/features/players/official';
import { shownStreak, streakWords } from '@/features/practice/streakFlame';
import { levelLabel } from '@/lib/badges';
import { confirmUnfollow } from '@/lib/confirm';
import * as haptics from '@/lib/haptics';
import { shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/*
 * The pieces of "Search: people you know first" (inspo/searchfirst.ts; people-work/search-new.png): the two plain rows
 * at the top (contacts, your invite link) and a Players you may know row (face, name, one grey reason line, Follow or
 * Follow back, an x). Search (app/search.tsx) draws them only when the switch is on.
 */

/**
 * A second tap on an × this soon after one is the same tap: the next player slides up under the finger with an × of
 * their own, and a quick double tap hid two people for a month. Shared by every row.
 */
const HIDE_GUARD_MS = 400;
let hiddenAt = 0;

/** A suggestion's reason, as Search's actual words: something you did together stays as it is. */
const TOGETHER = /^(Liked your|Commented on your|You liked their|In a chat with you|Followed by )/;

/** A player's level in words ("NTRP 3.5", "UTR 12.5 · Not verified"); an official CourtSide account has none. */
const levelOf = (user: User) => (isOfficial(user.id) ? '' : levelLabel(user.profile));

/** "Follows you · NTRP 3.5", "You liked their post", "Coach · UTR 10.4": one grey line, never a town's name. */
export function knownLine(user: User, reason: string, followsYou: boolean, sameTown: boolean): string {
  const level = levelOf(user);
  const join = (first: string) => [first, level].filter(Boolean).join(' · ');
  if (followsYou) return join('Follows you');
  if (TOGETHER.test(reason)) return reason;
  if (user.isCoach) return join('Coach');
  if (sameTown) return join('Your town');
  return level;
}

/** Find friends from your contacts (where the phone can read them) and Invite friends to CourtSide with your link. */
export function SearchFirstLinks({ contacts }: { contacts: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { currentUser } = useApp();
  const link = currentUser?.handle ? inviteLink(currentUser.handle) : '';
  const shown = link.replace(/^https?:\/\//, '');
  // The phone's own share sheet with your link, as setup's last page sends it (never the /invite page).
  const invite = async () => {
    if (!currentUser || !link) return;
    const adult = !notKnownAdult(currentUser);
    try {
      const said = await shareOutside(adult ? 'Hit with me on CourtSide' : 'Join me on CourtSide', link);
      if (said === null) return;
      haptics.commit();
      if (said) showToast({ title: said, icon: 'link-outline' });
    } catch {
      /* the sheet closed */
    }
  };
  if (!contacts && !link) return null;
  return (
    <View style={styles.links}>
      {contacts ? (
        <Pressable accessibilityRole="link" accessibilityLabel={CONTACTS_LABEL} onPress={() => router.push('/find-contacts')} style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
          <View style={styles.lead}><Ionicons name="people-outline" size={25} color={colors.text} /></View>
          <View style={styles.linkMain}>
            <View style={styles.linkWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkName} numberOfLines={1}>{CONTACTS_LABEL}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.why} numberOfLines={1}>See who’s already on CourtSide</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </View>
        </Pressable>
      ) : null}
      {link ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Invite friends to CourtSide, ${shown}`} onPress={() => void invite()} style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
          <View style={styles.lead}><Ionicons name="share-outline" size={24} color={colors.text} /></View>
          <View style={[styles.linkMain, contacts && styles.rule]}>
            <View style={styles.linkWords}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkName} numberOfLines={1}>Invite friends to CourtSide</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.why} numberOfLines={1}>{shown}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One player you may know: face, name (with their streak), the reason line, Follow or Follow back, and an x to hide them. */
export const KnownRow = memo(function KnownRow({ user, line, followsYou, first, onPress, onFollowed, onHide }: {
  user: User;
  line: string;
  followsYou: boolean;
  first: boolean;
  onPress: (user: User) => void;
  onFollowed: (userId: string) => void;
  onHide: (userId: string) => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { followingIds, followRequests, currentUserId, actions } = useApp();
  const following = followingIds.includes(user.id);
  const asked = !following && !!currentUserId && followRequests.some((r) => r.fromId === currentUserId && r.toId === user.id);
  const streak = shownStreak(user, currentUserId);
  const follow = () => {
    if (following) { confirmUnfollow(user, () => actions.toggleFollow(user.id)); return; }
    onFollowed(user.id);
    actions.toggleFollow(user.id);
  };
  const hide = () => {
    if (Math.abs(Date.now() - hiddenAt) < HIDE_GUARD_MS) return;
    hiddenAt = Date.now();
    haptics.tap();
    onHide(user.id);
  };
  // The row is one link to VoiceOver on iPhone, which never reaches the buttons inside it: it offers them as its actions.
  const rowActions = [
    { name: 'follow', label: `${following ? 'Following' : asked ? 'Requested' : followsYou ? 'Follow back' : 'Follow'} ${user.name}`, run: follow },
    { name: 'hide', label: 'Hide from players you may know', run: hide },
  ];
  return (
    <SwipePressable
      accessibilityRole="link"
      accessibilityLabel={`${user.name}${streakWords(streak)}${line ? `, ${line}` : ''}${user.isCoach ? ', coach' : ''}`}
      accessibilityActions={rowActions.map(({ name, label }) => ({ name, label }))}
      onAccessibilityAction={(e) => rowActions.find((a) => a.name === e.nativeEvent.actionName)?.run()}
      onPress={() => onPress(user)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <HoldFace nested onPress={() => onPress(user)}><Avatar uri={user.avatarUrl} name={user.name} seed={user.avatarSeed} size={44} ring={user.isCoach} /></HoldFace>
      <View style={[styles.main, !first && styles.rule]}>
        <View style={styles.words}>
          <View style={styles.nameLine}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name} numberOfLines={1}>{user.name}</Text>
            <OfficialCheck userId={user.id} size={13} style={styles.flame} />
            <StreakFlame days={streak} size="small" style={styles.flame} maxFontSizeMultiplier={TextScale.CARD} />
          </View>
          {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.why} numberOfLines={2}>{line}</Text> : null}
        </View>
        {/* Follow back and the x go together: where the name would get too little room (large text), they go under it. */}
        <View style={styles.end}>
        <FollowPill
          small
          soft
          back={followsYou}
          following={following}
          userId={user.id}
          name={user.name}
          onPress={follow}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Hide ${user.name} from players you may know`}
          hitSlop={{ top: 0, bottom: 0, left: 8, right: 8 }}
          onPress={hide}
          style={({ pressed }) => [styles.x, pressed && styles.xPressed]}
        >
          <Ionicons name="close" size={18} color={colors.textFaint} />
        </Pressable>
        </View>
      </View>
    </SwipePressable>
  );
});

const styleDefinitions = StyleSheet.create({
  pressed: { backgroundColor: colors.surfaceAlt },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  links: { marginTop: spacing.xs },
  // The two plain rows: a 44-wide icon where a face would be, so their words line up with the players' names below.
  // The hairline stops at the page's margin on the right, as it starts at the words on the left.
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  lead: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  linkMain: { flex: 1, minWidth: 0, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  linkWords: { flex: 1, minWidth: 0, paddingVertical: spacing.md, gap: 1 },
  linkName: { ...font('500'), fontSize: 16, lineHeight: 21, color: colors.text },
  why: { ...typography.small, lineHeight: 18, color: colors.textMuted },
  // A player: 68 high, the hairline from the words to the x.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  main: { flex: 1, minWidth: 0, minHeight: 68, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  // Never squeezed to a letter: below this the buttons move under it instead.
  words: { flex: 1, minWidth: 110, paddingVertical: spacing.md, gap: 1, marginRight: 2 },
  end: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  name: { ...font('500'), fontSize: 16, lineHeight: 21, color: colors.text, flexShrink: 1 },
  flame: { marginLeft: -1 },
  // The x sits a little into the margin, as the picture has it; its tap area reaches past it.
  x: { width: 28, height: 44, marginRight: -6, alignItems: 'center', justifyContent: 'center' },
  xPressed: { backgroundColor: colors.surfaceAlt, borderRadius: 14 },
});
