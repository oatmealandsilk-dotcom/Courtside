import { useMemo } from 'react';

import type { User } from '@/data/types';
import { useDiscoverPeople } from '@/features/people/discoverPeople';
import { useFindable } from '@/features/people/findable';
import { notKnownAdult } from '@/features/players/age';
import { levelsClose } from '@/lib/badges';
import { useApp } from '@/store/AppContext';

/** What a post is, said in a reason line: "Liked your clip". */
const POST_WORD: Record<string, string> = { clip: 'clip', match: 'match', session: 'session', note: 'post', gear: 'post', milestone: 'post' };

/**
 * Which kind of reason put someone on the list, so a page can group them (the Find players page): something they did
 * with you, followed by someone you know, a coach, your town (or the town of the profile you are on), your level, new
 * on CourtSide, or none of those.
 */
export type SuggestionKind = 'interacted' | 'friend' | 'coach' | 'town' | 'level' | 'new' | 'other';

export interface Suggestion { user: User; reason: string; kind: SuggestionKind }

const DAY_MS = 86_400_000;
/** Better order (discoverPeople's BETTER_ORDER): joined this recently counts as new, posted this recently as active. */
const NEW_DAYS = 14;
const ACTIVE_DAYS = 30;
/** The most-followed accounts, put a little lower so the same few faces do not lead every list (Dec 16: the top 10 hold 45% of all follows). */
const MOST_FOLLOWED = 10;

/** A steady number in [0, 1) for one person, one viewer and one day: the same list all day, a different mix tomorrow. */
function dailyMix(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

/** "Raleigh, NC" → "Raleigh": two players in the same town share this. */
const townOf = (location: string) => location.split(',')[0].trim();

/**
 * At most this many people a list asks the server about (open_to_you, which
 * counts toward the day's 300 people asked about, migration 109). More than
 * any strip shows (10 at most), and the same people day to day, so it never
 * eats into what chats, groups and tags need.
 */
const ASK_AT_MOST = 24;

/**
 * Players you might know, best first: people you have talked to or who
 * liked or commented on your posts, then people who play where you do (or,
 * given `near`, in the town of the profile you are looking at), then
 * coaches. Never you, anyone blocked either way, a suspended account (see
 * useFindable), anyone in `exclude`, or anyone you already follow, except
 * those in `keep`: followed from the very strip showing them, so they stay
 * put saying Following, the way Instagram does (vanishing on the tap read as
 * the tap failing).
 *
 * The teen rule (Instagram's teen accounts): nobody is put in front of a
 * stranger the teen rules keep them from. Someone who follows you can
 * always be suggested (a follow back). Anyone else only to someone known to
 * be an adult, and only when the server says that adult may reach them
 * (open_to_you: they are known to be an adult, or they follow you), the
 * same answer as a new chat; until it answers, they are not shown. So a
 * teen is never suggested to an adult stranger, and a teen (or an account
 * with no birthday yet) is suggested only the people who follow them. The
 * app never learns anyone's age to do this, only that yes or no.
 */
export function useSuggestedPlayers({ keep = [], near, exclude = [], friendsOf = [], off = false, askAtMost = ASK_AT_MOST }: { keep?: string[]; near?: string; exclude?: string[]; /** People whose follows come first, "Followed by Om" (setup's People you may know: whoever invited you, then those you follow). Who may be shown is unchanged. */ friendsOf?: string[]; /** Nothing to show (a list behind a flag that is off, or resting): works nothing out and asks the server about nobody. */ off?: boolean; /** How many people the server may be asked about (a whole page of players asks about more than a row: discoverPeople's Find players page). */ askAtMost?: number } = {}): Suggestion[] {
  const { users, posts, comments, conversations, currentUserId, followingIds, followEdges, openness, agesOnProfiles, actions } = useApp();
  const { findable } = useFindable();
  // Better order (discoverPeople's BETTER_ORDER, admins first): who may be shown is unchanged, only the order and a reason more.
  const { betterOrder } = useDiscoverPeople();
  const keepKey = keep.join(',');
  const excludeKey = exclude.join(',');
  const friendsKey = friendsOf.join(',');
  return useMemo(() => {
    if (off || !currentUserId) return [];
    const me = users.find((u) => u.id === currentUserId);
    const following = new Set(followingIds);
    const followsMe = new Set(followEdges.filter((e) => e.followingId === currentUserId).map((e) => e.followerId));
    const kept = new Set(keepKey ? keepKey.split(',') : []);
    const left = new Set(excludeKey ? excludeKey.split(',') : []);
    const interacted = new Set<string>();
    // What they actually did, for the reason line (Oct 24: "Interacted with you" read as a robot's words); the first thing found wins.
    const did = new Map<string, string>();
    for (const post of posts) {
      if (post.authorId === currentUserId) post.likedBy.forEach((id) => { interacted.add(id); if (!did.has(id)) did.set(id, `Liked your ${POST_WORD[post.kind] ?? 'post'}`); });
      else if (post.likedBy.includes(currentUserId)) { interacted.add(post.authorId); if (!did.has(post.authorId)) did.set(post.authorId, `You liked their ${POST_WORD[post.kind] ?? 'post'}`); }
    }
    const postById = new Map(posts.map((p) => [p.id, p]));
    for (const comment of comments) {
      const post = postById.get(comment.postId);
      if (post?.authorId === currentUserId) { interacted.add(comment.authorId); if (!did.has(comment.authorId)) did.set(comment.authorId, `Commented on your ${POST_WORD[post.kind] ?? 'post'}`); }
    }
    // Someone you have a chat with (one-to-one or a group): "In a chat with you", unless something they did was already found.
    for (const conversation of conversations) conversation.participantIds.forEach((id) => { interacted.add(id); if (id !== currentUserId && !did.has(id)) did.set(id, 'In a chat with you'); });
    const myTown = me ? townOf(me.location) : '';
    const theirTown = near ? townOf(near) : '';
    // Who each of `friendsOf` follows, so a friend of theirs reads "Followed by Om" (the first of them to follow).
    const via = new Map<string, string>();
    (friendsKey ? friendsKey.split(',') : []).forEach((friendId) => {
      const name = users.find((u) => u.id === friendId)?.name.split(' ')[0];
      if (!name) return;
      followEdges.forEach((e) => { if (e.followerId === friendId && !via.has(e.followingId)) via.set(e.followingId, name); });
    });
    // Better order: your level (within half an NTRP level, on the one ladder every scale shares: levelsClose), new
    // players, people who posted lately, the most-followed few a little lower, and a steady daily mix for the rest, so
    // a brand-new player's lists are not simply the order the app loaded everyone in.
    const now = Date.now();
    const myLevel = betterOrder && me && me.profile.rating > 0 ? me.profile : null;
    const active = new Set<string>();
    const mostFollowed = new Set<string>();
    const today = new Date(now).toISOString().slice(0, 10);
    if (betterOrder) {
      const since = now - ACTIVE_DAYS * DAY_MS;
      for (const post of posts) if (Date.parse(post.createdAt) >= since) active.add(post.authorId);
      [...users].filter((u) => u.followers > 0).sort((a, b) => b.followers - a.followers).slice(0, MOST_FOLLOWED).forEach((u) => mostFollowed.add(u.id));
    }
    const ranked = users
      // Never a suspended account, an admin's lists included (useFindable lets an admin find one, to review it, not to follow it).
      .filter((u) => findable(u) && !u.suspended && !left.has(u.id) && (!following.has(u.id) || kept.has(u.id)))
      .map((user) => {
        const town = townOf(user.location);
        const local = !!town && town === myTown;
        const sameAsThem = !!town && town === theirTown;
        const friendName = via.get(user.id);
        const level = !!myLevel && user.profile.rating > 0 && levelsClose(myLevel, user.profile);
        const fresh = betterOrder && Date.parse(user.joinedAt) >= now - NEW_DAYS * DAY_MS;
        // The real reason, always (Oct 27, owner: "show real reason" for the vague "Knows you").
        const [reason, kind]: [string, SuggestionKind] = interacted.has(user.id) ? [did.get(user.id) ?? 'Knows you', 'interacted']
          : friendName ? [`Followed by ${friendName}`, 'friend']
          : user.isCoach ? ['Coach on CourtSide', 'coach']
          : local || sameAsThem ? [`Plays in ${town}`, 'town']
          : level ? ['Your level', 'level']
          : fresh ? ['New on CourtSide', 'new']
          : ['Suggested for you', 'other'];
        const score = (interacted.has(user.id) ? 2 : 0) + (friendName ? 3 : 0) + (local ? 1 : 0) + (sameAsThem ? 1 : 0) + (user.isCoach ? 0.5 : 0)
          + (betterOrder ? (level ? 1 : 0) + (fresh ? 0.5 : 0) + (active.has(user.id) ? 0.5 : 0) - (mostFollowed.has(user.id) ? 0.75 : 0) : 0);
        return { user, reason, kind, score, mix: betterOrder ? dailyMix(`${currentUserId}:${today}:${user.id}`) : 0 };
      })
      .sort((a, b) => b.score - a.score || a.mix - b.mix);
    // Who may be shown (see above): a follow back always; anyone else only to
    // a known adult the server lets reach them, asked about the best few only.
    const adult = !!me && !notKnownAdult(me);
    let asked = 0;
    const shown: Suggestion[] = [];
    for (const { user, reason, kind } of ranked) {
      if (followsMe.has(user.id)) { shown.push({ user, reason, kind }); continue; }
      if (!adult || asked >= askAtMost) continue;
      asked += 1;
      // canAddToGroup asks the server (and, before migration 64 or in the
      // demo, goes by age). An answer of "won't say" (past the day's limit,
      // say) leaves a chat to the server's own check, but is not a yes here:
      // only a plain yes puts someone in front of you.
      const told = openness[user.id];
      if (actions.canAddToGroup(user.id) && (!told || told.chat === true)) shown.push({ user, reason, kind });
    }
    return shown;
    // agesOnProfiles: canAddToGroup reads it, so the list is worked out again
    // when the first load says which database this is.
  }, [users, posts, comments, conversations, currentUserId, followingIds, followEdges, openness, agesOnProfiles, actions, findable, keepKey, excludeKey, friendsKey, near, off, askAtMost, betterOrder]);
}
