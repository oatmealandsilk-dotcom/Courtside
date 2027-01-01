import { useEffect, useMemo, useRef } from 'react';

import type { ID, User } from '@/data/types';
import { useApp, useReach } from '@/store/AppContext';

/** "Only people Dev follows can invite Dev to a group." The rule only, never why. */
export const inviteLockNote = (who: { first: string; label: string }) => `Only people ${who.label} follows can invite ${who.first} to a group.`;

export type Why = 'member' | 'asking' | 'invited' | 'locked' | null;

/** Who can be asked to a group, the likeliest first, and why someone can't be (InvitePeople has the rules in words). No group: one about to be made. */
export function usePeopleToInvite(groupId: ID | null) {
  const { users, followingIds, followEdges, blockedIds, conversations, currentUserId, feedGroups, feedGroupInvitesLive, feedGroupSentInvites, actions } = useApp();
  useReach();
  const here = feedGroups.find((g) => g.id === groupId);
  const inGroup = new Set(here?.members.map((m) => m.id) ?? []);
  // Who was in it as this opened: under everyone you can still invite, or the list began with people already in.
  const atOpen = useRef({ groupId, inGroup });
  // (Another group picked, in the groups welcome: who is in that one.)
  if (atOpen.current.groupId !== groupId) atOpen.current = { groupId, inGroup };
  // Already asking to join (an admin sees the requests): Approve on the group's page lets them in, so not invited too.
  const asking = new Set(here?.requests ?? []);
  const sentHere = new Set(feedGroupInvitesLive ? (groupId ? feedGroupSentInvites[groupId] : undefined) ?? [] : []);

  // Suggested: people you follow who follow you back, then people who follow you; then the rest
  // you follow. In each, the people you talk to most first, then by name; those already in the group last.
  const { suggested, following } = useMemo(() => {
    const recent = [...conversations].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).flatMap((c) => c.participantIds.filter((p) => p !== currentUserId));
    const rank = (u: User) => { const i = recent.indexOf(u.id); return i < 0 ? 9999 : i; };
    const byId = new Map(users.map((u) => [u.id, u]));
    const ok = (u: User | undefined): u is User => !!u && u.id !== currentUserId && !blockedIds.includes(u.id);
    const order = (a: User, b: User) => rank(a) - rank(b) || a.name.localeCompare(b.name);
    const iFollow = new Set(followingIds);
    const followMe = new Set(followEdges.filter((e) => e.followingId === currentUserId).map((e) => e.followerId));
    const mutual = followingIds.filter((id) => followMe.has(id)).map((id) => byId.get(id)).filter(ok).sort(order);
    const fans = [...followMe].filter((id) => !iFollow.has(id)).map((id) => byId.get(id)).filter(ok).sort(order);
    const rest = followingIds.filter((id) => !followMe.has(id)).map((id) => byId.get(id)).filter(ok).sort(order);
    const inLast = (list: User[]) => [...list.filter((u) => !atOpen.current.inGroup.has(u.id)), ...list.filter((u) => atOpen.current.inGroup.has(u.id))];
    return { suggested: inLast([...mutual, ...fans]), following: inLast(rest) };
  }, [users, followingIds, followEdges, blockedIds, conversations, currentUserId, groupId]);
  const people = useMemo(() => [...suggested, ...following], [suggested, following]);
  // The chat locks the app already knows about are asked about again as the step opens.
  useEffect(() => {
    const locked = actions.lockedNow(people.map((u) => u.id));
    if (locked.length) void actions.recheckFollows(locked);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // With real invites the group rule decides (a teen must follow you), as for adding to a chat group;
  // before them, the chat rule (the invite was a chat message).
  const why = (u: User): Why => (inGroup.has(u.id) ? 'member'
    : asking.has(u.id) ? 'asking'
    : sentHere.has(u.id) ? 'invited'
    : !(feedGroupInvitesLive ? actions.canAddToGroup(u.id) : actions.canMessage(u.id)) ? 'locked' : null);
  return { suggested, following, people, why };
}
