import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { memo, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type TextInput } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition, runOnJS, useAnimatedReaction, useSharedValue } from 'react-native-reanimated';
import * as haptics from '@/lib/haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/goBack';
import Ionicons from '@expo/vector-icons/Ionicons';

import { GroupAvatar, chatPhoto, MAX_PINNED_CHATS, eventText, findDirectChat, groupName, hasGroupControls, isGroupChat, isMuted, leaveGroupMessage, messageSummary, othersIn } from '@/features/messages/groups';
import { ChatSheet, type SheetOption } from '@/features/messages/ChatSheet';
import { SwipeRow } from '@/features/messages/SwipeRow';
import { PageSwipeBack } from '@/components/PageSwipeBack';
import { chatHit, hitChatName, type ChatHit } from '@/features/messages/hitChat';
import { MUTE_CHOICES, muteUntil } from '@/features/messages/mute';
import { useLinkPreview } from '@/features/messages/linkPreview';
import { useToday } from '@/components/tennis/month/useDays';
import { isPastHitChat } from '@/features/hits/pastHits';
import { DayTile } from '@/features/hits/DayTile';
import { hitEnd } from '@/features/hits/followUp';
import { hitWhenHere } from '@/features/hits/courtClock';
import { nextGroupHit, nextHitIn } from '@/features/hits/nextHit';
import { spotsWords } from '@/features/hits/audience';
import { canSeeHitAt } from '@/features/hits/visible';
import { useGroupCovers } from '@/features/groups/useGroupCovers';
import { GroupCards, type GroupCardItem } from '@/features/messages/GroupCards';
import { usePracticeGroup } from '@/features/practiceGroup/usePracticeGroup';
import { isOpenToHit } from '@/features/players/openToHit';
import { friendUp } from '@/features/players/friendUp';
import { notKnownAdult } from '@/features/players/age';
import { Avatar, EmptyState, Screen } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { FoldChevron } from '@/components/ui/FoldChevron';
import { FaceLink } from '@/components/FaceLink';
import { confirm, confirmAfterMenu } from '@/lib/confirm';
import { relativeTime } from '@/lib/format';
import { isOnlyLink } from '@/lib/links';
import { profileInLink } from '@/features/messages/profileLink';
import { AppStateLater, useApp, useMyId, useReach } from '@/store/AppContext';
import { sameList } from '@/store/same';
import { useIsFocused } from '@/lib/useIsFocused';
import { StillComing } from '@/components/StillComing';
import { StreakFlame } from '@/components/StreakFlame';
import { SearchField } from '@/components/SearchField';
import { shownStreak, streakWords } from '@/features/practice/streakFlame';
import type { Conversation, HitRequest, Message, Post, User } from '@/data/types';
import { colors, spacing, typography, font } from '@/theme';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { webHitArea } from '@/lib/webHitArea';
import { learned } from '@/features/tips/tips';
import { useArrived } from '@/lib/useArrived';
import { useGoes } from '@/lib/useGoes';
import { TextScale } from '@/theme/textScale';
import { useUnreadLook } from '@/features/inspo/unread';
import { holds, sought } from '@/features/search/words';

/** Opened from the Coaching tab: only those chats, until Show all. */
type Only = 'coaches' | 'clients' | null;
/** Chats drawn with the page, a screenful and a half; the rest once it has slid in (see useArrived). */
const FIRST_ROWS = 14;
/** The ones in the page's first go on the website (useGoes): under the groups' cards, the first chat. A phone, which slides the whole page in, opens with the screen full. */
const ROWS_AT_ONCE = 1;
/** A chat's row, and what is above the first of them (the header, your groups' cards and People). */
const ROW_H = 72;
const ABOVE_ROWS = 330;
/*
 * How the chats move (Oct 22 sweep: "deleting, pinning, a new message moving a
 * chat to the top ... all snap the list"): a
 * chat that changes place glides there, one that leaves fades out, one that
 * comes in fades up. Only transforms and the row's own fill move; no glass.
 */
const ROW_GLIDE = LinearTransition.duration(260).easing(Easing.bezier(0.25, 0.8, 0.25, 1));
const ROW_IN = FadeIn.duration(200);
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
  /** The hit this is the chat of (the latest, if it had several): its day stands in for a picture, its time and place for a name. */
  hit?: ChatHit;
  /** The last message's shared post, when it is one and loaded here: the line names it for what it is ("Sent a session"). */
  sharedPost?: Post;
}
const sameThread = (a: Thread, b: Thread) => sameList(a.people, b.people) && (Object.keys(b) as (keyof Thread)[]).every((k) => k === 'people' || a[k] === b[k]);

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
 * Messages, groups first (Dec 28, owner picked it from three pictures: "make it a huge community thing").
 *
 * On top, your groups as picture cards: each opens its chat (or the group's page, until you have joined its chat), and says
 * the one thing worth knowing now: its next hit, what was just said, its streak. Other group chats are cards there too.
 *
 * Under them, People: one-to-one chats and the chats of hits you are in, pinned ones first, then newest first, unread in
 * bold. A hit's chat wears its day in place of a picture. Someone up to hit today has the green ring, and anyone you can
 * message who is up but has no chat with you yet follows the list. A hit's chat folds into Past hits a day after the hit;
 * a new message brings it back. Search (the glass in the header) looks through every chat, past ones and groups too.
 *
 * Each row slides to the left for Mute and Delete, as iMessage's, WhatsApp's
 * and Telegram's do. A drag to the right, from anywhere on the page, pulls
 * the whole inbox with the finger and goes back (PageSwipeBack, Oct 22; the
 * system's own swipe on iOS 26, the app's on older iPhones, Oct 23).
 * Holding a row or a card offers Mark as read / unread, Mute, Delete and Pin (up to
 * three chats) and, for a group chat, Leave. A muted chat keeps its place but goes quiet:
 * a small bell-off after the time, and a grey dot instead of a green one.
 */
function InboxBody() {
  const styles = useThemedStyles(styleDefinitions);
  const { conversations, messages, users, posts, currentUserId, blockedIds, followingIds, hitRequests, actions, lastSeen, feedGroups, feedGroupsOn, mutedIds, seeing, currentUser, followEdges, restComing } = useApp();
  useReach();
  const practice = usePracticeGroup();
  const groupsRead = useRef(false);
  useEffect(() => { if (currentUserId && feedGroupsOn === null) { groupsRead.current = true; void actions.loadFeedGroups(); } }, [currentUserId, feedGroupsOn, actions]);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const searchBox = useRef<TextInput>(null);
  const [pastOpen, setPastOpen] = useState(false);
  // Unread chats stand out, the rest goes quiet (UNREAD_LOOK; off = exactly today).
  const quiet = useUnreadLook();
  // Found the chats on your own: the "Your chats live here" tip on Profile is never needed.
  useEffect(() => { learned('messages'); }, []);
  // Opened from the Coaching tab's chats button: straight onto Coaches (or Clients, for a coach).
  const { section: askedSection } = useLocalSearchParams<{ section?: string }>();
  const [only, setOnly] = useState<Only>(askedSection === 'coaches' || askedSection === 'clients' ? askedSection : null);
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
  // Asked again once you are signed in: a reload is up before that.
  const [typingIn, setTypingIn] = useState<Record<string, { userId: string; at: number }>>({});
  useEffect(() => actions.watchInboxTyping((conversationId, userId, stopped) => {
    const at = Date.now();
    startTransition(() => setTypingIn((t) => {
      if (!stopped) return { ...t, [conversationId]: { userId, at } };
      if (t[conversationId]?.userId !== userId) return t;
      const next = { ...t }; delete next[conversationId]; return next;
    }));
  }), [actions, currentUserId]);
  useEffect(() => {
    if (!Object.keys(typingIn).length) return;
    const timer = setInterval(() => startTransition(() => setTypingIn((cur) => {
      const now = Date.now();
      const next = Object.fromEntries(Object.entries(cur).filter(([, v]) => now - v.at < 7000));
      return Object.keys(next).length === Object.keys(cur).length ? cur : next;
    })), 1000);
    return () => clearInterval(timer);
  }, [typingIn]);
  // Every message by its id, once: each row's last message is looked up here, not searched for.
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const postsById = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);
  // A hit's chat goes by its day ("Today 9:40pm at …"), and leaves for Past hits by itself: both looked at again as the day turns.
  const today = useToday();
  // Each chat's row is the very same one while nothing in it changed: a message in one chat is news for one row, not for all.
  const had = useRef(new Map<string, Thread>());
  const all = useMemo<Thread[]>(() => { const rows = conversations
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
      const hit = chatHit(conversation, hitRequests);
      const row: Thread = {
        conversation, other, last, at, group, muted: isMuted(conversation),
        unread: conversation.unreadCount > 0 || !!conversation.markedUnread,
        hit,
        name: hit ? hitChatName(conversation, hit, users, currentUserId) : group ? groupName(conversation, users, currentUserId) : other?.name ?? '',
        people: othersIn(conversation, users, currentUserId),
        past: isPastHitChat(conversation, hitRequests, at),
        sharedPost: last?.kind === 'post' && last.sharedId ? postsById.get(last.sharedId) : undefined,
      };
      const was = had.current.get(conversation.id);
      return was && sameThread(was, row) ? was : row;
    })
    // A group stays even when everyone else has gone (or is not loaded yet);
    // a one-to-one needs the other person, and goes when they are blocked.
    // One with nothing in it yet is not listed (Instagram's way): a chat opened
    // and left without a word is only a chat once someone writes in it.
    .filter((t) => t.group || (Boolean(t.other) && !blockedIds.includes(t.other!.id) && t.conversation.messageIds.length > 0));
  had.current = new Map(rows.map((t) => [t.conversation.id, t]));
  return rows;
  }, [conversations, byId, usersById, users, currentUserId, blockedIds, postsById, hitRequests, today]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pinned chats first, in the order they were pinned (iMessage's); then newest first.
  const inOrder = (list: Thread[]) => [...list].sort((a, b) => {
    const pa = a.conversation.pinnedAt, pb = b.conversation.pinnedAt;
    if (pa || pb) return !pa ? 1 : !pb ? -1 : Date.parse(pa) - Date.parse(pb);
    return Date.parse(b.at) - Date.parse(a.at);
  });
  const words = sought(search);
  // The chats in the list: searched, every one that matches; else people and hits (groups are the cards above).
  const threads = useMemo(() => inOrder(all.filter((t) => (words
    ? holds(`${t.name} ${t.group ? `${t.conversation.title ?? ''} ${t.people.map((p) => p.name).join(' ')}` : t.other?.handle}`, words)
    : only ? !t.group && Boolean(t.other?.isCoach) === (only === 'coaches')
    : !t.past && (!t.group || !!t.hit)))), [all, words, only]);
  const past = useMemo(() => inOrder(all.filter((t) => t.past)), [all]);

  // The first screenful of chats with the page, every chat once it has slid in (see useArrived): each
  // chat is a row that slides, and drawing them all first held the tap up (Oct 10, owner: "the buttons
  // like the settings. msg notifications, etc respond too slow"). A search always looks through them all.
  const arrived = useArrived();
  // Of those, the first few with the page and the ones that fill the screen just after (useGoes): what is under a row
  // (Mute, Delete) comes with the last of them, since nobody can swipe a page still coming in.
  const goes = useGoes(2);
  const under = goes > 1;
  const { height: windowHeight } = useWindowDimensions();
  const rowsThatFit = Math.min(FIRST_ROWS, Math.max(ROWS_AT_ONCE, Math.ceil((windowHeight - ABOVE_ROWS) / ROW_H) + 1));
  const shownThreads = arrived || words ? threads : threads.slice(0, goes > 1 ? FIRST_ROWS : goes || Platform.OS !== 'web' ? rowsThatFit : ROWS_AT_ONCE);
  // What follows the chats (Past hits, who else is up) waits until they fill the screen: sooner, it stood under the
  // first chat, where the others then pushed it down, away from a finger on its way to it.
  const rowsIn = under || shownThreads.length >= threads.length;
  // Until the whole list has been drawn once, a row that comes in was already there on opening, so it simply shows (no
  // burst of fades, mostly off screen).
  const arrivedOnce = useRef(false);
  const settled = arrivedOnce.current;
  useEffect(() => { if (arrived) arrivedOnce.current = true; }, [arrived]);
  // Your groups are read again each time Messages is opened, once it has slid in: a new name, photo or member showed on the
  // cards only after a page about groups had been opened (sweep Dec 29).
  useEffect(() => { if (arrived && currentUserId && !groupsRead.current) { groupsRead.current = true; void actions.loadFeedGroups(); } }, [arrived, currentUserId, actions]);

  // Up to hit today: by their own word, or by the map's ring (the same "open" a player wears there), or a friend who tapped
  // Up to hit (friendUp). The green ring on a chat's face; and those you can message but have no chat with yet, after the list.
  const now = Date.now();
  // Its "5m" moves on whenever the page is drawn again, a minute later or more.
  const minute = Math.floor(now / 60_000);
  const isUp = (u: User | undefined) => !!u && !blockedIds.includes(u.id)
    && (isOpenToHit(u) || (!!lastSeen[u.id]?.openUntil && Date.parse(lastSeen[u.id].openUntil!) > now) || friendUp(lastSeen[u.id], followingIds, now));
  const talking = new Set(all.filter((t) => !t.group && t.other).map((t) => t.other!.id));
  // Under 18, or with no birthday given, it is friends who follow each other, the same as Community's list (useUpToday's friendsOnly).
  const friendsOnly = !!currentUser && notKnownAdult(currentUser);
  const friends = (id: string) => followingIds.includes(id) && followEdges.some((e) => e.followerId === id && e.followingId === currentUserId);
  const alsoUp = currentUserId ? users.filter((u) => u.id !== currentUserId && !talking.has(u.id) && isUp(u) && (!friendsOnly || friends(u.id)) && actions.canMessage(u.id)).slice(0, 4) : [];
  // Someone in the list already is up to hit (its ring, and the key saying what the ring is): the ones under it are "also".
  const upAbove = threads.some((t) => !t.group && isUp(t.other));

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

  // Your groups' cards: the ones with a feed (and their chat, once you have joined it), then any other group chat.
  const cardLine = (t: Thread | undefined, hit: HitRequest | undefined, else_: string): { line: string; typing: boolean } => {
    const typer = t ? typingIn[t.conversation.id] : undefined;
    if (typer && !blockedIds.includes(typer.userId)) return { line: `${usersById.get(typer.userId)?.name.split(' ')[0] ?? 'Someone'} is typing…`, typing: true };
    if (hit) return { line: `${hitWhenHere(hit)}\n${spotsWords(hit, currentUserId)}`, typing: false };
    if (t?.last && (t.unread || !else_)) return { line: preview(true, t.last, messageSummary(t.last, t.sharedPost)), typing: false };
    return { line: else_, typing: false };
  };
  const cardOf = (key: string, name: string, t: Thread | undefined): Omit<GroupCardItem, 'line' | 'people' | 'onOpen'> => ({
    key, name, muted: !!t?.muted, pinned: !!t?.conversation.pinnedAt,
    unread: t?.unread ? t.conversation.unreadCount || -1 : 0,
    onHold: t ? () => { haptics.tap(); setOpenRow(null); setHeld({ conversation: t.conversation, name, step: 'menu' }); } : undefined,
  });
  const sees = (h: HitRequest) => !blockedIds.includes(h.authorId) && !mutedIds.includes(h.authorId) && canSeeHitAt(h, { usersById, followingIds, currentUserId, seeing });
  const threadHit = (t: Thread | undefined) => (t ? nextHitIn(t.conversation, t.conversation.messageIds.flatMap((id) => byId.get(id) ?? []), hitRequests) : undefined);
  const covers = useGroupCovers();
  const linked = new Map(all.filter((t) => t.conversation.feedGroupId).map((t) => [t.conversation.feedGroupId!, t]));
  const cards = [
    ...feedGroups.map((g) => {
      const t = linked.get(g.id);
      const people = g.members.flatMap((m) => (m.id !== currentUserId && usersById.get(m.id)) || []);
      const weeks = practice && practice !== 'off' && practice.groupId === g.id ? practice.streak : 0;
      return {
        ...cardOf(g.id, g.name, t), look: g.look, photo: covers.get(g.id)?.uri, crop: covers.get(g.id)?.crop, people,
        ...cardLine(t, nextGroupHit(g, threadHit(t), hitRequests, sees, currentUserId), weeks > 1 ? `${weeks} weeks in a row` : t?.last ? '' : `${g.members.length} ${g.members.length === 1 ? 'member' : 'members'}`),
        onOpen: () => router.push(t ? `/messages/${t.conversation.id}` : `/g/${g.id}`),
        at: t?.at ?? '', pinnedAt: t?.conversation.pinnedAt,
      };
    }),
    // One whose group you have left a moment ago, or that has not loaded yet, is still a group chat.
    ...all.filter((t) => t.group && !t.hit && !t.past && !feedGroups.some((g) => g.id === t.conversation.feedGroupId)).map((t) => ({
      ...cardOf(t.conversation.id, t.name, t), photo: t.conversation.photoUrl, people: t.people, ...cardLine(t, threadHit(t), ''),
      onOpen: () => router.push(`/messages/${t.conversation.id}`), at: t.at, pinnedAt: t.conversation.pinnedAt,
    })),
  ].sort((a, b) => (a.pinnedAt || b.pinnedAt ? (!a.pinnedAt ? 1 : !b.pinnedAt ? -1 : a.pinnedAt.localeCompare(b.pinnedAt)) : Number(b.unread !== 0) - Number(a.unread !== 0) || Date.parse(b.at || '0') - Date.parse(a.at || '0')));
  const openWith = (u: User) => {
    const chat = currentUserId ? findDirectChat(conversations, currentUserId, u.id) : undefined;
    router.push(`/messages/${chat ? chat.id : actions.openConversationWith(u.id)}`);
  };

  const emptyCopy = words ? { title: 'No chats found', body: 'Try their name or username.' }
    : only === 'coaches' ? { title: 'No coach conversations', body: 'Message a coach from their page and it will show up here.' }
    : only === 'clients' ? { title: 'No clients yet', body: 'Players who message you about coaching land here.' }
    // Your only chats here are past hits: they moved, they are not gone.
    : past.length ? { title: 'Nothing new here', body: 'Your older hit chats are under Past hits.' }
    : { title: 'No messages yet', body: 'Find a player in Community and start a conversation.' };

  // Only the pinned chats the inbox shows count (a chat with someone you blocked is not one of them).
  const pinnedCount = all.filter((t) => t.conversation.pinnedAt).length;
  const askDelete = (conversation: Conversation, after = false) => (after ? confirmAfterMenu : confirm)({
    title: 'Delete this chat?',
    message: 'It leaves your inbox, and what was said so far is cleared for you. Nobody else’s copy changes, and a new message brings the chat back.',
    confirmLabel: 'Delete',
    destructive: true,
    onConfirm: () => actions.hideChat(conversation.id),
  });

  const leaveWords = (c: Conversation) => (c.feedGroupId ? 'You stay in the group, and can join its chat again from the group’s page.' : leaveGroupMessage(c, hitRequests, currentUserId));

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
          key: 'leave', label: 'Leave chat', icon: 'exit-outline' as const, danger: true,
          onPress: () => {
            const conversationId = held.conversation.id;
            const message = leaveWords(held.conversation);
            confirmAfterMenu({ title: 'Leave this chat?', message, confirmLabel: 'Leave', destructive: true, onConfirm: () => actions.leaveGroup(conversationId) });
          },
        }]
        : []),
    ];

  // Past hits, folded into one row at the end of the list; open, they follow it.
  const showPast = !words && !only && past.length > 0;
  const pastRow = (
    <Pressable key="past" accessibilityRole="button" accessibilityState={{ expanded: pastOpen }} accessibilityLabel={`Past hits, ${past.length} older hit ${past.length === 1 ? 'chat' : 'chats'}`} onPress={() => { setOpenRow(null); setPastOpen((o) => !o); }} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={styles.pastIcon}><Ionicons name="time-outline" size={22} color={colors.textMuted} /></View>
      <View style={[styles.rowBody, styles.quietBody, shownThreads.length > 0 && styles.rowLine]}>
        <View style={styles.quietWords}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.quietName]}>Past hits</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietPreview}>{past.length} older hit {past.length === 1 ? 'chat' : 'chats'}</Text>
        </View>
        <FoldChevron open={pastOpen} size={18} color={colors.textFaint} />
      </View>
    </Pressable>
  );

  // What a row asks of the page, made once and read as it is asked: a row is drawn again only when something of its own
  // changes. Every row was drawn again for one held, one swiped open, or the rest of the list coming in.
  const live = useRef<RowCalls | null>(null);
  const [call] = useState<RowCalls>(() => ({
    line: (...a) => live.current!.line(...a), open: (...a) => live.current!.open(...a), hold: (...a) => live.current!.hold(...a),
    slide: (...a) => live.current!.slide(...a), mute: (...a) => live.current!.mute(...a), pin: (...a) => live.current!.pin(...a),
    markUnread: (...a) => live.current!.markUnread(...a), remove: (...a) => live.current!.remove(...a), leave: (...a) => live.current!.leave(...a),
    shut: () => live.current!.shut(),
  }));
  live.current = {
    line: (t, said) => preview(t.group, t.last, said),
    open: (t) => { if (openRow) { setOpenRow(null); return; } router.push(`/messages/${t.conversation.id}`); },
    hold: (t) => { haptics.tap(); setOpenRow(null); setHeld({ conversation: t.conversation, name: t.name, step: 'menu' }); },
    slide: (t, o) => setOpenRow(o ? t.conversation.id : null),
    mute: (t) => { if (t.muted) actions.muteChat(t.conversation.id, null); else setHeld({ conversation: t.conversation, name: t.name, step: 'mute' }); },
    pin: (t, on) => actions.pinChat(t.conversation.id, on),
    markUnread: (t, on) => actions.markChatUnread(t.conversation.id, on),
    remove: (t) => askDelete(t.conversation),
    leave: (t) => confirm({ title: 'Leave this chat?', message: leaveWords(t.conversation), confirmLabel: 'Leave', destructive: true, onConfirm: () => actions.leaveGroup(t.conversation.id) }),
    shut: () => setOpenRow(null),
  };

  // One chat's row, in the list or under Past hits.
  const chatRow = (t: Thread, index: number) => {
    const { conversation } = t;
    // Their message arriving ends it at once.
    const typer = typingIn[conversation.id];
    const typing = typer && !blockedIds.includes(typer.userId) && !(t.last && t.last.senderId === typer.userId && Date.parse(t.last.createdAt) >= typer.at - 1000)
      ? (t.group ? `${usersById.get(typer.userId)?.name.split(' ')[0] ?? 'Someone'} is typing…` : 'typing…') : undefined;
    return (
      <Animated.View key={conversation.id} layout={ROW_GLIDE} entering={settled ? ROW_IN : undefined} exiting={ROW_OUT}>
        <ChatRow
          thread={t}
          photo={chatPhoto(conversation, feedGroups)}
          up={!t.group && isUp(t.other)}
          first={index === 0}
          quiet={quiet}
          styles={styles}
          typing={typing}
          slid={openRow === conversation.id}
          under={under}
          canPin={pinnedCount < MAX_PINNED_CHATS}
          minute={minute}
          hushed={!!t.last && blockedIds.includes(t.last.senderId)}
          call={call}
        />
      </Animated.View>
    );
  };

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
        <View style={styles.headRight}>
          <Pressable
            onPress={() => { setOpenRow(null); if (searching) { setSearching(false); setSearch(''); } else { setSearching(true); setTimeout(() => searchBox.current?.focus(), 60); } }}
            accessibilityRole="button"
            accessibilityLabel={searching ? 'Close search' : 'Search messages'}
            accessibilityState={{ expanded: searching }}
            hitSlop={11}
            style={({ pressed }) => [NEW_MESSAGE_AREA, pressed && { opacity: PRESS_DIM }]}
          >
            <Ionicons name={searching ? 'close' : 'search'} size={22} color={colors.text} />
          </Pressable>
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
        </View>
      }
    >
      <Fold open={searching}><SearchField ref={searchBox} value={search} onChangeText={(t) => { setOpenRow(null); setSearch(t); }} placeholder="Search" accessibilityLabel="Search your chats" style={styles.searchWrap} /></Fold>
      {only && !words ? (
        <View style={styles.head}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.headTitle}>{only === 'coaches' ? 'Coaches' : 'Clients'}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setOpenRow(null); setOnly(null); }} hitSlop={10} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headLink}>All messages</Text>
          </Pressable>
        </View>
      ) : null}
      {!words && !only ? (
        <>
          <View style={styles.head}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.headTitle}>Your groups</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push('/find-groups')} hitSlop={10} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.headLink}>Find a group</Text>
            </Pressable>
          </View>
          {cards.length ? <GroupCards items={cards} /> : feedGroupsOn !== null ? (
            <Text style={styles.noGroups}>Play with the same people often? Start a group, and it gets a chat, a feed and its own hits.</Text>
          ) : <View style={styles.cardsComing} />}
          <View style={[styles.head, styles.headPeople]}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.headTitle}>People</Text>
            {upAbove ? (
              <View style={styles.legend}>
                <View style={styles.legendRing} />
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.legendText}>Up to hit</Text>
              </View>
            ) : null}
          </View>
        </>
      ) : null}

      {threads.length === 0 && !showPast && restComing ? (
        // The rest of the account is here and the chats are still on their way: never "no messages" about ones not read yet.
        <StillComing />
      ) : threads.length === 0 && !showPast ? (
        <EmptyState icon="chatbubble-ellipses-outline" title={emptyCopy.title} body={emptyCopy.body} action={{ label: 'New message', onPress: () => router.push('/messages/new') }} />
      ) : (
        // The rows there when the page opens are simply there; only later changes move.
        <LayoutAnimationConfig skipEntering>
        <View style={styles.list}>
          {shownThreads.map(chatRow)}
          {showPast && rowsIn ? pastRow : null}
          {/* Unfolded and folded away as one, so what is under them glides. */}
          {showPast && rowsIn ? <Fold open={pastOpen}><LayoutAnimationConfig skipEntering>{past.map((t, i) => chatRow(t, shownThreads.length + i))}</LayoutAnimationConfig></Fold> : null}
        </View>
        </LayoutAnimationConfig>
      )}
      {!words && !only && alsoUp.length && rowsIn ? (
        // Up to hit and not in a chat with you yet: a tap opens one.
        <>
          <View style={[styles.head, styles.headPeople]}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} style={styles.headTitle}>{upAbove ? 'Also up to hit today' : 'Up to hit today'}</Text>
          </View>
          <View style={styles.list}>
            {alsoUp.map((u, i) => (
              <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={`${u.name} is up to hit today. Message them`} onPress={() => openWith(u)} style={({ pressed }) => [styles.row, styles.upRow, pressed && styles.rowPressed]}>
                <View style={styles.faceRing}><Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={46} /></View>
                <View style={[styles.rowBody, styles.quietBody, styles.upBody, i > 0 && styles.rowLine]}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, styles.quietName, styles.quietWords]} numberOfLines={1}>{u.name}</Text>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.hello}>Message</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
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

/** What a row asks of the page (`live`, in InboxBody). */
interface RowCalls {
  line: (t: Thread, said: string) => string;
  open: (t: Thread) => void;
  hold: (t: Thread) => void;
  slide: (t: Thread, open: boolean) => void;
  mute: (t: Thread) => void;
  pin: (t: Thread, on: boolean) => void;
  markUnread: (t: Thread, on: boolean) => void;
  remove: (t: Thread) => void;
  leave: (t: Thread) => void;
  shut: () => void;
}

/** A chat's row with what is under it. Its own words, face and times come from `thread`, which is a new one whenever anything in them changes. */
const ChatRow = memo(function ChatRow({ thread: t, photo, up, first, quiet, styles, typing, slid, under, canPin, call }: {
  thread: Thread; photo?: string; up: boolean; first: boolean; quiet: boolean; styles: any; typing?: string;
  /** Slid open to its buttons. */ slid: boolean; /** Those buttons are built. */ under: boolean; /** There is room for another pinned chat. */ canPin: boolean; /** When it is drawn, for its time. */ minute: number; /** Its last message is someone's you blocked: its line says so in place of their words. */ hushed: boolean; call: RowCalls;
}) {
  const { conversation, muted, unread, name } = t;
  // Mute only where the database has it (the hold menu's rule too).
  const canMute = hasGroupControls(conversation);
  const actionsUnder = under ? (
    <>
      {canMute ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={muted ? `Unmute ${name}` : `Mute ${name}`}
          onPress={() => { call.shut(); call.mute(t); }}
          style={({ pressed }) => [styles.action, styles.actionQuiet, pressed && { opacity: PRESS_DIM }]}
        >
          <Ionicons name={muted ? 'notifications-outline' : 'notifications-off-outline'} size={21} color={colors.text} />
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.actionText}>{muted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Delete chat with ${name}`}
        onPress={() => { call.shut(); call.remove(t); }}
        style={({ pressed }) => [styles.action, styles.actionDanger, pressed && { opacity: PRESS_DIM }]}
      >
        {/* Dark on the two dark courts, where white on their lighter red fell short. */}
        <Ionicons name="trash-outline" size={21} color={colors.onDanger} />
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.actionText, { color: colors.onDanger }]}>Delete</Text>
      </Pressable>
    </>
  ) : null;
  // What the swipes and the hold menu offer, for a screen reader (which cannot swipe a row).
  const rowActions: RowAction[] = [
    // Pin only while there is room for another (up to MAX_PINNED_CHATS).
    ...(conversation.pinnedAt
      ? [{ name: 'unpin', label: 'Unpin', run: () => call.pin(t, false) }]
      : canPin ? [{ name: 'pin', label: 'Pin to the top', run: () => call.pin(t, true) }] : []),
    unread
      ? { name: 'read', label: 'Mark as read', run: () => call.markUnread(t, false) }
      : { name: 'unread', label: 'Mark as unread', run: () => call.markUnread(t, true) },
    ...(canMute ? [{ name: 'mute', label: muted ? 'Unmute' : 'Mute messages', run: () => call.mute(t) }] : []),
    { name: 'delete', label: 'Delete chat', run: () => call.remove(t) },
    ...(t.group ? [{ name: 'leave', label: 'Leave chat', run: () => call.leave(t) }] : []),
  ];
  return (
    // Any swipe closes whichever row was open before.
    <SwipeRow actions={actionsUnder} actionCount={canMute ? 2 : 1} open={slid} onOpen={(o) => call.slide(t, o)}>
      <InboxRow photo={photo} thread={t} up={up} first={first} quiet={quiet} styles={styles} line={(said) => call.line(t, said)} typing={typing} onOpen={() => call.open(t)} onHold={() => call.hold(t)} rowActions={rowActions} />
    </SwipeRow>
  );
});

function InboxRow({ thread, photo, up, first, quiet, styles, line, typing, onOpen, onHold, rowActions }: {
  thread: Thread; /** A group's own picture. */ photo?: string; /** Up to hit today: the green ring. */ up: boolean; first: boolean; quiet: boolean; styles: any; line: (said: string) => string; typing?: string; onOpen: () => void; onHold: () => void; rowActions: RowAction[];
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
      accessibilityLabel={`${group ? `Open ${name}` : `Open conversation with ${name}`}${streakWords(streak)}${up ? ', up to hit' : ''}${pinned ? ', pinned' : ''}${muted ? ', muted' : ''}${unread ? ', new messages' : ''}`}
      accessibilityHint="Swipe or hold for pin, mute and more"
      accessibilityActions={rowActions.map(({ name, label }) => ({ name, label }))}
      onAccessibilityAction={(e) => rowActions.find((a) => a.name === e.nativeEvent.actionName)?.run()}
      onPress={onOpen}
      onLongPress={onHold}
      delayLongPress={400}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {/* A one-to-one chat's picture opens the person's profile; the rest of the row still opens the chat (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
      {thread.hit ? <DayTile startsAt={thread.hit.startsAt} size={52} over={!!thread.hit.cancelled || Date.now() > hitEnd(thread.hit)} />
        : group ? <GroupAvatar people={people} size={52} photoUrl={photo} name={name} />
        : <FaceLink userId={other?.id} name={other?.name} onLongPress={onHold}><View style={up && styles.faceRing}><Avatar name={other?.name ?? '?'} seed={other?.avatarSeed ?? conversation.id} uri={other?.avatarUrl} size={up ? 46 : 52} /></View></FaceLink>}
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
  headRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  // A section's name, bold ink, with its one link at the right.
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.md },
  headPeople: { paddingTop: spacing.xl, paddingBottom: spacing.xs },
  headTitle: { ...typography.heading, color: colors.text },
  headLink: { ...typography.smallStrong, fontSize: 14, color: colors.textMuted },
  noGroups: { ...typography.body, fontSize: 15, lineHeight: 21, color: colors.textMuted, maxWidth: 420 },
  cardsComing: { height: 196 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendRing: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.open },
  legendText: { ...typography.small, color: colors.textMuted },
  // 52 in all, as a face without it: a ring, a gap, the face at 46.
  faceRing: { padding: 1, borderRadius: 26, borderWidth: 2, borderColor: colors.open },
  upBody: { alignSelf: 'stretch' },
  upRow: { minHeight: 64 },
  hello: { ...typography.smallStrong, color: colors.textMuted },
  pastIcon: { width: 52, height: 44, alignItems: 'center', justifyContent: 'center' },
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
