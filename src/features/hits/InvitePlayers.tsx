import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InkButton } from '@/components/plain/Plain';
import { RisingSheet } from '@/components/RisingSheet';
import { SearchField } from '@/components/SearchField';
import { Avatar } from '@/components/ui';
import type { FeedGroup, ID, User } from '@/data/types';
import { GroupTile } from '@/features/groups/GroupTile';
import { chatLockNote, named } from '@/features/messages/groups';
import { useFindable } from '@/features/people/findable';
import { notKnownAdult } from '@/features/players/age';
import { levelLabel } from '@/lib/badges';
import * as haptics from '@/lib/haptics';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { useApp } from '@/store/AppContext';
import { TextScale, buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { groupPeople, inviteChoices, type InviteChoice } from './inviteSuggest';
import { HIT_INVITE_MAX } from './WhoSeesFirst';

/*
 * Inviting people to a hit already up, from the + on its open spots (HitSeats). The website's list (its PR 65 and 115), on
 * its own: search, your groups in one tap, the people you play with, everyone you follow. Schedule a hit keeps its own row
 * of faces here (WhoSeesFirst). When main reaches phones, main's file takes this one's place.
 *
 * Nobody you are blocked with can be picked, and someone the chat rules lock (a teen who doesn't follow you, say) is asked
 * about again on a tap, then says why. The server has the last word (invite_to_hit, save_hit_spots).
 */

type Picks = { picked: ID[]; onPicked: React.Dispatch<React.SetStateAction<ID[]>> };

function useInvitePicks({ picked, onPicked }: Picks) {
  const { users, actions, currentUser, followEdges } = useApp();
  const { findable } = useFindable();
  const [note, setNote] = useState<string | null>(null);
  // Not known to be an adult: the server takes an invite only between two people who follow each other (invite_to_hit).
  const teen = !!currentUser && notKnownAdult(currentUser);
  const me = currentUser?.id;
  const mutual = (id: ID) => followEdges.some((e) => e.followerId === me && e.followingId === id) && followEdges.some((e) => e.followerId === id && e.followingId === me);
  /** The same, asked again of the server when all that is missing is their follow back: it may be newer than this phone's list. */
  const mutualNow = async (id: ID) => mutual(id) || (followEdges.some((e) => e.followerId === me && e.followingId === id) && (await actions.recheckFollows([id])).includes(id));
  const canInvite = (id: ID) => (!teen || mutual(id)) && actions.canMessage(id);
  // The latest picks, for a tap that finishes after waiting on the server.
  const now = useRef(picked);
  now.current = picked;
  // Always worked out from the picks as they are when the change lands, never from an older list: an answer from the server
  // can come after this list was closed and someone taken out in the sheet.
  const add = (ids: ID[]) => onPicked((p) => [...p, ...ids.filter((id) => !p.includes(id))].slice(0, HIT_INVITE_MAX));
  const drop = (ids: ID[]) => onPicked((p) => p.filter((x) => !ids.includes(x)));
  const full = `You can invite up to ${HIT_INVITE_MAX} people to a hit.`;

  const toggle = async (u: User) => {
    setNote(null);
    if (now.current.includes(u.id)) { haptics.untap(); drop([u.id]); return; }
    if (teen && !(await mutualNow(u.id))) { setNote(`You and ${named(u, users).first} need to follow each other first.`); return; }
    if (!actions.canMessage(u.id) && !(await actions.reachNow(u.id))) { setNote(chatLockNote(named(u, users))); return; }
    if (now.current.includes(u.id)) return;
    if (now.current.length >= HIT_INVITE_MAX) { setNote(full); return; }
    haptics.tap();
    add([u.id]);
  };

  /** A whole group: everyone in it who can be asked, or, when they all are, all of them taken back out. */
  const toggleGroup = async (ids: ID[]) => {
    setNote(null);
    const known = ids.filter((id) => findable(users.find((u) => u.id === id)));
    const open = known.filter(canInvite);
    if (open.length && open.every((id) => now.current.includes(id))) { haptics.untap(); drop(ids); return; }
    const before = now.current;
    const asked = await Promise.all(known.filter((id) => !open.includes(id)).map(async (id) => ((!teen || (await mutualNow(id))) && (actions.canMessage(id) || (await actions.reachNow(id))) ? id : null)));
    const can = [...open, ...asked.filter((id): id is ID => !!id)];
    // Not anyone already picked when this was tapped: taken out since, they stay out.
    const fresh = can.filter((id) => !now.current.includes(id) && !before.includes(id));
    const room = HIT_INVITE_MAX - now.current.length;
    const left = ids.length - can.length;
    if (fresh.length) { haptics.tap(); add(fresh.slice(0, room)); }
    if (fresh.length > room) setNote(full);
    else if (left) setNote(`${left} ${left === 1 ? 'person' : 'people'} in that group can’t be invited yet.`);
  };
  return { toggle, toggleGroup, canInvite, note, setNote };
}

function useChoices(first: ID[], today: boolean) {
  const { users, followingIds, conversations, sessionTags, hitRequests, currentUserId } = useApp();
  const { findable } = useFindable();
  return useMemo(() => inviteChoices({ me: currentUserId, users, followingIds, findable, conversations, sessionTags, hitRequests, first, today }),
    [currentUserId, users, followingIds, findable, conversations, sessionTags, hitRequests, first, today]);
}

/** One person: their face, name and why they are offered, and at the end whatever the list offers. */
function PersonRow({ choice, on, locked, onPress, children }: { choice: InviteChoice; on: boolean; locked: boolean; onPress: () => void; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const { user: u, why, up } = choice;
  const line = locked ? 'Can’t invite yet' : why ?? (levelLabel(u.profile) || `@${u.handle}`);
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Invite ${u.name}, ${line}`} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
      <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={44} style={locked ? styles.faded : undefined} />
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={1}>{u.name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, up && !locked && styles.lineUp]} numberOfLines={1}>{line}</Text>
      </View>
      {children}
    </Pressable>
  );
}

/**
 * For a hit already up (HitSeats' open spots): the button sends the invites. `send` answers '' once they went (and closes
 * the list itself), or why they didn't. `taken`: who can't be picked again, and why ("Already in"). `line`: what an
 * invite does, over the button.
 */
export type InviteSend = { send: () => Promise<string>; taken: Map<ID, string>; /** Offer your groups, each in one tap. */ groups: boolean; line?: string; /** What the button says, for people picked before there is a hit to invite them to. */ act?: string; /** What the people put first are, said over them ("Near you"), when they are not all people you follow. */ firstTitle?: string; /** Sends the hit's link outside the app, for someone who isn't on CourtSide. */ link?: () => void };

/** The whole list, over the page. What you tick counts at once; the button sends the invites. */
export function InvitePlayersPage({ visible, focus, onClose, picked, onPicked, first, today, asks }: Picks & { asks: InviteSend; visible: boolean; /** Opened from the search box: the keyboard comes up with it. */ focus: boolean; onClose: () => void; first: ID[]; today: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bottom = useModalSheetBottom(visible, Math.max(insets.bottom, spacing.lg));
  const close = () => { Keyboard.dismiss(); onClose(); };
  return (
    <RisingSheet visible={visible} onClose={close} closeLabel="Close invite players" sheetStyle={styles.sheet}>
      <View style={{ height: height - insets.top - spacing.md, paddingBottom: bottom }}>
        <InviteList key={String(visible)} focus={visible && focus} onClose={close} picked={picked} onPicked={onPicked} first={first} today={today} asks={asks} />
      </View>
    </RisingSheet>
  );
}

function InviteList({ focus, onClose, picked, onPicked, first, today, asks }: Picks & { asks: InviteSend; focus: boolean; onClose: () => void; first: ID[]; today: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { findable, hidden } = useFindable();
  const { users, currentUserId, feedGroups, feedGroupsOn, actions } = useApp();
  const { playWith, following } = useChoices(first, today);
  const { toggle, toggleGroup, canInvite, note, setNote } = useInvitePicks({ picked, onPicked });
  const [query, setQuery] = useState('');
  const [sending, setSending] = useState(false);
  const send = async () => {
    if (sending) return;
    setNote(null);
    setSending(true);
    const failed = await asks.send();
    if (failed) { setSending(false); setNote(failed); }
  };
  const box = useRef<TextInput>(null);
  useEffect(() => {
    if (feedGroupsOn === null) void actions.loadFeedGroups();
    if (!focus) return undefined;
    // Once the page has risen: a keyboard asked for on the way up is dropped on an iPhone.
    const t = setTimeout(() => box.current?.focus(), 350);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The locks the app already knows about are asked about again as the list opens.
  useEffect(() => {
    const locked = actions.lockedNow([...playWith, ...following].map((c) => c.user.id));
    if (locked.length) void actions.recheckFollows(locked);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const term = query.trim().replace(/^@/, '').toLowerCase();
  const matches = (u: User) => `${u.name} ${u.handle}`.toLowerCase().includes(term);
  const known = [...playWith, ...following];
  const found: InviteChoice[] = !term ? [] : [
    ...known.filter((c) => matches(c.user)),
    ...users.filter((u) => findable(u) && matches(u) && !known.some((c) => c.user.id === u.id))
      .sort((a, b) => a.name.localeCompare(b.name)).map((user) => ({ user, why: null, up: false })),
  ].slice(0, 30);
  const groups = (asks.groups ? feedGroups : []).map((g) => ({ g, ids: groupPeople(g, currentUserId, hidden).filter((id) => !asks.taken.has(id)) })).filter((x) => x.ids.length && (!term || x.g.name.toLowerCase().includes(term)));
  const pickedUsers = picked.flatMap((id) => { const u = users.find((x) => x.id === id); return u ? [u] : []; });

  const row = (c: InviteChoice) => {
    const taken = asks.taken.get(c.user.id);
    if (taken) {
      return (
        <View key={c.user.id} accessible accessibilityLabel={`${c.user.name}, ${taken}`} style={styles.row}>
          <Avatar name={c.user.name} seed={c.user.avatarSeed} uri={c.user.avatarUrl} size={44} />
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={1}>{c.user.name}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line} numberOfLines={1}>{taken}</Text>
          </View>
        </View>
      );
    }
    const on = picked.includes(c.user.id);
    const locked = !on && !canInvite(c.user.id);
    return (
      <PersonRow key={c.user.id} choice={c} on={on} locked={locked} onPress={() => { void toggle(c.user); }}>
        {locked ? <Ionicons name="lock-closed" size={14} color={colors.textFaint} /> : null}
        <View style={[styles.tick, on && styles.tickOn]}>{on ? <Ionicons name="checkmark" size={16} color={colors.brandInk} /> : null}</View>
      </PersonRow>
    );
  };
  const part = (title: string, list: InviteChoice[]) => (list.length ? (
    <View key={title}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.partTitle}>{title}</Text>
      {list.map(row)}
    </View>
  ) : null);
  const groupRow = ({ g, ids }: { g: FeedGroup; ids: ID[] }) => {
    const open = ids.filter((id) => findable(users.find((u) => u.id === id)) && canInvite(id));
    const all = open.length > 0 && open.every((id) => picked.includes(id));
    return (
      <Pressable key={g.id} accessibilityRole="checkbox" accessibilityState={{ checked: all }} accessibilityLabel={`Invite everyone in ${g.name}, ${ids.length} ${ids.length === 1 ? 'player' : 'players'}`}
        onPress={() => { void toggleGroup(ids); }} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
        <GroupTile name={g.name} look={g.look} size={44} />
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={1}>{g.name}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{`${ids.length} ${ids.length === 1 ? 'player' : 'players'}`}</Text>
        </View>
        <View style={[styles.pill, styles.pillQuiet, all && styles.pillOn]}>
          {all ? <Ionicons name="checkmark" size={15} color={colors.brand} /> : null}
          <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, styles.pillTextQuiet, all && styles.pillTextOn]}>{all ? 'Added' : 'Add all'}</Text>
        </View>
      </Pressable>
    );
  };
  const nothing = !groups.length && (term ? !found.length : !known.length);
  return (
    <View style={styles.page}>
      <View style={styles.pageHead}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.pageTitle}>Invite players</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close invite players" hitSlop={12} onPress={onClose} style={({ pressed }) => pressed && styles.dim}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
      </View>
      <SearchField ref={box} value={query} onChangeText={setQuery} placeholder="Search players" accessibilityLabel="Find players to invite" />
      {pickedUsers.length ? (
        <View>
          <ScrollView horizontal pointerEvents={sending ? 'none' : 'auto'} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
            {pickedUsers.map((u) => (
              <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={`Take ${u.name} out`} onPress={() => { void toggle(u); }} style={({ pressed }) => [styles.chip, pressed && styles.dim]}>
                <View>
                  <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={48} />
                  <View style={styles.chipX}><Ionicons name="close" size={12} color={colors.bg} /></View>
                </View>
                <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.chipName} numberOfLines={1}>{u.name.split(' ')[0]}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {note ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${note} Dismiss`} onPress={() => setNote(null)} style={styles.note}><Text accessibilityLiveRegion="polite" style={styles.noteText}>{note}</Text></Pressable>
      ) : null}
      <ScrollView pointerEvents={sending ? 'none' : 'auto'} style={styles.list} contentContainerStyle={styles.listIn} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {groups.length ? (
          <View>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.partTitle}>Your groups</Text>
            {groups.map(groupRow)}
          </View>
        ) : null}
        {term ? part('Players', found) : <>{asks.firstTitle ? part(asks.firstTitle, following.filter((c) => first.includes(c.user.id))) : null}{part('People you play with', playWith)}{part('People you follow', asks.firstTitle ? following.filter((c) => !first.includes(c.user.id)) : following)}</>}
        {nothing ? <Text style={[styles.quiet, styles.none]}>{term ? `Nobody matches “${query.trim()}”.` : 'Follow players and they show up here.'}</Text> : null}
        {asks?.link ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Not on CourtSide yet? Send them a link to this hit" onPress={asks.link} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
            <View style={styles.linkDisc}><Ionicons name="paper-plane-outline" size={20} color={colors.text} /></View>
            <View style={styles.words}>
              <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name}>{term ? 'Don’t see them?' : 'Not on CourtSide yet?'}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>Text them a link to this hit</Text>
            </View>
            <View style={[styles.pill, styles.pillQuiet]}><Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, styles.pillTextQuiet]}>Send link</Text></View>
          </Pressable>
        ) : null}
      </ScrollView>
      {asks.line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, styles.sendLine]}>{asks.line}</Text> : null}
      <InkButton label={asks.act ?? (sending ? 'Inviting…' : picked.length ? `Invite ${picked.length} ${picked.length === 1 ? 'player' : 'players'}` : 'Invite')} disabled={!picked.length} loading={sending} onPress={() => { void send(); }} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  faded: { opacity: 0.45 },
  section: { paddingTop: spacing.lg, paddingBottom: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginBottom: spacing.md },
  heading: { ...font('500'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text },
  count: { color: colors.textMuted, fontVariant: ['tabular-nums'] },
  link: { ...typography.bodyStrong, color: colors.brand },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surfaceAlt, marginBottom: spacing.xs },
  searchText: { ...typography.body, fontSize: 16, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm },
  words: { flex: 1, minWidth: 0, gap: 1 },
  linkDisc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  name: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  line: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  lineUp: { color: colors.open, ...font('500') },
  // Invite, as the page's ink button; Added (nothing goes out until Schedule), the brand's pale tint with a tick.
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 36, minWidth: 76, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text },
  pillQuiet: { backgroundColor: colors.surfaceAlt },
  pillOn: { backgroundColor: colors.brandDim },
  pillText: { ...typography.bodyStrong, color: colors.bg },
  pillTextQuiet: { color: colors.text },
  pillTextOn: { color: colors.brand },
  quiet: { ...typography.small, color: colors.textMuted, paddingVertical: spacing.xs },
  none: { paddingTop: spacing.xl, textAlign: 'center' },
  sendLine: { textAlign: 'center', paddingVertical: 0 },
  // The whole list.
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  page: { flex: 1, gap: spacing.md },
  pageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  pageTitle: { ...font('500'), fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.text },
  chips: { gap: spacing.md, paddingTop: 4 },
  chip: { width: 56, alignItems: 'center', gap: 4 },
  chipX: { position: 'absolute', right: -4, top: -4, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  chipName: { ...typography.small, color: colors.text, maxWidth: 56 },
  note: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  noteText: { ...typography.small, color: colors.text, lineHeight: 18 },
  list: { flex: 1 },
  listIn: { paddingBottom: spacing.lg },
  partTitle: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.md, marginBottom: spacing.xs },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  menuTitle: { ...font('500'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: colors.text, marginBottom: spacing.xs },
  menuRow: { paddingVertical: spacing.md },
});
