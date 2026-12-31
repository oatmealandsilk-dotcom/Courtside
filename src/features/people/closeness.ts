import type { Comment, Conversation, FeedGroup, HitRequest, ID, Message, Post, SessionTag, User } from '@/data/types';
import { handlesIn } from '@/lib/mentions';

/*
 * How close you are to each person, for every list that offers people to tag or @mention (Dec 28, owner: "we just need
 * to make an algorithm ... who shows up first who shows up last"). One number per person, from what this phone already
 * holds; nothing is asked of the server, and nobody else ever sees it.
 *
 * What counts, strongest first: playing together, having tagged them before, messaging, following, then comments and
 * likes. Three rules shape it:
 *  - Recent counts more than old: a hit last week beats one in the spring.
 *  - What YOU do counts more than what is done to you, and every kind has a ceiling, so nobody gets to the top of your
 *    list by liking everything you post or messaging you unasked.
 *  - Never where someone lives, as in Search: a list must not say who is near you.
 */

const DAY = 86_400_000;
/** A chat bigger than this (a busy hit chat) says little about any one person in it. */
const SMALL_CHAT = 8;

export interface Closeness {
  score: number;
  played: boolean;
  /** The two of you really talk: a chat of two that you have written in. */
  chats: boolean;
  following: boolean;
  followsYou: boolean;
  /** A like, a comment, a small chat or an earlier tag. */
  interacts: boolean;
}

export interface ClosenessInput {
  me: ID;
  users: User[];
  followingIds: ID[];
  followEdges: { followerId: ID; followingId: ID }[];
  sessionTags: SessionTag[];
  hitRequests: HitRequest[];
  posts: Post[];
  comments: Comment[];
  conversations: Conversation[];
  messages: Message[];
  groups: FeedGroup[];
  now?: number;
}

/** The most each kind can add up to. */
const MOST = { played: 40, tagged: 24, chat: 15, smallChat: 6, mine: 12, theirs: 4 } as const;
type Kind = keyof typeof MOST;

const localDay = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function closenessOf(input: ClosenessInput): Map<ID, Closeness> {
  const { me, users, followingIds, followEdges, sessionTags, hitRequests, posts, comments, conversations, messages, groups, now = Date.now() } = input;
  /** 1 today, a half after `half` days, and never less than a tenth: an old friend still beats a stranger. */
  const fresh = (at: number, half: number) => (Number.isFinite(at) ? Math.max(0.1, 0.5 ** (Math.max(0, now - at) / DAY / half)) : 0.1);

  const sums = new Map<ID, Record<Kind, number>>();
  const add = (kind: Kind, id: ID, points: number) => {
    if (id === me) return;
    let s = sums.get(id);
    if (!s) { s = { played: 0, tagged: 0, chat: 0, smallChat: 0, mine: 0, theirs: 0 }; sums.set(id, s); }
    s[kind] = Math.min(MOST[kind], s[kind] + points);
  };

  // Played together: accepted session tags, and hits you were both in. One day with someone counts once, so a hit that
  // was then logged is not two.
  const days = new Map<ID, Set<string>>();
  const playedOn = (id: ID, day: string) => { if (id !== me) days.set(id, (days.get(id) ?? new Set()).add(day)); };
  for (const t of sessionTags) {
    if (t.status === 'accepted' && !t.dropped) playedOn(t.taggerId === me ? t.taggedId : t.taggerId, t.day);
    else if (t.status === 'pending' && t.taggerId === me) add('tagged', t.taggedId, 6 * fresh(Date.parse(t.createdAt), 45));
  }
  for (const h of hitRequests) {
    const people = [h.authorId, ...h.joinedIds];
    const at = Date.parse(h.startsAt);
    if (!h.cancelled && at <= now && people.includes(me)) people.forEach((id) => playedOn(id, localDay(at)));
  }
  days.forEach((set, id) => set.forEach((day) => add('played', id, 14 * fresh(Date.parse(`${day}T12:00:00`), 45))));

  // Tagged or @mentioned by you before.
  const byHandle = new Map(users.map((u) => [u.handle.toLowerCase(), u.id]));
  const mentioned = (body: string, at: number) => {
    const ids = new Set(handlesIn(body).map((handle) => byHandle.get(handle)));
    ids.forEach((id) => { if (id) add('tagged', id, 4 * fresh(at, 45)); });
  };
  const authorOf = new Map<ID, ID>();
  for (const p of posts) {
    authorOf.set(p.id, p.authorId);
    const at = Date.parse(p.createdAt);
    if (p.authorId === me) {
      p.taggedUserIds?.forEach((id) => add('tagged', id, 6 * fresh(at, 45)));
      mentioned(p.body, at);
      p.likedBy.forEach((id) => add('theirs', id, 0.5 * fresh(at, 60)));
    } else if (p.likedBy.includes(me)) add('mine', p.authorId, fresh(at, 60));
  }
  for (const c of comments) {
    const at = Date.parse(c.createdAt);
    const author = authorOf.get(c.postId);
    if (c.authorId === me) {
      mentioned(c.body, at);
      if (author) add('mine', author, 2 * fresh(at, 60));
    } else if (author === me) add('theirs', c.authorId, fresh(at, 60));
  }

  // Messages. A chat counts once you have written in it, or with someone you follow (older messages may not be loaded):
  // a stranger's unanswered message does not move them up.
  const iFollow = new Set(followingIds);
  const wrote = new Map<ID, number>();
  for (const m of messages) if (m.senderId === me && m.kind !== 'system') wrote.set(m.conversationId, (wrote.get(m.conversationId) ?? 0) + 1);
  const chats = new Set<ID>();
  for (const c of conversations) {
    const others = c.participantIds.filter((id) => id !== me);
    const mine = wrote.get(c.id) ?? 0;
    const recent = fresh(Date.parse(c.updatedAt), 21);
    if (others.length === 1 && !c.isGroup) {
      if (!mine && !(iFollow.has(others[0]) && c.messageIds.length)) continue;
      add('chat', others[0], (10 + Math.min(mine, 10) / 2) * recent);
      if (mine) chats.add(others[0]);
    } else if (c.participantIds.length <= SMALL_CHAT && mine) others.forEach((id) => add('smallChat', id, 3 * recent));
  }

  const followsMe = new Set<ID>();
  // How many people you follow also follow them: all it does is order people you have nothing else to do with.
  const mutual = new Map<ID, number>();
  for (const e of followEdges) {
    if (e.followingId === me) followsMe.add(e.followerId);
    else if (iFollow.has(e.followerId)) mutual.set(e.followingId, (mutual.get(e.followingId) ?? 0) + 1);
  }
  const inMyGroups = new Set(groups.filter((g) => g.members.some((m) => m.id === me)).flatMap((g) => g.members.map((m) => m.id)));

  return new Map(users.map((u) => {
    const s = sums.get(u.id);
    const following = iFollow.has(u.id);
    const followsYou = followsMe.has(u.id);
    const score = (s ? s.played + s.tagged + s.chat + s.smallChat + s.mine + s.theirs : 0)
      + (following ? 8 : 0) + (followsYou ? 3 : 0) + (inMyGroups.has(u.id) ? 3 : 0)
      + Math.min(mutual.get(u.id) ?? 0, 5) * 0.4;
    return [u.id, { score, played: days.has(u.id), chats: chats.has(u.id), following, followsYou, interacts: !!s }];
  }));
}
