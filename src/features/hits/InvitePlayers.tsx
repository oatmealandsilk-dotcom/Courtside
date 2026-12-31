import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type TextInput } from 'react-native';
import { PickBox, PickMark } from '@/components/PickEase';
import { Press } from '@/components/Press';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InkButton } from '@/components/plain/Plain';
import { RisingSheet } from '@/components/RisingSheet';
import { SearchField } from '@/components/SearchField';
import { StillComing } from '@/components/StillComing';
import { Avatar } from '@/components/ui';
import type { FeedGroup, HitAudience, ID, User } from '@/data/types';
import { GroupTile } from '@/features/groups/GroupTile';
import { chatLockNote, named } from '@/features/messages/groups';
import { useFindable } from '@/features/people/findable';
import { notKnownAdult } from '@/features/players/age';
import { holds, sought } from '@/features/search/words';
import { levelLabel } from '@/lib/badges';
import * as haptics from '@/lib/haptics';
import { useModalSheetBottom } from '@/lib/modalSheet';
import { useApp, useReach } from '@/store/AppContext';
import { byId } from '@/store/byId';
import { TextScale, buttonShape, colors, font, radius, spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { AUDIENCES, EVERYONE_FRIENDS_LINE, INVITE_FIRST_FRIENDS_LINE } from './audience';
import { groupPeople, inviteChoices, type InviteChoice } from './inviteSuggest';
import { HIT_INVITE_MAX } from './WhoSeesFirst';

/*
 * Inviting people to a hit, on Schedule a hit (Dec 28, owner: "to invite ppl it seems kinda hard to find ppl", then "do
 * whatnot optimal"). The likeliest few people sit in the sheet, each with Invite; "See everyone" and the search box open
 * the whole list over it: search, your groups in one tap, the people you play with, everyone you follow. Pictures:
 * /mnt/project-files/hits/easier-invites. Before, it was a sideways row of faces under four long choices.
 *
 * Who can be picked is as before: nobody you are blocked with, and someone the chat rules lock (a teen who doesn't
 * follow you, say) is asked about again on a tap, then says why. Search looks through everyone the app has loaded, as a
 * group chat's Add people does. The server has the last word (invite_to_hit, save_hit_spots).
 */

type Picks = { picked: ID[]; onPicked: React.Dispatch<React.SetStateAction<ID[]>> };

function useInvitePicks({ picked, onPicked }: Picks) {
  const { users, actions, currentUser, followEdges } = useApp();
  useReach();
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
    const known = ids.filter((id) => findable(byId(users).get(id)));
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
  // Someone under 18 already follows people: what puts a player here is their follow back.
  const none = teen ? 'Players you follow who follow you back show up here.' : 'Follow players and they show up here.';
  // (Beside a search box, that too is a way.)
  const noneFound = teen ? none : 'Follow players and they show up here, or search by name.';
  return { toggle, toggleGroup, canInvite, note, setNote, none, noneFound };
}

/** `only`: the people of the one group the hit is for; nobody else can be asked. */
function useChoices(first: ID[], today: boolean, only?: ID[]) {
  const { users, followingIds, conversations, sessionTags, hitRequests, currentUserId } = useApp();
  const { findable } = useFindable();
  return useMemo(() => {
    const all = inviteChoices({ me: currentUserId, users, followingIds: only ? only.filter((id) => id !== currentUserId) : followingIds, findable, conversations, sessionTags, hitRequests, first, today });
    const keep = (list: InviteChoice[]) => (only ? list.filter((c) => only.includes(c.user.id)) : list);
    return { playWith: keep(all.playWith), following: keep(all.following), likely: keep(all.likely) };
  }, [currentUserId, users, followingIds, findable, conversations, sessionTags, hitRequests, first, today, only]);
}

/** One person: their face, name and why they are offered, and at the end whatever the list offers. */
function PersonRow({ choice, on, locked, onPress, children }: { choice: InviteChoice; on: boolean; locked: boolean; onPress: () => void; children: React.ReactNode }) {
  const styles = useThemedStyles(styleDefinitions);
  const { user: u, why, up } = choice;
  const line = locked ? 'Can’t invite yet' : why ?? (levelLabel(u.profile) || `@${u.handle}`);
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Invite ${u.name}, ${line}`} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
      <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={44} grey style={locked ? styles.faded : undefined} />
      <View style={styles.words}>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={1}>{u.name}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, up && !locked && styles.lineUp]} numberOfLines={1}>{line}</Text>
      </View>
      {children}
    </Pressable>
  );
}

/**
 * The likeliest few in the sheet, as faces in a row: a tap adds one (a tick on the face), and See everyone opens the whole list with
 * its search. Anyone picked there shows here first, so every pick can be seen. Dec 28, owner: "hella clean good ui": before,
 * four rows, each with a black button as heavy as Schedule itself.
 */
export function InviteFaces({ picked, onPicked, first, today, only, nudged, onSeeAll }: Picks & {
  first: ID[]; today: boolean; only?: ID[]; nudged: boolean; onSeeAll: () => void;
}) {
  const styles = useThemedStyles(styleDefinitions);
  // As many as fit, none cut off: four on the smallest phones, five on the others.
  const { width } = useWindowDimensions();
  const rows = width < 360 ? 4 : 5;
  const { users, restComing } = useApp();
  const { likely } = useChoices(first, today, only);
  const { toggle, canInvite, note, none } = useInvitePicks({ picked, onPicked });
  // The few stay where they are as you tap Invite: only someone picked elsewhere takes a place, from the last not picked.
  const base = likely.filter((c) => picked.includes(c.user.id) || canInvite(c.user.id)).slice(0, rows);
  const extra = picked.filter((id) => !base.some((c) => c.user.id === id))
    .flatMap((id) => { const known = likely.find((c) => c.user.id === id); const user = byId(users).get(id); return known ? [known] : user ? [{ user, why: null, up: false }] : []; });
  const kept = [...base];
  const shown: InviteChoice[] = [];
  for (const e of extra) {
    if (shown.length + kept.length >= rows) {
      let i = kept.length - 1;
      while (i >= 0 && picked.includes(kept[i].user.id)) i -= 1;
      if (i < 0) break;
      kept.splice(i, 1);
    }
    shown.push(e);
  }
  shown.push(...kept);
  const more = picked.length - shown.filter((c) => picked.includes(c.user.id)).length;
  return (
    <View style={styles.section}>
      <Pressable accessibilityRole="button" accessibilityLabel={shown.length || only ? 'See everyone you can invite' : 'Search for players to invite'} onPress={onSeeAll} style={({ pressed }) => [styles.inviteHead, pressed && styles.dim]}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.heading}>Invite</Text>
        <Text maxFontSizeMultiplier={TextScale.TITLE} style={[styles.seeAll, nudged && styles.seeAllNudged]}>{shown.length || only ? 'See everyone' : 'Search'}</Text>
      </Pressable>
      <View style={[styles.facesRow, shown.length < rows && styles.facesFew]}>
        {shown.map(({ user: u, why }) => {
          const on = picked.includes(u.id);
          return (
            <Pressable key={u.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`Invite ${u.name}, ${why ?? (levelLabel(u.profile) || `@${u.handle}`)}`}
              onPress={() => { void toggle(u); }} style={({ pressed }) => [styles.faceCell, pressed && styles.dim]}>
              <PickBox style={[styles.faceRing, on && { borderColor: colors.text }]}>
                <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={48} grey />
                {on ? <View style={styles.faceTick}><Ionicons name="checkmark" size={12} color={colors.bg} /></View> : null}
              </PickBox>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.faceName, on && styles.faceNameOn]}>{u.name.split(' ')[0]}</Text>
            </Pressable>
          );
        })}
      </View>
      {/* (Nothing said while most of the players are still on their way.) */}
      {!shown.length && !restComing ? <Text style={styles.quiet}>{only ? 'Nobody else is in this group yet.' : none}</Text> : null}
      {more > 0 ? <Text style={styles.quiet}>{`and ${more} more added`}</Text> : null}
      {note ? <Text accessibilityLiveRegion="polite" style={styles.quiet}>{note}</Text> : null}
    </View>
  );
}

/**
 * For a hit already up (HitSeats' open spots): the button sends the invites. `send` answers '' once they went (and closes
 * the list itself), or why they didn't. `taken`: who can't be picked again, and why ("Already in"). `line`: what an
 * invite does, over the button.
 */
export type InviteSend = { send: () => Promise<string>; taken: Map<ID, string>; line?: string; /** Sends the hit's link outside the app, for someone who isn't on CourtSide. */ link?: () => void };

/** The whole list, over the sheet. What you tick counts at once; the button only closes it (or, with `asks`, sends them). */
export function InvitePlayersPage({ visible, focus, onClose, picked, onPicked, first, today, only, asks }: Picks & { asks?: InviteSend; visible: boolean; /** Opened from the search box: the keyboard comes up with it. */ focus: boolean; onClose: () => void; first: ID[]; today: boolean; only?: ID[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bottom = useModalSheetBottom(visible, Math.max(insets.bottom, spacing.lg));
  const close = () => { Keyboard.dismiss(); onClose(); };
  return (
    <RisingSheet visible={visible} onClose={close} closeLabel="Close invite players" sheetStyle={styles.sheet}>
      <View style={{ height: height - insets.top - spacing.md, paddingBottom: bottom }}>
        <InviteList key={String(visible)} focus={visible && focus} onClose={close} picked={picked} onPicked={onPicked} first={first} today={today} only={only} asks={asks} />
      </View>
    </RisingSheet>
  );
}

function InviteList({ focus, onClose, picked, onPicked, first, today, only, asks }: Picks & { asks?: InviteSend; focus: boolean; onClose: () => void; first: ID[]; today: boolean; only?: ID[] }) {
  const styles = useThemedStyles(styleDefinitions);
  const { findable, hidden } = useFindable();
  const { users, currentUserId, feedGroups, feedGroupsOn, restComing, actions } = useApp();
  useReach();
  const { playWith, following } = useChoices(first, today, only);
  const { toggle, toggleGroup, canInvite, note, setNote, noneFound } = useInvitePicks({ picked, onPicked });
  const [query, setQuery] = useState('');
  const [sending, setSending] = useState(false);
  const send = async () => {
    if (!asks || sending) return;
    setNote(null);
    setSending(true);
    const failed = await asks.send();
    if (failed) { setSending(false); setNote(failed); }
  };
  const box = useRef<TextInput>(null);
  useEffect(() => {
    if (!focus) return undefined;
    // Once the page has risen: a keyboard asked for on the way up is dropped on an iPhone.
    const t = setTimeout(() => box.current?.focus(), 350);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (currentUserId && feedGroupsOn === null) void actions.loadFeedGroups(); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // The locks the app already knows about are asked about again as the list opens.
  useEffect(() => {
    const locked = actions.lockedNow([...playWith, ...following].map((c) => c.user.id));
    if (locked.length) void actions.recheckFollows(locked);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const term = sought(query);
  const matches = (u: User) => holds(`${u.name} ${u.handle}`, term);
  const known = [...playWith, ...following];
  const found: InviteChoice[] = !term ? [] : [
    ...known.filter((c) => matches(c.user)),
    ...users.filter((u) => findable(u) && matches(u) && (!only || only.includes(u.id)) && !known.some((c) => c.user.id === u.id))
      .sort((a, b) => a.name.localeCompare(b.name)).map((user) => ({ user, why: null, up: false })),
  ].slice(0, 30);
  const groups = (only ? [] : feedGroups).map((g) => ({ g, ids: groupPeople(g, currentUserId, hidden).filter((id) => !asks?.taken.has(id)) })).filter((x) => x.ids.length && holds(x.g.name, term));
  const pickedUsers = picked.flatMap((id) => { const u = byId(users).get(id); return u ? [u] : []; });

  const row = (c: InviteChoice) => {
    const taken = asks?.taken.get(c.user.id);
    if (taken) {
      return (
        <View key={c.user.id} accessible accessibilityLabel={`${c.user.name}, ${taken}`} style={styles.row}>
          <Avatar name={c.user.name} seed={c.user.avatarSeed} uri={c.user.avatarUrl} size={44} grey />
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
        <PickBox style={[styles.tick, on && styles.tickOn]}><PickMark on={on}><Ionicons name="checkmark" size={16} color={colors.bg} /></PickMark></PickBox>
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
    const open = ids.filter((id) => findable(byId(users).get(id)) && canInvite(id));
    const all = open.length > 0 && open.every((id) => picked.includes(id));
    // Nobody in it can be asked yet: said as a person's row says it, not with an Add all that only answers no.
    const locked = !open.length;
    return (
      <Pressable key={g.id} accessibilityRole="checkbox" accessibilityState={{ checked: all }} accessibilityLabel={`Invite everyone in ${g.name}, ${locked ? 'Can’t invite yet' : `${ids.length} ${ids.length === 1 ? 'player' : 'players'}`}`}
        onPress={() => { void toggleGroup(ids); }} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
        <View style={locked ? styles.faded : undefined}><GroupTile name={g.name} look={g.look} size={44} /></View>
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.name} numberOfLines={1}>{g.name}</Text>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.line}>{locked ? 'Can’t invite yet' : `${ids.length} ${ids.length === 1 ? 'player' : 'players'}`}</Text>
        </View>
        {locked ? <><Ionicons name="lock-closed" size={14} color={colors.textFaint} /><View style={styles.tick} /></> : (
          <View style={[styles.pill, styles.pillQuiet, all && styles.pillOn]}>
            {all ? <Ionicons name="checkmark" size={15} color={colors.text} /> : null}
            <Text maxFontSizeMultiplier={TextScale.CHROME} style={[styles.pillText, styles.pillTextQuiet, all && styles.pillTextOn]}>{all ? 'Added' : 'Add all'}</Text>
          </View>
        )}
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
                  <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={48} grey />
                  <View style={styles.chipX}><Ionicons name="close" size={12} color={colors.bg} /></View>
                </View>
                <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.chipName} numberOfLines={1}>{u.name.split(' ')[0]}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {note ? (
        <Press accessibilityRole="button" accessibilityLabel={`${note} Dismiss`} onPress={() => setNote(null)} style={styles.note}><Text accessibilityLiveRegion="polite" style={styles.noteText}>{note}</Text></Press>
      ) : null}
      <ScrollView pointerEvents={sending ? 'none' : 'auto'} style={styles.list} contentContainerStyle={styles.listIn} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {groups.length ? (
          <View>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.partTitle}>Your groups</Text>
            {groups.map(groupRow)}
          </View>
        ) : null}
        {term ? part('Players', found) : <>{part('People you play with', playWith)}{part(only ? 'In the group' : 'People you follow', following)}</>}
        {nothing && restComing ? <StillComing /> : nothing ? <Text style={[styles.quiet, styles.none]}>{term ? `Nobody matches “${query.trim()}”.` : only ? 'Nobody else is in this group yet.' : noneFound}</Text> : null}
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
      {asks ? (
        <>
          {asks.line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quiet, styles.sendLine]}>{asks.line}</Text> : null}
          <InkButton label={sending ? 'Inviting…' : picked.length ? `Invite ${picked.length} ${picked.length === 1 ? 'player' : 'players'}` : 'Invite'} disabled={!picked.length} loading={sending} onPress={() => { void send(); }} />
        </>
      ) : <InkButton label={picked.length ? `Done · ${picked.length} added` : 'Done'} onPress={onClose} />}
    </View>
  );
}

/* ------------------------- Who else can join ------------------------------ */

/** The three answers once inviting is its own part: anyone (with a spot kept for whoever you invite), your invites first, or only them. */
export const whoElse = (forFriends: boolean): { value: Exclude<HitAudience, 'save_spot'>; title: string; line: string }[] => [
  { value: 'everyone', title: forFriends ? 'Friends' : 'Anyone', line: `${forFriends ? EVERYONE_FRIENDS_LINE : 'Anyone sees it in Open hits and on the map.'} People you invite get a spot saved for up to 3 hours.` },
  ...AUDIENCES.flatMap((a) => (a.value === 'invite_first' || a.value === 'invite_only' ? [{ value: a.value, title: a.title, line: forFriends && a.value === 'invite_first' ? INVITE_FIRST_FRIENDS_LINE : a.line }] : [])),
];

const WHO_SHORT: Record<Exclude<HitAudience, 'save_spot'>, string> = { everyone: 'Anyone', invite_first: 'Invites first', invite_only: 'Invites only' };

/**
 * Who can join, as answers for its line on the sheet (HitForm1's PickRow). What one leads to is said once, under Schedule.
 * `groups`: the ones you can keep the hit to (features/hits/groupHit; three at most), an answer each, right after Anyone:
 * everyone sees those too.
 */
export const whoOptions = (forFriends: boolean, groups: FeedGroup[] = []): { value: string; words: string; a11y: string }[] => {
  const [anyone, ...invites] = whoElse(forFriends).map((o) => { const words = o.value === 'everyone' ? o.title : WHO_SHORT[o.value]; return { value: o.value as string, words, a11y: `${words}. ${o.line}` }; });
  return [anyone, ...groups.map((g) => ({ value: `${GROUP_ANSWER}${g.id}`, words: `Only ${g.name}`, a11y: `Only ${g.name}. Everyone sees it and who’s going. Only the group can join.` })), ...invites];
};
const GROUP_ANSWER = 'group:';
/** The answer chosen. A group you have left since is no answer: the line asks again. */
export const whoValue = (audience: HitAudience, group: ID | null): string => (group ? `${GROUP_ANSWER}${group}` : audience === 'save_spot' ? 'everyone' : audience);
/** The group an answer is for; none, and it is a HitAudience. */
export const groupOfWho = (answer: string): ID | null => (answer.startsWith(GROUP_ANSWER) ? answer.slice(GROUP_ANSWER.length) : null);

const styleDefinitions = StyleSheet.create({
  dim: { opacity: PRESS_DIM },
  faded: { opacity: 0.45 },
  section: { gap: 2 },
  heading: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.text },
  inviteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  seeAll: { ...typography.body, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colors.textMuted },
  seeAllNudged: { ...font('600'), color: colors.text },
  // Added: a ring and a tick in ink.
  // Fewer than a row's worth (a small group): together at the start, not stretched across it.
  facesFew: { justifyContent: 'flex-start', gap: spacing.md },
  facesRow: { flexDirection: 'row', justifyContent: 'space-between' },
  faceCell: { width: 54, alignItems: 'center', gap: 4 },
  faceRing: { padding: 2, borderRadius: 28, borderWidth: 2, borderColor: 'transparent' },
  faceTick: { position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  faceName: { ...typography.small, color: colors.textMuted, maxWidth: 54 },
  faceNameOn: { ...font('600'), color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm },
  words: { flex: 1, minWidth: 0, gap: 1 },
  linkDisc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  name: { ...font('600'), fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  line: { ...typography.small, fontSize: 14, lineHeight: 19, color: colors.textMuted },
  lineUp: { color: colors.open, ...font('500') },
  // Invite, as the page's ink button; Added (nothing goes out until Schedule), the brand's pale tint with a tick.
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 36, minWidth: 76, paddingHorizontal: 14, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.text },
  pillQuiet: { backgroundColor: colors.surfaceAlt },
  pillOn: { backgroundColor: colors.surfaceAlt },
  pillText: { ...typography.bodyStrong, color: colors.bg },
  pillTextQuiet: { color: colors.text },
  pillTextOn: { color: colors.text },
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
  tickOn: { backgroundColor: colors.text, borderColor: colors.text },
});
