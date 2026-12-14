import { useCallback, useRef } from 'react';
// The navigation library's own focus hook, as the router's is underneath, minus the router's wait of one draw for the
// navigation to load (for a redirect before it exists): a page always has its navigation, and the wait drew it twice as it opened.
import { useFocusEffect } from 'expo-router/build/react-navigation/core/useFocusEffect';

import type { ID } from '@/data/types';

/**
 * Which posts the page in front is showing: the one clip of a full-screen
 * reel, or the cards on screen on a person's posts page. So a tapped
 * notification about that very post leaves you on it instead of opening a
 * second copy on top (features/notifications/goTo), and one about a post you
 * have swiped or scrolled away from still opens it.
 */
interface Page { on: readonly ID[] }
let front: Page | null = null;

/** For a page of posts: hands back what to call with the posts it is showing, each time they change. `off`: this one is not such a page. */
export function useSaysPosts(off = false): (ids: readonly ID[]) => void {
  const page = useRef<Page>({ on: [] }).current;
  useFocusEffect(useCallback(() => {
    if (off) return undefined;
    front = page;
    return () => { if (front === page) front = null; };
  }, [off, page]));
  return useCallback((ids: readonly ID[]) => { page.on = ids; }, [page]);
}

/** Whether the page in front is showing this post; undefined when it is not a page of posts. */
export const isPostInFront = (id: ID): boolean | undefined => (front ? front.on.includes(id) : undefined);
