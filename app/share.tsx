import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { PickBox } from '@/components/PickEase';
import { Press } from '@/components/Press';
import { TextBox } from '@/components/ui/TextBox';
import { TileCover } from '@/components/TileCover';
import { router, useLocalSearchParams } from 'expo-router';
import Reanimated, { FadeIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { DragSheet } from '@/components/DragSheet';
import { HitGlyph } from '@/components/HitGlyph';
import { CropFit } from '@/components/CropFit';
import { cropLayer } from '@/lib/crop';
import { copyLink, shareOutside, shareToWhatsApp } from '@/lib/shareOutside';
import { StillComing } from '@/components/StillComing';
import { Avatar, Button } from '@/components/ui';
import { initials } from '@/lib/format';
import { faceAt } from '@/lib/smallCover';
import type { ShareItem, User } from '@/data/types';
import { isLocalMedia } from '@/data/remote';
import { GroupAvatar, chatPhoto, findDirectChat, groupName, isDirectChat, isGroupChat, othersIn } from '@/features/messages/groups';
import { MESSAGE_MAX } from '@/features/messages/groupRules';
import { held } from '@/features/notifications/held';
import { popUp } from '@/features/notifications/whereTo';
import { useToday } from '@/components/tennis/month/useDays';
import { isPastHitChat } from '@/features/hits/pastHits';
import { hitWhenHere } from '@/features/hits/courtClock';
import { DayTile } from '@/features/hits/DayTile';
import { hitEnd } from '@/features/hits/followUp';
import { chatHit, hitChatName, type ChatHit } from '@/features/messages/hitChat';
import { placeInSentence, placeLabel } from '@/features/hits/flexible';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { useApp, useReach } from '@/store/AppContext';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale, oneLine } from '@/theme/textScale';
import { courtLink, shareLink } from '@/lib/shareLink';
import { courtShareText, hitShareText, postShareText, profileShareText, questionShareText } from '@/features/share/shareText';
import { isMapCourtId } from '@/features/places/courtName';
import { corner, inputCorner } from '@/theme/look';
import { goBack } from '@/lib/goBack';
import { notKnownAdult } from '@/features/players/age';
import { useGroupCovers, type GroupPicture } from '@/features/groups/useGroupCovers';
import { useFindable } from '@/features/people/findable';
import { plain, sought } from '@/features/search/words';
import { TextAction } from '@/components/plain/Plain';

/**
 * Instagram's Send sheet, CourtSide's way (Oct 22, owner picked B): a
 * "Send to" title with a round close, one quiet line saying what is being
 * sent, a search, and one grid of faces three across (your groups
 * first, then recent chats, hit chats included, then people) with a tick on each
 * pick. Search finds people by name or @handle and groups by their name or
 * anyone in them. Nobody picked: a row of plain ways out of the app (Copy
 * link, WhatsApp, More = the phone's own share sheet). Someone picked: a
 * message box and Send, which puts the item in every chat picked: each group
 * gets it in the group, each person in your one-to-one chat with them.
 *
 * It sends a post, a thread, a profile, a "Looking for a hit", a court
 * (`?kind=court&name=&lat=&lng=`) or, from a held message, the message itself
 * (`?kind=message&id=`, which reads "Forward to", with no ways out: a
 * message is private).
 */

/**
 * The most chats one Send goes to. Each chat gets the item and maybe a note,
 * and the server takes 30 messages a minute from one person (migration 36),
 * so 15 always goes through in one go.
 */
const MAX_PICKS = 15;
/** How many of each list show before you search. */
const RECENT_SHOWN = 16;
const PEOPLE_SHOWN = 40;
/** Faces this big, always three across. */
const FACE = 64;
/** A group with no picture yet: black in every theme, as a photo would be, under white words (onMedia). */
const CARD_BLACK = '#141517';
/** The message box: one line (40 high) growing to four as you type. */
const NOTE_MIN = 40;
/** The sheet's height with one row of faces, the message box and Send: what it opens at where three quarters of the window is less. */
const SHEET_NEEDS = 430;
const NOTE_MAX = 104;

type Kind = 'post' | 'question' | 'profile' | 'hit-request' | 'court' | 'message';
const KINDS: Kind[] = ['post', 'question', 'profile', 'hit-request', 'court', 'message'];

/**
 * Somewhere to send it. `g:<id>` is one of your groups (the kind with a feed),
 * whether or not you are in its chat yet; `c:<id>` is any other group chat, by
 * its chat; `u:<id>` is a person, whose one-to-one chat it lands in (made if there is none yet), so
 * someone you already talk to is never listed twice.
 */
interface Target {
  key: string;
  name: string;
  /** Everything a search may match, in lower case. */
  words: string;
  /** A person: their face. */
  user?: User;
  /** A group: who else is in it, and its photo. */
  people?: User[];
  photoUrl?: string;
  /** Someone who only gets messages from people they follow, and doesn't follow you. */
  locked?: boolean;
  /** Your group, when you are a teen who hasn't joined its chat: joining is your own tap, on the group's page. */
  joinFirst?: boolean;
  /** A hit's chat: the hit, whose day is its picture (the inbox's, and New message's). */
  hit?: ChatHit;
  /** A hit's chat, a day after the hit: only a search finds it here, as in Messages (features/hits/pastHits). */
  past?: boolean;
}

export default function ShareSheet() {
  const styles = useThemedStyles(styleDefinitions);
  const params = useLocalSearchParams<{ kind?: string; id?: string; name?: string; lat?: string; lng?: string }>();
  // Anything unknown is read as a post, the way every older link to this sheet meant it.
  const kind: Kind = KINDS.includes(params.kind as Kind) ? (params.kind as Kind) : 'post';
  const id = params.id ?? '';

  const { users, posts, questions, hitRequests, messages, conversations, currentUserId, currentUser, followingIds, feedGroups, feedGroupsOn, restComing, actions } = useApp();
  useReach();
  // Who can be offered: search's own rule (never you, anyone blocked either way, or a suspended account).
  const { findable } = useFindable();
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [sent, setSent] = useState(false);
  // The note is checked for refused words before anything goes (a quick second tap would ask twice).
  const [checking, setChecking] = useState(false);
  const [fallbackNote, setFallbackNote] = useState('');
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(0);
  const [noteHeight, setNoteHeight] = useState(0);

  // The card itself (rise, dim, drag handle) is DragSheet's; this only asks it to close.
  const [closeSignal, setCloseSignal] = useState(0);
  const dismiss = () => setCloseSignal((n) => n + 1);

  /**
   * What is being sent: the item the store sends, a line saying what it is
   * (shown at the top so you know), its icon, and its link for sharing
   * outside the app (a forwarded message is private, so it has none).
   */
  const [goneH, setGoneH] = useState(0);
  const sending = useMemo((): { item: ShareItem; label: string; icon: React.ReactNode; outside?: { title: string; url: string } } | null => {
    const glyph = (name: keyof typeof Ionicons.glyphMap) => <Ionicons name={name} size={20} color={colors.brand} />;
    // Your handle rides on every link you share, so whoever joins through it is counted as yours.
    const me = users.find((u) => u.id === currentUserId);
    if (kind === 'post') {
      const post = posts.find((p) => p.id === id);
      if (!post) return null;
      const label = post.body.trim() || (post.kind === 'clip' ? 'A clip' : 'A post');
      // Shared to a group only: it never leaves the group, so there is no link to share outside (the server locks it too, migration 68).
      const outside = post.groupId ? undefined : { title: postShareText(post, users.find((u) => u.id === post.authorId), currentUserId), url: shareLink('post', id, me?.handle) };
      return { item: { kind: 'post', id }, label, icon: glyph(post.kind === 'clip' ? 'play-circle-outline' : 'image-outline'), outside };
    }
    if (kind === 'question') {
      const question = questions.find((q) => q.id === id);
      if (!question) return null;
      return { item: { kind: 'question', id }, label: question.title, icon: glyph('chatbubbles-outline'), outside: { title: questionShareText(question), url: shareLink('question', id, me?.handle) } };
    }
    if (kind === 'profile') {
      const user = users.find((u) => u.id === id);
      if (!user) return null;
      return { item: { kind: 'profile', id }, label: `${user.name} · @${user.handle}`, icon: glyph('person-outline'), outside: { title: profileShareText(user, currentUserId), url: shareLink('profile', id, me?.handle) } };
    }
    if (kind === 'hit-request') {
      // A hit that was called off can't be sent on.
      const hit = hitRequests.find((h) => h.id === id && !h.cancelled);
      if (!hit) return null;
      const label = `Looking for a hit · ${hitWhenHere(hit)} · ${placeLabel(hit.place)}`;
      return { item: { kind: 'hit-request', id }, label, icon: <HitGlyph size={20} color={colors.brand} />, outside: { title: hitShareText(hit, users.find((u) => u.id === hit.authorId), currentUserId), url: shareLink('hit-request', id, me?.handle) } };
    }
    if (kind === 'court') {
      const name = params.name?.trim();
      const lat = Number(params.lat);
      const lng = Number(params.lng);
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      // The court's map id travels with it when it has one, so the chat's card opens that court's page.
      // Outside the app, a court the map knows is its own page (anyone can open it, signed in or not); any other spot is a maps link.
      const place = { id: isMapCourtId(id) ? id : undefined, name, lat, lng };
      return { item: { kind: 'court', place }, label: name, icon: glyph('location-outline'), outside: { title: courtShareText(name), url: courtLink(place, me?.handle) } };
    }
    // A message, forwarded as it is. An event line ("Mira added Dev") is not one anyone sent,
    // and a voice note still only on this phone (its upload failed) can't be heard anywhere else.
    // Photos too: they sit on their own chat's private shelf, so they can't be passed on (yet).
    const message = messages.find((m) => m.id === id);
    if (!message || message.kind === 'system' || message.kind === 'photo' || isLocalMedia(message.audio?.url)) return null;
    const shared = message.sharedId;
    const label = message.kind === 'voice' ? 'Voice message'
      : message.kind === 'court' ? `Court · ${message.place?.name ?? message.body}`
      // (One this phone does not hold is only "A post": it may be either.)
      : message.kind === 'post' ? (posts.find((p) => p.id === shared)?.body.trim() || (posts.find((p) => p.id === shared)?.kind === 'clip' ? 'A clip' : 'A post'))
      : message.kind === 'question' ? (questions.find((q) => q.id === shared)?.title ?? 'A thread')
      : message.kind === 'profile' ? (users.find((u) => u.id === shared)?.name ?? 'A profile')
      : message.kind === 'hit-request' ? 'Looking for a hit'
      : message.body;
    return { item: { kind: 'message', id }, label, icon: glyph('arrow-redo-outline') };
  }, [kind, id, params.name, params.lat, params.lng, posts, questions, users, hitRequests, messages, currentUserId]);

  const term = sought(search);

  // A post shared to a group only goes only to people in that group: a chat
  // with anyone else is not offered (they could not open it anyway). The same
  // for a message forwarded with one in it (sweep Dec 29: it offered everybody).
  // (A hit for one group is another matter: anyone can open it, only the group can join.)
  const forwarded = kind === 'message' ? messages.find((m) => m.id === id) : undefined;
  const postId = kind === 'post' ? id : forwarded?.kind === 'post' ? forwarded.sharedId : undefined;
  const groupOnly = postId ? posts.find((p) => p.id === postId)?.groupId : undefined;
  const group = groupOnly ? feedGroups.find((g) => g.id === groupOnly) : undefined;
  const members = useMemo(() => (groupOnly ? new Set((group?.members ?? []).map((m) => m.id)) : null), [groupOnly, group]);
  // Opened before your groups were read (a notification, a link): read them, so its members are listed. Until they
  // are here the list waits on a wheel, and a read that brings no group says so, with Try again (never "no one").
  const [groupRead, setGroupRead] = useState<'reading' | 'done' | null>(null);
  const readGroup = () => {
    setGroupRead('reading');
    void actions.loadFeedGroups().catch(() => undefined).finally(() => setGroupRead('done'));
  };
  useEffect(() => { if (groupOnly && currentUserId && !feedGroups.some((g) => g.id === groupOnly)) readGroup(); }, [groupOnly, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Your groups are always offered, so they are read if they have not been yet.
  useEffect(() => { if (currentUserId && feedGroupsOn === null && !groupOnly) void actions.loadFeedGroups().catch(() => undefined); }, [currentUserId, feedGroupsOn, groupOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupWaiting = !!groupOnly && !group;
  const groupFailed = groupWaiting && (groupRead === 'done' || !currentUserId);

  /**
   * Your groups (Dec 28, owner: "I have an rrc group I should be able to send a
   * hit to a groupchat"), then your chats, newest first: every other group chat
   * you are in, and the people you have actually talked to. Someone you blocked is left out (a group they
   * are in stays: both of you can still write there).
   */
  const today = useToday();
  const recentFresh = useMemo((): Target[] => {
    if (!currentUserId) return [];
    const list: Target[] = [];
    const seen = new Set<string>();
    const teen = !!currentUser && notKnownAdult(currentUser);
    for (const g of feedGroups) {
      if (groupOnly && g.id !== groupOnly) continue;
      const chat = conversations.find((c) => c.feedGroupId === g.id && c.participantIds.includes(currentUserId));
      const people = chat ? othersIn(chat, users, currentUserId) : g.members.flatMap((m) => users.find((u) => u.id === m.id && u.id !== currentUserId) ?? []);
      list.push({ key: `g:${g.id}`, name: g.name, people, photoUrl: g.look?.photoUrl, joinFirst: !chat && teen, words: plain(`${g.name} ${people.map((p) => `${p.name} ${p.handle}`).join(' ')}`) });
    }
    for (const c of [...conversations].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))) {
      if (!c.participantIds.includes(currentUserId)) continue;
      if (members && !c.participantIds.every((p) => p === currentUserId || members.has(p))) continue;
      if (isGroupChat(c)) {
        // Listed above, as the group.
        if (c.feedGroupId && feedGroups.some((g) => g.id === c.feedGroupId)) continue;
        const people = othersIn(c, users, currentUserId);
        const hit = chatHit(c, hitRequests);
        const name = hit ? hitChatName(c, hit, users, currentUserId) : groupName(c, users, currentUserId);
        list.push({ key: c.feedGroupId ? `g:${c.feedGroupId}` : `c:${c.id}`, name, people, hit, photoUrl: chatPhoto(c, feedGroups), past: isPastHitChat(c, hitRequests), words: plain(`${name} ${people.map((p) => `${p.name} ${p.handle}`).join(' ')}`) });
        continue;
      }
      if (!isDirectChat(c) || !c.messageIds.length) continue;
      const other = users.find((u) => u.id !== currentUserId && c.participantIds.includes(u.id));
      if (!other || !findable(other) || seen.has(other.id)) continue;
      seen.add(other.id);
      list.push({ key: `u:${other.id}`, name: other.name, user: other, words: plain(`${other.name} ${other.handle}`) });
    }
    return list;
  }, [conversations, users, currentUserId, currentUser, findable, members, groupOnly, hitRequests, feedGroups, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // The grid keeps the order it opened with (as the Send to row does): Send makes the chats it went to the
  // newest, but their faces stay where your finger left them while the sheet closes. Anyone new joins at the end.
  /** Whether the bottom has changed over since the sheet opened. */
  const swapped = useRef(false);
  const recentOrder = useRef(new Map<string, number>());
  // The first pick brings the message box and Send, and the list above gives them its room: the face just picked moves
  // up clear of them, never left half under the list's fade.
  const list = useRef<ScrollView>(null);
  const listBox = useRef<View>(null);
  const listAt = useRef(0);
  const listTall = useRef(0);
  const tiles = useRef(new Map<string, View>());
  const firstPick = useRef<string | null>(null);
  const keepPickInView = (tall: number) => {
    const shorter = tall < listTall.current - 1;
    listTall.current = tall;
    const face = shorter && firstPick.current ? tiles.current.get(firstPick.current) : undefined;
    if (!face) return;
    firstPick.current = null;
    listBox.current?.measureInWindow((_x, top, _w, height) => {
      face.measureInWindow((_fx, y, _fw, h) => {
        const under = y + h + spacing.lg - (top + height);
        if (h > 0 && under > 0) list.current?.scrollTo({ y: listAt.current + under, animated: true });
      });
    });
  };
  const recent = useMemo(() => {
    for (const t of recentFresh) if (!recentOrder.current.has(t.key)) recentOrder.current.set(t.key, recentOrder.current.size);
    // Your groups stay in front, though they may be read a moment after your chats.
    const at = (t: Target) => (t.key.startsWith('g:') ? 0 : 1e6) + (recentOrder.current.get(t.key) ?? 0);
    return [...recentFresh].sort((a, b) => at(a) - at(b));
  }, [recentFresh]);

  /**
   * Everyone else: people you follow first, then the rest by name. Someone
   * who only gets messages from people they follow (a teen account), and
   * doesn't follow you, shows but can't be picked.
   */
  const people = useMemo((): Target[] => {
    const inRecent = new Set(recent.map((t) => t.key));
    return users
      .filter((u) => findable(u) && !inRecent.has(`u:${u.id}`) && (!members || members.has(u.id)))
      .sort((a, b) => Number(followingIds.includes(b.id)) - Number(followingIds.includes(a.id)) || a.name.localeCompare(b.name))
      .map((u) => ({ key: `u:${u.id}`, name: u.name, user: u, words: plain(`${u.name} ${u.handle}`) }));
  }, [users, findable, followingIds, recent, members]);

  /**
   * What shows: what matches the search, or the top of each list. A chat
   * picked from a search stays in view at the front of its list after the
   * search clears, so every tick can be seen and taken off again.
   */
  const shown = (list: Target[], max: number) => {
    if (term) return list.filter((t) => t.words.includes(term)).slice(0, 60);
    const offered = list.filter((t) => !t.past);
    const top = offered.slice(0, max);
    const pickedElsewhere = list.filter((t) => !top.includes(t)).filter((t) => selected.includes(t.key));
    return [...pickedElsewhere, ...top];
  };
  const recentShown = shown(recent, RECENT_SHOWN);
  // Locks only for the people on screen: whether someone can be messaged is
  // asked of the server person by person (migration 64), never for everyone.
  const peopleShown = shown(people, PEOPLE_SHOWN).map((t) => ({ ...t, locked: !!t.user && !actions.canMessage(t.user.id) }));

  const toggle = (target: Target) => {
    if (selected.includes(target.key)) { setSelected((prev) => prev.filter((x) => x !== target.key)); return; }
    if (target.locked) {
      showToast({ title: `Only people ${target.name.split(' ')[0]} follows can message them`, icon: 'lock-closed-outline' });
      return;
    }
    if (target.joinFirst) {
      showToast({ title: `Join ${target.name}’s chat first`, icon: 'people-outline', action: { label: 'Open group', onPress: () => router.push(`/g/${target.key.slice(2)}`) } });
      return;
    }
    if (selected.length >= MAX_PICKS) {
      showToast({ title: `You can send to up to ${MAX_PICKS} chats at once`, icon: 'paper-plane-outline' });
      return;
    }
    haptics.tap();
    if (!selected.length) firstPick.current = target.key;
    setSelected((prev) => [...prev, target.key]);
    // Picked from a search: back to the full list, with the pick at its front.
    if (term) setSearch('');
  };

  // The note as it is once it has been looked at, not as it was at the tap.
  const noteNow = useRef(note);
  noteNow.current = note;
  // Closed (the ×, a tap outside, a drag, Back) while its note was still being looked at: nothing goes, and it says so
  // (sweep Dec 29: it went all the same, "Sent to Ivy" over the page you had gone back to).
  const closed = useRef(false);
  useEffect(() => { closed.current = false; return () => { closed.current = true; }; }, []);
  // From the moment it starts to slide away, not only once it has gone.
  const closing = () => { if (checking) closed.current = true; return true; };
  const calledOff = () => {
    if (!closed.current) return false;
    showToast({ title: 'Not sent', body: 'You closed it before it went.', icon: 'paper-plane-outline' });
    return true;
  };
  const send = async () => {
    if (!selected.length || !sending || sent || checking) return;
    // A note with words CourtSide refuses (migration 117) is said here, before
    // anything goes: the sheet stays open with the note, to change and send.
    if (note.trim()) {
      setChecking(true);
      const refused = await refusedAsTyped(actions.wordsRefused, () => [noteNow.current]);
      setChecking(false);
      if (calledOff()) return;
      if (refused) {
        haptics.reject();
        showToast({ title: 'Not sent', body: 'Your message has words that break CourtSide’s rules. Change them and send again.', icon: 'alert-circle-outline', long: true });
        return;
      }
    }
    // A group's chat you are not in yet is joined first. One that can't be: nothing goes, it is unpicked, and the note says why.
    const groupChats = new Map<string, string>();
    const groupKeys = selected.filter((k) => k.startsWith('g:'));
    if (groupKeys.length) {
      setChecking(true);
      for (const k of groupKeys) {
        try { groupChats.set(k, await actions.openGroupChat(k.slice(2))); } catch (e) {
          setChecking(false);
          setSelected((prev) => prev.filter((x) => x !== k));
          haptics.reject();
          showToast({ title: `Not sent to ${recent.find((t) => t.key === k)?.name ?? 'the group'}`, body: e instanceof Error ? e.message : 'That didn’t go through.', icon: 'alert-circle-outline', long: true });
          return;
        }
      }
      setChecking(false);
      if (calledOff()) return;
    }
    // Known to have failed before the note below is due: that one says who it did not reach (shareToChats), so this one stays away.
    let missed = false;
    void actions.shareToChats(
      {
        conversationIds: [...groupChats.values(), ...selected.filter((k) => k.startsWith('c:')).map((k) => k.slice(2))],
        userIds: selected.filter((k) => k.startsWith('u:')).map((k) => k.slice(2)),
      },
      sending.item,
      noteNow.current,
    ).then((some) => { missed = some; });
    haptics.reward();
    setSent(true);
    // The way Instagram does it: the button says Sent, the sheet goes, and a
    // small note names who got it. (A big tick used to spring up over the
    // middle of the sheet, landing on top of the faces and their names.)
    // A person by first name; a group by its whole name ("Saturday hitters", not "Saturday").
    const names = selected.map((k) => { const name = [...recent, ...people].find((t) => t.key === k)?.name; return k.startsWith('u:') ? name?.split(' ')[0] : name; }).filter(Boolean);
    const to = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.length} chats`;
    const only = selected.length === 1 ? selected[0] : null;
    setTimeout(() => {
      dismiss();
      if (missed) return;
      // One chat: a tap opens it. Several: Messages, where they all are.
      const chat = only?.startsWith('g:') ? groupChats.get(only) : only?.startsWith('c:') ? only.slice(2) : only && currentUserId ? findDirectChat(held().conversations ?? [], currentUserId, only.slice(2))?.id : undefined;
      showToast({ title: to ? `Sent to ${to}` : 'Sent', icon: 'paper-plane-outline', href: popUp.sent(chat) });
    }, 350);
  };


  const outside = sending?.outside;
  const shareOut = async () => {
    if (!outside) return;
    try { setFallbackNote((await shareOutside(outside.title, outside.url)) ?? ''); }
    catch { setFallbackNote(`Share this link: ${outside.url}`); }
  };
  const copy = async () => {
    if (!outside) return;
    if (await copyLink(outside.url)) { haptics.tap(); showToast({ title: 'Link copied', icon: 'link-outline' }); }
    else setFallbackNote(`Share this link: ${outside.url}`);
  };
  const whatsApp = () => {
    if (!outside) return;
    shareToWhatsApp(`${outside.title} ${outside.url}`).catch(() => setFallbackNote(`Share this link: ${outside.url}`));
  };
  const outsideActions: { key: string; label: string; run: () => void }[] = outside ? [
    { key: 'copy', label: 'Copy link', run: () => { void copy(); } },
    { key: 'wa', label: 'WhatsApp', run: whatsApp },
    { key: 'more', label: 'More', run: () => { void shareOut(); } },
  ] : [];

  // Three across, whatever the width (a phone, or a computer's box).
  const width = gridWidth || Math.min(windowWidth, 520) - spacing.lg * 2;
  const tileWidth = Math.floor(width / 3);

  /** What is being sent, as a small rounded picture: the post's own, the person's face, or an icon in a grey well. */
  const thumb = (): React.ReactNode => {
    const glyph = (icon: React.ReactNode) => <View style={styles.thumb}>{icon}</View>;
    const icon = (name: keyof typeof Ionicons.glyphMap) => glyph(<Ionicons name={name} size={20} color={colors.textMuted} />);
    if (!sending) return icon('alert-circle-outline');
    if (kind === 'profile') {
      const u = users.find((x) => x.id === id);
      if (!u) return icon('person-outline');
      return u.avatarUrl
        ? <Image source={{ uri: faceAt(u.avatarUrl, 40) }} style={styles.thumb} />
        : <View style={styles.thumb}><Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.thumbInk}>{initials(u.name)}</Text></View>;
    }
    if (kind === 'post') {
      const post = posts.find((x) => x.id === id);
      const pic = post?.thumbnailUrl ?? post?.imageUrl;
      // Dec 22 polish: the post's mark sits under its picture, so a cover still on its way (or one that won't load)
      // reads as a post, never an empty grey square; the picture is the small-tile cover the app's grids use.
      // (A post of words alone is marked as words, not as a picture it doesn't have.)
      const mark = icon(post?.kind === 'clip' || post?.videoUrl ? 'play-circle-outline' : pic || post?.mediaLabel ? 'image-outline' : 'document-text-outline');
      return pic ? <View style={styles.thumb}>{mark}<TileCover uri={pic} style={cropLayer(post?.crop, 1)} contentFit="cover" accessibilityIgnoresInvertColors /></View> : mark;
    }
    if (kind === 'question') return icon('chatbubbles-outline');
    if (kind === 'court') return icon('location-outline');
    if (kind === 'hit-request') return glyph(<HitGlyph size={20} color={colors.textMuted} />);
    return icon('arrow-redo-outline');
  };
  /** The one plain line beside it: "Mira's clip", "Sam Lee's profile", "A hit at Albert Park, Sat 9am". */
  const itemLine = (): string => {
    if (!sending) return kind === 'message' ? 'This message can’t be forwarded.' : kind === 'hit-request' ? 'This hit isn’t available. It may have been called off.' : 'This isn’t available. It may have been deleted.';
    const whose = (name?: string) => (name ? `${name}’s` : 'A');
    if (kind === 'profile') return id === currentUserId ? 'Your profile' : `${whose(users.find((x) => x.id === id)?.name)} profile`;
    if (kind === 'post') {
      const post = posts.find((x) => x.id === id);
      const by = post?.authorId === currentUserId ? 'Your' : whose(users.find((u) => u.id === post?.authorId)?.name.split(' ')[0]);
      return `${by} ${post?.kind === 'clip' ? 'clip' : 'post'}`;
    }
    // "A hit at Pullen Park, …", or with no court yet (Flexible) "A hit near Cary, …".
    if (kind === 'hit-request') { const h = hitRequests.find((x) => x.id === id); return h ? `A hit${placeInSentence(h.place) ? ` ${placeInSentence(h.place)}` : ''}, ${midSentence(hitWhenHere(h))}` : 'A hit'; }
    return sending.label;
  };

  const hitSent = kind === 'hit-request' && sending ? hitRequests.find((h) => h.id === id) : undefined;
  const tile = (target: Target) => {
    const on = selected.includes(target.key);
    const group = !!target.people;
    return (
      <Press
        key={target.key}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={target.locked ? `${target.name}. Only people they follow can message them` : group ? `${target.name}, group` : target.name}
        onPress={() => toggle(target)}
        ref={(v: View | null) => { if (v) tiles.current.set(target.key, v); else tiles.current.delete(target.key); }}
        style={[styles.tile, { width: tileWidth }, (target.locked || target.joinFirst) && styles.tileLocked]}
      >
        {({ pressed }) => (
          <>
            <View style={pressed ? styles.pressed : null}>
              {target.hit
                ? <DayTile startsAt={target.hit.startsAt} size={FACE} over={!!target.hit.cancelled || Date.now() > hitEnd(target.hit)} />
                : group
                ? <GroupAvatar people={target.people ?? []} size={FACE} photoUrl={target.photoUrl} name={target.name} grey />
                : <Avatar name={target.name} seed={target.user?.avatarSeed ?? target.key} uri={target.user?.avatarUrl} size={FACE} grey />}
              {on ? (
                <Reanimated.View entering={FadeIn.duration(120)} style={styles.tick}><Ionicons name="checkmark" size={13} color={colors.brandInk} /></Reanimated.View>
              ) : target.locked ? (
                <View style={[styles.tick, styles.tickQuiet]}><Ionicons name="lock-closed" size={10} color={colors.textMuted} /></View>
              ) : null}
            </View>
            {/* A hit's chat takes a second line for its court: "Today 10:00am / at Alder Park" (a third on the narrowest phones). */}
            <Text numberOfLines={target.hit ? 3 : 1} ellipsizeMode="tail" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.name, on && styles.nameOn]}>{target.name}</Text>
          </>
        )}
      </Press>
    );
  };

  const covers = useGroupCovers();
  const groupsShown = recentShown.filter((t) => t.key.startsWith('g:'));
  const chatsShown = [...recentShown.filter((t) => !t.key.startsWith('g:')), ...peopleShown];
  /** A group (Dec 28, owner's pick, "Groups on cards"): its picture, or black, with its name and how many are in it. */
  const card = (target: Target) => {
    const on = selected.includes(target.key);
    const cover: GroupPicture | undefined = target.photoUrl ? { uri: target.photoUrl } : covers.get(target.key.slice(2));
    const photo = cover?.uri;
    const count = feedGroups.find((g) => `g:${g.id}` === target.key)?.members.length ?? 0;
    return (
      <Press
        key={target.key}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        aria-checked={on}
        accessibilityLabel={target.joinFirst ? `${target.name}, group. Join its chat first` : `${target.name}, group`}
        onPress={() => toggle(target)}
        style={styles.cardPress}
      >
        {({ pressed }) => (
          <PickBox style={[styles.card, on && styles.cardOn, pressed && styles.pressed]}>
            <View style={styles.cardPicture}>
              {photo ? <CropFit crop={cover?.crop}><ExpoImage source={{ uri: photo }} contentFit="cover" recyclingKey={photo} transition={120} style={StyleSheet.absoluteFill} /></CropFit> : null}
              {/* White words over any picture, in any theme. */}
              {photo ? <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.75)']} style={StyleSheet.absoluteFill} /> : null}
              <Text numberOfLines={2} maxFontSizeMultiplier={TextScale.CARD} style={styles.cardName}>{target.name}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.cardLine}>{target.joinFirst ? 'Join chat first' : count ? `${count} ${count === 1 ? 'member' : 'members'}` : 'Group'}</Text>
              {on ? <View style={styles.cardTick}><Ionicons name="checkmark" size={14} color={CARD_BLACK} /></View> : null}
            </View>
          </PickBox>
        )}
      </Press>
    );
  };

  const nothingFound = !groupWaiting && !!term && !recentShown.length && !peopleShown.length;
  // Nobody to send to at all (a new account, or a group-only post in a group of one, once that group is here).
  const nobody = !groupWaiting && !term && !recentShown.length && !peopleShown.length;
  const many = selected.length > 1;
  const noteMax = NOTE_MAX * Math.min(fontScale || 1, TextScale.TITLE);

  // Nothing picked: ways out of the app. Someone picked: a message and Send (Instagram never shows a dead Send).
  // The first pick swaps one for the other: the new one fades in, never on the sheet's own first draw.
  const picking = selected.length > 0;
  if (picking) swapped.current = true;
  const swapIn = swapped.current ? FadeIn.duration(180) : undefined;
  const bottom = picking ? (
    <Reanimated.View key="note" entering={swapIn} style={styles.bar}>
      <TextInput
        value={note}
        onChangeText={setNote}
        maxLength={MESSAGE_MAX}
        placeholder="Write a message…"
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.brand}
        multiline
        maxFontSizeMultiplier={TextScale.TITLE}
        accessibilityLabel="Message"
        onContentSizeChange={(e) => setNoteHeight(e.nativeEvent.contentSize.height)}
        style={[styles.note, { height: Math.min(noteMax, Math.max(NOTE_MIN, Math.ceil(noteHeight))) }]}
      />
      {/* Several picked: each gets its own copy in its own chat; nobody is put in a group together.
          Once sent it stays lit, not greyed like a button that can't be pressed; send() ignores a second tap. */}
      <Button
        label={sent ? 'Sent' : many ? `Send separately · ${selected.length}` : 'Send'}
        onPress={() => { void send(); }}
        loading={checking}
        disabled={!sending}
        full
      />
    </Reanimated.View>
  ) : outsideActions.length ? (
    <Reanimated.View key="out" entering={swapIn} style={styles.bar}>
      <View style={styles.actions}>
        {outsideActions.map((a) => (
          <Press key={a.key} onPress={a.run} accessibilityRole="button" accessibilityLabel={a.label} style={styles.action}>
            {({ pressed }) => (
              <View style={[styles.actionPill, pressed && styles.pressed]}>
                <Text {...oneLine(TextScale.TITLE, 0.8)} style={styles.actionLabel}>{a.label}</Text>
              </View>
            )}
          </Press>
        ))}
      </View>
      {fallbackNote ? <Text selectable style={styles.fallback}>{fallbackNote}</Text> : null}
    </Reanimated.View>
  ) : null;

  return (
    <DragSheet
      closeSignal={closeSignal}
      onDismissed={() => goBack()}
      beforeClose={closing}
      // Never shorter than its fixed rows need (a small phone's browser, a phone on its side): Send was cut off the bottom.
      peekFraction={sending ? Math.min(1, Math.max(0.72, SHEET_NEEDS / windowHeight)) : 0.72}
      plain
      fitContent={!sending}
      contentHeight={!sending && goneH ? goneH : undefined}
      header={
        <View style={styles.headerRow}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={styles.heading}>{!sending ? 'Can’t send this' : kind === 'message' ? 'Forward to' : 'Send to'}</Text>
          <Pressable onPress={() => { closing(); dismiss(); }} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Ionicons name="close" size={16} color={colors.textMuted} />
          </Pressable>
        </View>
      }
    >
      {!sending ? (
        // Nothing to send: said once, with the way out, and no faces to pick for it.
        <View style={styles.gone} onLayout={(e) => setGoneH(Math.ceil(e.nativeEvent.layout.height))}>
          <Text style={styles.goneText}>{itemLine()}</Text>
          <Button label="Close" onPress={dismiss} full />
        </View>
      ) : (
      <View style={styles.sheet}>
        <View style={styles.itemRow} accessible accessibilityLabel={`Sending: ${itemLine()}`}>
          {/* A hit says when, then where, with no picture beside it. */}
          {hitSent ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.itemLine}><Text style={styles.itemWhen}>{hitWhenHere(hitSent)}</Text>{`  ${placeLabel(hitSent.place)}`}</Text>
          ) : (
            <>
              {thumb()}
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.CARD} style={styles.itemLine}>{itemLine()}</Text>
            </>
          )}
        </View>

        <View style={styles.search}>
          <Ionicons name="search" size={16} color={colors.textFaint} />
          <TextBox
            value={search}
            onChangeText={setSearch}
            placeholder="Search"
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.brand}
            autoCapitalize="none"
            autoCorrect={false}
            maxFontSizeMultiplier={TextScale.TITLE}
            accessibilityLabel="Search"
            style={styles.searchInput}
          />
        </View>

        {/* Your groups as cards, then recent chats and people. The last row melts into the page under a
            short fade (a gradient drawn over the list, nothing faded on a parent), never sliced. */}
        <View ref={listBox} collapsable={false} style={[styles.list, windowHeight < SHEET_NEEDS + 20 && styles.listShort]} onLayout={(e) => keepPickInView(e.nativeEvent.layout.height)}>
          <ScrollView ref={list} onScroll={(e) => { listAt.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} style={styles.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.listBody}>
            <View onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0 && w !== gridWidth) setGridWidth(w); }}>
              {groupsShown.length ? <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.section}>Groups</Text> : null}
              {groupsShown.length ? <View style={styles.cards}>{groupsShown.map(card)}</View> : null}
              {groupsShown.length && chatsShown.length ? <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.section}>{chatsShown.some((t) => t.people) ? 'People and chats' : 'People'}</Text> : null}
              <View style={styles.grid}>{chatsShown.map(tile)}</View>
              {/* (Your chats and most of the players still on their way are not "no one".) */}
              {(nothingFound || nobody) && restComing ? <StillComing />
                : nothingFound ? <Text style={styles.empty}>No one matches “{search.trim()}”</Text>
                : nobody ? <Text style={styles.empty}>{members ? 'No one else is in this group yet' : 'No one to send to yet'}</Text> : null}
              {groupFailed ? (
                <View style={styles.groupFailed}>
                  <Text style={[styles.empty, styles.emptyTight]}>Couldn’t load this group’s members</Text>
                  <TextAction small label="Try again" onPress={readGroup} />
                </View>
              ) : groupWaiting ? <View style={styles.groupFailed}><ActivityIndicator color={colors.textFaint} /></View> : null}
            </View>
          </ScrollView>
          <LinearGradient pointerEvents="none" colors={[`${colors.bg}00`, colors.bg]} style={styles.fade} />
        </View>

        {bottom}
      </View>
      )}
    </DragSheet>
  );
}

/** "Tomorrow 6:00pm" inside a line: "tomorrow 6:00pm". Weekdays keep their capital. */
const midSentence = (when: string) => when.replace(/^(Today|Tomorrow|Tonight|Anytime)\b/, (w) => w.toLowerCase());

const styleDefinitions = StyleSheet.create({
  sheet: { flex: 1, paddingBottom: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  heading: { ...typography.heading, letterSpacing: -0.2, color: colors.text, flex: 1 },
  close: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  gone: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: spacing.lg },
  goneText: { ...typography.body, color: colors.textMuted },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  itemLine: { ...typography.body, color: colors.textMuted, flex: 1 },
  itemWhen: { ...font('600'), color: colors.text },
  thumb: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbInk: { ...font('500'), fontSize: 14, color: colors.text },
  // Dec 22 polish: a search is a pill (DESIGN.md, the Pill Rule), as on Add location and Send a court, and 40 tall
  // so the whole field is an easy target; the theme's corner scale still applies (inputCorner).
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40, borderRadius: inputCorner(radius.pill), backgroundColor: colors.surfaceAlt, paddingHorizontal: 14, marginTop: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.xs },
  searchInput: { flex: 1, minHeight: 40, color: colors.text, ...typography.body, paddingVertical: 0, paddingHorizontal: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  // Fills whatever the sheet has between the search and the bottom row.
  list: { flex: 1, minHeight: 120 },
  // A phone on its side: less than that, so the row under it (the ways out, or Send) stays on the screen.
  listShort: { minHeight: 64 },
  fill: { flex: 1 },
  listBody: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 16 },
  section: { ...typography.small, ...font('600'), color: colors.textMuted, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  // Out by the ring's room, so the pictures line up with the search above.
  cards: { flexDirection: 'row', gap: 2, marginHorizontal: -4, paddingBottom: spacing.xs },
  cardPress: { flex: 1 },
  // Picked: a ring in the text's colour, a gap away from the picture. The room for it is always there, so nothing moves.
  card: { borderRadius: corner(17), borderWidth: 2, borderColor: 'transparent', padding: 2 },
  cardOn: { borderColor: colors.text },
  cardPicture: { minHeight: 92, borderRadius: corner(13), overflow: 'hidden', backgroundColor: CARD_BLACK, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, justifyContent: 'flex-end', padding: 10 },
  cardName: { ...font('700'), fontSize: 15, lineHeight: 19, letterSpacing: -0.2, color: colors.onMedia },
  cardLine: { ...typography.small, fontSize: 12, lineHeight: 16, color: colors.onMedia, opacity: 0.88 },
  cardTick: { position: 'absolute', right: 8, top: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.onMedia, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Face 64, 6 below it, a one-line name: rows about 94 apart, as Instagram's are.
  tile: { alignItems: 'center', gap: 6, paddingVertical: spacing.xs, paddingHorizontal: 4 },
  tileLocked: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.96 }] },
  // The tick sits on the face's lower right, ringed in the page colour so it reads on a photo too.
  tick: {
    position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center',
  },
  tickQuiet: { backgroundColor: colors.surfaceAlt },
  name: { ...typography.small, lineHeight: 16, color: colors.text, textAlign: 'center', alignSelf: 'stretch' },
  nameOn: { ...font('600') },
  empty: { ...typography.small, color: colors.textFaint, textAlign: 'center', paddingTop: spacing.xl },
  emptyTight: { paddingTop: 0 },
  groupFailed: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl },
  fallback: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  bar: { paddingTop: spacing.sm, paddingHorizontal: spacing.lg, gap: spacing.md },
  note: {
    ...typography.body, color: colors.text, backgroundColor: colors.surfaceAlt, borderRadius: corner(20),
    paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, textAlignVertical: 'center',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', resize: 'none' } as object) : {}),
  },
  // Each way out takes an equal share of the row, so the three fill it edge to edge.
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
  actionPill: { height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  actionLabel: { ...typography.small, ...font('600'), fontSize: 14, color: colors.text },
});
