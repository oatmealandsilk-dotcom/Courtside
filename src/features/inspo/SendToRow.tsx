import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { Avatar } from '@/components/ui';
import type { ID, User } from '@/data/types';
import { tagsOnSession } from '@/features/activity/sessionTags';
import { GroupAvatar, chatPhoto, findDirectChat, groupName, isDirectChat, isGroupChat, othersIn } from '@/features/messages/groups';
import { held } from '@/features/notifications/held';
import { popUp } from '@/features/notifications/whereTo';
import { useFindable } from '@/features/people/findable';
import type { SessionStory } from '@/features/share/sessionStory';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { useApp, useReach } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing } from '@/theme';
import { TextScale } from '@/theme/textScale';

/**
 * Round 2 #12, "Send to who you played with" (switch: features/inspo/sendto.ts). The session Share screen's
 * "Send to" row: Search (today's Send sheet), then the players tagged on the session, your groups, and your recent
 * chats, as faces to tick. The ticking, the limits and the sending are today's Send sheet's (app/share.tsx), in a
 * row; nobody is listed whom you could not already message there.
 */

/** The most chats one Send goes to: the Send sheet's limit (the server takes 30 messages a minute from one person). */
const MAX_PICKS = 15;
/** How many faces the row holds before Search is the way to more. */
const ROW_MAX = 16;
/** A face, and the room each takes. A group's names are longer, so its room is a little wider. */
const FACE = 56;
const FACE_W = 64;
const GROUP_W = 78;

/** Somewhere to send it: `c:<id>` a group by its chat, `u:<id>` a person, in your one-to-one chat with them. */
export interface SendTarget {
  key: string;
  /** Said under the face: a person's first name, a group's whole name. */
  short: string;
  /** Said in the toast and to a screen reader. */
  name: string;
  user?: User;
  people?: User[];
  photoUrl?: string;
}

/** What Send gives back: who got it ("June", "June and Mira", "3 chats"), and where a tap on that opens. */
export interface SentTo {
  to: string;
  href: () => string;
  /** Whether some of it did not get there, once that is known (the store's own note has said who by then). */
  missed: Promise<boolean>;
}

/**
 * Who the row offers, in its order: the players on this session (accepted tags first, then ones you tagged who
 * have not answered yet; never someone who said no), then your groups, then the people you have talked to, newest
 * first. Only people you may message (canMessage, the teen rule), never anyone blocked either way or suspended (search's
 * and New message's own rule); a post shared to a group
 * only offers only chats inside that group.
 */
export function useSendTo(story: SessionStory | null, active: boolean) {
  const { users, posts, conversations, currentUserId, sessionTags, feedGroups, actions } = useApp();
  const { findable } = useFindable();
  useReach();
  const postId = story?.postId;
  const groupOnly = postId ? posts.find((p) => p.id === postId)?.groupId : undefined;
  const members = useMemo(() => (groupOnly ? new Set((feedGroups.find((g) => g.id === groupOnly)?.members ?? []).map((m) => m.id)) : null), [groupOnly, feedGroups]);
  useEffect(() => { if (active && groupOnly && currentUserId && !feedGroups.some((g) => g.id === groupOnly)) void actions.loadFeedGroups().catch(() => undefined); }, [active, groupOnly, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fresh = useMemo((): SendTarget[] => {
    if (!active || !currentUserId || !postId) return [];
    const me = currentUserId;
    const list: SendTarget[] = [];
    const seen = new Set<string>();
    const reachable = (u: User | undefined): u is User => findable(u) && (!members || members.has(u.id)) && actions.canMessage(u.id);
    const person = (u: User) => {
      const key = `u:${u.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ key, short: u.name.split(' ')[0] || u.name, name: u.name, user: u });
    };
    // The players on the session: who accepted, then who you tagged and has not answered.
    const sessionId = story?.session.sessionId;
    const played: ID[] = [
      ...(story?.session.with ?? []).map((w) => w.id),
      ...(sessionId ? tagsOnSession(sessionTags, sessionId, me).filter((t) => t.status === 'pending' || t.status === 'accepted').map((t) => t.taggedId) : []),
    ];
    for (const id of played) { const u = users.find((x) => x.id === id); if (reachable(u)) person(u); }
    const chats = [...conversations]
      .filter((c) => c.participantIds.includes(me) && (!members || c.participantIds.every((p) => p === me || members.has(p))))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    // Your groups (not a hit's own chat, which is for one hit).
    for (const c of chats) {
      if (!isGroupChat(c)) continue;
      const name = groupName(c, users, me);
      if (/^Hit · /.test(name)) continue;
      list.push({ key: `c:${c.id}`, short: name, name, people: othersIn(c, users, me), photoUrl: chatPhoto(c, feedGroups) });
    }
    // The people you have actually talked to.
    for (const c of chats) {
      if (!isDirectChat(c) || !c.messageIds.length) continue;
      const other = users.find((u) => u.id !== me && c.participantIds.includes(u.id));
      if (reachable(other)) person(other);
    }
    return list.slice(0, ROW_MAX);
  }, [active, currentUserId, postId, story, sessionTags, users, conversations, findable, feedGroups, members, actions]);
  // The row keeps the order it opened with: a chat you just sent to jumps to the top of your chats, but its face
  // stays where your finger left it. Anyone new joins at the end.
  const order = useRef(new Map<string, number>());
  const targets = useMemo(() => {
    for (const t of fresh) if (!order.current.has(t.key)) order.current.set(t.key, order.current.size);
    return [...fresh].sort((a, b) => (order.current.get(a.key) ?? 0) - (order.current.get(b.key) ?? 0));
  }, [fresh]);

  const [picked, setPicked] = useState<string[]>([]);
  // Gone from the row (blocked meanwhile, a chat left): no longer picked either.
  const selected = picked.filter((k) => targets.some((t) => t.key === k));

  const toggle = (t: SendTarget) => {
    if (selected.includes(t.key)) { setPicked((prev) => prev.filter((x) => x !== t.key)); return; }
    if (selected.length >= MAX_PICKS) {
      showToast({ title: `You can send to up to ${MAX_PICKS} chats at once`, icon: 'paper-plane-outline' });
      return;
    }
    haptics.tap();
    setPicked((prev) => [...prev, t.key]);
  };

  /**
   * Puts the post in every chat ticked, as the Send sheet does, then says who got it ("June", "June and Mira",
   * "3 chats"): in a note at the top of the page, or with `quiet`, only in what it gives back, for the page to say under
   * its title (straight after posting, where the note sat on Done: Dec 15 sweep loop, #2). Either way a tap on it opens
   * where it went (`href`: that chat; several, Messages). Null when nothing went.
   */
  const send = ({ quiet = false }: { quiet?: boolean } = {}): SentTo | null => {
    if (!selected.length || !postId || !currentUserId) return null;
    if (!posts.some((p) => p.id === postId)) {
      showToast({ title: 'Your post is still uploading', body: 'Send it once it is up.', icon: 'cloud-upload-outline' });
      return null;
    }
    let some = false;
    const missed = actions.shareToChats(
      {
        conversationIds: selected.filter((k) => k.startsWith('c:')).map((k) => k.slice(2)),
        userIds: selected.filter((k) => k.startsWith('u:')).map((k) => k.slice(2)),
      },
      { kind: 'post', id: postId },
    );
    void missed.then((lost) => { some = lost; });
    haptics.reward();
    const names = selected.map((k) => { const t = targets.find((x) => x.key === k); return k.startsWith('u:') ? t?.short : t?.name; }).filter(Boolean);
    const to = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.length} chats`;
    const only = selected.length === 1 ? selected[0] : null;
    const me = currentUserId;
    // The chat it landed in is made in the same update: asked for once it is there, so one chat's note opens it.
    const href = () => {
      const chat = only?.startsWith('c:') ? only.slice(2) : only ? findDirectChat(held().conversations ?? [], me, only.slice(2))?.id : undefined;
      return popUp.sent(chat);
    };
    setPicked([]);
    const sent: SentTo = { to: to ?? '', href, missed };
    if (quiet) return sent;
    setTimeout(() => { if (!some) showToast({ title: to ? `Sent to ${to}` : 'Sent', icon: 'paper-plane-outline', href: href() }); }, 120);
    return sent;
  };

  return { targets, selected, toggle, send, available: active && !!postId };
}

/** The row itself: the "Send to" heading, then Search and the faces, sliding sideways when they run past the edge. */
export function SendToRow({ targets, selected, onToggle, onSearch }: {
  targets: SendTarget[]; selected: string[]; onToggle: (t: SendTarget) => void; onSearch: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.block}>
      <Text maxFontSizeMultiplier={TextScale.CARD} accessibilityRole="header" style={styles.heading}>Send to</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.faces}>
        <Press accessibilityRole="button" accessibilityLabel="Search for someone to send to" onPress={onSearch} style={styles.face}>
          {({ pressed }) => (
            <>
              <View style={[styles.search, pressed && styles.pressed]}>
                <Ionicons name="search" size={24} color={colors.text} />
              </View>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextScale.TITLE} style={styles.name}>Search</Text>
            </>
          )}
        </Press>
        {targets.map((t) => {
          const on = selected.includes(t.key);
          const group = !!t.people;
          return (
            <Press
              key={t.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              // The website reads only the aria form (react-native-web drops accessibilityState).
              aria-checked={on}
              accessibilityLabel={group ? `${t.name}, group` : t.name}
              onPress={() => onToggle(t)}
              style={[styles.face, group && styles.faceGroup]}
            >
              {({ pressed }) => (
                <>
                  <View style={pressed ? styles.pressed : null}>
                    {group
                      ? <GroupAvatar people={t.people ?? []} size={FACE} photoUrl={t.photoUrl} name={t.name} quiet />
                      : <Avatar name={t.name} seed={t.user?.avatarSeed ?? t.key} uri={t.user?.avatarUrl} size={FACE} quiet />}
                    {on ? <View style={styles.tick}><Ionicons name="checkmark" size={13} color={colors.brandInk} /></View> : null}
                  </View>
                  <Text numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={TextScale.TITLE} style={[styles.name, on && styles.nameOn]}>{t.short}</Text>
                </>
              )}
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // Dec 22 polish: 8pt of air under the names, so they stop crowding the share buttons' discs below (the gaps above
  // the row were already larger). The share page measures the row (its onLayout), so its pictures make the room.
  block: { gap: 10, paddingBottom: spacing.sm },
  heading: { ...font('600'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.text, paddingHorizontal: spacing.lg },
  faces: { gap: 10, paddingHorizontal: spacing.lg },
  face: { width: FACE_W, alignItems: 'center', gap: 6 },
  faceGroup: { width: GROUP_W },
  search: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  name: { ...font('400'), fontSize: 13, lineHeight: 16, color: colors.text, textAlign: 'center', alignSelf: 'stretch' },
  nameOn: { ...font('600') },
  pressed: { transform: [{ scale: 0.96 }] },
  // The tick on the face's lower right, ringed in the page colour, as on the Send sheet.
  tick: {
    position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center',
  },
});
