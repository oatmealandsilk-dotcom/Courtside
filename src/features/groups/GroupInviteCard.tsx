import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Tappable } from '@/components/Tappable';
import type { FeedGroupCard, ID } from '@/data/types';
import { GroupTile } from '@/features/groups/GroupTile';
import { useIsFocused } from '@/lib/useIsFocused';
import { useApp } from '@/store/AppContext';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';

/*
 * A group invite in a chat (Start a group's last step sends one to each
 * person picked; it is a plain message with the group's link, see
 * inviteMessage): the group's face, its name, how many are in it and how it
 * is joined, and a button-like line. The whole card always opens the group's
 * page (/g/<id>), which says itself if the group has gone. What a group
 * looks like (feed_group_card) is kept while the app is open, for each
 * account, and drawn at once; each time the card comes into view, and on the
 * way back to the chat, it is asked for again quietly, as Head to head does:
 * the first answer used to stay for the whole visit ("Ask to join" after
 * asking, sweep Dec 30). Until the first one comes the card says what the
 * message's own words say.
 */

/** Each group as last answered, by the account that asked and the group. */
const known = new Map<string, FeedGroupCard | null>();

export function GroupInviteCard({ groupId, name: named, sentAt, onLongPress }: { groupId: ID; name: string; sentAt: string; onLongPress?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const { feedGroups, feedGroupsAsked, feedGroupsOn, currentUserId, actions } = useApp();
  const mine = feedGroups.find((g) => g.id === groupId);
  const inIt = !!mine;
  // Back from the group's page: whatever was done there may have changed what the card says.
  const inFront = useIsFocused();
  const key = `${currentUserId ?? ''}:${groupId}`;
  const [card, setCard] = useState<FeedGroupCard | null | undefined>(() => known.get(key));
  const [failed, setFailed] = useState(false);
  // Whether you asked is the app's own answer once it has one, as on the group's page: right at once, also after Cancel.
  const asked = feedGroupsOn ? feedGroupsAsked.some((a) => a.id === groupId) : !!card?.requested;
  const latest = useRef({ asked, feedGroupsOn });
  latest.current = { asked, feedGroupsOn };
  useEffect(() => {
    if (inIt || !inFront) return undefined;
    let live = true;
    setCard(known.get(key));
    actions.feedGroupCard(groupId).then(
      (c) => {
        known.set(key, c);
        if (!live) return;
        setCard(c); setFailed(false);
        // An admin has said yes or no meanwhile: the app's own list of your groups is read again, and the card says so.
        if (c && latest.current.feedGroupsOn && (c.member || c.requested !== latest.current.asked)) void actions.loadFeedGroups().catch(() => undefined);
      },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [key, groupId, inIt, inFront]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = mine?.name ?? card?.name ?? named;
  const look = mine?.look ?? card?.look;
  const count = mine ? mine.members.length : card?.memberCount;
  const gone = card === null && !mine;
  const meta = gone ? 'This group isn’t here anymore'
    : count === undefined ? (failed ? 'Group · tap to open' : 'Group')
    : `${count} ${count === 1 ? 'member' : 'members'} · ${(mine?.ask ?? card?.ask) ? 'Ask to join' : 'Open'}`;
  const cta = mine ? 'Open group' : asked && card?.memberCount !== 0 ? 'Asked to join' : 'View group'; // (Nobody left in it to answer: its page asks again.)
  return (
    <Tappable
      accessibilityRole="link"
      accessibilityLabel={`Group invite: ${name}, ${meta}, sent ${sentAt}`}
      scaleTo={0.97}
      onLongPress={onLongPress}
      onPress={() => router.push({ pathname: '/g/[id]', params: { id: groupId } })}
      style={styles.card}
    >
      <Text style={styles.kind}>Group invite</Text>
      <View style={styles.row}>
        <View style={gone && styles.dim}><GroupTile name={name} look={look} size={44} /></View>
        <View style={styles.words}>
          <Text style={styles.name} numberOfLines={2}>{name}</Text>
          <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
        </View>
      </View>
      {gone ? null : (
        <View style={styles.cta}>
          <Text style={styles.ctaText}>{cta}</Text>
        </View>
      )}
    </Tappable>
  );
}

const styleDefinitions = StyleSheet.create({
  card: {
    width: 248,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  kind: { ...typography.smallStrong, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.small, color: colors.textMuted },
  cta: { height: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  ctaText: { ...typography.smallStrong, ...font('600'), color: colors.text },
  dim: { opacity: 0.5 },
});
