import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DragSheet } from '@/components/DragSheet';
import { SheetTitle } from '@/components/sheet/SheetForm';
import { Avatar, Button, Field } from '@/components/ui';
import { GROUP_CAP, GroupAvatar, chatPhoto, groupLockNote, groupName, isGroupChat, named, othersIn } from '@/features/messages/groups';
import { LockNote } from '@/features/messages/LockNote';
import { chatHit, hitChatName } from '@/features/messages/hitChat';
import { DayTile } from '@/features/hits/DayTile';
import { hitEnd } from '@/features/hits/followUp';
import { isPastHitChat } from '@/features/hits/pastHits';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { confirm } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import { useApp, useReach } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, radius, spacing, typography } from '@/theme';

/** More groups than this and a search box helps find the one. */
const SEARCH_FROM = 7;

/**
 * "Add to group", Instagram's and Snapchat's way: from someone's profile or
 * their card on the map (`?user=<id>`), pick one of your groups and they are
 * in. A group they are already in, or one that is full (GROUP_CAP people),
 * can't be picked. "New group with Mira" starts a fresh one with them
 * already ticked. Anyone in a group can add people; someone not known to be
 * an adult (a teen, or no birthday given yet) can only be added by people
 * they follow, even if you already chat with them one-to-one. The sheet
 * waits for the server's yes before it goes, so a no is said here, in a
 * note that stays, and another group can be picked.
 */
export default function PickGroup() {
  const styles = useThemedStyles(styleDefinitions);
  const { user: userId = '' } = useLocalSearchParams<{ user?: string }>();
  const { users, conversations, currentUserId, blockedIds, feedGroups, hitRequests, actions } = useApp();
  useReach();
  const [closeSignal, setCloseSignal] = useState(0);
  const dismiss = () => setCloseSignal((n) => n + 1);
  const [search, setSearch] = useState('');
  // The group they were added to, for the "Added to …" note once this sheet has gone.
  const added = useRef<{ id: string; name: string } | null>(null);
  // The group being added to while the server answers, and why the last try didn't go through.
  const [busy, setBusy] = useState<string | null>(null);
  // Off to Players once this sheet has gone (opened with nobody named).
  const looking = useRef(false);
  const [refused, setRefused] = useState<string | null>(null);

  const person = users.find((u) => u.id === userId && u.id !== currentUserId);
  // With only a line to say (they left, or you blocked them), the sheet is as tall as that line.
  const [contentH, setContentH] = useState(0);
  const first = person?.name.split(' ')[0] ?? 'them';
  const blocked = !!person && blockedIds.includes(person.id);
  // How the notes name them: a first name, with the @handle when it's shared.
  const who = person ? named(person, users) : undefined;
  // The group rule (no exception for a one-to-one chat you already have): only people they follow can add them.
  const locked = !!person && !blocked && !actions.canAddToGroup(person.id);
  // Locked: ask the server again whether they follow you now (the app's copy
  // is from when it opened); if they do, the lock lifts.
  useEffect(() => { if (person && locked) void actions.reachNow(person.id); }, [person?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    if (!currentUserId) return [];
    return conversations
      .filter((c) => isGroupChat(c) && c.participantIds.includes(currentUserId))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map((c) => {
        const people = othersIn(c, users, currentUserId);
        // A hit's chat goes by its day, time and place, as in Messages and New message.
        const hit = chatHit(c, hitRequests);
        const name = hit ? hitChatName(c, hit) : groupName(c, users, currentUserId);
        return { conversation: c, people, hit, name, past: isPastHitChat(c, hitRequests), words: `${name} ${people.map((p) => `${p.name} ${p.handle}`).join(' ')}`.toLowerCase() };
      });
  }, [conversations, users, currentUserId, hitRequests]);
  const term = search.trim().replace(/^@/, '').toLowerCase();
  // A hit long over is under Past hits in Messages: only a search finds its chat here (New message's rule).
  const current = groups.filter((g) => !g.past);
  const shown = term ? groups.filter((g) => g.words.includes(term)) : current;

  const add = (conversationId: string, name: string) => {
    if (!person) return;
    confirm({
      title: `Add ${first} to ${name}?`,
      message: `Everyone in it will see that you added ${first}.`,
      confirmLabel: 'Add',
      onConfirm: () => {
        setBusy(conversationId);
        setRefused(null);
        void actions.addGroupMembers(conversationId, [person.id]).then((outcome) => {
          setBusy(null);
          if (outcome.ok) { added.current = { id: conversationId, name }; dismiss(); return; }
          // The sheet stays, with why, so another group can be picked.
          const label = who?.label ?? first;
          setRefused(outcome.why === 'teen' ? groupLockNote(who ? [who] : [])
            : outcome.why === 'blocked' ? `${label} can’t be added to ${name}. Try another group.`
            : outcome.why === 'full' ? `${name} is full (${GROUP_CAP} people).`
            : `${label} wasn’t added. Check your connection and try again.`);
        });
      },
    });
  };

  // Away first, then the note, so a tap on it (it opens the group) never lands on this sheet on its way out.
  const done = () => {
    goBack();
    const pending = added.current;
    if (looking.current) wayOn.findPlayers.onPress();
    if (pending) showToast({ title: `Added to ${pending.name}`, icon: 'people-outline', href: `/messages/${pending.id}` });
  };

  // Starting a group goes to New message with them ticked; this sheet makes way for it.
  const newGroup = () => { if (person) router.replace({ pathname: '/messages/new', params: { with: person.id } }); };

  return (
    <DragSheet
      fitContent
      waitForFit contentHeight={contentH || undefined}
      closeSignal={closeSignal}
      onDismissed={done}
      peekFraction={0.62}
      header={<SheetTitle title={person ? `Add ${first} to a group` : 'Add to a group'} line={person ? 'Pick one of your groups' : undefined} onClose={dismiss} />}
    >
      <ScrollView contentContainerStyle={styles.body} onContentSizeChange={(_, h) => setContentH(Math.ceil(h))} keyboardShouldPersistTaps="handled">
        {!person && !userId ? (
          // The link names nobody: nothing has gone wrong with any player, there is just one to pick first.
          <><Text style={styles.note}>Pick a player first. Add to group is in the menu on their profile.</Text><View style={styles.close}><Button label={wayOn.findPlayers.label} full onPress={() => { looking.current = true; dismiss(); }} /></View></>
        ) : !person ? (
          <><Text style={styles.note}>This player isn’t on CourtSide anymore.</Text><View style={styles.close}><Button label="Close" full onPress={dismiss} /></View></>
        ) : blocked ? (
          <Text style={styles.note}>You blocked {first}. Unblock them first to add them to a group.</Text>
        ) : (
          <>
            {locked && who ? <LockNote text={groupLockNote([who])} style={styles.lockedNote} /> : null}
            {refused && !locked ? <LockNote text={refused} tone="alert" onClose={() => setRefused(null)} style={styles.lockedNote} /> : null}

            {groups.length >= SEARCH_FROM ? (
              <View style={styles.search}><Field value={search} onChangeText={setSearch} placeholder="Search your groups" autoCapitalize="none" autoCorrect={false} /></View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`New group with ${person.name}`}
              disabled={locked}
              onPress={newGroup}
              style={(state) => [styles.row, ((state as { hovered?: boolean }).hovered || state.pressed) && styles.rowOn, locked && styles.rowOff]}
            >
              <View style={styles.newFace}>
                <Avatar name={person.name} seed={person.avatarSeed} uri={person.avatarUrl} size={44} />
                <View style={styles.plus}><Ionicons name="add" size={13} color={colors.brandInk} /></View>
              </View>
              <View style={styles.words}>
                <Text style={styles.name} numberOfLines={1}>New group with {first}</Text>
                <Text style={styles.sub} numberOfLines={1}>Pick who else, and give it a name</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </Pressable>

            {shown.map(({ conversation, people, hit, name }) => {
              const already = conversation.participantIds.includes(person.id);
              const full = conversation.participantIds.length >= GROUP_CAP;
              const off = already || full || locked || !!busy;
              const sub = busy === conversation.id ? `Adding ${first}…`
                : already ? `${first} is already in it`
                : full ? `Full · ${GROUP_CAP} people`
                // A named group says who is in it; an unnamed one is already called by its people.
                : conversation.title && people.length ? people.map((p) => p.name.split(' ')[0]).join(', ')
                : `${conversation.participantIds.length} people`;
              return (
                <Pressable
                  key={conversation.id}
                  accessibilityRole="button"
                  accessibilityLabel={off ? `${name}. ${sub}` : `Add ${first} to ${name}`}
                  accessibilityState={{ disabled: off }}
                  disabled={off}
                  onPress={() => add(conversation.id, name)}
                  style={(state) => [styles.row, ((state as { hovered?: boolean }).hovered || state.pressed) && styles.rowOn, off && busy !== conversation.id && styles.rowOff]}
                >
                  {hit ? <DayTile startsAt={hit.startsAt} over={!!hit.cancelled || Date.now() > hitEnd(hit)} />
                    : <GroupAvatar people={people} size={44} photoUrl={chatPhoto(conversation, feedGroups)} name={name} />}
                  <View style={styles.words}>
                    <Text style={styles.name} numberOfLines={1}>{name}</Text>
                    <Text style={styles.sub} numberOfLines={1}>{sub}</Text>
                  </View>
                  {already ? <Ionicons name="checkmark" size={18} color={colors.textFaint} /> : off ? null : <Ionicons name="add-circle-outline" size={22} color={colors.brand} />}
                </Pressable>
              );
            })}

            {!term && !current.length ? <Text style={styles.note}>You’re not in any groups yet. Start one with {first}.</Text> : null}
            {term && !shown.length ? <Text style={styles.note}>No group matches “{search.trim()}”.</Text> : null}
          </>
        )}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  // Dec 22 polish: the rows' own 8 of padding (for their highlight) sits inside 8 here, so each face lines up with the
  // sheet's title at 16 instead of 8 further in; the notes and the search keep the title's 16 with 8 of their own.
  body: { paddingHorizontal: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.xs },
  note: { ...typography.small, color: colors.textMuted, lineHeight: 19, paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  close: { marginHorizontal: spacing.sm },
  lockedNote: { marginBottom: spacing.sm, marginHorizontal: spacing.sm },
  search: { marginHorizontal: spacing.sm },
  // The same rows as New message's list: a face, two lines, and a soft highlight under a finger or the mouse.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  rowOn: { backgroundColor: colors.surfaceAlt },
  rowOff: { opacity: 0.5 },
  newFace: { width: 44, height: 44 },
  plus: {
    position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10,
    backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center',
  },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...typography.body, ...font('600'), color: colors.text },
  sub: { ...typography.small, color: colors.textMuted },
});
