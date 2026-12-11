import { router } from 'expo-router';

import { DISCOVER } from '@/features/community/communityMapLook';
import { DISCOVER_FEED } from '@/features/feed/webNewFeed';
import { goHome } from '@/lib/goBack';

/*
 * "See the feed" on a group's page: the Feed tab switches to that group's
 * words in its top row. Held until the Feed is there to take it (it may not
 * be built yet in a browser), then used once.
 *
 * On the iPhone with communityMapLook's DISCOVER there is no Feed tab (Discover is in its place, and groups are not in
 * its row): the group's feed opens as a page of its own (app/group-feed.tsx), over the group's page it was opened from
 * (`onTop`), or over Discover after a post or a new group (every sheet on top closes first).
 */

let pending: string | null = null;
const listeners = new Set<(groupId: string) => void>();

export function openGroupFeed(groupId: string, { onTop = false }: { onTop?: boolean } = {}) {
  // (The website's Feed as Discover too, DISCOVER_FEED: no group words in its row, so a group's feed is its own page.)
  if (DISCOVER_FEED) {
    const open = () => router.push({ pathname: '/group-feed', params: { id: groupId } });
    if (onTop) { open(); return; }
    goHome();
    // A frame for the pages on top to close before the group's feed goes on.
    requestAnimationFrame(open);
    return;
  }
  pending = groupId;
  listeners.forEach((l) => l(groupId));
  goHome();
}

/** The Feed listens; a group asked for before it was listening comes at once. */
export function onOpenGroupFeed(listener: (groupId: string) => void): () => void {
  listeners.add(listener);
  if (pending) listener(pending);
  return () => { listeners.delete(listener); };
}

/** The Feed took it: a later visit opens on For you as usual. */
export function tookGroupFeed() { pending = null; }
