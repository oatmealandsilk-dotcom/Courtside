import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { PersonRow } from '@/components/PersonRow';
import { PeopleSkeleton } from '@/components/Skeleton';
import { StillComing } from '@/components/StillComing';
import { EmptyState, Screen } from '@/components/ui';
import type { User } from '@/data/types';
import { canReadContacts } from '@/features/contacts/phoneContacts';
import { CONTACTS_LABEL, CONTACTS_NOTE } from '@/features/invite/friendsWords';
import { openPlayer } from '@/features/navigation/openPlayer';
import { useFindable } from '@/features/people/findable';
import { useSuggestedPlayers, type SuggestionKind } from '@/features/people/suggestions';
import { goBack } from '@/lib/goBack';
import { wayOn } from '@/lib/wayOn';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';

/*
 * Find players (Dec 17, discoverPeople's FIND_PLAYERS_PAGE; owner: "add a bit more places to find new peple to follow").
 * One page of players you might like to follow, in short groups, each person in one group only: Follows you, People you
 * know (liked, commented or chatted with you), Followed by people you follow, In your town, Your level, New on
 * CourtSide, then More players. A row is the face, the name and level, why they are here and Follow; the row opens
 * their profile. A group with nobody in it is not drawn; with nobody at all, the ways to bring people you already play
 * with (your contacts on a phone, an invite).
 *
 * Who may be on it is the suggestions' own rule (src/features/people/suggestions.ts), unchanged: never you, anyone
 * blocked either way, a suspended account or anyone muted; a teen is never put in front of an adult stranger and a teen
 * sees only the people who follow them. New on CourtSide is the server's own list (new_on_courtside: never a teen to an
 * adult stranger, never under 16). A town shows only as "Plays in Cary", never a distance, a court or a map.
 *
 * Given `ids` (and a `title`), the page is a plain list of those people instead: a court page's "and 3 others", an
 * alert about several friends. Only people the app already showed there, through the same findable rule.
 */

/** How many people the page may ask the server about (open_to_you): more than a row's 24, still well inside the day's 300. */
const ASK_AT_MOST = 40;
/** Rows a group shows before its Show all. */
const SHOWN = 5;
/** How long the page waits on the server's answers before it says there is nobody to suggest. */
const WAIT_MS = 1500;

type Group = 'follows' | SuggestionKind;
const GROUPS: { key: Group; title: string }[] = [
  { key: 'follows', title: 'Follows you' },
  { key: 'interacted', title: 'People you know' },
  { key: 'friend', title: 'Followed by people you follow' },
  { key: 'town', title: 'In your town' },
  { key: 'level', title: 'Your level' },
  { key: 'new', title: 'New on CourtSide' },
  { key: 'other', title: 'More players' },
];

interface Row { user: User; reason: string }

export default function FindPlayers() {
  const params = useLocalSearchParams<{ ids?: string; title?: string }>();
  if (params.ids !== undefined) return <ListOf ids={params.ids.split(',').filter(Boolean)} title={params.title || 'Players'} />;
  return <Suggested />;
}

/** The groups of players to follow. */
function Suggested() {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId, followingIds, followEdges, followRequests, mutedIds, newOnCourtside, restComing, actions } = useApp();
  const { findable } = useFindable();
  // Followed here: kept where they are, saying Following, rather than leaving under the finger.
  const [kept, setKept] = useState<string[]>([]);
  const keep = (id: string) => setKept((k) => (k.includes(id) ? k : [...k, id]));
  // The people you follow as the page opened: a follow made here does not reshuffle the groups under the finger.
  const [friendsOf] = useState(() => followingIds);
  const suggested = useSuggestedPlayers({ keep: kept, exclude: mutedIds, friendsOf, askAtMost: ASK_AT_MOST });
  const { loadNewOnCourtside } = actions;
  useEffect(() => { if (currentUserId) void loadNewOnCourtside(); }, [currentUserId, loadNewOnCourtside]);
  const [waited, setWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), WAIT_MS); return () => clearTimeout(t); }, []);
  const [open, setOpen] = useState<Group[]>([]);

  const groups = useMemo(() => {
    const followsMe = new Set(followEdges.filter((e) => e.followingId === currentUserId).map((e) => e.followerId));
    const asked = new Set(followRequests.filter((r) => r.fromId === currentUserId).map((r) => r.toId));
    const keptSet = new Set(kept);
    const placed = new Set<string>();
    const by = new Map<Group, Row[]>(GROUPS.map((g) => [g.key, []]));
    const put = (group: Group, row: Row) => { placed.add(row.user.id); by.get(group)?.push(row); };
    for (const { user, reason, kind } of suggested) {
      if (!keptSet.has(user.id) && (followingIds.includes(user.id) || asked.has(user.id))) continue;
      const group: Group = followsMe.has(user.id) ? 'follows' : kind === 'coach' ? 'other' : kind;
      // The reason line, less what the group's title already says (the level shows in its colour beside the name).
      const said = kind === 'level' || kind === 'new' || kind === 'other' || (kind === 'town' && group === 'town') ? '' : kind === 'coach' ? 'Coach' : reason;
      put(group, { user, reason: said });
    }
    // New on CourtSide: also the server's own list of who joined lately (its rules decide who), anyone not placed yet.
    const byId = new Map(users.map((u) => [u.id, u]));
    for (const r of newOnCourtside ?? []) {
      const user = byId.get(r.userId);
      if (!findable(user) || user.suspended || placed.has(user.id) || mutedIds.includes(user.id)) continue;
      if (!keptSet.has(user.id) && (followingIds.includes(user.id) || asked.has(user.id))) continue;
      put('new', { user, reason: '' });
    }
    return GROUPS.flatMap((g) => { const rows = by.get(g.key) ?? []; return rows.length ? [{ ...g, rows }] : []; });
  }, [suggested, followEdges, followRequests, currentUserId, followingIds, kept, users, newOnCourtside, findable, mutedIds]);

  return (
    <Screen title="Find players" compactTitle onBack={() => goBack()}>
      {groups.length ? (
        <View style={styles.bleed}>
          {groups.map((g, gi) => {
            const all = open.includes(g.key);
            const rows = all ? g.rows : g.rows.slice(0, SHOWN);
            return (
              <View key={g.key} style={gi > 0 ? styles.gapAbove : undefined}>
                <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={styles.headTitle}>{g.title}</Text>
                {rows.map((r, i) => (
                  <PersonRow key={r.user.id} user={r.user} reason={r.reason || undefined} first={i === 0} onPress={() => openPlayer(r.user.id, currentUserId)} onFollowed={keep} back={g.key === 'follows'} />
                ))}
                {g.rows.length > SHOWN ? (
                  <Press accessibilityRole="button" accessibilityState={{ expanded: all }} onPress={() => setOpen((o) => (all ? o.filter((k) => k !== g.key) : [...o, g.key]))} style={styles.more}>
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.moreText}>{all ? 'Fewer' : `Show all (${g.rows.length})`}</Text>
                  </Press>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : !waited ? (
        <PeopleSkeleton />
      ) : restComing ? (
        // Most of the players are still on their way: not nobody.
        <StillComing />
      ) : (
        // Nobody to suggest (a teen nobody follows yet, say): the ways to bring the people you already play with.
        <View style={styles.bleed}>
          <View style={styles.noneHead}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} accessibilityRole="header" style={styles.noneTitle}>No players to suggest yet</Text>
            <Text maxFontSizeMultiplier={TextScale.BODY} style={styles.noneLine}>Bring the people you already play with.</Text>
          </View>
          {canReadContacts() ? (
            <LinkRow icon="people" label={CONTACTS_LABEL} note={CONTACTS_NOTE} onPress={() => router.push('/find-contacts')} />
          ) : null}
          <LinkRow icon="paper-plane-outline" label="Invite a hitting partner" note="Send them your link to CourtSide." onPress={() => router.push('/invite')} first={!canReadContacts()} />
        </View>
      )}
    </Screen>
  );
}

/** One way onward on the empty page: a round mark, what it does, one line under it. */
function LinkRow({ icon, label, note, onPress, first = true }: { icon: keyof typeof Ionicons.glyphMap; label: string; note: string; onPress: () => void; first?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}>
      <View style={styles.circle}><Ionicons name={icon} size={20} color={colors.brand} /></View>
      <View style={[styles.linkBody, !first && styles.rule]}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkName} numberOfLines={1}>{label}</Text>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.linkNote} numberOfLines={2}>{note}</Text>
      </View>
    </Pressable>
  );
}

/** A plain list of the people given (a court page's "and 3 others", an alert about several friends). */
function ListOf({ ids, title }: { ids: string[]; title: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId, restComing } = useApp();
  const { findable } = useFindable();
  const people = useMemo(() => {
    const byId = new Map(users.map((u) => [u.id, u]));
    return ids.flatMap((id) => { const u = byId.get(id); return findable(u) ? [u] : []; });
  }, [ids, users, findable]);
  return (
    <Screen title={title} compactTitle onBack={() => goBack()}>
      {people.length ? (
        <View style={styles.bleed}>
          {people.map((u, i) => <PersonRow key={u.id} user={u} first={i === 0} onPress={() => openPlayer(u.id, currentUserId)} />)}
        </View>
      ) : restComing && ids.length ? <StillComing /> : <EmptyState icon="people-outline" title="No one to show" action={wayOn.findPlayers} />}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  // The rows bring their own side room (PersonRow), so the page's margins are given back to them.
  bleed: { marginHorizontal: -spacing.lg },
  headTitle: { ...typography.heading, color: colors.text, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  gapAbove: { marginTop: spacing.xl },
  more: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
  moreText: { ...typography.smallStrong, color: colors.brand },
  noneHead: { gap: spacing.xs, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  noneTitle: { ...typography.heading, color: colors.text },
  noneLine: { ...typography.body, color: colors.textMuted },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg },
  linkPressed: { backgroundColor: colors.surfaceAlt },
  linkBody: { flex: 1, minWidth: 0, minHeight: 60, paddingVertical: spacing.sm, paddingRight: spacing.lg, justifyContent: 'center', gap: 2 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  circle: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  linkName: { ...font('500'), fontSize: 16, lineHeight: 21, color: colors.text },
  linkNote: { ...typography.small, color: colors.textFaint },
});
