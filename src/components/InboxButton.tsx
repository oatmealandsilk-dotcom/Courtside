import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Tappable } from '@/components/Tappable';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { useWelcomeNote } from '@/features/welcome/welcomeNote';
import { blockedDirect, isGroupChat, isMuted, unreadChatCount } from '@/features/messages/groupRules';
import { unseenCount } from '@/features/activity/found';
import { useInstantsOn, withoutInstantRows } from '@/features/stories/instantsSwitch';
import { colors, typography } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale } from '@/theme/textScale';
import { ROUND, TopRound } from '@/features/topBar/TopBar';

/**
 * The little count in the corner of a header icon: a green pill, "9+" past
 * nine, gone at nought. When the number goes up it gives one small pop, so a
 * new message is noticed without anything flashing: a slight swell and a
 * settle with no wobble (Oct 20 sweep; the bounce is kept for rewards).
 */
export function UnreadBadge({ count, style }: { count: number; style?: StyleProp<ViewStyle> }) {
  const styles = useThemedStyles(styleDefinitions);
  const scale = useSharedValue(1);
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current && count > 0) {
      scale.value = withSequence(
        withTiming(1.12, { duration: 120, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 36, stiffness: 320, mass: 1 }),
      );
    }
    last.current = count;
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  if (count <= 0) return null;
  return (
    // Its own frame, wider than any count, holds the pill to the icon's corner: placed straight on a
    // 25-point bell's small box, the pill was held to that box's width and "9+" came out cut (sweep, Nov 30).
    <View pointerEvents="none" style={[styles.badgeFrame, style]}>
      <Reanimated.View style={[styles.badge, pop]}>
        <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
      </Reanimated.View>
    </View>
  );
}

/**
 * The paper plane that opens your chats, with the number of chats that have
 * something new (Instagram's count; a muted chat never counts). The same
 * button sits on Community, Feed and Profile.
 *
 * `plain` is the bare icon for a page header. `tile` puts it on the pale
 * rounded square the Feed's mark and sound button wear, so it reads over a
 * clip, a bright sky or a written post scrolling underneath.
 */
export function InboxButton({ variant = 'plain', size = 24, ink, style, coaching = false }: {
  /** `round`: in a round glass button of the slim top (topBarLook 'slim'). */
  variant?: 'plain' | 'tile' | 'round';
  size?: number;
  /** The icon's colour; the page's text colour unless given. */
  ink?: string;
  style?: StyleProp<ViewStyle>;
  /**
   * On the Coaching tab (Oct 5, owner): opens your chats on Coaches (Clients, for a coach), and
   * its number counts only those chats, so it matches where it takes you.
   */
  coaching?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { conversations, users, currentUserId, currentUser, blockedIds } = useApp();
  const coach = !!currentUser?.isCoach;
  const unread = coaching
    ? conversations.filter((c) => {
      if (isGroupChat(c) || isMuted(c) || !(c.unreadCount > 0 || c.markedUnread) || blockedDirect(c, currentUserId, blockedIds)) return false;
      const other = byId(users).get(c.participantIds.find((id) => id !== currentUserId));
      return !!other && (coach ? !other.isCoach : !!other.isCoach);
    }).length
    : unreadChatCount(conversations, currentUserId, blockedIds);
  const tile = variant === 'tile';
  const label = unread ? `Messages, ${unread} unread` : 'Messages';
  const open = () => router.push(coaching ? { pathname: '/messages', params: { section: coach ? 'clients' : 'coaches' } } : '/messages');
  if (variant === 'round') {
    return (
      <TopRound style={style}>
        <Tappable accessibilityRole="link" accessibilityLabel={label} onPress={open} dim style={styles.round}>
          <Ionicons name={unread ? 'paper-plane' : 'paper-plane-outline'} size={ROUND_ICON} color={ink ?? colors.text} />
          <UnreadBadge count={unread} style={styles.roundBadge} />
        </Tappable>
      </TopRound>
    );
  }
  // At least 44 points to aim at, however small the icon is drawn.
  const box = tile ? 40 : size + 8;
  const slop = Math.max(8, Math.ceil((44 - box) / 2));
  return (
    <Tappable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={open}
      hitSlop={slop}
      dim
      style={[tile ? styles.tile : styles.plain, style]}
    >
      <Ionicons name={unread ? 'paper-plane' : 'paper-plane-outline'} size={tile ? 21 : size} color={ink ?? colors.text} />
      <UnreadBadge count={unread} style={tile ? styles.tileBadge : undefined} />
    </Tappable>
  );
}

/**
 * The bell that opens your notifications, with how many are new. On Profile
 * and, since Oct 4 (owner), on Community too, the page the app opens on, so
 * new likes and follows are seen without going looking.
 */
export function NotificationButton({ size = 24, round = false }: { size?: number;
  /** In a round glass button of the slim top (topBarLook 'slim'). */
  round?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { notifications, detectedActivities, currentUserId, currentUser, blockedIds } = useApp();
  // CourtSide's own welcome counts too, until Notifications is first opened (welcomeNote).
  const welcome = useWelcomeNote(currentUser);
  // Never anything from someone you blocked (the Notifications page leaves those out too).
  // Several workouts found at once are one row there, so they count once (features/activity/found).
  // Nothing about an Instant while they are hidden, as on the page (features/stories/instantsSwitch).
  const instantsOn = useInstantsOn();
  const unseen = unseenCount(withoutInstantRows(notifications.filter((n) => n.userId === currentUserId && !blockedIds.includes(n.actorId)), instantsOn), detectedActivities) + (welcome.unread ? 1 : 0);
  const slop = Math.max(8, Math.ceil((44 - (size + 8)) / 2));
  if (round) {
    return (
      <TopRound>
        <Tappable accessibilityRole="link" accessibilityLabel={unseen ? `Notifications, ${unseen} new` : 'Notifications'} onPress={() => router.push('/notifications')} dim style={styles.round}>
          <Ionicons name={unseen ? 'notifications' : 'notifications-outline'} size={ROUND_ICON} color={colors.text} />
          <UnreadBadge count={unseen} style={styles.roundBadge} />
        </Tappable>
      </TopRound>
    );
  }
  return (
    <Tappable accessibilityRole="link" accessibilityLabel={unseen ? `Notifications, ${unseen} new` : 'Notifications'} onPress={() => router.push('/notifications')} hitSlop={slop} dim style={styles.plain}>
      <Ionicons name={unseen ? 'notifications' : 'notifications-outline'} size={size} color={colors.text} />
      <UnreadBadge count={unseen} />
    </Tappable>
  );
}

/** An icon's size in a round glass button of the slim top. */
export const ROUND_ICON = 22;

const styleDefinitions = StyleSheet.create({
  plain: { padding: 4 },
  // The slim top's round button: the whole circle is the button; the count just over its top right edge.
  round: { width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center' },
  roundBadge: { top: -4, right: 1 },
  // The Feed's tile: nearly solid page colour with a hairline, so it holds on anything.
  tile: { width: 40, height: 40, borderRadius: 12, backgroundColor: `${colors.bg}E6`, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  badgeFrame: { position: 'absolute', top: -1, right: -2, width: 48, alignItems: 'flex-end' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
  tileBadge: { top: -6, right: -6 },
  badgeText: { ...typography.caption, fontSize: 10, color: colors.brandInk, fontVariant: ['tabular-nums'] },
});
