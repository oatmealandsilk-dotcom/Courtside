import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition, runOnJS, useAnimatedReaction, useSharedValue } from 'react-native-reanimated';
import * as haptics from '@/lib/haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { GroupAvatar, MAX_PINNED_CHATS, eventText, findDirectChat, groupName, hasGroupControls, isGroupChat, isMuted, leaveGroupMessage, messageSummary, othersIn } from '@/features/messages/groups';
import { ChatSheet, type SheetOption } from '@/features/messages/ChatSheet';
import { SwipeRow } from '@/features/messages/SwipeRow';
import { PageSwipeBack, pageSwipeStrip } from '@/components/PageSwipeBack';
import { MUTE_CHOICES, muteUntil } from '@/features/messages/mute';
import { useLinkPreview } from '@/features/messages/linkPreview';
import { isPastHitChat } from '@/features/hits/pastHits';
import { isOpenToHit } from '@/features/players/openToHit';
import { friendUp } from '@/features/players/friendUp';
import { Avatar, Chip, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { confirm, confirmAfterMenu } from '@/lib/confirm';
import { relativeTime } from '@/lib/format';
import { isOnlyLink } from '@/lib/links';
import { profileInLink } from '@/features/messages/profileLink';
import { AppStateLater, useApp, useMyId } from '@/store/AppContext';
import { useIsFocused } from '@/lib/useIsFocused';
import { StreakFlame } from '@/components/StreakFlame';
import { SearchField } from '@/components/SearchField';
import { shownStreak, streakWords } from '@/features/practice/streakFlame';
import type { Conversation, Message, Post, User } from '@/data/types';
import { colors, spacing, typography, font } from '@/theme';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { webHitArea } from '@/lib/webHitArea';
import { learned } from '@/features/tips/tips';
import { useArrived } from '@/lib/useArrived';
import { TextScale } from '@/theme/textScale';
import { useUnreadLook } from '@/features/inspo/unread';

type Section = 'all' | 'groups' | 'coaches' | 'clients' | 'past';
/** Chats drawn with the page, a screenful and a half; the rest once it has slid in (see useArrived). */
const FIRST_ROWS = 14;
/*
 * How the chats move (Oct 22 sweep: "deleting, pinning, a new message moving a
 * chat to the top, and switching All/Groups/Coaches all snap the list"): a
 * chat that changes place glides there, one that leaves fades out, one that
 * comes in fades up. Only transforms and the row's own fill move; no glass.
 */
const ROW_GLIDE = LinearTransition.duration(260).easing(Easing.bezier(0.25, 0.8, 0.25, 1));
const ROW_IN = FadeIn.duration(200);
// A section switch: the chats that come in wait until those staying have mostly glided into place, so two are never drawn on one spot.
const ROW_IN_SWITCH = FadeIn.duration(180).delay(140);
// Quick, so a leaving chat is gone before the one gliding up reaches its spot.
const ROW_OUT = FadeOut.duration(110);
/** The new-message button's touch area on the website, the size its hitSlop gives it on a phone. */
const NEW_MESSAGE_AREA = webHitArea(11);

interface Thread {
  conversation: Conversation;
  other?: User;
  last?: Message;
  /** When it last had news: a message your Hidden words hid is not news (it moves nothing, as it alerted nobody). */
  at: string;
  group: boolean;
  muted: boolean;
  unread: boolean;
  name: string;
  people: User[];
  /** A hit's chat, a day after the hit: listed under Past hits, not with the rest (features/hits/pastHits). */
  past: boolean;
  /** The last message's shared post, when it is one and loaded here: the line names it for what it is ("Sent a session"). */
  sharedPost?: Post;
}

/**
 * Under a chat, the inbox keeps up as background work, as the tabs do (AppStateLater): every message sent or received
 * used to redraw all its rows in the same go as the bubble. On top again, it reads the app as it is. The page is one
 * lasting element, so being covered or uncovered does not itself redraw it.
 */
export default function Inbox() {
  const focused = useIsFocused();
  return <AppStateLater hidden={!focused}>{BODY}</AppStateLater>;
}
const BODY = <InboxBody />;

/**
 * DM inbox — threads newest first, pinned ones on top, unread in bold, search by name.
 *
 * Players get a Coaches section for the people they are paying or asking;
 * coaches get a Clients section for the players who came to them. Groups
 * get a section of their own (Snapchat's filter), and stay out of the other
 * two: a group is nobody's coach. A hit's chat leaves the list a day after
 * the hit for Past hits, a section there only once there is one; a search
 * in All or Groups still finds it, and a new message brings it back.
 *
 * Each row slides to the left for Mute and Delete, as iMessage's, WhatsApp's
 * and Telegram's do. A drag to the right, from anywhere on the page, pulls
 * the whole inbox with the finger and goes back (PageSwipeBack, Oct 22; the
 * system's own swipe on iOS 26, the app's on older iPhones, Oct 23).
 * Holding a row offers Mark as read / unread, Mute, Delete and Pin (up to
 * three chats sit at the top) and, for a group, Leave. A muted chat keeps its place but goes quiet:
 * a small bell-off after the time, and a grey dot instead of a green one.
 *
 * Above the chats, the people you can message who are up to hit today, a
 * tap from a chat with them.
 */
function InboxBody() {
  const styles = useThemedStyles(styleDefinitions);
  const { conversations, messages, users, posts, currentUserId, currentUser, blockedIds, followingIds, hitRequests, actions, lastSeen } = useApp();
  const [search, setSearch] = useState('');
  // Unread chats stand out, the rest goes quiet (UNREAD_LOOK; off = exactly today).
  const quiet = useUnreadLook();
  // Found the chats on your own: the "Your chats live here" tip on Profile is never needed.
  useEffect(() => { learned('messages'); }, []);
  // Opened from the Coaching tab's chats button: straight onto Coaches (or Clients, for a coach).
  const { section: askedSection } = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<Section>(askedSection === 'coaches' || askedSection === 'clients' ? askedSection : 'all');
  // The draw right after a section switch (see ROW_IN_SWITCH).
  const drawnSection = React.useRef(section);
  const switched = drawnSection.current !== section;
  useEffect(() => { drawnSection.current = section; }, [section]);
  // The row being held, and which of its two lists is showing.
  const [held, setHeld] = useState<{ conversation: Conversation; name: string; step: 'menu' | 'mute' } | null>(null);
  // The one row slid open to its actions.
  const [openRow, setOpenRow] = useState<string | null>(null);
  // A row slid open closes once the list scrolls, as in Mail and Messages.
  const inboxY = useSharedValue(0);
  const rowOpen = useSharedValue(false);
  useEffect(() => { rowOpen.value = openRow !== null; }, [openRow, rowOpen]);
  // The page's own back drag (older iPhones) stands down while a row is open or the hold menu is up.
  const pageStand = useSharedValue(false);
  useEffect(() => { pageStand.value = openRow !== null || held !== null; }, [openRow, held, pageStand]);
  useAnimatedReaction(() => inboxY.value, (y, prev) => {
    if (prev != null && Math.abs(y - prev) > 2 && rowOpen.value) { rowOpen.value = false; runOnJS(setOpenRow)(null); }
  }, []);
  // "typing…" in a row while someone types in that chat (Oct 4, owner). Heard
  // straight from their phone; it holds while they have a message on the go and goes when they send.
  // As background work: a typing signal never goes ahead of a scroll, or of a letter typed in the chat on top.
  const [typingIn, setTypingIn] = useState<Record<string, { userId: string; at: number }>>({});
  useEffect(() => actions.watchInboxTyping((conversationId, userId, stopped) => {
    const at = Date.now();
    startTransition(() => setTypingIn((t) => {
      if (!stopped) return { ...t, [conversationId]: { userId, at } };
      if (t[conversationId]?.userId !== userId) return t;
      const next = { ...t }; delete next[conversationId]; return next;
    }));
  }), [actions]);
  useEffect(() => {
    if (!Object.keys(typingIn).length) return;
    const timer = setInterval(() => startTransition(() => setTypingIn((cur) => {
      const now = Date.now();
      const next = Object.fromEntries(Object.entries(cur).filter(([, v]) => now - v.at < 7000));
      return Object.keys(next).length === Object.keys(cur).length ? cur : next;
    })), 1000);
    return () => clearInterval(timer);
  }, [typingIn]);
  const isCoach = Boolean(currentUser?.isCoach);

  // Every message by its id, once: each row's last message is looked up here, not searched for.
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const postsById = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);
  const all = useMemo<Thread[]>(() => conversations
    // A chat you deleted from your inbox stays away until someone writes in it again.
    .filter((c) => !c.hiddenAt || Date.parse(c.updatedAt) > Date.parse(c.hiddenAt))
    .map((conversation) => {
      const otherId = conversation.participantIds.find((id) => id !== currentUserId);
      const other = otherId ? usersById.get(otherId) : undefined;
      // The newest message that isn't one your Hidden words hid (migration 117): those stay out of the
      // inbox's line, its time and its order. Only when every message is hidden does the line say so.
      let last: Message | undefined;
      let newest: Message | undefined;
      for (let i = conversation.messageIds.length - 1; i >= 0 && !last; i -= 1) {
        const m = byId.get(conversation.messageIds[i]);
        if (!m) continue;
        newest ??= m;
        if (!(m.hiddenByWords && m.senderId !== currentUserId)) last = m;
      }
      const hiddenNewest = !!newest && newest !== last;
      const at = hiddenNewest && last ? last.createdAt : conversation.updatedAt;
      last ??= newest;
      const group = isGroupChat(conversation);
      return {
        conversation, other, last, at, group, muted: isMuted(conversation),
        unread: conversation.unreadCount > 0 || !!conversation.markedUnread,
        name: group ? groupName(conversation, users, currentUserId) : other?.name ?? '',
        people: othersIn(conversation, users, currentUserId),
        past: isPastHitChat(conversation, hitRequests, at),
        sharedPost: last?.kind === 'post' && last.sharedId ? postsById.get(last.sharedId) : undefined,
      };
    })
    // A group stays even when everyone else has gone (or is not loaded yet);
    // a one-to-one needs the other person, and goes when they are blocked.
    // One with nothing in it yet is not listed (Instagram's way): a chat opened
    // and left without a word is only a chat once someone writes in it.
    .filter((t) => t.group || (Boolean(t.other) && !blockedIds.includes(t.other!.id) && t.conversation.messageIds.length > 0)),
  [conversations, byId, usersById, users, currentUserId, blockedIds, postsById, hitRequests]);

  const threads = useMemo(() => {
    const words = search.trim().toLowerCase();
    return all
      .filter((t) =>
        section === 'past' ? t.past
        : t.past && !words ? false
        : section === 'groups' ? t.group
        : section === 'coaches' ? !t.group && Boolean(t.other?.isCoach)
        : section === 'clients' ? !t.group && !t.other?.isCoach
        : true,
      )
      .filter((t) => !words || `${t.name} ${t.group ? t.people.map((p) => p.name).join(' ') : t.other?.handle}`.toLowerCase().includes(words))
      // Pinned chats first, in the order they were pinned (iMessage's); then newest first.
      .sort((a, b) => {
        const pa = a.conversation.pinnedAt, pb = b.conversation.pinnedAt;
        if (pa || pb) return !pa ? 1 : !pb ? -1 : Date.parse(pa) - Date.parse(pb);
        return Date.parse(b.at) - Date.parse(a.at);
      });
  }, [all, search, section]);

  // The first screenful of chats with the page, every chat once it has slid in (see useArrived): each
  // chat is a row that slides, and drawing them all first held the tap up (Oct 10, owner: "the buttons
  // like the settings. msg notifications, etc respond too slow"). A search always looks through them all.
  const arrived = useArrived();
  const shownThreads = arrived || search.trim() ? threads : threads.slice(0, FIRST_ROWS);
  // The draw where the rest of the list mounts because the page has arrived: those rows were already
  // there on opening, so they simply show (no burst of fades, mostly off screen).
  const arrivedOnce = useRef(false);
  const bulk = arrived && !arrivedOnce.current;
  useEffect(() => { if (arrived) arrivedOnce.current = true; }, [arrived]);

  // Up to hit today: people you can message (or already talk to) who said so today, never someone blocked.
  const upToday = useMemo(() => {
    if (!currentUserId) return [];
    const talking = new Set(all.filter((t) => !t.group && t.other).map((t) => t.other!.id));
    const now = Date.now();
    // Up for it by their own word today, or by the map's ring (the same "open" a player wears there), or a friend who tapped Up to hit (friendUp).
    const open = (u: User) => isOpenToHit(u) || (!!lastSeen[u.id]?.openUntil && Date.parse(lastSeen[u.id].openUntil!) > now) || friendUp(lastSeen[u.id], followingIds, now);
    return users
      .filter((u) => u.id !== currentUserId && open(u) && !blockedIds.includes(u.id) && (talking.has(u.id) || actions.canMessage(u.id)))
      // The people you already talk to first.
      .sort((a, b) => Number(talking.has(b.id)) - Number(talking.has(a.id)))
      .slice(0, 12);
  }, [users, all, currentUserId, blockedIds, followingIds, actions, lastSeen]);
  const openWith = (u: User) => {
    const chat = currentUserId ? findDirectChat(conversations, currentUserId, u.id) : undefined;
    router.push(`/messages/${chat ? chat.id : actions.openConversationWith(u.id)}`);
  };

  const emptyCopy =
    // A search that matches no chat says so, in any section: you may well have chats (New message's own words).
    search.trim() ? { title: 'No chats found', body: 'Try their name or username.' }
    // Your only chats here are past hits: they moved, they are not gone.
    : (section === 'all' || section === 'groups') && all.some((t) => t.past) ? { title: 'Nothing new here', body: 'Your older hit chats are under Past hits.' }
    : section === 'groups' ? { title: 'No group chats yet', body: 'Start one from New message: pick two or more people.' }
    : section === 'past' ? { title: 'No past hits', body: 'A hit’s chat moves here a day after the hit.' }
    : section === 'coaches' ? { title: 'No coach conversations', body: 'Message a coach from their page and it will show up here.' }
    : section === 'clients' ? { title: 'No clients yet', body: 'Players who message you about coaching land here.' }
    : { title: 'No messages yet', body: 'Find a player in Community and start a conversation.' };

  /**
   * The row's second line. In a group it says whose it was ("Mira: see you
   * at 9", "You: on my way"); an event line ("Mira added Dev") reads as it
   * is; and words from someone you blocked are never shown.
   */
  const preview = (group: boolean, last: Message | undefined, said: string) => {
    if (!last) return said;
    if (last.kind === 'system') return eventText(last, users, currentUserId);
    if (last.senderId === currentUserId) return `You: ${said}`;
    // Hidden by your Hidden words (migration 117): its words stay out of the inbox too.
    const words = last.hiddenByWords ? 'Hidden message' : said;
    if (!group) return words;
    if (blockedIds.includes(last.senderId)) return 'Message from someone you blocked';
    return `${usersById.get(last.senderId)?.name.split(' ')[0] ?? 'Someone'}: ${words}`;
  };

  const sections: { value: Section; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'groups', label: 'Groups' },
    isCoach ? { value: 'clients', label: 'Clients' } : { value: 'coaches', label: 'Coaches' },
    // Only once there is one (or while you are looking at it, as its last one leaves).
    ...(section === 'past' || all.some((t) => t.past) ? [{ value: 'past' as const, label: 'Past hits' }] : []),
  ];

  // Only the pinned chats the inbox shows count (a chat with someone you blocked is not one of them).
  const pinnedCount = all.filter((t) => t.conversation.pinnedAt).length;
  const askDelete = (conversation: Conversation, after = false) => (after ? confirmAfterMenu : confirm)({
    title: 'Delete this chat?',
    message: 'It leaves your inbox, and what was said so far is cleared for you. Nobody else’s copy changes, and a new message brings the chat back.',
    confirmLabel: 'Delete',
    destructive: true,
    onConfirm: () => actions.hideChat(conversation.id),
  });

  // What a held row offers: pin, read or unread, mute (which asks for how
  // long) or unmute, delete, and leaving a group. A group from a database
  // without mute yet (before migration 54) offers no mute.
  const sheetOptions: SheetOption[] = !held ? [] : held.step === 'mute'
    ? MUTE_CHOICES.map((choice) => ({ key: choice.key, label: choice.label, onPress: () => actions.muteChat(held.conversation.id, muteUntil(choice.ms)) }))
    : [
      held.conversation.pinnedAt
        ? { key: 'unpin', label: 'Unpin', icon: 'pin-outline' as const, onPress: () => actions.pinChat(held.conversation.id, false) }
        : { key: 'pin', label: 'Pin to the top', icon: 'pin-outline' as const, disabled: pinnedCount >= MAX_PINNED_CHATS, detail: pinnedCount >= MAX_PINNED_CHATS ? `Up to ${MAX_PINNED_CHATS} chats. Unpin one first.` : undefined, onPress: () => actions.pinChat(held.conversation.id, true) },
      held.conversation.unreadCount > 0 || held.conversation.markedUnread
        ? { key: 'read', label: 'Mark as read', icon: 'checkmark-done-outline' as const, onPress: () => actions.markChatUnread(held.conversation.id, false) }
        : { key: 'unread', label: 'Mark as unread', icon: 'mail-unread-outline' as const, onPress: () => actions.markChatUnread(held.conversation.id, true) },
      ...(!hasGroupControls(held.conversation) ? [] : isMuted(held.conversation)
        ? [{ key: 'unmute', label: 'Unmute', icon: 'notifications-outline' as const, onPress: () => actions.muteChat(held.conversation.id, null) }]
        : [{ key: 'mute', label: 'Mute messages', icon: 'notifications-off-outline' as const, onPress: () => setHeld({ ...held, step: 'mute' }) }]),
      { key: 'delete', label: 'Delete chat', icon: 'trash-outline' as const, danger: true, onPress: () => askDelete(held.conversation, true) },
      ...(isGroupChat(held.conversation)
        ? [{
          key: 'leave', label: 'Leave group', icon: 'exit-outline' as const, danger: true,
          onPress: () => {
            const conversationId = held.conversation.id;
            const message = leaveGroupMessage(held.conversation, hitRequests, currentUserId);
            confirmAfterMenu({ title: 'Leave this group?', message, confirmLabel: 'Leave', destructive: true, onConfirm: () => actions.leaveGroup(conversationId) });
          },
        }]
        : []),
    ];

  return (
    <PageSwipeBack onBack={() => goBack()} standDown={pageStand} onStandDown={() => setOpenRow(null)}>
    <Screen
      offsetY={inboxY}
      onRefresh={isDesktopBrowser() ? undefined : actions.refresh}
      title="Messages"
      wash
      compactTitle
      onBack={() => goBack()}
      right={
        <Pressable
          onPress={() => router.push('/messages/new')}
          accessibilityRole="button"
          accessibilityLabel="Start a new message"
          // A 44-point touch area round the 23-point icon, with nothing moving (the website's from padding).
          hitSlop={11}
          style={({ pressed }) => [NEW_MESSAGE_AREA, pressed && { opacity: PRESS_DIM }]}
        >
          <Ionicons name="create-outline" size={23} color={colors.text} />
        </Pressable>
      }
    >
      <SearchField value={search} onChangeText={(t) => { setOpenRow(null); setSearch(t); }} placeholder="Search" accessibilityLabel="Search messages" style={styles.searchWrap} />
      {upToday.length && !search.trim() ? (
        // Instagram has notes here; CourtSide has who is up to hit today. A tap opens the chat with them.
        <View style={styles.upToday}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.upTodayTitle}>Up to hit today</Text>
          <ScrollView horizontal {...pageSwipeStrip} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.upTodayRow} style={styles.upTodayScroll}>
            {upToday.map((u) => (
              <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={`${u.name} is up to hit today. Message them`} onPress={() => openWith(u)} style={({ pressed }) => [styles.face, pressed && { opacity: PRESS_DIM }]}>
                <View style={styles.faceRing}>
                  <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={54} />
                </View>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.faceName} numberOfLines={1}>{u.name.split(' ')[0]}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View style={styles.sections}>
        {sections.map((seg) => (
          <Chip key={seg.value} label={seg.label} selected={section === seg.value} quiet={quiet} tint={colors.text} ink={colors.brandInk} onPress={() => { setOpenRow(null); setSection(seg.value); }} />
        ))}
      </View>
      {section === 'past' && threads.length ? <Text style={styles.pastNote}>Hit chats move here a day after the hit. A new message brings one back.</Text> : null}

      {threads.length === 0 ? (
        <EmptyState icon="chatbubble-ellipses-outline" title={emptyCopy.title} body={emptyCopy.body} action={{ label: 'New message', onPress: () => router.push('/messages/new') }} />
      ) : (
        // The rows there when the page opens are simply there; only later changes move.
        <LayoutAnimationConfig skipEntering>
        <View style={styles.list}>
          {shownThreads.map((t, index) => {
            const { conversation, muted, unread, name } = t;
            // Their message arriving ends it at once.
            const typer = typingIn[conversation.id];
            const typing = typer && !blockedIds.includes(typer.userId) && !(t.last && t.last.senderId === typer.userId && Date.parse(t.last.createdAt) >= typer.at - 1000)
              ? (t.group ? `${usersById.get(typer.userId)?.name.split(' ')[0] ?? 'Someone'} is typing…` : 'typing…') : undefined;
            // Mute only where the database has it (the hold menu's rule too).
            const canMute = hasGroupControls(conversation);
            const toggleMute = () => { if (muted) actions.muteChat(conversation.id, null); else setHeld({ conversation, name, step: 'mute' }); };
            const actionsUnder = (
              <>
                {canMute ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={muted ? `Unmute ${name}` : `Mute ${name}`}
                    onPress={() => { setOpenRow(null); toggleMute(); }}
                    style={({ pressed }) => [styles.action, styles.actionQuiet, pressed && { opacity: PRESS_DIM }]}
                  >
                    <Ionicons name={muted ? 'notifications-outline' : 'notifications-off-outline'} size={21} color={colors.text} />
                    <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.actionText}>{muted ? 'Unmute' : 'Mute'}</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete chat with ${name}`}
                  onPress={() => { setOpenRow(null); askDelete(conversation); }}
                  style={({ pressed }) => [styles.action, styles.actionDanger, pressed && { opacity: PRESS_DIM }]}
                >
                  {/* Dark on the two dark courts, where white on their lighter red fell short. */}
                  <Ionicons name="trash-outline" size={21} color={colors.onDanger} />
                  <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.actionText, { color: colors.onDanger }]}>Delete</Text>
                </Pressable>
              </>
            );
            // What the swipes and the hold menu offer, for a screen reader (which cannot swipe a row).
            const rowActions: RowAction[] = [
              // Pin only while there is room for another (up to MAX_PINNED_CHATS).
              ...(conversation.pinnedAt
                ? [{ name: 'unpin', label: 'Unpin', run: () => actions.pinChat(conversation.id, false) }]
                : pinnedCount < MAX_PINNED_CHATS ? [{ name: 'pin', label: 'Pin to the top', run: () => actions.pinChat(conversation.id, true) }] : []),
              unread
                ? { name: 'read', label: 'Mark as read', run: () => actions.markChatUnread(conversation.id, false) }
                : { name: 'unread', label: 'Mark as unread', run: () => actions.markChatUnread(conversation.id, true) },
              ...(canMute ? [{ name: 'mute', label: muted ? 'Unmute' : 'Mute messages', run: toggleMute }] : []),
              { name: 'delete', label: 'Delete chat', run: () => askDelete(conversation) },
              ...(t.group ? [{
                name: 'leave', label: 'Leave group',
                run: () => confirm({ title: 'Leave this group?', message: leaveGroupMessage(conversation, hitRequests, currentUserId), confirmLabel: 'Leave', destructive: true, onConfirm: () => actions.leaveGroup(conversation.id) }),
              }] : []),
            ];
            return (
              <Animated.View key={conversation.id} layout={ROW_GLIDE} entering={bulk && index >= FIRST_ROWS ? undefined : switched ? ROW_IN_SWITCH : ROW_IN} exiting={ROW_OUT}>
              <SwipeRow
                actions={actionsUnder}
                actionCount={canMute ? 2 : 1}
                open={openRow === conversation.id}
                // Any swipe closes whichever row was open before.
                onOpen={(o) => setOpenRow(o ? conversation.id : null)}
              >
                <InboxRow
                  thread={t}
                  first={index === 0}
                  quiet={quiet}
                  styles={styles}
                  line={(said) => preview(t.group, t.last, said)}
                  typing={typing}
                  onOpen={() => { if (openRow) { setOpenRow(null); return; } router.push(`/messages/${conversation.id}`); }}
                  onHold={() => { haptics.tap(); setOpenRow(null); setHeld({ conversation, name, step: 'menu' }); }}
                  rowActions={rowActions}
                />
              </SwipeRow>
              </Animated.View>
            );
          })}
        </View>
        </LayoutAnimationConfig>
      )}
      <ChatSheet
        visible={!!held}
        title={held?.step === 'mute' ? 'Mute messages' : held?.name}
        options={sheetOptions}
        onClose={() => setHeld(null)}
      />
    </Screen>
    </PageSwipeBack>
  );
}

/**
 * One chat in the inbox: its picture, its name (bold while there is
 * something new), when it last moved, and its last message (in full ink
 * while new). A link reads as its title once it is known.
 */
/** Something a row offers a screen reader: what the swipes and the hold menu do. */
interface RowAction { name: string; label: string; run: () => void }

function InboxRow({ thread, first, quiet, styles, line, typing, onOpen, onHold, rowActions }: {
  thread: Thread; first: boolean; quiet: boolean; styles: any; line: (said: string) => string; typing?: string; onOpen: () => void; onHold: () => void; rowActions: RowAction[];
}) {
  const { conversation, other, last, at, group, muted, unread, name, people } = thread;
  const link = last?.kind === 'text' ? isOnlyLink(last.body) : null;
  // Read so the line changes from "Sent a link" to the page's title as soon as it is known.
  useLinkPreview(link && !profileInLink(link.url) ? link.url : null);
  const said = messageSummary(last, thread.sharedPost);
  const pinned = !!conversation.pinnedAt;
  // A muted chat's news is still news, but quiet: no bold, no brand colour.
  const loud = unread && !muted;
  // The flame after the name: a one-to-one chat's other player only, never a group (3 days or more).
  const currentUserId = useMyId();
  const streak = group ? 0 : shownStreak(other, currentUserId);
  const notSent = !!last?.failed && !last.sending && last.senderId === currentUserId;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${group ? `Open ${name}` : `Open conversation with ${name}`}${streakWords(streak)}${pinned ? ', pinned' : ''}${muted ? ', muted' : ''}${unread ? ', new messages' : ''}`}
      accessibilityHint="Swipe or hold for pin, mute and more"
      accessibilityActions={rowActions.map(({ name, label }) => ({ name, label }))}
      onAccessibilityAction={(e) => rowActions.find((a) => a.name === e.nativeEvent.actionName)?.run()}
      onPress={onOpen}
      onLongPress={onHold}
      delayLongPress={400}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {/* A one-to-one chat's picture opens the person's profile; the rest of the row still opens the chat (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
      {group ? <GroupAvatar people={people} size={52} photoUrl={conversation.photoUrl} name={name} /> : <FaceLink userId={other?.id} name={other?.name}><Avatar name={other?.name ?? '?'} seed={other?.avatarSeed ?? conversation.id} uri={other?.avatarUrl} size={52} /></FaceLink>}
      {quiet ? (
        // Unread stands out, the rest goes quiet (UNREAD_LOOK): Instagram's inbox. A bold name and last message and one
        // green dot while there is something new; else a regular name and grey words. The time is grey, after the words.
        <View style={[styles.rowBody, styles.quietBody, !first && styles.rowLine]}>
          <View style={styles.quietWords}>
            <View style={styles.nameLine}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.quietName, loud && styles.unreadName]} numberOfLines={1}>{name}</Text>
              <StreakFlame days={streak} />
            </View>
            <View style={styles.quietLine}>
              <Text numberOfLines={1} style={[styles.quietPreview, loud && styles.quietUnreadPreview, typing && styles.typingPreview]} accessibilityLiveRegion="polite">
                {typing ?? (notSent
                  ? <><Text style={styles.notSent}>Not sent</Text>{last?.kind === 'text' && last.body.trim() && said === last.body ? `: ${said}` : ''}</>
                  : line(said))}
              </Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietTime} numberOfLines={1}>{`\u00A0· ${relativeTime(at)}`}</Text>
            </View>
          </View>
          {pinned || muted || unread ? (
            <View style={styles.quietSide}>
              {pinned ? <Ionicons name="pin" size={12} color={colors.textFaint} accessibilityLabel="Pinned" /> : null}
              {muted ? <Ionicons name="notifications-off-outline" size={13} color={colors.textFaint} accessibilityLabel="Muted" /> : null}
              {unread ? <View style={[styles.dot, muted && styles.dotMuted]} /> : null}
            </View>
          ) : null}
        </View>
      ) : (
        <View style={[styles.rowBody, !first && styles.rowLine]}>
          <View style={styles.rowTop}>
            <View style={styles.nameLine}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, loud && styles.unreadName]} numberOfLines={1}>{name}</Text>
              <StreakFlame days={streak} />
            </View>
            <View style={styles.when}>
              {pinned ? <Ionicons name="pin" size={12} color={colors.textFaint} accessibilityLabel="Pinned" /> : null}
              <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.time, loud && styles.unreadTime]}>{relativeTime(at)}</Text>
              {muted ? <Ionicons name="notifications-off-outline" size={13} color={colors.textFaint} accessibilityLabel="Muted" /> : null}
            </View>
          </View>
          <View style={styles.rowBottom}>
            <Text numberOfLines={1} style={[styles.preview, loud && styles.unreadPreview, typing && styles.typingPreview]} accessibilityLiveRegion="polite">
              {typing ?? (notSent
                // Yours that never went out says so here too, not only inside the chat (its words when it is words; else just that).
                ? <><Text style={styles.notSent}>Not sent</Text>{last?.kind === 'text' && last.body.trim() && said === last.body ? `: ${said}` : ''}</>
                : line(said))}
            </Text>
            {unread ? <View style={[styles.dot, muted && styles.dotMuted]} /> : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styleDefinitions = StyleSheet.create({
  // The search box is the app's own (SearchField): sized by its padding, so "Search" sits in the middle on an iPhone too.
  searchWrap: { marginBottom: spacing.md },
  // Who is up to hit today: a row of faces in the live green ring.
  upToday: { marginBottom: spacing.sm },
  // Dec 22 polish: the strip's label in the same voice as every other list label in Messages (New message's
  // "Groups" / "Suggested", a group's "4 members"): small strong, muted. It was the 11-point faint caption,
  // the stamp style, which read as a different kind of thing and sat at the edge of legible.
  upTodayTitle: { ...typography.smallStrong, color: colors.textMuted, marginBottom: spacing.sm },
  upTodayScroll: { marginHorizontal: -spacing.lg },
  upTodayRow: { paddingHorizontal: spacing.lg, gap: spacing.md },
  face: { width: 64, alignItems: 'center', gap: 5 },
  faceRing: { padding: 2, borderRadius: 32, borderWidth: 2, borderColor: colors.open },
  faceName: { ...typography.small, fontSize: 12, lineHeight: 15, color: colors.text, maxWidth: 64 },
  pastNote: { ...typography.small, color: colors.textMuted, paddingBottom: spacing.sm },
  // Four chips with Past hits: on a narrow phone or with large text the last goes to a second line.
  sections: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingBottom: spacing.sm },
  list: { marginHorizontal: -spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg, backgroundColor: colors.bg },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  // The hairline runs from the words, not the picture — the way a phone's own inbox draws it.
  rowBody: { flex: 1, gap: 3, minWidth: 0, paddingVertical: 13, paddingRight: spacing.lg },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  rowBottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // The name and its streak's flame, the name giving way first.
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, minWidth: 0 },
  // Each line held to today's plain height (a 16-point line is 19 on an iPhone, 18 on the website; a 14-point one 17),
  // so a name or preview with an emoji (a taller font) never makes its row taller (Dec 15 sweep).
  name: { ...typography.body, ...font('500'), fontSize: 16, lineHeight: Platform.select({ web: 18, default: 19 }), color: colors.text, flexShrink: 1 },
  unreadName: { ...font('700') },
  when: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
  time: { ...typography.small, color: colors.textFaint, flexShrink: 0 },
  unreadTime: { color: colors.brand, ...font('600') },
  preview: { ...typography.small, fontSize: 14, lineHeight: 17, color: colors.textMuted, flex: 1 },
  typingPreview: { color: colors.brand, fontStyle: 'italic' },
  notSent: { color: colors.danger },
  unreadPreview: { color: colors.text, ...font('500') },
  dot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.brand },
  dotMuted: { backgroundColor: colors.textFaint },
  // UNREAD_LOOK: the words in one column, the pin, bell-off and dot at the right, the time after the last message.
  quietBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  quietWords: { flex: 1, minWidth: 0, gap: 3 },
  quietName: { ...font('400') },
  quietLine: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  // As long as its words, giving way to the time (not stretched to the row, or the time would sit at the far end).
  quietPreview: { ...typography.small, fontSize: 14, lineHeight: 17, color: colors.textMuted, flexShrink: 1, minWidth: 0 },
  quietUnreadPreview: { color: colors.text, ...font('600') },
  quietTime: { ...typography.small, fontSize: 14, lineHeight: 17, color: colors.textMuted, flexShrink: 0 },
  quietSide: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
  // Under a row slid to the left: Mute, then Delete.
  action: { width: 78, alignItems: 'center', justifyContent: 'center', gap: 3 },
  actionQuiet: { backgroundColor: colors.surfaceAlt },
  actionDanger: { backgroundColor: colors.danger },
  actionText: { ...typography.smallStrong, fontSize: 12, color: colors.text },
});
