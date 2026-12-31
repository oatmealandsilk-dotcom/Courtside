import type { ID, Post, User } from '@/data/types';
import { hasSessionStats, sessionOnly } from '@/features/activity/format';
import { isTaggedIn } from '@/features/activity/sessionTags';
import { unfinishedClip } from '@/features/activity/feedLooks/galleryPosts';

/*
 * Which posts a person's posts page shows, and in what order: exactly the rules the old full-screen page kept (Home's
 * dealScoped and its feedItems, before Dec 1), as plain functions, so the new page (PostsPage), a clip tile opening the
 * reel and a court's page all agree with the grid that was tapped.
 */

/** A profile's grid set: their posts, clips, sessions with stats, posts they are tagged in, or your own archive. */
export type PostsSet = 'own' | 'clips' | 'activity' | 'tagged' | 'archived';

/** A clip, as the gallery counts one (a clip post, or any post with a video). */
export const isClipPost = (p: Pick<Post, 'kind' | 'videoUrl'>) => p.kind === 'clip' || !!p.videoUrl;

/**
 * The posts under someone's Tagged, as the grid, its count and the page a tile opens all show them: nothing archived or
 * shared to a group only, and never by someone you blocked or muted (the page that opens leaves those out too). A private
 * account's post that tags you stays: the server hands it to you for that.
 */
export function taggedPosts(posts: Post[], userId: ID, blockedIds: ID[], mutedIds: ID[]): Post[] {
  const hidden = new Set([...blockedIds, ...mutedIds.filter((id) => id !== userId)]);
  return posts.filter((p) => isTaggedIn(p, userId) && !p.archived && !p.groupId && !hidden.has(p.authorId));
}

/**
 * One person's posts in a grid set, in the grid's own order (pinned first, then newest; the archive and Tagged newest first only),
 * so the tapped one sits where its tile did. A group-only post, or a session with no photo, only when it is the one
 * tapped (a notification, Saved, a link), so it opens in place.
 */
export function personPosts(posts: Post[], me: ID | null, userId: ID, set: PostsSet, start?: string): Post[] {
  return posts
    .filter((p) => (set === 'archived'
      // Archived posts only ever in your own archive's set, opened from the Archive page.
      ? p.archived && p.authorId === userId && userId === me
      : !p.archived && (!p.groupId || p.id === start) && (set === 'tagged'
        ? isTaggedIn(p, userId)
        : p.authorId === userId && (set === 'clips' ? isClipPost(p) : set === 'activity' ? !!p.session && hasSessionStats(p.session) : !sessionOnly(p) || p.id === start))))
    .sort((a, b) => (set === 'archived' || set === 'tagged' ? 0 : Number(!!b.pinned) - Number(!!a.pinned)) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** A court's posts, by the ids its grid shows, in that order (nothing archived or taken down). */
export function idsPosts(posts: Post[], ids: string[]): Post[] {
  const byId = new Map(posts.map((p) => [p.id, p]));
  return ids.flatMap((id) => { const p = byId.get(id); return p && !p.archived && !p.removed ? [p] : []; });
}

export interface PeopleRules {
  users: User[];
  me: ID | null;
  followingIds: ID[];
  blockedIds: ID[];
  mutedIds: ID[];
  /** A person's own pages: muting them keeps their posts out of the feeds you scroll, not off their own pages; and something taken down shows there (to its author and admins), marked. */
  person?: ID;
  /** The post that was tapped: a group-only post of a private account you don't follow, or a clip still without its video, still opens. */
  start?: string;
  /** A group's feed: the server already decided whose posts come (migration 74), and posts shared to that group only belong. */
  groupId?: string;
  /** A court's page, by the ids its grid showed: a group-only post the grid showed stays (the old court page's rule). */
  fromGrid?: boolean;
}

/** The people rules every feed keeps, applied to a page's list (Home's feedItems, before Dec 1). */
export function keepShown(list: Post[], rules: PeopleRules): Post[] {
  const { users, me, followingIds, blockedIds, mutedIds, person, start, groupId, fromGrid } = rules;
  const hidden = new Set([...blockedIds, ...mutedIds.filter((id) => id !== person)]);
  const following = new Set(followingIds);
  // A private account is only in your feeds once they have let you follow (not in a group's feed: the server decides there).
  const unfollowedPrivate = new Set<string>();
  if (!groupId) for (const u of users) if (u.isPrivate && u.id !== me && !following.has(u.id)) unfollowedPrivate.add(u.id);
  return list.filter((p) => {
    if (hidden.has(p.authorId)) return false;
    // On a person's page, one that tags you too: it is in your Tagged (taggedPosts), so the page opens it.
    if (unfollowedPrivate.has(p.authorId) && !(p.groupId && p.id === start) && !(person && isTaggedIn(p, me))) return false;
    // A post shared to a group only: in that group's feed, on a person's page when it is the one tapped (personPosts), or
    // on a court's page when its grid showed it.
    if (p.groupId && p.groupId !== groupId && !person && !fromGrid) return false;
    // Taken down by an admin (migration 108): only on its author's own pages.
    if (p.removed && !person) return false;
    // A clip still without its video: only its author sees it (or the one tapped open, so a link never lands on nothing).
    if (unfinishedClip(p, me) && p.id !== start) return false;
    return true;
  });
}
