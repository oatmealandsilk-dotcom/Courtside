import type { Comment, Conversation, ID, Post } from '@/data/types';

/** What a post is, said in a reason line: "Liked your clip". */
const POST_WORD: Record<string, string> = { clip: 'clip', match: 'match', session: 'session', note: 'post', gear: 'post', milestone: 'post' };

/** Posted this recently counts as active (suggestions' better order). */
const ACTIVE_MS = 30 * 86_400_000;

/**
 * What ties people to you already, for the suggestions: worked out once beside the app's state (AppContext) and kept as
 * it is while it says the same. Read from the posts, comments and chats by each list of suggestions, every like and every
 * message drew those lists, and the pages around them, again, and went through 3,000 people to find the same ones.
 */
export interface Ties {
  /** Everyone who has done something with you: liked or commented on yours, posted something you liked, is in a chat with you. */
  with: ReadonlySet<ID>;
  /** What it was, for the reason line (Oct 24: "Interacted with you" read as a robot's words); the first thing found wins. */
  did: ReadonlyMap<ID, string>;
  /** Everyone who has posted lately. */
  active: ReadonlySet<ID>;
}

export const NO_TIES: Ties = { with: new Set(), did: new Map(), active: new Set() };

export function tiesOf(posts: Post[], comments: Comment[], conversations: Conversation[], me: ID | null): Ties {
  if (!me) return NO_TIES;
  const interacted = new Set<ID>();
  const did = new Map<ID, string>();
  const active = new Set<ID>();
  const since = Date.now() - ACTIVE_MS;
  for (const post of posts) {
    if (post.authorId === me) post.likedBy.forEach((id) => { interacted.add(id); if (!did.has(id)) did.set(id, `Liked your ${POST_WORD[post.kind] ?? 'post'}`); });
    else if (post.likedBy.includes(me)) { interacted.add(post.authorId); if (!did.has(post.authorId)) did.set(post.authorId, `You liked their ${POST_WORD[post.kind] ?? 'post'}`); }
    if (Date.parse(post.createdAt) >= since) active.add(post.authorId);
  }
  const mine = new Map(posts.flatMap((p) => (p.authorId === me ? [[p.id, p] as const] : [])));
  for (const comment of comments) {
    const post = mine.get(comment.postId);
    if (post) { interacted.add(comment.authorId); if (!did.has(comment.authorId)) did.set(comment.authorId, `Commented on your ${POST_WORD[post.kind] ?? 'post'}`); }
  }
  // Someone you have a chat with (one-to-one or a group): "In a chat with you", unless something they did was already found.
  for (const conversation of conversations) conversation.participantIds.forEach((id) => { interacted.add(id); if (id !== me && !did.has(id)) did.set(id, 'In a chat with you'); });
  return { with: interacted, did, active };
}

export const sameTies = (a: Ties, b: Ties): boolean => a === b || (a.with.size === b.with.size && a.did.size === b.did.size && a.active.size === b.active.size
  && [...a.with].every((id) => b.with.has(id)) && [...a.active].every((id) => b.active.has(id)) && [...a.did].every(([id, said]) => b.did.get(id) === said));
