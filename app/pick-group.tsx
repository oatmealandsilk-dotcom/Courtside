import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DragSheet } from '@/components/DragSheet';
import { SheetTitle } from '@/components/sheet/SheetForm';
import { StillComing } from '@/components/StillComing';
import { Avatar, Button, Field } from '@/components/ui';
import { GROUP_CAP, GroupAvatar, chatPhoto, groupChatOnlyNote, groupLockNote, groupName, isGroupChat, named, othersIn } from '@/features/messages/groups';
import { LockNote } from '@/features/messages/LockNote';
import { chatHit, hitChatName } from '@/features/messages/hitChat';
import { useToday } from '@/components/tennis/month/useDays';
import { DayTile } from '@/features/hits/DayTile';
import { hitEnd } from '@/features/hits/followUp';
import { isPastHitChat } from '@/features/hits/pastHits';
import { plain, sought } from '@/features/search/words';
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
 * they follow, even if you already chat with them one-to-one. A chat that is
 * a hitting group's own takes only people in that group, so someone who isn't
 * gets the group's invite instead (sweep Dec 29: it was refused every time,
 * and the connection was blamed). The sheet waits for the server's yes before
 * it goes, so a no is said here, in a note that stays, and another group can
 * be picked.
 */
export default function PickGroup() {
  const styles = useThemedStyles(styleDefinitions);
  const { user: userId = '' } = useLocalSearchParams<{ user?: string }>();
  const { users, conversations, currentUserId, blockedIds, feedGroups, feedGroupSentInvites, hitRequests, restComing, actions } = useApp();
  useReach();
  const [closeSignal, setCloseSignal] = useState(0);
  const dismiss = () => setCloseSignal((n) => n + 1);
  const [search, setSearch] = useState('');
  // The group they were added or invited to, for the "Added to …" note once this sheet has gone.
  const added = useRef<{ title: string; href: `/messages/${string}` | `/g/${string}` } | null>(null);
  // The group being added to while the server answers, and why the last try didn't go through.
  const [busy, setBusy] = useState<string | null>(null);
  // Off to Players once this sheet has gone (opened with nobody named).
  const looking = useRef(false);
  const [refused, setRefused] = useState<string | null>(null);
  // Groups whose invite didn't go to them just now: their row never says "Invited".
  const [notSent, setNotSent] = useState<string[]>([]);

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

  // Who is in your groups, and who has an invite to one already, as they are now.
  useEffect(() => { if (person) void actions.loadFeedGroups(); }, [person?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = useToday();
  const groups = useMemo(() => {
    if (!currentUserId) return [];
    return conversations
      .filter((c) => isGroupChat(c) && c.participantIds.includes(currentUserId))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map((c) => {
        const people = othersIn(c, users, currentUserId);
        // A hit's chat goes by its day, time and place, as in Messages and New message.
        const hit = chatHit(c, hitRequests);
        const name = hit ? hitChatName(c, hit, users, currentUserId) : groupName(c, users, currentUserId);
        return { conversation: c, people, hit, name, past: isPastHitChat(c, hitRequests), words: plain(`${name} ${people.map((p) => `${p.name} ${p.handle}`).join(' ')}`) };
      });
  }, [conversations, users, currentUserId, hitRequests, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const term = sought(search);
  // A hit long over is under Past hits in Messages: only a search finds its chat here (New message's rule).
  const current = groups.filter((g) => !g.past);
  const shown = term ? groups.filter((g) => g.words.includes(term)) : current;

  // How it went. The sheet closed by hand while it was still going: said as a note, as nobody would have heard.
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const sayDone = (to: NonNullable<typeof added.current>) => showToast({ title: to.title, icon: 'people-outline', href: to.href });
  const finished = (to: NonNullable<typeof added.current>) => { if (gone.current) { sayDone(to); return; } added.current = to; dismiss(); };
  const sayWhy = (words: string) => { if (gone.current) showToast({ title: words, icon: 'alert-circle-outline', long: true }); else setRefused(words); };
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
          if (outcome.ok) { finished({ title: `Added to ${name}`, href: `/messages/${conversationId}` }); return; }
          // The sheet stays, with why, so another group can be picked.
          const label = who?.label ?? first;
          sayWhy(outcome.why === 'teen' ? groupLockNote(who ? [who] : [])
            : outcome.why === 'blocked' ? `${label} can’t be added to ${name}. Try another group.`
            : outcome.why === 'full' ? `${name} is full (${GROUP_CAP} people).`
            : outcome.why === 'linked' ? groupChatOnlyNote(who)
            : `${label} wasn’t added. Check your connection and try again.`);
        });
      },
    });
  };

  // A group's own chat, and they aren't in the group: an invite to it. The server never says who it leaves out or why (a
  // block, their age, an invite they have already), so a yes that reached nobody says only what is true of all of those.
  const invite = (groupId: string, conversationId: string, name: string) => {
    if (!person) return;
    confirm({
      title: `Invite ${first} to ${name}?`,
      message: `This chat is for people in the group, so ${first} gets an invite to join it.`,
      confirmLabel: 'Invite',
      onConfirm: () => {
        setBusy(conversationId);
        setRefused(null);
        void actions.inviteToFeedGroup(groupId, [person.id]).then((out) => {
          setBusy(null);
          if (out.ok && out.invited.includes(person.id)) { finished({ title: `Invited ${first} to ${name}`, href: `/g/${groupId}` }); return; }
          if (out.ok) setNotSent((ids) => [...ids, groupId]);
          sayWhy(out.ok ? `No new invite went to ${who?.label ?? first}. They may have one already, or can’t be invited right now.` : out.error ?? 'That didn’t go through. Check your connection and try again.');
        });
      },
    });
  };

  // Away first, then the note, so a tap on it (it opens the group) never lands on this sheet on its way out.
  const done = () => {
    goBack();
    const pending = added.current;
    if (looking.current) wayOn.findPlayers.onPress();
    if (pending) sayDone(pending);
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
        ) : !person && restComing ? (
          // Most of the players, and your chats, are still on their way: never "isn’t on CourtSide" about someone not read yet.
          <StillComing />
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
              // A group's own chat, and they aren't in that group: they are invited to the group (its chat's 16 don't matter to that).
              const home = conversation.feedGroupId ? feedGroups.find((g) => g.id === conversation.feedGroupId) : undefined;
              const outside = !already && !!home && !home.members.some((m) => m.id === person.id) ? home : undefined;
              const asking = !!outside?.requests.includes(person.id);
              const invited = !!outside && !asking && !notSent.includes(outside.id) && !!feedGroupSentInvites[outside.id]?.includes(person.id);
              const full = !outside && conversation.participantIds.length >= GROUP_CAP;
              const off = already || full || asking || invited || locked || !!busy;
              const sub = busy === conversation.id ? `${outside ? 'Inviting' : 'Adding'} ${first}…`
                : already ? `${first} is already in it`
                : asking ? `${first} asked to join. Answer on the group’s page`
                : invited ? `You invited ${first} already`
                : outside ? `Invite ${first} to the group`
                : full ? `Full · ${GROUP_CAP} people`
                // A named group says who is in it; an unnamed one is already called by its people.
                : conversation.title && people.length ? people.map((p) => p.name.split(' ')[0]).join(', ')
                : `${conversation.participantIds.length} people`;
              return (
                <Pressable
                  key={conversation.id}
                  accessibilityRole="button"
                  accessibilityLabel={off ? `${name}. ${sub}` : outside ? `Invite ${first} to ${name}` : `Add ${first} to ${name}`}
                  accessibilityState={{ disabled: off }}
                  disabled={off}
                  onPress={() => (outside ? invite(outside.id, conversation.id, name) : add(conversation.id, name))}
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

            {!term && !current.length ? restComing ? <StillComing /> : <Text style={styles.note}>You’re not in any groups yet. Start one with {first}.</Text> : null}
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
